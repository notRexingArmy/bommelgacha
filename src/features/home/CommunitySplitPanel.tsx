import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, RarePullEntry, RarityRecord, RecentTradeEntry } from "@/types/domain";

interface CommunitySplitPanelProps {
  catalog: CatalogSnapshot;
  rarePulls: RarePullEntry[];
  recentTrades: RecentTradeEntry[];
}

function tradeBadgeStyle(status: RecentTradeEntry["status"]): string {
  if (status === "accepted") return "border-emerald-500/50 bg-emerald-500/10 text-emerald-300";
  if (status === "declined") return "border-rose-500/50 bg-rose-500/10 text-rose-300";
  if (status === "reverted") return "border-amber-500/50 bg-amber-500/10 text-amber-300";
  return "border-slate-500/40 bg-slate-500/10 text-slate-300";
}

function rareRowAccent(rarity?: RarityRecord): { border: string; bg: string; label: string } {
  if (!rarity) return { border: "border-white/10", bg: "bg-surface-800/70", label: "text-slate-300" };
  if (rarity.border_effect_type === "rainbow_animated") {
    return {
      border: "border-emerald-400/50",
      bg: "bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-fuchsia-500/15",
      label: "text-emerald-300",
    };
  }
  if (rarity.border_effect_type === "lightning") {
    return {
      border: "border-sky-400/45",
      bg: "bg-sky-500/10",
      label: "text-sky-300",
    };
  }
  if (rarity.border_effect_type === "gradient_vertical") {
    return {
      border: "border-rose-500/45",
      bg: "bg-rose-500/10",
      label: "text-rose-300",
    };
  }
  if (rarity.border_effect_type === "metallic_shine") {
    return {
      border: "border-amber-500/45",
      bg: "bg-amber-500/10",
      label: "text-amber-300",
    };
  }
  return { border: "border-white/10", bg: "bg-surface-800/70", label: "text-slate-300" };
}

export function CommunitySplitPanel({ catalog, rarePulls, recentTrades }: CommunitySplitPanelProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const formatAgo = (iso: string) => {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return t("home.justNow");
    if (mins < 60) return t("home.minutesAgo", { count: mins });
    return t("home.hoursAgo", { count: Math.floor(mins / 60) });
  };

  const tradeStatusLabel = (status: RecentTradeEntry["status"]) => {
    if (status === "accepted") return t("home.statusAccepted");
    if (status === "declined") return t("home.statusDeclined");
    if (status === "reverted") return t("home.statusReverted");
    return t("home.statusCancelled");
  };

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3.5 text-base font-bold text-white">{t("home.recentTrades")}</h2>

        {recentTrades.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">{t("home.noTrades")}</p>
        ) : (
          <ul className="space-y-2">
            {recentTrades.map((trade) => (
              <li
                key={trade.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-surface-800/75 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider ${tradeBadgeStyle(trade.status)}`}
                  >
                    {tradeStatusLabel(trade.status)}
                  </span>
                  <span className="truncate text-slate-200">
                    <strong className="text-white">{trade.sender_username}</strong> ↔{" "}
                    <strong className="text-white">{trade.receiver_username}</strong>:{" "}
                    <span className="font-mono text-slate-300">
                      {trade.sender_card_count} ⇄ {trade.receiver_card_count}
                    </span>
                  </span>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">{formatAgo(trade.completed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3.5 text-base font-bold text-white">{t("home.communityRarePulls")}</h2>

        {rarePulls.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">{t("home.noRarePulls")}</p>
        ) : (
          <ul className="bommel-scroll max-h-80 space-y-2 overflow-y-auto pr-1">
            {rarePulls.map((entry) => {
              const card = cardMap.get(entry.card_id);
              const rarity = rarityMap.get(entry.rarity_id);
              const finish = finishMap.get(entry.finish_id);
              const rarityName = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "";
              const finishName =
                finish && finish.tier_order >= 1 ? (language === "de" ? finish.name_de : finish.name_en) : null;
              const accent = rareRowAccent(rarity);
              return (
                <li
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${accent.border} ${accent.bg}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 truncate">
                    <span className={`shrink-0 font-mono text-[11px] font-black uppercase tracking-wider ${accent.label}`}>
                      {rarityName}
                    </span>
                    <span className="truncate text-slate-300">
                      <strong style={{ color: entry.name_color ?? "#ffffff" }}>{entry.username}</strong>{" "}
                      {t("home.pulled")}{" "}
                      <strong className="text-white">
                        #{card?.rank ?? "?"} {card?.name ?? entry.card_id}
                      </strong>
                      {finishName && (
                        <span className="ml-1.5 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {finishName}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">{formatAgo(entry.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}