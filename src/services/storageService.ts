import { convertFileSrc } from "@tauri-apps/api/core";
import { appCacheDir, join } from "@tauri-apps/api/path";
import { BaseDirectory, exists, mkdir, readDir, remove, writeFile } from "@tauri-apps/plugin-fs";
import type { CardRecord } from "@/types/domain";
import { createThumbnailBytes, LruUrlCache } from "./imageThumbUtils";
import { getSupabaseClient } from "./supabaseClient";

export type CardImageVariant = "full" | "thumb";

const CACHE_SUBDIR = "cards";
const THUMB_SUBDIR = "cards/thumbs";
const MAX_CONCURRENT = 5;

const memoryUrlCache = new LruUrlCache();
const inflightMap = new Map<string, Promise<string>>();
const pendingQueue: Array<() => void> = [];
let activeDownloads = 0;

let cacheRootDir: string | null = null;
let pathSep = "/";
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

function buildAssetUrlSync(subdir: string, fileName: string): string | null {
  if (!cacheRootDir) return null;
  const trimmedRoot = cacheRootDir.replace(/[\\/]+$/, "");
  const normalizedSub = subdir.replace(/\//g, pathSep);
  return convertFileSrc(`${trimmedRoot}${pathSep}${normalizedSub}${pathSep}${fileName}`);
}

async function ensureCacheReady(): Promise<void> {
  if (cacheRootDir) return;
  if (!initPromise) {
    initPromise = (async () => {
      await mkdir(THUMB_SUBDIR, { baseDir: BaseDirectory.AppCache, recursive: true });
      const [root, probe] = await Promise.all([appCacheDir(), join("a", "b")]);
      pathSep = probe.includes("\\") ? "\\" : "/";
      cacheRootDir = root;

      const [fullEntries, thumbEntries] = await Promise.all([
        readDir(CACHE_SUBDIR, { baseDir: BaseDirectory.AppCache }).catch(() => []),
        readDir(THUMB_SUBDIR, { baseDir: BaseDirectory.AppCache }).catch(() => []),
      ]);
      for (const e of fullEntries) if (e.isFile) cachedFullFiles.add(e.name);
      for (const e of thumbEntries) if (e.isFile) cachedThumbFiles.add(e.name);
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

async function resolveInTauri(card: CardRecord, variant: CardImageVariant): Promise<string> {
  await ensureCacheReady();
  const fileName = getFileName(card);
  const fullKey = `${card.id}:${card.image_hash}:full`;
  const thumbKey = `${card.id}:${card.image_hash}:thumb`;

  if (variant === "thumb" && cachedThumbFiles.has(fileName)) {
    const url = buildAssetUrlSync(THUMB_SUBDIR, fileName)!;
    memoryUrlCache.set(thumbKey, url);
    return url;
  }

  if (cachedFullFiles.has(fileName)) {
    const url = buildAssetUrlSync(CACHE_SUBDIR, fileName)!;
    memoryUrlCache.set(fullKey, url);
    if (variant === "thumb") memoryUrlCache.set(thumbKey, url);
    return url;
  }

  const signedUrl = await storageService.createSignedCardUrl(card.image_path, 300);
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error(`Image fetch failed (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());

  await writeFile(`${CACHE_SUBDIR}/${fileName}`, bytes, { baseDir: BaseDirectory.AppCache });
  cachedFullFiles.add(fileName);
  const fullUrl = buildAssetUrlSync(CACHE_SUBDIR, fileName)!;
  memoryUrlCache.set(fullKey, fullUrl);

  const thumbBytes = await createThumbnailBytes(bytes);
  if (thumbBytes) {
    await writeFile(`${THUMB_SUBDIR}/${fileName}`, thumbBytes, { baseDir: BaseDirectory.AppCache });
    cachedThumbFiles.add(fileName);
    const thumbUrl = buildAssetUrlSync(THUMB_SUBDIR, fileName)!;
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

    if (cacheRootDir) {
      const fileName = getFileName(card);
      if (variant === "thumb" && cachedThumbFiles.has(fileName)) {
        const url = buildAssetUrlSync(THUMB_SUBDIR, fileName)!;
        memoryUrlCache.set(cacheKey, url);
        return url;
      }
      if (cachedFullFiles.has(fileName)) {
        const url = buildAssetUrlSync(CACHE_SUBDIR, fileName)!;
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
    cacheRootDir = null;

    if (!isTauriRuntime()) return;
    if (await exists(CACHE_SUBDIR, { baseDir: BaseDirectory.AppCache })) {
      await remove(CACHE_SUBDIR, { baseDir: BaseDirectory.AppCache, recursive: true });
    }
  },
};