import { invoke } from "@tauri-apps/api/core";
import type { CardRecord } from "@/types/domain";
import { createThumbnailBytes, LruUrlCache } from "./imageThumbUtils";
import { getSupabaseClient } from "./supabaseClient";

export type CardImageVariant = "full" | "thumb";

interface EncryptedCacheInit {
  base_url: string;
  full_files: string[];
  thumb_files: string[];
}

const MAX_CONCURRENT = 5;

const memoryUrlCache = new LruUrlCache();
const inflightMap = new Map<string, Promise<string>>();
const pendingQueue: Array<() => void> = [];
let activeDownloads = 0;

let cacheBaseUrl: string | null = null;
const cachedFullFiles = new Set<string>();
const cachedThumbFiles = new Set<string>();
let initPromise: Promise<void> | null = null;

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function getFileName(card: CardRecord): string {
  const safeHash = (card.image_hash || "v1").replace(/[^a-zA-Z0-9_-]/g, "");
  return `${card.id}_${safeHash}.webp`;
}

function buildEncryptedUrlSync(variant: CardImageVariant, fileName: string): string | null {
  if (!cacheBaseUrl) return null;
  return `${cacheBaseUrl}/${variant}/${fileName}`;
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

  const signedUrl = await storageService.createSignedCardUrl(card.image_path, 300);
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error(`Image fetch failed (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());

  await writeEncryptedImage("full", fileName, bytes);
  cachedFullFiles.add(fileName);
  const fullUrl = buildEncryptedUrlSync("full", fileName)!;
  memoryUrlCache.set(fullKey, fullUrl);

  const thumbBytes = await createThumbnailBytes(bytes);
  if (thumbBytes) {
    await writeEncryptedImage("thumb", fileName, thumbBytes);
    cachedThumbFiles.add(fileName);
    const thumbUrl = buildEncryptedUrlSync("thumb", fileName)!;
    memoryUrlCache.set(thumbKey, thumbUrl);
    return variant === "thumb" ? thumbUrl : fullUrl;
  }

  memoryUrlCache.set(thumbKey, fullUrl);
  return fullUrl;
}

export const storageService = {
  async uploadCardWebp(blob: Blob, imageHash: string): Promise<string> {
    const path = `cards/${crypto.randomUUID()}_${imageHash}.webp`;
    const { error } = await getSupabaseClient()
      .storage
      .from("card-images")
      .upload(path, blob, { contentType: "image/webp", upsert: false });
    if (error) throw error;
    return path;
  },

  async uploadCardRequestWebp(userId: string, blob: Blob, imageHash: string): Promise<string> {
    const path = `card-requests/${userId}/${crypto.randomUUID()}_${imageHash}.webp`;
    const { error } = await getSupabaseClient()
      .storage
      .from("card-images")
      .upload(path, blob, { contentType: "image/webp", upsert: false });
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

    if (cacheBaseUrl) {
      const fileName = getFileName(card);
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

    return null;
  },

  async getCardImageUrl(card: CardRecord, variant: CardImageVariant = "full"): Promise<string> {
    const immediate = this.peekCardImageUrl(card, variant);
    if (immediate) return immediate;

    const inflightKey = `${card.id}:${card.image_hash}`;
    let pending = inflightMap.get(inflightKey);
    if (!pending) {
      pending = enqueueDownload(async () => {
        if (isTauriRuntime()) return resolveInTauri(card, variant);
        const signed = await storageService.createSignedCardUrl(card.image_path, 3600);
        memoryUrlCache.set(`${inflightKey}:full`, signed);
        memoryUrlCache.set(`${inflightKey}:thumb`, signed);
        return signed;
      }).finally(() => {
        inflightMap.delete(inflightKey);
      });
      inflightMap.set(inflightKey, pending);
    }

    const fallbackUrl = await pending;
    return this.peekCardImageUrl(card, variant) ?? fallbackUrl;
  },

  async clearDiskCache(): Promise<void> {
    memoryUrlCache.clear();
    cachedFullFiles.clear();
    cachedThumbFiles.clear();
    initPromise = null;
    cacheBaseUrl = null;

    if (!isTauriRuntime()) return;
    await invoke("clear_encrypted_cache");
  },
};
