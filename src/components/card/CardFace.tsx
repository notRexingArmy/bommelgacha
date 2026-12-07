import { memo } from "react";
import { ArrowLeftRight, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { resolveFinishEffect, resolveRarityBorder } from "@/config/effectRegistries";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, FinishVariantRecord, RarityRecord } from "@/types/domain";
import { getMintBadgeClass } from "./mintUtils";
import "./cardEffects.css";

export interface CardFaceProps {
  card: CardRecord;
  rarity: RarityRecord;
  finish: FinishVariantRecord;
  mintNumber?: number | null;
  copyCount?: number;
  copyBadgeText?: string;
  deltaBadge?: { text: string; tone: "positive" | "negative" };
  isTraded?: boolean;
  isFavorite?: boolean;
  inPendingTrade?: boolean;
  isUndiscovered?: boolean;
  compact?: boolean;
  mini?: boolean;
  alwaysShowFavorite?: boolean;
  onClick?: () => void;
  onSourceClick?: () => void;
  onToggleFavorite?: () => void;
}

export const CardFace = memo(function CardFace({
  card,
  rarity,
  finish,
  mintNumber,
  copyCount,
  copyBadgeText,
  deltaBadge,
  isTraded = false,
  isFavorite = false,
  inPendingTrade = false,
  isUndiscovered = false,
  compact = false,
  mini = false,
  alwaysShowFavorite = false,
  onClick,
  onSourceClick,
  onToggleFavorite,
}: CardFaceProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const reducedMotion = useUiStore((s) => s.reducedMotion);
  const { ref, isInView, hasEnteredView } = useInView<HTMLDivElement>();
  const { src } = useCardImage(card, "thumb", hasEnteredView);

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
      className={`group relative aspect-[5/7] w-full ${mini ? "rounded-[11px] p-[3px]" : compact ? "rounded-[16px] p-[5px]" : "rounded-[16px] p-[6px]"} transition duration-200 ${
        onClick ? "cursor-pointer hover:-translate-y-0.5" : ""
      } ${
        isUndiscovered
          ? "bg-[#262830] grayscale opacity-50 hover:opacity-75"
          : `${border.className} ${finishFx.cardClassName ?? ""} ${isFavorite ? "ring-2 ring-amber-400/90 ring-offset-2 ring-offset-surface-950" : ""}`
      } ${paused ? "animations-paused" : ""}`}
      style={isUndiscovered ? undefined : border.style}
    >
      <div
        className={`relative flex h-full flex-col overflow-hidden ${mini ? "rounded-[8px]" : "rounded-[10px]"} ${
          !isUndiscovered && border.isDivine
            ? "card-inner-divine"
            : !isUndiscovered && border.isSecret
              ? "card-inner-eclipse"
              : "bg-[#17181f]"
        } ${
          mini ? "p-1.5" : compact ? "p-2.5" : "p-3"
        }`}
        style={{ contain: "layout style", isolation: "isolate", clipPath: mini ? "inset(0 round 8px)" : "inset(0 round 10px)" }}
      >
        {!isUndiscovered && border.innerFxClassName && (
          <div
            className={`pointer-events-none absolute inset-0 z-[15] rounded-[10px] ${border.innerFxClassName}`}
            style={border.innerFxStyle}
          />
        )}

        {!isUndiscovered && border.isDivine && (
          <svg
            viewBox="0 0 200 280"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[16] h-full w-full"
          >
            <g fill="none" stroke="#fde047" strokeOpacity="0.5" strokeWidth="1">
              <path d="M 4 14 L 4 4 L 14 4" />
              <path d="M 196 14 L 196 4 L 186 4" />
              <path d="M 4 266 L 4 276 L 14 276" />
              <path d="M 196 266 L 196 276 L 186 276" />
              <rect x="2.5" y="2.5" width="195" height="275" rx="8" ry="8" strokeOpacity="0.22" strokeWidth="0.8" />
            </g>
            <g fill="#fef08a">
              <path d="M 182 260 L 183.3 256.5 L 184.6 260 L 188.1 261.3 L 184.6 262.6 L 183.3 266.1 L 182 262.6 L 178.5 261.3 Z" className="divine-star-a" />
              <path d="M 164 252 L 164.9 249.5 L 165.8 252 L 168.3 252.9 L 165.8 253.8 L 164.9 256.3 L 164 253.8 L 161.5 252.9 Z" fill="#f5d0fe" className="divine-star-b" />
              <path d="M 18 258 L 19 255 L 20 258 L 23 259 L 20 260 L 19 263 L 18 260 L 15 259 Z" fill="#bae6fd" className="divine-star-b" />
            </g>
          </svg>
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
            className={`pointer-events-none absolute inset-0 z-[25] rounded-[10px] ${finishFx.topSheenClassName}`}
            style={finishFx.overlayStyle}
          />
        )}

        <div className={`relative z-20 flex items-center justify-between ${mini ? "mb-1 gap-1" : "mb-1.5 gap-2"}`}>
          <span
            className={`font-mono font-black leading-none tracking-tight ${
              mini ? "text-[11px]" : compact ? "text-lg" : "text-xl"
            } ${
              isUndiscovered
                ? "text-slate-400"
                : card.rank === 69
                  ? "rank-69-number"
                  : border.isDivine
                    ? "text-amber-200 drop-shadow-[0_1px_6px_rgba(251,191,36,0.55)]"
                    : hasIntenseFinish
                      ? "text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                      : "text-white"
            }`}
          >
            #{card.rank}
          </span>
          <span
            className={`truncate rounded font-extrabold uppercase tracking-wider shadow-sm ${
              mini ? "px-1 py-0.5 text-[7px] leading-none" : "px-2 py-0.5 text-[10px]"
            }`}
            style={
              isUndiscovered
                ? { backgroundColor: "#252730", color: "#8c92a4" }
                : border.badgeStyle
            }
          >
            {!isUndiscovered && border.isDivine ? (mini ? rarityName : `✦ ${rarityName} ✦`) : rarityName}
          </span>
        </div>

        <div
          className={`relative z-20 aspect-video w-full shrink-0 overflow-hidden rounded-md bg-black/60 ${
            !isUndiscovered && border.isDivine
              ? "ring-1 ring-amber-300/60 shadow-[0_0_16px_rgba(251,191,36,0.22)]"
              : "ring-1 ring-white/20"
          }`}
        >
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
            <span
              className={`absolute inline-flex max-w-[calc(100%-8px)] items-center justify-center truncate whitespace-nowrap rounded-full bg-orange-500 font-mono font-black text-surface-950 shadow ${
                mini ? "bottom-1 left-1 h-4 px-1.5 text-[8px]" : "bottom-1.5 left-1.5 h-5 px-2 text-[10px]"
              }`}
            >
              {badgeText}
            </span>
          )}
        </div>

        <div className={`relative z-20 flex-1 ${mini ? "mt-1" : "mt-2.5"}`}>
          <div className={`flex items-start justify-between ${mini ? "gap-1" : "gap-1.5"}`}>
            <h3
              className={`min-w-0 line-clamp-2 font-black leading-tight ${
                mini ? "text-[10px]" : compact ? "text-[15px]" : "text-base"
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
            {!isUndiscovered && mintNumber !== null && mintNumber !== undefined && mintNumber > 0 && (
              <span
                title={`Mint #${mintNumber}`}
                className={`mt-0.5 shrink-0 rounded border font-mono font-black leading-none ${
                  mini ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[10px]"
                } ${getMintBadgeClass(mintNumber)}`}
              >
                #{mintNumber}
              </span>
            )}
          </div>
          {!mini && (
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
          )}
        </div>

        <div className={`relative z-[35] mt-auto flex items-center justify-between ${mini ? "min-h-[18px] gap-1 pt-1" : "min-h-[28px] gap-2 pt-2"}`}>
          <div className={`flex min-w-0 items-center ${mini ? "gap-1" : "gap-1.5"}`}>
            {isBommelFinish && (
              <img
                src={bommelCornerIconSrc}
                alt="Bommel"
                decoding="async"
                draggable={false}
                className={`${mini ? "h-4 w-4" : compact ? "h-7 w-7" : "h-9 w-9"} shrink-0 rounded-md object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                  isUndiscovered ? "opacity-40 grayscale" : ""
                }`}
              />
            )}
            {finish.tier_order >= 1 && finishFx.badgeLabel && (
              <span
                className={`inline-flex items-center gap-1 rounded-full font-extrabold tracking-wider ${
                  mini ? "px-1.5 py-0.5 text-[7px] leading-none" : "px-2 py-0.5 text-[10px]"
                } ${
                  isUndiscovered ? "bg-white/15 text-slate-300" : finishFx.badgeClassName
                }`}
              >
                {!isBommelFinish && finish.badge_icon_url && (
                  <img src={finish.badge_icon_url} alt="" decoding="async" className={mini ? "h-2.5 w-2.5 object-contain" : "h-3 w-3 object-contain"} />
                )}
                {finishFx.badgeLabel}
              </span>
            )}
          </div>

          {!isUndiscovered && (
            <div className={`flex shrink-0 items-center ${mini ? "gap-1" : "gap-2"}`}>
              {deltaBadge && (
                <span
                  className={`rounded font-mono font-extrabold ${
                    mini ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[11px]"
                  } ${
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
                  className={`inline-flex items-center justify-center rounded-md border border-amber-500/35 bg-amber-500/15 text-amber-300 ${
                    mini ? "h-4 w-4" : "h-6 w-6"
                  }`}
                  title="Traded"
                >
                  <ArrowLeftRight className={mini ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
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
                  className={`flex items-center justify-center rounded-full border transition-colors ${
                    mini ? "h-5 w-5" : "h-7 w-7"
                  } ${
                    isFavorite
                      ? "border-amber-400/80 bg-black/80 text-amber-400 opacity-100 shadow-sm"
                      : alwaysShowFavorite
                        ? "border-white/25 bg-black/65 text-slate-300 opacity-85 hover:border-amber-400/70 hover:text-amber-300 hover:opacity-100"
                        : "border-white/15 bg-black/55 text-slate-400 opacity-0 hover:border-amber-400/50 hover:text-amber-300 group-hover:opacity-100"
                  }`}
                >
                  <Star className={`${mini ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} ${isFavorite ? "fill-amber-400" : ""}`} />
                </button>
              ) : (
                isFavorite && (
                  <span
                    className={`flex items-center justify-center rounded-full border border-amber-400/80 bg-black/80 shadow-sm ${
                      mini ? "h-5 w-5" : "h-7 w-7"
                    }`}
                  >
                    <Star className={`${mini ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} fill-amber-400 text-amber-400`} />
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