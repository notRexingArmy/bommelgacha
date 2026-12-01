import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crop, RotateCcw, X } from "lucide-react";

interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function defaultBoxForAspect(natW: number, natH: number, ratioMode: "16:9" | "free"): CropBox {
  if (ratioMode === "free") {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const targetRatio = 16 / 9;
  const imgRatio = natW / Math.max(1, natH);
  if (imgRatio > targetRatio) {
    const wFrac = targetRatio / imgRatio;
    return { x: (1 - wFrac) / 2, y: 0, w: wFrac, h: 1 };
  }
  const hFrac = imgRatio / targetRatio;
  return { x: 0, y: (1 - hFrac) / 2, w: 1, h: hFrac };
}

export function ImageCropModal({
  imageUrl,
  language,
  onCancel,
  onApply,
}: {
  imageUrl: string;
  language: "en" | "de";
  onCancel: () => void;
  onApply: (croppedFile: File) => void;
}) {
  const [safeSrc, setSafeSrc] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 640, h: 360 });
  const [ratioMode, setRatioMode] = useState<"16:9" | "free">("16:9");
  const [box, setBox] = useState<CropBox>({ x: 0, y: 0, w: 1, h: 1 });
  const [applying, setApplying] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    kind: "move" | "se" | "nw" | "ne" | "sw";
    startX: number;
    startY: number;
    startBox: CropBox;
    stageW: number;
    stageH: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let createdBlobUrl: string | null = null;
    setLoadError(null);

    if (imageUrl.startsWith("blob:") || imageUrl.startsWith("data:")) {
      setSafeSrc(imageUrl);
      return;
    }

    setSafeSrc(null);
    void fetch(imageUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdBlobUrl = URL.createObjectURL(blob);
        setSafeSrc(createdBlobUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load image");
        }
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [imageUrl]);

  const handleImageLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    const w = img.naturalWidth || 640;
    const h = img.naturalHeight || 360;
    setNatSize({ w, h });
    setBox(defaultBoxForAspect(w, h, ratioMode));
  };

  const handleRatioChange = (nextMode: "16:9" | "free") => {
    setRatioMode(nextMode);
    setBox(defaultBoxForAspect(natSize.w, natSize.h, nextMode));
  };

  const beginDrag = (kind: "move" | "se" | "nw" | "ne" | "sw", e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...box },
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  const onDragMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.stageW;
    const dy = (e.clientY - d.startY) / d.stageH;
    const minFrac = 0.08;

    if (d.kind === "move") {
      const nx = Math.max(0, Math.min(1 - d.startBox.w, d.startBox.x + dx));
      const ny = Math.max(0, Math.min(1 - d.startBox.h, d.startBox.y + dy));
      setBox({ ...d.startBox, x: nx, y: ny });
      return;
    }

    const b = d.startBox;
    let nextX = b.x;
    let nextY = b.y;
    let nextW = b.w;
    let nextH = b.h;

    if (d.kind === "se") {
      nextW = Math.max(minFrac, Math.min(1 - b.x, b.w + dx));
      if (ratioMode === "16:9") {
        nextH = (nextW * natSize.w) / ((16 / 9) * natSize.h);
        if (b.y + nextH > 1) {
          nextH = 1 - b.y;
          nextW = (nextH * natSize.h * (16 / 9)) / natSize.w;
        }
      } else {
        nextH = Math.max(minFrac, Math.min(1 - b.y, b.h + dy));
      }
    } else if (d.kind === "nw") {
      const right = b.x + b.w;
      const bottom = b.y + b.h;
      nextW = Math.max(minFrac, Math.min(right, b.w - dx));
      if (ratioMode === "16:9") {
        nextH = (nextW * natSize.w) / ((16 / 9) * natSize.h);
        if (bottom - nextH < 0) {
          nextH = bottom;
          nextW = (nextH * natSize.h * (16 / 9)) / natSize.w;
        }
      } else {
        nextH = Math.max(minFrac, Math.min(bottom, b.h - dy));
      }
      nextX = right - nextW;
      nextY = bottom - nextH;
    } else if (d.kind === "ne") {
      const bottom = b.y + b.h;
      nextW = Math.max(minFrac, Math.min(1 - b.x, b.w + dx));
      if (ratioMode === "16:9") {
        nextH = (nextW * natSize.w) / ((16 / 9) * natSize.h);
        if (bottom - nextH < 0) {
          nextH = bottom;
          nextW = (nextH * natSize.h * (16 / 9)) / natSize.w;
        }
      } else {
        nextH = Math.max(minFrac, Math.min(bottom, b.h - dy));
      }
      nextY = bottom - nextH;
    } else if (d.kind === "sw") {
      const right = b.x + b.w;
      nextW = Math.max(minFrac, Math.min(right, b.w - dx));
      if (ratioMode === "16:9") {
        nextH = (nextW * natSize.w) / ((16 / 9) * natSize.h);
        if (b.y + nextH > 1) {
          nextH = 1 - b.y;
          nextW = (nextH * natSize.h * (16 / 9)) / natSize.w;
        }
      } else {
        nextH = Math.max(minFrac, Math.min(1 - b.y, b.h + dy));
      }
      nextX = right - nextW;
    }

    setBox({ x: nextX, y: nextY, w: nextW, h: nextH });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || applying) return;
    setApplying(true);
    try {
      const sx = Math.max(0, Math.round(box.x * natSize.w));
      const sy = Math.max(0, Math.round(box.y * natSize.h));
      const sw = Math.max(16, Math.round(box.w * natSize.w));
      const sh = Math.max(16, Math.round(box.h * natSize.h));

      const canvas = document.createElement("canvas");
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (res) => (res ? resolve(res) : reject(new Error("Crop export failed"))),
          "image/png",
        );
      });
      const croppedFile = new File([blob], `snippet-${Date.now()}.png`, { type: "image/png" });
      onApply(croppedFile);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Crop failed");
    } finally {
      setApplying(false);
    }
  };

  return createPortal(
    <div
      onClick={onCancel}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#15161d] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-black text-white">
              {language === "de" ? "Bildausschnitt zuschneiden" : "Crop / Snippet Image"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-surface-950/60 px-4 py-2 text-xs sm:px-5">
          <div className="inline-flex rounded-lg border border-white/10 bg-surface-900 p-0.5">
            <button
              type="button"
              onClick={() => handleRatioChange("16:9")}
              className={`rounded-md px-2.5 py-1 font-bold ${
                ratioMode === "16:9" ? "bg-amber-500 text-surface-950" : "text-slate-300 hover:text-white"
              }`}
            >
              16:9 ({language === "de" ? "Kartenformat" : "Card Art"})
            </button>
            <button
              type="button"
              onClick={() => handleRatioChange("free")}
              className={`rounded-md px-2.5 py-1 font-bold ${
                ratioMode === "free" ? "bg-amber-500 text-surface-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {language === "de" ? "Frei" : "Free Crop"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setBox(defaultBoxForAspect(natSize.w, natSize.h, ratioMode))}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-700"
          >
            <RotateCcw className="h-3 w-3" />
            {language === "de" ? "Auswahl zurücksetzen" : "Reset Selection"}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-hidden bg-black/60 p-4">
          {loadError ? (
            <p className="text-xs text-rose-300">{loadError}</p>
          ) : !safeSrc ? (
            <p className="text-xs text-slate-400">Loading image...</p>
          ) : (
            <div
              ref={stageRef}
              onPointerMove={onDragMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative inline-block max-h-[58dvh] max-w-full select-none touch-none"
            >
              <img
                ref={imgRef}
                src={safeSrc}
                alt="Crop source"
                onLoad={handleImageLoad}
                draggable={false}
                className="block max-h-[58dvh] max-w-full object-contain"
              />
              <div className="pointer-events-none absolute inset-0 bg-black/45" />
              <div
                onPointerDown={(e) => beginDrag("move", e)}
                className="absolute cursor-move border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                  boxShadow: "0 0 0 1px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.35)",
                  backgroundColor: "transparent",
                }}
              >
                <div className="pointer-events-none grid h-full w-full grid-cols-3 grid-rows-3 opacity-35">
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-r border-white/40" />
                  <div className="border-r border-white/40" />
                  <div />
                </div>
                <span
                  onPointerDown={(e) => beginDrag("nw", e)}
                  className="absolute -left-2 -top-2 h-4 w-4 cursor-nwse-resize rounded-sm border border-surface-950 bg-amber-400 shadow"
                />
                <span
                  onPointerDown={(e) => beginDrag("ne", e)}
                  className="absolute -right-2 -top-2 h-4 w-4 cursor-nesw-resize rounded-sm border border-surface-950 bg-amber-400 shadow"
                />
                <span
                  onPointerDown={(e) => beginDrag("sw", e)}
                  className="absolute -bottom-2 -left-2 h-4 w-4 cursor-nesw-resize rounded-sm border border-surface-950 bg-amber-400 shadow"
                />
                <span
                  onPointerDown={(e) => beginDrag("se", e)}
                  className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border border-surface-950 bg-amber-400 shadow"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-3 text-xs sm:px-5">
          <span className="font-mono text-[11px] text-slate-400">
            {Math.round(box.w * natSize.w)} × {Math.round(box.h * natSize.h)} px
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 font-semibold text-slate-200 hover:bg-surface-700"
            >
              {language === "de" ? "Abbrechen" : "Cancel"}
            </button>
            <button
              type="button"
              disabled={!safeSrc || applying}
              onClick={() => void handleApply()}
              className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
            >
              {applying
                ? language === "de"
                  ? "Wird formatiert..."
                  : "Formatting..."
                : language === "de"
                  ? "Ausschnitt anwenden"
                  : "Apply Snippet"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
