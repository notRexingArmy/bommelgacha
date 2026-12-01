import { isTauriDesktop } from "./platform";

let lastRenderedKey: string | null = null;

function drawBadgePixels(count: number): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 14.5, 0, Math.PI * 2);
  ctx.fillStyle = "#f59e0b";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#111319";
  ctx.stroke();

  const label = count > 99 ? "99+" : String(count);
  ctx.fillStyle = "#0b0c0f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = label.length >= 3 ? "900 12px sans-serif" : label.length === 2 ? "900 15px sans-serif" : "900 17px sans-serif";
  ctx.fillText(label, size / 2, size / 2 + 1);

  return new Uint8Array(ctx.getImageData(0, 0, size, size).data.buffer);
}

export async function updateTaskbarPackBadge(count: number | null): Promise<void> {
  if (!isTauriDesktop()) return;
  const normalized = count !== null && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  const nextKey = String(normalized);
  if (lastRenderedKey === nextKey) return;
  lastRenderedKey = nextKey;

  try {
    const [{ getCurrentWindow }, { Image }] = await Promise.all([
      import("@tauri-apps/api/window"),
      import("@tauri-apps/api/image"),
    ]);
    const win = getCurrentWindow();

    if (normalized <= 0) {
      await Promise.all([
        win.setOverlayIcon(undefined).catch(() => {}),
        win.setBadgeCount(undefined).catch(() => {}),
      ]);
      return;
    }

    const pixels = drawBadgePixels(normalized);
    const overlayTask = pixels
      ? Image.new(pixels, 32, 32)
          .then((icon) => win.setOverlayIcon(icon))
          .catch(() => {})
      : Promise.resolve();

    await Promise.all([
      overlayTask,
      win.setBadgeCount(normalized).catch(() => {}),
    ]);
  } catch {
  }
}
