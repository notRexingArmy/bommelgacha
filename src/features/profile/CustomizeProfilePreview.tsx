import { useEffect, useRef, useState } from "react";
import { MoveVertical, ZoomIn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCardImage } from "@/hooks/useCardImage";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { getBannerGradientStyle, getThemeCardStyle, getUsernameStyle } from "./nameStyleUtils";

interface CustomizeProfilePreviewProps {
  profile: ProfileRecord;
  themeColor: string | null;
  nameColor: string | null;
  nameGradientTo: string | null;
  bannerMode: "default" | "gradient" | "card";
  bannerCard: CardRecord | null;
  bannerGradientFrom: string;
  bannerGradientTo: string;
  bannerPositionY: number;
  bannerZoom: number;
  onChangePositionY: (next: number) => void;
  onChangeZoom: (next: number) => void;
}

function DraggableCardBanner({
  card,
  positionY,
  zoom,
  onChangePositionY,
  onChangeZoom,
}: {
  card: CardRecord;
  positionY: number;
  zoom: number;
  onChangePositionY: (next: number) => void;
  onChangeZoom: (next: number) => void;
}) {
  const { t } = useTranslation();
  const { src } = useCardImage(card);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const dragRef = useRef({ active: false, startY: 0, startPos: 50 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY < 0 ? 10 : -10;
      onChangeZoom(Math.max(50, Math.min(250, zoomRef.current + step)));
    };
    el.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => el.removeEventListener("wheel", onNativeWheel);
  }, [onChangeZoom]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      if ((e.buttons & 1) === 0) {
        dragRef.current.active = false;
        setDragging(false);
        return;
      }
      const dy = e.clientY - dragRef.current.startY;
      const next = Math.max(0, Math.min(100, Math.round(dragRef.current.startPos - dy * 0.5)));
      onChangePositionY(next);
    };

    const onUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setDragging(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("blur", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", onUp);
    };
  }, [onChangePositionY]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragRef.current = { active: true, startY: e.clientY, startPos: positionY };
    setDragging(true);
  };

  const clampedZoom = Math.max(50, Math.min(250, zoom || 100));
  const scale = clampedZoom / 100;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      className={`group relative h-full w-full select-none touch-none overflow-hidden overscroll-contain ${
        dragging ? "cursor-grabbing" : "cursor-ns-resize"
      }`}
    >
      {src && clampedZoom < 100 && (
        <>
          <img
            src={src}
            alt=""
            aria-hidden
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
            style={{ objectPosition: `50% ${positionY}%` }}
          />
          <img
            src={src}
            alt={card.name}
            draggable={false}
            className="relative mx-auto h-full object-cover opacity-80"
            style={{
              width: `${clampedZoom}%`,
              objectPosition: `50% ${positionY}%`,
              WebkitMaskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
              maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
            }}
          />
        </>
      )}
      {src && clampedZoom >= 100 && (
        <img
          src={src}
          alt={card.name}
          draggable={false}
          className="h-full w-full object-cover opacity-75"
          style={{
            objectPosition: `50% ${positionY}%`,
            transform: `scale(${scale})`,
            transformOrigin: `50% ${positionY}%`,
          }}
        />
      )}
      <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 opacity-0 backdrop-blur transition group-hover:opacity-100">
        <MoveVertical className="mr-1 inline h-3 w-3" />
        {t("customize.dragHint", { pos: positionY, zoom: scale.toFixed(2) })}
      </span>
    </div>
  );
}

export function CustomizeProfilePreview({
  profile,
  themeColor,
  nameColor,
  nameGradientTo,
  bannerMode,
  bannerCard,
  bannerGradientFrom,
  bannerGradientTo,
  bannerPositionY,
  bannerZoom,
  onChangePositionY,
  onChangeZoom,
}: CustomizeProfilePreviewProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const joinedLabel = new Date(profile.created_at).toLocaleDateString(
    language === "de" ? "de-DE" : "en-GB",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );

  const nameStyle = getUsernameStyle({
    name_color: nameColor,
    name_gradient_to: nameGradientTo,
  });

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#101116] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-block rounded bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
          {t("customize.preview")}
        </span>
        {bannerMode === "card" && bannerCard && (
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <ZoomIn className="h-3.5 w-3.5 text-amber-400" />
            <span>{t("customize.bannerZoom")}</span>
            <input
              type="range"
              min={50}
              max={250}
              step={5}
              value={bannerZoom}
              onChange={(e) => onChangeZoom(Number(e.target.value))}
              className="w-28 accent-amber-500"
            />
            <span className="w-10 text-right font-mono text-amber-300">{(bannerZoom / 100).toFixed(2)}×</span>
          </label>
        )}
      </div>

      <div
        className="overflow-hidden rounded-2xl border border-white/10 bg-[#17181f] transition-all"
        style={getThemeCardStyle(themeColor)}
      >
        <div
          className="relative aspect-[4/1] min-h-[9rem] w-full overflow-hidden bg-[#22242e]"
          style={
            bannerMode === "gradient"
              ? getBannerGradientStyle(bannerGradientFrom, bannerGradientTo, themeColor)
              : undefined
          }
        >
          {bannerMode === "card" && bannerCard && (
            <DraggableCardBanner
              card={bannerCard}
              positionY={bannerPositionY}
              zoom={bannerZoom}
              onChangePositionY={onChangePositionY}
              onChangeZoom={onChangeZoom}
            />
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17181f] via-transparent to-black/25" />

          <span className="pointer-events-none absolute left-3 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur">
            {t("profile.joined", { date: joinedLabel })}
          </span>

          {bannerMode === "card" && bannerCard && (
            <span className="pointer-events-none absolute bottom-2.5 right-3 rounded-full bg-black/70 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-100 backdrop-blur">
              #{bannerCard.rank} {bannerCard.name}
            </span>
          )}
        </div>

        <div className="relative -mt-10 flex items-end gap-4 px-5 pb-4">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="h-20 w-20 shrink-0 rounded-2xl border-4 border-[#17181f] object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-[#17181f] bg-indigo-600 text-2xl font-black text-white">
              {profile.username.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="min-w-0 pb-1">
            <p className="truncate text-2xl font-black tracking-tight" style={nameStyle}>
              {profile.username}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {profile.bio?.trim() ? profile.bio : t("customize.noBioYet")}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2.5 px-1 text-xs text-slate-400">
        <span>{t("customize.inLists")}</span>
        {profile.avatar_url ? (
          <img src={profile.avatar_url} alt="" className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/10" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-[10px] font-black text-white">
            {profile.username.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="text-sm font-bold" style={nameStyle}>
          {profile.username}
        </span>
      </div>
    </div>
  );
}
