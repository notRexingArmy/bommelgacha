import { Sparkles } from "lucide-react";
import type { RarityRecord } from "@/types/domain";

function getRarityFilterColors(rarity: RarityRecord): {
  textColor: string;
  accentHex: string;
  effectClass: string;
} {
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  const slug = rarity.slug.toLowerCase();

  if (rarity.is_secret || rarity.border_effect_type === "solar_eclipse" || slug === "secret") {
    return { textColor: "#e9d5ff", accentHex: "#a855f7", effectClass: "rarity-filter-secret" };
  }
  if (rarity.border_effect_type === "rainbow_animated" || slug === "divine") {
    return { textColor: "#fef08a", accentHex: "#facc15", effectClass: "rarity-filter-divine" };
  }
  if (rarity.border_effect_type === "lightning" || slug === "special_edition") {
    const c = String(cfg.defaultColor ?? cfg.color ?? "#38bdf8");
    return { textColor: "#7dd3fc", accentHex: c, effectClass: "rarity-filter-special" };
  }
  if (rarity.border_effect_type === "gradient_vertical" || slug === "mythical") {
    return { textColor: "#fda4af", accentHex: "#f43f5e", effectClass: "rarity-filter-mythical" };
  }
  if (rarity.border_effect_type === "metallic_shine" || slug === "legendary") {
    return { textColor: "#fde047", accentHex: "#f59e0b", effectClass: "rarity-filter-legendary" };
  }
  if (slug === "thumbnails") {
    return { textColor: "#f9a8d4", accentHex: "#ec4899", effectClass: "" };
  }
  if (slug === "epic") {
    return { textColor: "#d8b4fe", accentHex: "#a855f7", effectClass: "" };
  }
  if (slug === "rare") {
    return { textColor: "#93c5fd", accentHex: "#3b82f6", effectClass: "" };
  }
  if (slug === "uncommon") {
    return { textColor: "#86efac", accentHex: "#22c55e", effectClass: "" };
  }
  const fallback = String(cfg.badgeText ?? cfg.color ?? "#cbd5e1");
  return { textColor: fallback, accentHex: "#94a3b8", effectClass: "" };
}

export function RarityFilterPill({
  rarity,
  checked,
  language,
  highlight = false,
  onToggle,
}: {
  rarity: RarityRecord;
  checked: boolean;
  language: "en" | "de";
  highlight?: boolean;
  onToggle: () => void;
}) {
  const { textColor, accentHex, effectClass } = getRarityFilterColors(rarity);
  const label = rarity.is_secret ? "???" : language === "de" ? rarity.name_de : rarity.name_en;

  return (
    <label
      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${effectClass} ${
        highlight ? "animate-pulse ring-2 ring-purple-400" : ""
      }`}
      style={{
        borderColor: checked ? accentHex : `${accentHex}55`,
        backgroundColor: checked ? `${accentHex}29` : `${accentHex}12`,
        boxShadow: checked ? `0 0 12px ${accentHex}40` : undefined,
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="h-3.5 w-3.5"
        style={{ accentColor: accentHex }}
      />
      {rarity.is_secret && <Sparkles className="h-3 w-3 text-purple-300" />}
      <span
        className={`font-bold ${rarity.is_secret ? "font-mono tracking-[0.18em]" : ""}`}
        style={{ color: checked ? "#ffffff" : textColor }}
      >
        {label}
      </span>
    </label>
  );
}
