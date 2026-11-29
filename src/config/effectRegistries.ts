import type { CSSProperties } from "react";
import type { AppLanguage, CardRecord, FinishVariantRecord, RarityRecord } from "@/types/domain";

type StyleMap = Record<string, string | number | undefined>;

function asStyleMap(value: unknown): StyleMap {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as StyleMap;
  }
  return {};
}

export interface RarityBorderPresentation {
  className: string;
  style: CSSProperties;
  badgeStyle: CSSProperties;
}

export function resolveRarityBorder(rarity: RarityRecord, card?: CardRecord): RarityBorderPresentation {
  const cfg = asStyleMap(rarity.style_config);
  const badgeStyle: CSSProperties = {
    backgroundColor: String(cfg.badgeBg ?? "#1e2530"),
    color: String(cfg.badgeText ?? "#e2e8f0"),
  };

  if (rarity.border_effect_type === "rainbow_animated") {
    return { className: "bg-border-rainbow", style: {}, badgeStyle };
  }

  if (rarity.border_effect_type === "lightning") {
    const color =
      rarity.allow_per_card_border_color && card?.custom_border_color
        ? card.custom_border_color
        : String(cfg.defaultColor ?? "#38bdf8");
    return {
      className: "bg-border-lightning",
      style: { "--lightning-color": color } as CSSProperties,
      badgeStyle,
    };
  }

  if (rarity.border_effect_type === "gradient_vertical") {
    const top = String(cfg.topColor ?? "#9333ea");
    const bottom = String(cfg.bottomColor ?? "#f97316");
    return {
      className: "",
      style: { backgroundImage: `linear-gradient(180deg, ${top}, ${bottom})` },
      badgeStyle,
    };
  }

  if (rarity.border_effect_type === "metallic_shine") {
    const base = String(cfg.baseColor ?? "#eab308");
    const shine = String(cfg.shineColor ?? "#fef08a");
    return {
      className: "bg-border-metallic",
      style: {
        "--metal-base": base,
        "--metal-shine": shine,
      } as CSSProperties,
      badgeStyle,
    };
  }

  const solidColor =
    rarity.allow_per_card_border_color && card?.custom_border_color
      ? card.custom_border_color
      : String(cfg.color ?? "#64748b");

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