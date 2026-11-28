import type { CSSProperties } from "react";
import type { ProfileRecord } from "@/types/domain";

export interface NameVisualConfig {
  name_color: string | null;
  name_gradient_to?: string | null;
  name_glow?: boolean;
}

export function getUsernameStyle(cfg: NameVisualConfig): CSSProperties {
  const base = cfg.name_color || "#f8fafc";
  const gradTo = cfg.name_gradient_to;

  if (gradTo) {
    return {
      backgroundImage: `linear-gradient(90deg, ${base}, ${gradTo})`,
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
      filter: cfg.name_glow ? `drop-shadow(0 0 8px ${base}99)` : undefined,
    };
  }

  return {
    color: base,
    textShadow: cfg.name_glow ? `0 0 10px ${base}bb, 0 0 22px ${base}66` : undefined,
  };
}

export function getThemeCardStyle(themeColor: string | null | undefined): CSSProperties {
  if (!themeColor) return {};
  return {
    borderColor: `${themeColor}99`,
    boxShadow: `0 10px 35px -10px ${themeColor}40`,
  };
}

export function getBannerGradientStyle(
  fromColor: string | null | undefined,
  toColor: string | null | undefined,
  themeColor: string | null | undefined,
): CSSProperties {
  const from = fromColor || themeColor || "#312e81";
  const to = toColor || "#18181f";
  return {
    backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
  };
}

export function resolveBannerMode(profile: ProfileRecord): "default" | "gradient" | "card" {
  if (profile.banner_mode === "gradient" || profile.banner_mode === "card" || profile.banner_mode === "default") {
    return profile.banner_mode;
  }
  return profile.banner_card_id ? "card" : "default";
}