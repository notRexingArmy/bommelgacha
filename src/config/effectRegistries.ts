import type { CSSProperties } from "react";
import type { AppLanguage, CardRecord, FinishVariantRecord, RarityRecord } from "@/types/domain";

type StyleMap = Record<string, string | number | undefined>;

export type CardBorderEffectOption =
  | "default"
  | "lightning"
  | "rainbow_animated"
  | "solar_eclipse"
  | "gradient_vertical"
  | "metallic_shine"
  | "neon_pulse"
  | "fire_aura"
  | "solid";

export interface CardCustomStyle {
  effectType?: CardBorderEffectOption;
  primaryColor?: string;
  secondaryColor?: string;
  badgeBg?: string;
  badgeText?: string;
}

export const CARD_BORDER_EFFECT_OPTIONS: Array<{
  value: CardBorderEffectOption;
  labelEn: string;
  labelDe: string;
  usesPrimary: boolean;
  usesSecondary: boolean;
}> = [
  { value: "default", labelEn: "Rarity Default", labelDe: "Seltenheits-Standard", usesPrimary: true, usesSecondary: true },
  { value: "lightning", labelEn: "Lightning (Intense)", labelDe: "Blitz (Intensiv)", usesPrimary: true, usesSecondary: true },
  { value: "neon_pulse", labelEn: "Neon Pulse", labelDe: "Neon-Puls", usesPrimary: true, usesSecondary: true },
  { value: "fire_aura", labelEn: "Fire Aura", labelDe: "Feuer-Aura", usesPrimary: true, usesSecondary: true },
  { value: "gradient_vertical", labelEn: "Vertical Gradient", labelDe: "Vertikaler Verlauf", usesPrimary: true, usesSecondary: true },
  { value: "metallic_shine", labelEn: "Metallic Shine", labelDe: "Metallischer Glanz", usesPrimary: true, usesSecondary: true },
  { value: "rainbow_animated", labelEn: "Rainbow Animated", labelDe: "Regenbogen animiert", usesPrimary: false, usesSecondary: false },
  { value: "solar_eclipse", labelEn: "Solar Eclipse", labelDe: "Sonnenfinsternis", usesPrimary: false, usesSecondary: false },
  { value: "solid", labelEn: "Solid Color", labelDe: "Einfarbig", usesPrimary: true, usesSecondary: false },
];

function asStyleMap(value: unknown): StyleMap {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as StyleMap;
  }
  return {};
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export function extractCardCustomStyle(card?: CardRecord): CardCustomStyle | null {
  if (!card?.metadata || typeof card.metadata !== "object" || Array.isArray(card.metadata)) {
    return null;
  }
  const raw = (card.metadata as Record<string, unknown>).custom_style;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const rawEffect = asNonEmptyString(obj.effectType);
  const effectType: CardBorderEffectOption | undefined =
    rawEffect === "default" ||
    rawEffect === "lightning" ||
    rawEffect === "rainbow_animated" ||
    rawEffect === "solar_eclipse" ||
    rawEffect === "gradient_vertical" ||
    rawEffect === "metallic_shine" ||
    rawEffect === "neon_pulse" ||
    rawEffect === "fire_aura" ||
    rawEffect === "solid"
      ? rawEffect
      : undefined;
  const primaryColor = asNonEmptyString(obj.primaryColor);
  const secondaryColor = asNonEmptyString(obj.secondaryColor);
  const badgeBg = asNonEmptyString(obj.badgeBg);
  const badgeText = asNonEmptyString(obj.badgeText);

  if (!effectType && !primaryColor && !secondaryColor && !badgeBg && !badgeText) {
    return null;
  }
  return { effectType, primaryColor, secondaryColor, badgeBg, badgeText };
}

export interface RarityBorderPresentation {
  className: string;
  style: CSSProperties;
  badgeStyle: CSSProperties;
  isLightning?: boolean;
  isDivine?: boolean;
  isSecret?: boolean;
  lightningPrimary?: string;
  lightningSecondary?: string;
  innerFxClassName?: string;
  innerFxStyle?: CSSProperties;
}

export function resolveRarityBorder(rarity: RarityRecord, card?: CardRecord): RarityBorderPresentation {
  const cfg = asStyleMap(rarity.style_config);
  const custom = rarity.allow_per_card_border_color ? extractCardCustomStyle(card) : null;
  const cardPrimary = rarity.allow_per_card_border_color
    ? custom?.primaryColor ?? card?.custom_border_color ?? undefined
    : undefined;
  const cardSecondary = rarity.allow_per_card_border_color ? custom?.secondaryColor : undefined;

  const badgeStyle: CSSProperties = {
    backgroundColor: custom?.badgeBg ?? String(cfg.badgeBg ?? "#1e2530"),
    color: custom?.badgeText ?? String(cfg.badgeText ?? "#e2e8f0"),
  };

  const effectiveType =
    custom?.effectType && custom.effectType !== "default"
      ? custom.effectType
      : rarity.is_secret && rarity.border_effect_type === "rainbow_animated"
        ? "solar_eclipse"
        : rarity.border_effect_type;

  if (effectiveType === "solar_eclipse") {
    return {
      className: "bg-border-eclipse",
      style: {},
      badgeStyle: {
        background: custom?.badgeBg ?? "linear-gradient(135deg, #07050c 0%, #190d30 55%, #06040a 100%)",
        color: custom?.badgeText ?? "#e9d5ff",
        border: custom?.badgeText ? `1px solid ${custom.badgeText}88` : "1px solid rgba(192, 132, 252, 0.55)",
        boxShadow: custom?.badgeBg ? `0 0 10px ${custom.badgeBg}80` : "0 0 10px rgba(139, 92, 246, 0.45)",
      },
      isSecret: true,
      innerFxClassName: "border-eclipse-inner-fx",
    };
  }

  if (effectiveType === "rainbow_animated") {
    return {
      className: "bg-border-rainbow",
      style: {},
      badgeStyle: {
        background: custom?.badgeBg ?? "linear-gradient(135deg, #2d1d08 0%, #45290d 50%, #2b1438 100%)",
        color: custom?.badgeText ?? "#fef08a",
        border: custom?.badgeText ? `1px solid ${custom.badgeText}99` : "1px solid rgba(253, 224, 71, 0.7)",
        boxShadow: custom?.badgeBg ? `0 0 12px ${custom.badgeBg}80` : "0 0 12px rgba(251, 191, 36, 0.45)",
      },
      isDivine: true,
      innerFxClassName: "border-divine-inner-fx",
    };
  }

  if (effectiveType === "lightning") {
    const color = cardPrimary ?? String(cfg.defaultColor ?? "#38bdf8");
    const secondary = cardSecondary ?? "#e0f2fe";
    const vars = {
      "--lightning-color": color,
      "--lightning-secondary": secondary,
    } as CSSProperties;
    return {
      className: "bg-border-lightning",
      style: vars,
      badgeStyle,
      isLightning: true,
      lightningPrimary: color,
      lightningSecondary: secondary,
    };
  }

  if (effectiveType === "neon_pulse") {
    const primary = cardPrimary ?? String(cfg.defaultColor ?? "#38bdf8");
    const secondary = cardSecondary ?? "#e879f9";
    const vars = {
      "--neon-primary": primary,
      "--neon-secondary": secondary,
    } as CSSProperties;
    return {
      className: "bg-border-neon",
      style: vars,
      badgeStyle,
      innerFxClassName: "border-neon-inner-fx",
      innerFxStyle: vars,
    };
  }

  if (effectiveType === "fire_aura") {
    const primary = cardPrimary ?? String(cfg.defaultColor ?? "#f97316");
    const secondary = cardSecondary ?? "#fde047";
    const vars = {
      "--fire-primary": primary,
      "--fire-secondary": secondary,
    } as CSSProperties;
    return {
      className: "bg-border-fire",
      style: vars,
      badgeStyle,
      innerFxClassName: "border-fire-inner-fx",
      innerFxStyle: vars,
    };
  }

  if (effectiveType === "gradient_vertical") {
    const top = cardPrimary ?? String(cfg.topColor ?? "#9333ea");
    const bottom = cardSecondary ?? String(cfg.bottomColor ?? "#f97316");
    return {
      className: "bg-border-mythical",
      style: {
        "--mythical-top": top,
        "--mythical-bottom": bottom,
      } as CSSProperties,
      badgeStyle,
    };
  }

  if (effectiveType === "metallic_shine") {
    const base = cardPrimary ?? String(cfg.baseColor ?? "#eab308");
    const shine = cardSecondary ?? String(cfg.shineColor ?? "#fef08a");
    return {
      className: "bg-border-metallic",
      style: {
        "--metal-base": base,
        "--metal-shine": shine,
      } as CSSProperties,
      badgeStyle,
    };
  }

  const solidColor = cardPrimary ?? String(cfg.color ?? "#64748b");

  return {
    className: "",
    style: { backgroundColor: solidColor },
    badgeStyle,
  };
}

export interface FinishPresentation {
  overlayClassName: string;
  overlayStyle: CSSProperties;
  topSheenClassName?: string;
  cardClassName?: string;
  overlayImage?: string;
  overlayFit?: "cover" | "contain" | "tile";
  overlayOpacity?: number;
  overlayBlendMode?: CSSProperties["mixBlendMode"];
  badgeLabel: string | null;
  badgeClassName: string;
}

export function resolveFinishEffect(finish: FinishVariantRecord, language: AppLanguage): FinishPresentation {
  const cfg = asStyleMap(finish.style_config);
  const label = language === "de" ? finish.badge_label_de : finish.badge_label_en;
  const rawOverlayImage = typeof cfg.overlayImage === "string" && cfg.overlayImage.trim() ? cfg.overlayImage.trim() : undefined;
  const rawFit = String(cfg.overlayFit ?? "cover");
  const overlayFit: "cover" | "contain" | "tile" =
    rawFit === "contain" || rawFit === "tile" ? rawFit : "cover";
  const rawOpacity = Number(cfg.overlayOpacity);
  const overlayOpacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0.05, rawOpacity)) : 0.65;
  const rawBlend = String(cfg.overlayBlendMode ?? "normal");
  const overlayBlendMode: CSSProperties["mixBlendMode"] =
    rawBlend === "screen" || rawBlend === "overlay" || rawBlend === "soft-light" || rawBlend === "multiply"
      ? rawBlend
      : "normal";
  const keepBaseEffect = String(cfg.keepBaseEffect ?? "true") !== "false";

  const imageFields = rawOverlayImage
    ? {
        overlayImage: rawOverlayImage,
        overlayFit,
        overlayOpacity,
        overlayBlendMode,
      }
    : {};

  if (finish.effect_type === "holo_rainbow") {
    return {
      overlayClassName: keepBaseEffect ? "finish-holo-overlay" : "",
      overlayStyle: { opacity: Math.min(1, Math.max(0.88, Number(cfg.sheenOpacity ?? 0.92))) },
      topSheenClassName: keepBaseEffect ? "finish-holo-top-sheen" : undefined,
      cardClassName: "finish-holo-card",
      ...imageFields,
      badgeLabel: label,
      badgeClassName:
        "bg-gradient-to-r from-cyan-100 via-fuchsia-100 to-amber-100 text-surface-950 border border-white/80 shadow-[0_0_12px_rgba(255,255,255,0.45)]",
    };
  }

  if (finish.effect_type === "glitch") {
    return {
      overlayClassName: keepBaseEffect ? "finish-glitch-overlay" : "",
      overlayStyle: {
        "--glitch-primary": String(cfg.primary ?? "#ff0055"),
        "--glitch-secondary": String(cfg.secondary ?? "#00f0ff"),
      } as CSSProperties,
      topSheenClassName: keepBaseEffect ? "finish-glitch-top-sheen" : undefined,
      cardClassName: "finish-glitch-card",
      ...imageFields,
      badgeLabel: label,
      badgeClassName:
        "bg-gradient-to-r from-rose-500/45 via-fuchsia-600/40 to-cyan-500/45 text-white border border-cyan-300/80 shadow-[0_0_14px_rgba(255,0,85,0.75),0_0_10px_rgba(0,240,255,0.55)]",
    };
  }

  if (finish.effect_type === "custom_gradient") {
    return {
      overlayClassName: keepBaseEffect ? "finish-custom-overlay" : "",
      overlayStyle: {
        backgroundImage: String(cfg.gradient ?? "linear-gradient(135deg, rgba(99,102,241,0.55), rgba(236,72,153,0.55))"),
      },
      ...imageFields,
      badgeLabel: label,
      badgeClassName: "bg-indigo-500/30 text-indigo-100 border border-indigo-400/50",
    };
  }

  return {
    overlayClassName: "",
    overlayStyle: {},
    ...imageFields,
    badgeLabel: label,
    badgeClassName: "bg-slate-800 text-slate-300",
  };
}
