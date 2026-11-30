import { GAME_CONFIG } from "@/config/gameConfig";
import type { RarityRecord } from "@/types/domain";

export type FitMode = "cover" | "blur-contain" | "solid-contain";

export interface NormalizeOptions {
  fitMode: FitMode;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface NormalizedImageResult {
  blob: Blob;
  previewUrl: string;
  imageHash: string;
  imageDHash: string;
  width: number;
  height: number;
  autoBlurRecommended: boolean;
}

export interface ManifestEntry {
  name?: string;
  source?: string;
  description?: string;
  rarity?: string;
}

function normalizeToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const FOLDER_ALIASES: Record<string, string[]> = {
  divine: ["gottlich", "goettlich", "divine", "god"],
  special_edition: ["sonderausgabe", "special edition", "special variants", "special variant", "special"],
  mythical: ["mythisch", "mythical", "mythic"],
  legendary: ["legendar", "legendaer", "legendary"],
  thumbnails: ["thumbnails", "thumbnail"],
  epic: ["episch", "epic"],
  rare: ["selten", "rare"],
  uncommon: ["ungewohnlich", "ungewoehnlich", "uncommon"],
  common: ["gewohnlich", "gewoehnlich", "common"],
};

export function matchFolderToRarityId(folderName: string, rarities: RarityRecord[]): string {
  const cleaned = folderName.trim();
  const numMatch = cleaned.match(/^(\d+)\s*[.\-_)\s]/);
  const stripped = cleaned.replace(/^\d+\s*[.\-_)\s]+/, "");
  const token = normalizeToken(stripped);

  for (const r of rarities) {
    if (
      normalizeToken(r.name_de) === token ||
      normalizeToken(r.name_en) === token ||
      normalizeToken(r.slug) === token
    ) {
      return r.id;
    }
    const aliases = FOLDER_ALIASES[r.slug] ?? [];
    if (aliases.some((alias) => token === alias || token.includes(alias))) {
      return r.id;
    }
  }

  if (numMatch) {
    const orderNum = Number(numMatch[1]);
    const byOrder = rarities.find((r) => r.sort_order === orderNum);
    if (byOrder) return byOrder.id;
  }

  return rarities[rarities.length - 1]?.id ?? "";
}

export function filenameToCardName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function computeSha256Hex(buffer: ArrayBuffer) {
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

export function computePerceptualDHash(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap,
): string {
  const w = 9;
  const h = 8;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let hex = "";
  for (let y = 0; y < h; y += 1) {
    let byte = 0;
    for (let x = 0; x < 8; x += 1) {
      const idx = y * w + x;
      if (gray[idx] > gray[idx + 1]) {
        byte |= 1 << (7 - x);
      }
    }
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

async function loadImageElement(url: string, withCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (withCors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function computeDHashFromImageUrl(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    if (resp.ok) {
      const blob = await resp.blob();
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(blob);
        try {
          const hash = computePerceptualDHash(bitmap);
          if (hash && hash.length === 16) return hash;
        } finally {
          bitmap.close();
        }
      }
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImageElement(objUrl, false);
        if (img) {
          const hash = computePerceptualDHash(img);
          if (hash && hash.length === 16) return hash;
        }
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch {
  }

  for (const withCors of [true, false]) {
    const img = await loadImageElement(url, withCors);
    if (!img) continue;
    try {
      const hash = computePerceptualDHash(img);
      if (hash && hash.length === 16) return hash;
    } catch {
    }
  }
  return null;
}

export function hammingDistanceHex64(a: string, b: string): number {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i += 2) {
    let xor = parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16);
    while (xor > 0) {
      dist += xor & 1;
      xor >>= 1;
    }
  }
  return dist;
}

function loadBitmap(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function boxBlurHorizontal(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): void {
  const windowSize = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    const rowOffset = y * width;

    for (let i = -radius; i <= radius; i += 1) {
      const clampedX = Math.max(0, Math.min(width - 1, i));
      const idx = (rowOffset + clampedX) * 4;
      r += src[idx];
      g += src[idx + 1];
      b += src[idx + 2];
      a += src[idx + 3];
    }

    for (let x = 0; x < width; x += 1) {
      const outIdx = (rowOffset + x) * 4;
      dst[outIdx] = r / windowSize;
      dst[outIdx + 1] = g / windowSize;
      dst[outIdx + 2] = b / windowSize;
      dst[outIdx + 3] = a / windowSize;

      const removeX = Math.max(0, Math.min(width - 1, x - radius));
      const addX = Math.max(0, Math.min(width - 1, x + radius + 1));
      const remIdx = (rowOffset + removeX) * 4;
      const addIdx = (rowOffset + addX) * 4;

      r += src[addIdx] - src[remIdx];
      g += src[addIdx + 1] - src[remIdx + 1];
      b += src[addIdx + 2] - src[remIdx + 2];
      a += src[addIdx + 3] - src[remIdx + 3];
    }
  }
}

function boxBlurVertical(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): void {
  const windowSize = radius * 2 + 1;
  for (let x = 0; x < width; x += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;

    for (let i = -radius; i <= radius; i += 1) {
      const clampedY = Math.max(0, Math.min(height - 1, i));
      const idx = (clampedY * width + x) * 4;
      r += src[idx];
      g += src[idx + 1];
      b += src[idx + 2];
      a += src[idx + 3];
    }

    for (let y = 0; y < height; y += 1) {
      const outIdx = (y * width + x) * 4;
      dst[outIdx] = r / windowSize;
      dst[outIdx + 1] = g / windowSize;
      dst[outIdx + 2] = b / windowSize;
      dst[outIdx + 3] = a / windowSize;

      const removeY = Math.max(0, Math.min(height - 1, y - radius));
      const addY = Math.max(0, Math.min(height - 1, y + radius + 1));
      const remIdx = (removeY * width + x) * 4;
      const addIdx = (addY * width + x) * 4;

      r += src[addIdx] - src[remIdx];
      g += src[addIdx + 1] - src[remIdx + 1];
      b += src[addIdx + 2] - src[remIdx + 2];
      a += src[addIdx + 3] - src[remIdx + 3];
    }
  }
}

function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
): void {
  const smallW = 80;
  const smallH = 45;
  const smallCanvas = document.createElement("canvas");
  smallCanvas.width = smallW;
  smallCanvas.height = smallH;
  const smallCtx = smallCanvas.getContext("2d")!;

  const coverScale = Math.max(smallW / img.naturalWidth, smallH / img.naturalHeight) * 1.15;
  const cw = img.naturalWidth * coverScale;
  const ch = img.naturalHeight * coverScale;
  smallCtx.drawImage(img, (smallW - cw) / 2, (smallH - ch) / 2, cw, ch);

  const imageData = smallCtx.getImageData(0, 0, smallW, smallH);
  const src = imageData.data;
  const tmp = new Uint8ClampedArray(src.length);

  for (let pass = 0; pass < 3; pass += 1) {
    boxBlurHorizontal(src, tmp, smallW, smallH, 4);
    boxBlurVertical(tmp, src, smallW, smallH, 4);
  }
  smallCtx.putImageData(imageData, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(smallCanvas, 0, 0, width, height);
  ctx.fillStyle = "rgba(10, 12, 18, 0.56)";
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export async function detectRecommendedFitMode(file: File): Promise<{ fitMode: FitMode; deviates: boolean }> {
  const img = await loadBitmap(file);
  const targetRatio = GAME_CONFIG.IMAGE_WIDTH / GAME_CONFIG.IMAGE_HEIGHT;
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const deviation = Math.abs(ratio - targetRatio) / targetRatio;
  if (deviation > 0.25) {
    return { fitMode: "blur-contain", deviates: true };
  }
  return { fitMode: "cover", deviates: false };
}

export async function normalizeCardImage(file: File, options: NormalizeOptions): Promise<NormalizedImageResult> {
  const img = await loadBitmap(file);
  const W = GAME_CONFIG.IMAGE_WIDTH;
  const H = GAME_CONFIG.IMAGE_HEIGHT;
  const targetRatio = W / H;
  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const autoBlurRecommended = Math.abs(srcRatio - targetRatio) / targetRatio > 0.25;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  if (options.fitMode === "solid-contain") {
    ctx.fillStyle = "#121319";
    ctx.fillRect(0, 0, W, H);
    const scale = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else if (options.fitMode === "blur-contain") {
    drawBlurredBackdrop(ctx, img, W, H);

    const containScale = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * containScale;
    const dh = img.naturalHeight * containScale;
    const dx = (W - dw) / 2;
    const dy = (H - dh) / 2;

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = 24;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  } else {
    const zoom = Math.max(1, options.zoom ?? 1);
    const offX = options.offsetX ?? 0;
    const offY = options.offsetY ?? 0;
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (W - dw) / 2 + offX;
    const dy = (H - dh) / 2 + offY;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("WebP encoding failed"))),
      "image/webp",
      0.83,
    );
  });

  const imageDHash = computePerceptualDHash(canvas);
  const imageHash = await computeSha256Hex(await blob.arrayBuffer());
  const previewUrl = URL.createObjectURL(blob);

  return {
    blob,
    previewUrl,
    imageHash,
    imageDHash,
    width: W,
    height: H,
    autoBlurRecommended,
  };
}

export async function parseOptionalManifest(files: File[]) {
  const map = new Map<string, ManifestEntry>();
  const manifestFile = files.find((f) => /\.(json|csv)$/i.test(f.name));
  if (!manifestFile) return map;

  const text = await manifestFile.text();
  if (manifestFile.name.toLowerCase().endsWith(".json")) {
    const parsed = JSON.parse(text) as Array<Record<string, string>>;
    for (const row of parsed) {
      const key = (row.file || row.filename || "").toLowerCase();
      if (key) {
        map.set(key, {
          name: row.name,
          source: row.source,
          description: row.description,
          rarity: row.rarity,
        });
      }
    }
  } else {
    const lines = text.split(/\r?\n/).filter(Boolean);
    const headers = (lines[0] ?? "").split(",").map((h) => h.trim().toLowerCase());
    for (const line of lines.slice(1)) {
      const cols = line.split(",").map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] ?? "";
      });
      const key = (row.file || row.filename || "").toLowerCase();
      if (key) {
        map.set(key, {
          name: row.name,
          source: row.source,
          description: row.description,
          rarity: row.rarity,
        });
      }
    }
  }
  return map;
}