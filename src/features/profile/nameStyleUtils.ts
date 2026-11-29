import type { CSSProperties } from "react";
import type { ProfileRecord } from "@/types/domain";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(value: string | null | undefined, fallback: string): string {
  return value && HEX_COLOR_RE.test(value) ? value : fallback;
}

export interface NameVisualConfig {
  name_color: string | null;
  name_gradient_to?: string | null;
  name_glow?: boolean;
}

export function getUsernameStyle(cfg: NameVisualConfig): CSSProperties {
  const base = sanitizeHexColor(cfg.name_color, "#f8fafc");
  const gradTo = cfg.name_gradient_to && HEX_COLOR_RE.test(cfg.name_gradient_to) ? cfg.name_gradient_to : null;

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
  const clean = themeColor && HEX_COLOR_RE.test(themeColor) ? themeColor : null;
  if (!clean) return {};
  return {
    borderColor: `${clean}99`,
    boxShadow: `0 10px 35px -10px ${clean}40`,
  };
}

export function getBannerGradientStyle(
  fromColor: string | null | undefined,
  toColor: string | null | undefined,
  themeColor: string | null | undefined,
): CSSProperties {
  const fallbackFrom = sanitizeHexColor(themeColor, "#312e81");
  const from = sanitizeHexColor(fromColor, fallbackFrom);
  const to = sanitizeHexColor(toColor, "#18181f");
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
