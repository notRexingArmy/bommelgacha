import { memo } from "react";
import { ArrowLeftRight, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { resolveFinishEffect, resolveRarityBorder } from "@/config/effectRegistries";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, FinishVariantRecord, RarityRecord } from "@/types/domain";
import "./cardEffects.css";

export interface CardFaceProps {
  card: CardRecord;
  rarity: RarityRecord;
  finish: FinishVariantRecord;
  copyCount?: number;
  copyBadgeText?: string;
  deltaBadge?: { text: string; tone: "positive" | "negative" };
  isTraded?: boolean;
  isFavorite?: boolean;
  inPendingTrade?: boolean;
  isUndiscovered?: boolean;
  compact?: boolean;
  alwaysShowFavorite?: boolean;
  onClick?: () => void;
  onSourceClick?: () => void;
  onToggleFavorite?: () => void;
}

export const CardFace = memo(function CardFace({
  card,
  rarity,
  finish,
  copyCount,
  copyBadgeText,
  deltaBadge,
  isTraded = false,
  isFavorite = false,
  inPendingTrade = false,
  isUndiscovered = false,
  compact = false,
  alwaysShowFavorite = false,
  onClick,
  onSourceClick,
  onToggleFavorite,
}: CardFaceProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const reducedMotion = useUiStore((s) => s.reducedMotion);
  const { ref, isInView } = useInView<HTMLDivElement>();
  const { src } = useCardImage(card, "thumb");

  const paused = reducedMotion || !isInView || isUndiscovered;
  const border = resolveRarityBorder(rarity, card);
  const finishFx = resolveFinishEffect(finish, language);
  const rarityName = language === "de" ? rarity.name_de : rarity.name_en;
  const badgeText = copyBadgeText ?? (copyCount && copyCount > 1 ? `×${copyCount}` : null);
  const hasIntenseFinish = !isUndiscovered && finish.tier_order >= 1;
  const isBommelFinish = finish.slug === "bommel" || finish.tier_order >= 2;
  const bommelCornerIconSrc = finish.badge_icon_url || "/bommel-finish-icon.png";

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={`group relative aspect-[5/7] w-full rounded-[16px] ${
        compact ? "p-[5px]" : "p-[6px]"
      } transition duration-200 ${
        onClick ? "cursor-pointer hover:-translate-y-0.5" : ""
      } ${
        isUndiscovered
          ? "bg-[#262830] grayscale opacity-50 hover:opacity-75"
          : `${border.className} ${finishFx.cardClassName ?? ""} ${isFavorite ? "ring-2 ring-amber-400/90 ring-offset-2 ring-offset-surface-950" : ""}`
      } ${paused ? "animations-paused" : ""}`}
      style={isUndiscovered ? undefined : border.style}
    >
      <div
        className={`relative flex h-full flex-col overflow-hidden rounded-[10px] bg-[#17181f] ${
          compact ? "p-2.5" : "p-3"
        }`}
        style={{ contain: "layout style", isolation: "isolate", clipPath: "inset(0 round 10px)" }}
      >
        {!isUndiscovered && border.innerFxClassName && (
          <div
            className={`pointer-events-none absolute inset-0 z-[15] rounded-[10px] ${border.innerFxClassName}`}
            style={border.innerFxStyle}
          />
        )}

        {!isUndiscovered && border.isLightning && (
          <svg
            viewBox="0 0 200 280"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[16] h-full w-full"
          >
            <g fill="none" strokeLinecap="round">
              <rect
                x="1.5"
                y="1.5"
                width="197"
                height="277"
                rx="9"
                ry="9"
                pathLength={480}
                stroke={border.lightningPrimary ?? "#38bdf8"}
                strokeWidth="3.2"
                strokeOpacity="0.6"
                className="lightning-arc-path-a"
              />
              <rect
                x="1.5"
                y="1.5"
                width="197"
                height="277"
                rx="9"
                ry="9"
                pathLength={480}
                stroke={border.lightningSecondary ?? "#e0f2fe"}
                strokeWidth="1.2"
                strokeOpacity="0.95"
                className="lightning-arc-path-a"
              />
              <rect
                x="1.5"
                y="1.5"
                width="197"
                height="277"
                rx="9"
                ry="9"
                pathLength={480}
                stroke={border.lightningPrimary ?? "#38bdf8"}
                strokeWidth="2.6"
                strokeOpacity="0.45"
                className="lightning-arc-path-b"
              />
              <rect
                x="1.5"
                y="1.5"
                width="197"
                height="277"
                rx="9"
                ry="9"
                pathLength={480}
                stroke="#ffffff"
                strokeWidth="0.9"
                strokeOpacity="0.9"
                className="lightning-arc-path-b"
              />
            </g>
          </svg>
        )}

        {finishFx.overlayClassName && (
          <div
            className={`pointer-events-none absolute inset-0 z-10 rounded-[10px] ${finishFx.overlayClassName}`}
            style={
              isUndiscovered
                ? { ...finishFx.overlayStyle, opacity: 0.25 }
                : finishFx.overlayStyle
            }
          />
        )}

        {finishFx.overlayImage && (
          finishFx.overlayFit === "tile" ? (
            <div
              className="pointer-events-none absolute inset-0 z-[12] rounded-[10px]"
              style={{
                backgroundImage: `url(${finishFx.overlayImage})`,
                backgroundRepeat: "repeat",
                backgroundSize: "52px 52px",
                opacity: isUndiscovered ? 0.2 : finishFx.overlayOpacity,
                mixBlendMode: finishFx.overlayBlendMode,
              }}
            />
          ) : (
            <img
              src={finishFx.overlayImage}
              alt=""
              decoding="async"
              draggable={false}
              className={`pointer-events-none absolute inset-0 z-[12] h-full w-full rounded-[10px] ${
                finishFx.overlayFit === "contain" ? "object-contain p-2" : "object-cover"
              }`}
              style={{
                opacity: isUndiscovered ? 0.2 : finishFx.overlayOpacity,
                mixBlendMode: finishFx.overlayBlendMode,
              }}
            />
          )
        )}

        {!isUndiscovered && finishFx.topSheenClassName && (
          <div
            className={`pointer-events-none absolute inset-0 z-30 rounded-[10px] ${finishFx.topSheenClassName}`}
            style={finishFx.overlayStyle}
          />
        )}

        <div className="relative z-20 mb-1.5 flex items-center justify-between gap-2">
          <span
            className={`font-mono font-black leading-none tracking-tight ${
              compact ? "text-lg" : "text-xl"
            } ${
              isUndiscovered
                ? "text-slate-400"
                : hasIntenseFinish
                  ? "text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                  : "text-white"
            }`}
          >
            #{card.rank}
          </span>
          <span
            className="truncate rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow-sm"
            style={
              isUndiscovered
                ? { backgroundColor: "#252730", color: "#8c92a4" }
                : border.badgeStyle
            }
          >
            {rarityName}
          </span>
        </div>

        <div className="relative z-20 aspect-video w-full shrink-0 overflow-hidden rounded-md bg-black/60 ring-1 ring-white/20">
          {src ? (
            <img
              src={src}
              alt={card.name}
              loading="lazy"
              decoding="async"
              draggable={false}
              className={`h-full w-full object-cover ${isUndiscovered ? "brightness-75" : ""}`}
            />
          ) : (
            <div className="h-full w-full animate-pulse bg-surface-800" />
          )}
          {!isUndiscovered && badgeText && (
            <span className="absolute bottom-1.5 left-1.5 inline-flex h-5 max-w-[calc(100%-12px)] items-center justify-center truncate whitespace-nowrap rounded-full bg-orange-500 px-2 font-mono text-[10px] font-black text-surface-950 shadow">
              {badgeText}
            </span>
          )}
        </div>

        <div className="relative z-20 mt-2.5 flex-1">
          <h3
            className={`line-clamp-2 font-black leading-tight ${
              compact ? "text-[15px]" : "text-base"
            } ${
              isUndiscovered
                ? "text-slate-400"
                : hasIntenseFinish
                  ? "text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                  : "text-white"
            }`}
          >
            {card.name}
          </h3>
          <p
            className={`mt-1 truncate text-[11px] ${
              hasIntenseFinish
                ? "text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                : "text-slate-400"
            }`}
          >
            {t("card.source")}:{" "}
            {onSourceClick && !isUndiscovered ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSourceClick();
                }}
                className={`${hasIntenseFinish ? "text-white" : "text-slate-200"} hover:text-amber-300 hover:underline`}
              >
                {card.source_label ?? "—"}
              </button>
            ) : (
              <span className={isUndiscovered ? "text-slate-500" : hasIntenseFinish ? "text-white/95" : "text-slate-300"}>
                {card.source_label ?? "—"}
              </span>
            )}
          </p>
        </div>

        <div className="relative z-20 mt-auto flex min-h-[28px] items-center justify-between gap-2 pt-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {isBommelFinish && (
              <img
                src={bommelCornerIconSrc}
                alt="Bommel"
                decoding="async"
                draggable={false}
                className={`${compact ? "h-7 w-7" : "h-9 w-9"} shrink-0 rounded-md object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                  isUndiscovered ? "opacity-40 grayscale" : ""
                }`}
              />
            )}
            {finish.tier_order >= 1 && finishFx.badgeLabel && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${
                  isUndiscovered ? "bg-white/15 text-slate-300" : finishFx.badgeClassName
                }`}
              >
                {!isBommelFinish && finish.badge_icon_url && (
                  <img src={finish.badge_icon_url} alt="" decoding="async" className="h-3 w-3 object-contain" />
                )}
                {finishFx.badgeLabel}
              </span>
            )}
          </div>

          {!isUndiscovered && (
            <div className="flex shrink-0 items-center gap-2">
              {deltaBadge && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${
                    deltaBadge.tone === "positive"
                      ? "bg-emerald-950/90 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "bg-rose-950/90 text-rose-300 ring-1 ring-rose-500/40"
                  }`}
                >
                  {deltaBadge.text}
                </span>
              )}

              {isTraded && (
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-500/35 bg-amber-500/15 text-amber-300"
                  title="Traded"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </span>
              )}

              {onToggleFavorite ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite();
                  }}
                  title={isFavorite ? t("collection.unpinFavorite") : t("collection.pinFavorite")}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                    isFavorite
                      ? "border-amber-400/80 bg-black/80 text-amber-400 opacity-100 shadow-sm"
                      : alwaysShowFavorite
                        ? "border-white/25 bg-black/65 text-slate-300 opacity-85 hover:border-amber-400/70 hover:text-amber-300 hover:opacity-100"
                        : "border-white/15 bg-black/55 text-slate-400 opacity-0 hover:border-amber-400/50 hover:text-amber-300 group-hover:opacity-100"
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${isFavorite ? "fill-amber-400" : ""}`} />
                </button>
              ) : (
                isFavorite && (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-400/80 bg-black/80 shadow-sm">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  </span>
                )
              )}
            </div>
          )}
        </div>

        {!isUndiscovered && inPendingTrade && (
          <div className="relative z-20 mt-2 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-center text-[10px] font-semibold text-amber-200">
            {t("card.inPendingTrade")}
          </div>
        )}
      </div>
    </div>
  );
});