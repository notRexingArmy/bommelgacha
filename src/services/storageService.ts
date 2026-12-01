import { invoke } from "@tauri-apps/api/core";
import type { CardRecord } from "@/types/domain";
import { isTauriMobile, isTauriRuntime } from "@/utils/platform";
import { createThumbnailBytes, LruUrlCache } from "./imageThumbUtils";
import { getSupabaseClient } from "./supabaseClient";

export type CardImageVariant = "full" | "thumb";

interface EncryptedCacheInit {
  base_url: string;
  full_files: string[];
  thumb_files: string[];
}

const MAX_CONCURRENT = 6;
const BATCH_WINDOW_MS = 18;
const MAX_BATCH_PATHS = 60;
const SIGNED_URL_TTL_SEC = 7200;
const SIGNED_URL_CACHE_MS = 55 * 60 * 1000;
const UPLOAD_CACHE_CONTROL = "31536000";
const BROWSER_CACHE_NAME = "bommel-card-images-v1";

const memoryUrlCache = new LruUrlCache();
const persistentBlobUrls = new Map<string, string>();
const signedPathCache = new Map<string, { url: string; expiresAt: number }>();
const inflightMap = new Map<string, Promise<string>>();
const pendingQueue: Array<() => void> = [];
let activeDownloads = 0;

let batchTimer: number | null = null;
const batchPending = new Map<
  string,
  Array<{ resolve: (url: string) => void; reject: (err: unknown) => void }>
>();

let cacheBaseUrl: string | null = null;
const cachedFullFiles = new Set<string>();
const cachedThumbFiles = new Set<string>();
let initPromise: Promise<void> | null = null;

let publicBucketState: "unknown" | "public" | "private" = "unknown";
let publicCheckPromise: Promise<boolean> | null = null;
let browserCachePromise: Promise<Cache | null> | null = null;

function getFileName(card: CardRecord): string {
  const safeHash = (card.image_hash || "v1").replace(/[^a-zA-Z0-9_-]/g, "");
  return `${card.id}_${safeHash}.webp`;
}

function buildEncryptedUrlSync(variant: CardImageVariant, fileName: string): string | null {
  if (!cacheBaseUrl) return null;
  return `${cacheBaseUrl}/${variant}/${fileName}`;
}

function getPublicUrlSync(path: string): string {
  return getSupabaseClient().storage.from("card-images").getPublicUrl(path).data.publicUrl;
}

function getBrowserCache(): Promise<Cache | null> {
  if (typeof window === "undefined" || typeof window.caches === "undefined") {
    return Promise.resolve(null);
  }
  if (!browserCachePromise) {
    browserCachePromise = window.caches.open(BROWSER_CACHE_NAME).catch(() => null);
  }
  return browserCachePromise;
}

function getOrCreateBlobUrl(slotKey: string, blob: Blob): string {
  const existing = persistentBlobUrls.get(slotKey);
  if (existing) return existing;
  const created = URL.createObjectURL(blob);
  persistentBlobUrls.set(slotKey, created);
  return created;
}

async function ensureCacheReady(): Promise<void> {
  if (cacheBaseUrl) return;
  if (!initPromise) {
    initPromise = (async () => {
      const res = await invoke<EncryptedCacheInit>("init_encrypted_cache");
      cacheBaseUrl = res.base_url.replace(/\/+$/, "");
      for (const name of res.full_files) cachedFullFiles.add(name);
      for (const name of res.thumb_files) cachedThumbFiles.add(name);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

function flushSignedUrlBatch(): void {
  batchTimer = null;
  if (batchPending.size === 0) return;

  const entries = Array.from(batchPending.entries());
  batchPending.clear();

  for (let i = 0; i < entries.length; i += MAX_BATCH_PATHS) {
    const chunk = entries.slice(i, i + MAX_BATCH_PATHS);
    const paths = chunk.map(([path]) => path);
    void (async () => {
      try {
        const { data, error } = await getSupabaseClient()
          .storage
          .from("card-images")
          .createSignedUrls(paths, SIGNED_URL_TTL_SEC);
        if (error) throw error;

        const byPath = new Map<string, string>();
        for (const item of data ?? []) {
          if (item.path && item.signedUrl) {
            byPath.set(item.path, item.signedUrl);
          }
        }

        const now = Date.now();
        for (const [path, waiters] of chunk) {
          const url = byPath.get(path);
          if (url) {
            signedPathCache.set(path, { url, expiresAt: now + SIGNED_URL_CACHE_MS });
            for (const w of waiters) w.resolve(url);
          } else {
            const err = new Error(`Signed URL unavailable for ${path}`);
            for (const w of waiters) w.reject(err);
          }
        }
      } catch (err) {
        for (const [, waiters] of chunk) {
          for (const w of waiters) w.reject(err);
        }
      }
    })();
  }
}

function getBatchedSignedUrl(path: string): Promise<string> {
  const cached = signedPathCache.get(path);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.url);
  }
  return new Promise<string>((resolve, reject) => {
    const existing = batchPending.get(path);
    if (existing) {
      existing.push({ resolve, reject });
    } else {
      batchPending.set(path, [{ resolve, reject }]);
    }
    if (batchPending.size >= MAX_BATCH_PATHS) {
      if (batchTimer !== null) window.clearTimeout(batchTimer);
      flushSignedUrlBatch();
    } else if (batchTimer === null) {
      batchTimer = window.setTimeout(flushSignedUrlBatch, BATCH_WINDOW_MS);
    }
  });
}

async function checkPublicAccess(samplePath: string): Promise<boolean> {
  if (publicBucketState === "public") return true;
  if (publicBucketState === "private") return false;
  if (!publicCheckPromise) {
    publicCheckPromise = (async () => {
      try {
        const res = await fetch(getPublicUrlSync(samplePath), { method: "HEAD" });
        if (res.ok) {
          publicBucketState = "public";
          return true;
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          publicBucketState = "private";
          return false;
        }
        return false;
      } catch {
        return false;
      } finally {
        publicCheckPromise = null;
      }
    })();
  }
  return publicCheckPromise;
}

async function fetchCardImageBytes(path: string): Promise<Uint8Array<ArrayBuffer>> {
  if (publicBucketState !== "private") {
    try {
      const pubRes = await fetch(getPublicUrlSync(path));
      if (pubRes.ok) {
        publicBucketState = "public";
        return new Uint8Array(await pubRes.arrayBuffer());
      }
      if (pubRes.status === 400 || pubRes.status === 401 || pubRes.status === 403) {
        publicBucketState = "private";
      }
    } catch {
    }
  }

  const signedUrl = await getBatchedSignedUrl(path);
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error(`Image fetch failed (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

function enqueueDownload<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeDownloads += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeDownloads -= 1;
          const next = pendingQueue.shift();
          if (next) next();
        });
    };
    if (activeDownloads < MAX_CONCURRENT) run();
    else pendingQueue.push(run);
  });
}

async function writeEncryptedImage(
  variant: CardImageVariant,
  fileName: string,
  bytes: Uint8Array,
): Promise<void> {
  await invoke("write_encrypted_cache_image", bytes, {
    headers: {
      "x-cache-variant": variant,
      "x-cache-name": fileName,
    },
  });
}

async function resolveInTauri(card: CardRecord, variant: CardImageVariant): Promise<string> {
  await ensureCacheReady();
  const fileName = getFileName(card);
  const fullKey = `${card.id}:${card.image_hash}:full`;
  const thumbKey = `${card.id}:${card.image_hash}:thumb`;

  if (variant === "thumb" && cachedThumbFiles.has(fileName)) {
    const url = buildEncryptedUrlSync("thumb", fileName)!;
    memoryUrlCache.set(thumbKey, url);
    return url;
  }

  if (cachedFullFiles.has(fileName)) {
    const url = buildEncryptedUrlSync("full", fileName)!;
    memoryUrlCache.set(fullKey, url);
    if (variant === "thumb") memoryUrlCache.set(thumbKey, url);
    return url;
  }

  const bytes = await fetchCardImageBytes(card.image_path);

  await writeEncryptedImage("full", fileName, bytes);
  cachedFullFiles.add(fileName);
  const fullUrl = buildEncryptedUrlSync("full", fileName)!;
  memoryUrlCache.set(fullKey, fullUrl);
  memoryUrlCache.set(thumbKey, fullUrl);

  void (async () => {
    try {
      const thumbBytes = await createThumbnailBytes(bytes);
      if (thumbBytes) {
        await writeEncryptedImage("thumb", fileName, thumbBytes);
        cachedThumbFiles.add(fileName);
        const thumbUrl = buildEncryptedUrlSync("thumb", fileName)!;
        memoryUrlCache.set(thumbKey, thumbUrl);
      }
    } catch {
    }
  })();

  return fullUrl;
}

async function resolveInBrowserCache(card: CardRecord, variant: CardImageVariant): Promise<string> {
  const fileName = getFileName(card);
  const fullKey = `${card.id}:${card.image_hash}:full`;
  const thumbKey = `${card.id}:${card.image_hash}:thumb`;
  const cache = await getBrowserCache();

  if (!cache) {
    const isPublic = await checkPublicAccess(card.image_path);
    const directUrl = isPublic
      ? getPublicUrlSync(card.image_path)
      : await getBatchedSignedUrl(card.image_path);
    memoryUrlCache.set(fullKey, directUrl);
    memoryUrlCache.set(thumbKey, directUrl);
    return directUrl;
  }

  const thumbReqUrl = `https://bommelcache.local/thumb/${fileName}`;
  const fullReqUrl = `https://bommelcache.local/full/${fileName}`;

  if (variant === "thumb") {
    const cachedThumb = await cache.match(thumbReqUrl);
    if (cachedThumb) {
      const blob = await cachedThumb.blob();
      const url = getOrCreateBlobUrl(`thumb:${fileName}`, blob);
      memoryUrlCache.set(thumbKey, url);
      return url;
    }
  }

  const cachedFull = await cache.match(fullReqUrl);
  if (cachedFull) {
    const fullBlob = await cachedFull.blob();
    const fullUrl = getOrCreateBlobUrl(`full:${fileName}`, fullBlob);
    memoryUrlCache.set(fullKey, fullUrl);

    if (variant === "thumb") {
      try {
        const bytes = new Uint8Array(await fullBlob.arrayBuffer());
        const thumbBytes = await createThumbnailBytes(bytes);
        if (thumbBytes) {
          const thumbBlob = new Blob([thumbBytes as Uint8Array<ArrayBuffer>], { type: "image/webp" });
          await cache.put(
            thumbReqUrl,
            new Response(thumbBlob, { headers: { "Content-Type": "image/webp" } }),
          );
          const thumbUrl = getOrCreateBlobUrl(`thumb:${fileName}`, thumbBlob);
          memoryUrlCache.set(thumbKey, thumbUrl);
          return thumbUrl;
        }
      } catch {
      }
      memoryUrlCache.set(thumbKey, fullUrl);
    }
    return fullUrl;
  }

  const bytes = await fetchCardImageBytes(card.image_path);
  const fullBlob = new Blob([bytes], { type: "image/webp" });
  await cache
    .put(fullReqUrl, new Response(fullBlob, { headers: { "Content-Type": "image/webp" } }))
    .catch(() => {});

  const fullUrl = getOrCreateBlobUrl(`full:${fileName}`, fullBlob);
  memoryUrlCache.set(fullKey, fullUrl);

  try {
    const thumbBytes = await createThumbnailBytes(bytes);
    if (thumbBytes) {
      const thumbBlob = new Blob([thumbBytes as Uint8Array<ArrayBuffer>], { type: "image/webp" });
      await cache
        .put(thumbReqUrl, new Response(thumbBlob, { headers: { "Content-Type": "image/webp" } }))
        .catch(() => {});
      const thumbUrl = getOrCreateBlobUrl(`thumb:${fileName}`, thumbBlob);
      memoryUrlCache.set(thumbKey, thumbUrl);
      if (variant === "thumb") return thumbUrl;
    } else {
      memoryUrlCache.set(thumbKey, fullUrl);
    }
  } catch {
    memoryUrlCache.set(thumbKey, fullUrl);
  }

  return fullUrl;
}

export const storageService = {
  async uploadCardWebp(blob: Blob, imageHash: string): Promise<string> {
    const path = `cards/${crypto.randomUUID()}_${imageHash}.webp`;
    const { error } = await getSupabaseClient()
      .storage
      .from("card-images")
      .upload(path, blob, {
        contentType: "image/webp",
        cacheControl: UPLOAD_CACHE_CONTROL,
        upsert: false,
      });
    if (error) throw error;
    return path;
  },

  async uploadCardRequestWebp(userId: string, blob: Blob, imageHash: string): Promise<string> {
    const path = `card-requests/${userId}/${crypto.randomUUID()}_${imageHash}.webp`;
    const { error } = await getSupabaseClient()
      .storage
      .from("card-images")
      .upload(path, blob, {
        contentType: "image/webp",
        cacheControl: UPLOAD_CACHE_CONTROL,
        upsert: false,
      });
    if (error) throw error;
    return path;
  },

  async deleteCardImages(paths: string[]): Promise<void> {
    const unique = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));
    if (unique.length === 0) return;
    const bucket = getSupabaseClient().storage.from("card-images");
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      await bucket.remove(chunk);
    }
  },

  async createSignedCardUrl(path: string, expiresInSeconds = 3600): Promise<string> {
    if (await checkPublicAccess(path)) {
      return getPublicUrlSync(path);
    }
    if (expiresInSeconds >= 900) {
      return getBatchedSignedUrl(path);
    }
    const cached = signedPathCache.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }
    const { data, error } = await getSupabaseClient()
      .storage
      .from("card-images")
      .createSignedUrl(path, expiresInSeconds);
    if (error) throw error;
    return data.signedUrl;
  },

  peekCardImageUrl(card: CardRecord, variant: CardImageVariant = "full"): string | null {
    const cacheKey = `${card.id}:${card.image_hash}:${variant}`;
    const hit = memoryUrlCache.get(cacheKey);
    if (hit) return hit;

    const fileName = getFileName(card);
    const blobHit =
      persistentBlobUrls.get(`${variant}:${fileName}`) ??
      (variant === "thumb" ? persistentBlobUrls.get(`full:${fileName}`) : undefined);
    if (blobHit) {
      memoryUrlCache.set(cacheKey, blobHit);
      return blobHit;
    }

    if (cacheBaseUrl) {
      if (variant === "thumb" && cachedThumbFiles.has(fileName)) {
        const url = buildEncryptedUrlSync("thumb", fileName)!;
        memoryUrlCache.set(cacheKey, url);
        return url;
      }
      if (cachedFullFiles.has(fileName)) {
        const url = buildEncryptedUrlSync("full", fileName)!;
        memoryUrlCache.set(cacheKey, url);
        return url;
      }
    }

    const signedCached = signedPathCache.get(card.image_path);
    if (signedCached && signedCached.expiresAt > Date.now()) {
      memoryUrlCache.set(cacheKey, signedCached.url);
      return signedCached.url;
    }

    return null;
  },

  async getCardImageUrl(card: CardRecord, variant: CardImageVariant = "full"): Promise<string> {
    const immediate = this.peekCardImageUrl(card, variant);
    if (immediate) return immediate;

    const inflightKey = `${card.id}:${card.image_hash}`;
    let pending = inflightMap.get(inflightKey);
    if (!pending) {
      pending = (isTauriRuntime() && !isTauriMobile()
        ? enqueueDownload(() => resolveInTauri(card, variant))
        : enqueueDownload(() => resolveInBrowserCache(card, variant))
      ).finally(() => {
        inflightMap.delete(inflightKey);
      });
      inflightMap.set(inflightKey, pending);
    }

    const fallbackUrl = await pending;
    return this.peekCardImageUrl(card, variant) ?? fallbackUrl;
  },

  async clearDiskCache(): Promise<void> {
    memoryUrlCache.clear();
    signedPathCache.clear();
    cachedFullFiles.clear();
    cachedThumbFiles.clear();
    initPromise = null;
    cacheBaseUrl = null;

    for (const blobUrl of persistentBlobUrls.values()) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
      }
    }
    persistentBlobUrls.clear();
    browserCachePromise = null;

    if (typeof window !== "undefined" && typeof window.caches !== "undefined") {
      await window.caches.delete(BROWSER_CACHE_NAME).catch(() => {});
    }

    if (isTauriRuntime() && !isTauriMobile()) {
      await invoke("clear_encrypted_cache");
    }
  },
};
