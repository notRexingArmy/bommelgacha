const MAX_MEMORY_URLS = 300;
const THUMB_MAX_WIDTH = 480;

export class LruUrlCache {
  private map = new Map<string, string>();

  get(key: string): string | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, value: string): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > MAX_MEMORY_URLS) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }

  clear(): void {
    this.map.clear();
  }
}

export async function createThumbnailBytes(
  sourceBytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array | null> {
  if (typeof createImageBitmap !== "function") return null;
  let bitmap: ImageBitmap | null = null;
  try {
    const blob = new Blob([sourceBytes], { type: "image/webp" });
    bitmap = await createImageBitmap(blob);
    if (bitmap.width <= THUMB_MAX_WIDTH) return null;

    const targetW = THUMB_MAX_WIDTH;
    const targetH = Math.max(1, Math.round((bitmap.height / bitmap.width) * targetW));

    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      const out = await canvas.convertToBlob({ type: "image/webp", quality: 0.86 });
      return new Uint8Array(await out.arrayBuffer());
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const out = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.86),
    );
    return out ? new Uint8Array(await out.arrayBuffer()) : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}