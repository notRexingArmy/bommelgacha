import { useRef, useState } from "react";
import { MoveVertical } from "lucide-react";
import { useCardImage } from "@/hooks/useCardImage";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { getBannerGradientStyle, getThemeCardStyle, getUsernameStyle } from "./nameStyleUtils";

interface CustomizeProfilePreviewProps {
  profile: ProfileRecord;
  themeColor: string | null;
  nameColor: string | null;
  nameGradientTo: string | null;
  nameGlow: boolean;
  bannerMode: "default" | "gradient" | "card";
  bannerCard: CardRecord | null;
  bannerGradientFrom: string;
  bannerGradientTo: string;
  bannerPositionY: number;
  onChangePositionY: (next: number) => void;
}

function DraggableCardBanner({
  card,
  positionY,
  onChangePositionY,
}: {
  card: CardRecord;
  positionY: number;
  onChangePositionY: (next: number) => void;
}) {
  const { src } = useCardImage(card);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef({ active: false, startY: 0, startPos: 50 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, startY: e.clientY, startPos: positionY };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dy = e.clientY - dragRef.current.startY;
    const next = Math.max(0, Math.min(100, Math.round(dragRef.current.startPos - dy * 0.5)));
    onChangePositionY(next);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setDragging(false);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`group relative h-full w-full select-none touch-none ${
        dragging ? "cursor-grabbing" : "cursor-ns-resize"
      }`}
    >
      {src && (
        <img
          src={src}
          alt={card.name}
          draggable={false}
          className="h-full w-full object-cover opacity-75"
          style={{ objectPosition: `50% ${positionY}%` }}
        />
      )}
      <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 opacity-0 backdrop-blur transition group-hover:opacity-100">
        <MoveVertical className="mr-1 inline h-3 w-3" />
        Drag vertically ({positionY}%)
      </span>
    </div>
  );
}

export function CustomizeProfilePreview({
  profile,
  themeColor,
  nameColor,
  nameGradientTo,
  nameGlow,
  bannerMode,
  bannerCard,
  bannerGradientFrom,
  bannerGradientTo,
  bannerPositionY,
  onChangePositionY,
}: CustomizeProfilePreviewProps) {
  const joinedLabel = new Date(profile.created_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const nameStyle = getUsernameStyle({
    name_color: nameColor,
    name_gradient_to: nameGradientTo,
    name_glow: nameGlow,
  });

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#101116] p-4">
      <span className="mb-2 inline-block rounded bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
        PREVIEW
      </span>

      <div
        className="overflow-hidden rounded-2xl border border-white/10 bg-[#17181f] transition-all"
        style={getThemeCardStyle(themeColor)}
      >
        <div
          className="relative h-32 w-full bg-[#22242e]"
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
              onChangePositionY={onChangePositionY}
            />
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17181f] via-transparent to-black/25" />

          <span className="pointer-events-none absolute left-3 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur">
            Joined {joinedLabel}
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
              {profile.bio?.trim() ? profile.bio : "No bio yet."}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2.5 px-1 text-xs text-slate-400">
        <span>In lists:</span>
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