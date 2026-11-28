import { useEffect, useRef, useState } from "react";
import { RotateCcw, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import { CardFace, type CardFaceProps } from "./CardFace";

interface Card3DViewerProps extends Omit<CardFaceProps, "onClick"> {}

export function Card3DViewer(props: Card3DViewerProps) {
  const { t } = useTranslation();
  const reducedMotion = useUiStore((s) => s.reducedMotion);
  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef({ active: false, startX: 0, startY: 0, baseRx: 0, baseRy: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setRotY(dragRef.current.baseRy + dx * 0.55);
      setRotX(Math.max(-55, Math.min(55, dragRef.current.baseRx - dy * 0.45)));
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
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    e.preventDefault();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseRx: rotX,
      baseRy: rotY,
    };
    setIsDragging(true);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        onPointerDown={handlePointerDown}
        className={`w-[250px] select-none touch-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        style={{ perspective: "1100px" }}
      >
        <div
          className={`relative w-full ${isDragging ? "" : "transition-transform duration-200 ease-out"}`}
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          }}
        >
          <div style={{ backfaceVisibility: "hidden" }}>
            <CardFace {...props} />
          </div>
          <div
            className="absolute inset-0 flex flex-col items-center justify-center rounded-[15px] border-2 border-amber-400/45 bg-gradient-to-br from-[#1b1d24] via-[#13141a] to-[#0b0c10] p-6 shadow-2xl"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <span className="text-xs font-bold uppercase tracking-[0.25em] text-amber-400">
              Bommel Gacha
            </span>
            <span className="mt-2 font-mono text-2xl font-black text-white">#{props.card.rank}</span>
            <span className="mt-3 text-center text-xs text-slate-400">{props.card.name}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setRotY((prev) => prev + 180)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-surface-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("card.flip")}
        </button>
        <button
          type="button"
          onClick={() => {
            setRotX(0);
            setRotY(0);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-surface-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("card.reset")}
        </button>
        <span className="ml-1 text-xs text-slate-500">{t("card.dragHint")}</span>
      </div>
    </div>
  );
}