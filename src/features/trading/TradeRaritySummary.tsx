import { Coins } from "lucide-react";
import type { CatalogSnapshot, RarityRecord } from "@/types/domain";

function getRarityDisplayColor(rarity: RarityRecord): string {
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  if (rarity.is_secret || rarity.border_effect_type === "solar_eclipse") return "#d8b4fe";
  if (rarity.border_effect_type === "rainbow_animated") return "#fef08a";
  if (rarity.border_effect_type === "lightning") return String(cfg.defaultColor ?? "#38bdf8");
  if (rarity.border_effect_type === "gradient_vertical") return "#fb7185";
  if (rarity.border_effect_type === "metallic_shine") return "#facc15";
  return String(cfg.badgeText ?? cfg.color ?? "#cbd5e1");
}

export function TradeRaritySummary({
  items,
  coins = 0,
  catalog,
  language,
  compact = false,
}: {
  items: Array<{ card_id: string; finish_id: string }>;
  coins?: number;
  catalog: CatalogSnapshot;
  language: "en" | "de";
  compact?: boolean;
}) {
  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const buckets = new Map<
    string,
    { rarity: RarityRecord; finishName: string | null; finishEffect: string | null; count: number }
  >();

  for (const item of items) {
    const card = cardMap.get(item.card_id);
    if (!card) continue;
    const rarity = rarityMap.get(card.rarity_id);
    if (!rarity) continue;
    const finish = finishMap.get(item.finish_id);
    const isSpecialFinish = Boolean(finish && finish.tier_order >= 1);
    const finishKey = isSpecialFinish && finish ? finish.id : "normal";
    const bucketKey = `${rarity.id}:${finishKey}`;
    const existing = buckets.get(bucketKey);
    if (existing) {
      existing.count += 1;
    } else {
      buckets.set(bucketKey, {
        rarity,
        finishName: isSpecialFinish && finish ? (language === "de" ? finish.name_de : finish.name_en) : null,
        finishEffect: isSpecialFinish && finish ? finish.effect_type : null,
        count: 1,
      });
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => {
    if (a.rarity.sort_order !== b.rarity.sort_order) {
      return a.rarity.sort_order - b.rarity.sort_order;
    }
    if ((a.finishName ?? "") !== (b.finishName ?? "")) {
      return a.finishName ? -1 : 1;
    }
    return 0;
  });

  if (sorted.length === 0 && coins <= 0) return null;

  return (
    <div className={`flex flex-wrap items-center ${compact ? "gap-1" : "gap-1.5"}`}>
      {sorted.map((entry) => {
        const color = getRarityDisplayColor(entry.rarity);
        const rarityLabel = language === "de" ? entry.rarity.name_de : entry.rarity.name_en;
        const finishClass =
          entry.finishEffect === "glitch"
            ? "border border-cyan-400/50 bg-rose-500/20 text-rose-200"
            : entry.finishEffect === "holo_rainbow"
              ? "border border-fuchsia-400/50 bg-gradient-to-r from-cyan-500/20 via-fuchsia-500/20 to-amber-500/20 text-fuchsia-100"
              : "border border-indigo-400/40 bg-indigo-500/15 text-indigo-200";
        return (
          <span
            key={`${entry.rarity.id}:${entry.finishName ?? "normal"}`}
            className={`inline-flex items-center gap-1 rounded-md border border-white/10 bg-surface-950/90 ${
              compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
            } font-bold`}
          >
            <span className="font-mono text-white">{entry.count}×</span>
            <span style={{ color }}>{rarityLabel}</span>
            {entry.finishName && (
              <span
                className={`rounded px-1 py-0.2 text-[9px] font-black uppercase tracking-wider ${finishClass}`}
              >
                {entry.finishName}
              </span>
            )}
          </span>
        );
      })}
      {coins > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 font-mono font-black text-amber-200 ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
          }`}
        >
          <Coins className="h-3 w-3 text-amber-300" />
          +{coins.toLocaleString()}
        </span>
      )}
    </div>
  );
}
