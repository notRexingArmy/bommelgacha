import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, RefreshCw, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import { CardFace, type CardFaceProps } from "./CardFace";

interface Card3DViewerProps extends Omit<CardFaceProps, "onClick"> {
  cardBackSkin?: {
    gradient: string;
    border: string;
    accent: string;
    emblem: string;
  };
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.6;
const ZOOM_STEP = 0.3;

export function Card3DViewer({ cardBackSkin, ...cardFaceProps }: Card3DViewerProps) {
  const { t } = useTranslation();
  const reducedMotion = useUiStore((s) => s.reducedMotion);
  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const dragRef = useRef<{
    active: boolean;
    mode: "rotate" | "pan";
    startX: number;
    startY: number;
    baseRx: number;
    baseRy: number;
    basePanX: number;
    basePanY: number;
  }>({
    active: false,
    mode: "rotate",
    startX: 0,
    startY: 0,
    baseRx: 0,
    baseRy: 0,
    basePanX: 0,
    basePanY: 0,
  });

  const clampZoom = (v: number) =>
    Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(v * 100) / 100));

  const clampPan = useCallback((x: number, y: number, targetZoom: number) => {
    if (targetZoom <= 1.001) return { x: 0, y: 0 };
    const el = viewportRef.current;
    const width = el?.clientWidth ?? 250;
    const height = el?.clientHeight ?? 350;
    const maxX = ((targetZoom - 1) * width) / 2;
    const maxY = ((targetZoom - 1) * height) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }, []);

  const zoomAtPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const prevZoom = zoomRef.current;
      const nextZoom = clampZoom(nextZoomRaw);
      if (nextZoom <= 1.001) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const el = viewportRef.current;
      if (el && clientX !== undefined && clientY !== undefined) {
        const rect = el.getBoundingClientRect();
        const relX = clientX - (rect.left + rect.width / 2);
        const relY = clientY - (rect.top + rect.height / 2);
        const ratio = nextZoom / prevZoom;
        const nextPanX = relX - (relX - panRef.current.x) * ratio;
        const nextPanY = relY - (relY - panRef.current.y) * ratio;
        setZoom(nextZoom);
        setPan(clampPan(nextPanX, nextPanY, nextZoom));
      } else {
        const ratio = nextZoom / prevZoom;
        setZoom(nextZoom);
        setPan(clampPan(panRef.current.x * ratio, panRef.current.y * ratio, nextZoom));
      }
      setRotX(0);
      setRotY((prev) => (Math.round(prev / 180) % 2 === 0 ? 0 : 180));
    },
    [clampPan],
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (Math.abs(e.deltaY) < 1) return;
      const delta = e.deltaY < 0 ? 0.22 : -0.22;
      zoomAtPoint(zoomRef.current + delta, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onNativeWheel);
    };
  }, [zoomAtPoint]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (dragRef.current.mode === "pan") {
        setPan(clampPan(dragRef.current.basePanX + dx, dragRef.current.basePanY + dy, zoomRef.current));
      } else {
        setRotY(dragRef.current.baseRy + dx * 0.55);
        setRotX(Math.max(-55, Math.min(55, dragRef.current.baseRx - dy * 0.45)));
      }
    };

    const onUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [clampPan]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion && zoomRef.current <= 1.001) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
    }
    const isPanning = zoomRef.current > 1.001;
    dragRef.current = {
      active: true,
      mode: isPanning ? "pan" : "rotate",
      startX: e.clientX,
      startY: e.clientY,
      baseRx: rotX,
      baseRy: rotY,
      basePanX: panRef.current.x,
      basePanY: panRef.current.y,
    };
    setIsDragging(true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoomRef.current > 1.05) {
      zoomAtPoint(1);
    } else {
      zoomAtPoint(1.8, e.clientX, e.clientY);
    }
  };

  const isZoomed = zoom > 1.001;

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onDoubleClick={handleDoubleClick}
        className={`relative w-[220px] max-w-full select-none touch-none overscroll-contain sm:w-[250px] ${
          isZoomed ? "overflow-hidden rounded-[15px] ring-1 ring-amber-400/40" : ""
        } ${isDragging ? "cursor-grabbing" : isZoomed ? "cursor-move" : "cursor-grab"}`}
        style={{ perspective: "1100px" }}
      >
        <div
          className={`relative w-full ${isDragging ? "" : "transition-transform duration-150 ease-out"}`}
          style={{
            transformStyle: "preserve-3d",
            transform: isZoomed
              ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotateY(${rotY}deg)`
              : `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          }}
        >
          <div style={{ backfaceVisibility: "hidden" }}>
            <CardFace {...cardFaceProps} />
          </div>
          <div
            className="absolute inset-0 flex flex-col items-center justify-center rounded-[15px] border-2 p-6 shadow-2xl"
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
              background:
                cardBackSkin?.gradient ??
                "linear-gradient(135deg, #1b1d24 0%, #13141a 50%, #0b0c10 100%)",
              borderColor: cardBackSkin?.border ?? "rgba(251, 191, 36, 0.45)",
            }}
          >
            {cardBackSkin?.emblem && (
              <span
                className="mb-2 text-4xl font-black drop-shadow"
                style={{ color: cardBackSkin.accent }}
              >
                {cardBackSkin.emblem}
              </span>
            )}
            <span
              className="text-xs font-bold uppercase tracking-[0.25em]"
              style={{ color: cardBackSkin?.accent ?? "#fbbf24" }}
            >
              Bommel Gacha
            </span>
            <span className="mt-2 font-mono text-2xl font-black text-white">#{cardFaceProps.card.rank}</span>
            <span className="mt-3 text-center text-xs text-slate-300">{cardFaceProps.card.name}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => setRotY((prev) => prev + 180)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-surface-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("card.flip")}
        </button>

        <div className="inline-flex items-center rounded-lg border border-white/10 bg-surface-800">
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => zoomAtPoint(zoom - ZOOM_STEP)}
            title="Zoom out"
            className="flex h-7 w-7 items-center justify-center rounded-l-lg text-slate-200 hover:bg-surface-700 disabled:opacity-35"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[42px] text-center font-mono text-[11px] font-bold text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => zoomAtPoint(zoom + ZOOM_STEP)}
            title="Zoom in"
            className="flex h-7 w-7 items-center justify-center rounded-r-lg text-slate-200 hover:bg-surface-700 disabled:opacity-35"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setRotX(0);
            setRotY(0);
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-surface-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("card.reset")}
        </button>
      </div>
      <span className="text-[11px] text-slate-500">
        {isZoomed ? "Drag to pan · Scroll to zoom · Double-click to reset" : t("card.dragHint")}
      </span>
    </div>
  );
}
