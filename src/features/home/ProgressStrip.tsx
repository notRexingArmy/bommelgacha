import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, FinishVariantRecord, UserCardRecord, UserStatsRecord } from "@/types/domain";

function finishTheme(finish: FinishVariantRecord): {
  bar: string;
  dot: string;
  activePill: string;
  activeCard: string;
} {
  if (finish.effect_type === "holo_rainbow") {
    return {
      bar: "bg-purple-400",
      dot: "bg-purple-400",
      activePill: "border-purple-400/70 bg-purple-500/20 text-purple-200",
      activeCard: "border-purple-400/60 bg-purple-500/10",
    };
  }
  if (finish.effect_type === "glitch") {
    return {
      bar: "bg-cyan-400",
      dot: "bg-cyan-400",
      activePill: "border-cyan-400/70 bg-cyan-500/20 text-cyan-200",
      activeCard: "border-cyan-400/60 bg-cyan-500/10",
    };
  }
  return {
    bar: "bg-indigo-400",
    dot: "bg-indigo-400",
    activePill: "border-indigo-400/70 bg-indigo-500/20 text-indigo-200",
    activeCard: "border-indigo-400/60 bg-indigo-500/10",
  };
}

export function ProgressStrip({
  stats,
  catalog,
  userCards,
  showOpenCollectionLink = true,
  showPoints = false,
}: {
  stats: UserStatsRecord;
  catalog: CatalogSnapshot;
  userCards?: UserCardRecord[];
  showOpenCollectionLink?: boolean;
  showPoints?: boolean;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const [selectedFinishId, setSelectedFinishId] = useState<string | null>(null);
  const [showWithoutSets, setShowWithoutSets] = useState(false);

  const setBonus = Math.max(0, Number(stats.set_bonus_points ?? 0));
  const pointsWithoutSets = Math.max(0, Number(stats.total_points) - setBonus);

  const visibleTotal = catalog.cards.filter((c) => !c.is_hidden).length || 1;
  const uniquePct = Math.min(100, (stats.unique_cards / visibleTotal) * 100);
  const trackedFinishes = useMemo(
    () =>
      [...catalog.finishes]
        .filter((f) => f.show_in_stats)
        .sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );

  const uniqueByFinishId = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const uc of userCards ?? []) {
      const set = map.get(uc.finish_id) ?? new Set<string>();
      set.add(uc.card_id);
      map.set(uc.finish_id, set);
    }
    return map;
  }, [userCards]);

  const finishLayers = trackedFinishes.map((finish) => {
    const uniqueCount = userCards
      ? (uniqueByFinishId.get(finish.id)?.size ?? 0)
      : Math.min(stats.unique_cards, stats.finish_counts[finish.slug] ?? 0);
    const pct = Math.min(100, (uniqueCount / visibleTotal) * 100);
    return { finish, uniqueCount, pct };
  });

  const activeLayer = finishLayers.find((l) => l.finish.id === selectedFinishId) ?? null;

  const toggleFinish = (id: string) => {
    setSelectedFinishId((prev) => (prev === id ? null : id));
  };

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-bold text-white">{t("home.collectionProgress")}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSelectedFinishId(null)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition ${
                selectedFinishId === null
                  ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                  : "border-white/10 bg-surface-800/70 text-slate-400 hover:text-white"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {uniquePct.toFixed(1)}%
            </button>

            {finishLayers.map(({ finish, pct }) => {
              const theme = finishTheme(finish);
              const isSelected = selectedFinishId === finish.id;
              const label = (language === "de" ? finish.name_de : finish.name_en).toUpperCase();
              return (
                <button
                  key={finish.id}
                  type="button"
                  onClick={() => toggleFinish(finish.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition ${
                    isSelected
                      ? theme.activePill
                      : "border-white/10 bg-surface-800/70 text-slate-400 hover:text-white"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
                  {label} {pct.toFixed(1)}%
                </button>
              );
            })}
          </div>
        </div>

        {showOpenCollectionLink && (
          <button
            type="button"
            onClick={() => setActiveTab("collection")}
            className="text-xs font-semibold text-amber-400 underline-offset-4 hover:underline"
          >
            {t("home.openCollection")}
          </button>
        )}
      </div>

      <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-surface-800 ring-1 ring-white/[0.06]">
        {activeLayer ? (
          <>
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-amber-400/20 transition-all duration-300"
              style={{ width: `${uniquePct}%` }}
            />
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${finishTheme(activeLayer.finish).bar}`}
              style={{ width: `${activeLayer.pct}%` }}
            />
          </>
        ) : (
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-amber-400 transition-all duration-500"
            style={{ width: `${uniquePct}%` }}
          />
        )}
      </div>

      <div
        className={`mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 ${
          showPoints ? "lg:grid-cols-6" : "lg:grid-cols-5"
        }`}
      >
        {showPoints && (
          <button
            type="button"
            onClick={() => setShowWithoutSets((v) => !v)}
            title={
              language === "de"
                ? "Klicken, um zwischen Punkten mit und ohne Karten-Sets zu wechseln"
                : "Click to toggle points with vs. without Card Sets"
            }
            className={`rounded-xl border px-4 py-3.5 text-left transition ${
              showWithoutSets
                ? "border-sky-400/40 bg-sky-500/[0.09] hover:border-sky-300/60"
                : "border-amber-400/25 bg-amber-500/[0.07] hover:border-amber-300/50"
            }`}
          >
            <p className={`font-mono text-2xl font-black ${showWithoutSets ? "text-sky-300" : "text-amber-300"}`}>
              {Math.round(showWithoutSets ? pointsWithoutSets : stats.total_points).toLocaleString()}
            </p>
            <div className="mt-1 space-y-1 text-xs text-slate-400">
              <p className="font-medium leading-tight">
                {showWithoutSets
                  ? language === "de"
                    ? "Gesamtpunkte (ohne Sets)"
                    : "Total Points (without Sets)"
                  : language === "de"
                    ? "Gesamtpunkte (mit Sets)"
                    : "Total Points (with Sets)"}
              </p>
              {!showWithoutSets && setBonus > 0 && (
                <p className="inline-block rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  +{Math.round(setBonus)} {language === "de" ? "Punkte durch Sets" : "Points from Sets"}
                </p>
              )}
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => setSelectedFinishId(null)}
          className={`rounded-xl border px-4 py-3.5 text-left transition ${
            selectedFinishId === null
              ? "border-amber-400/50 bg-amber-500/10"
              : "border-white/[0.06] bg-surface-800/75 hover:border-white/15"
          }`}
        >
          <p className="font-mono text-2xl font-black text-white">{uniquePct.toFixed(2)}%</p>
          <p className="mt-1 text-xs text-slate-400">
            {t("home.completionLabel", { owned: stats.unique_cards, total: visibleTotal })}
          </p>
        </button>

        {finishLayers.map(({ finish, uniqueCount, pct }) => {
          const label = (language === "de" ? finish.name_de : finish.name_en).toUpperCase();
          const theme = finishTheme(finish);
          const isSelected = selectedFinishId === finish.id;
          return (
            <button
              key={finish.id}
              type="button"
              onClick={() => toggleFinish(finish.id)}
              className={`rounded-xl border px-4 py-3.5 text-left transition ${
                isSelected
                  ? theme.activeCard
                  : "border-white/[0.06] bg-surface-800/75 hover:border-white/15"
              }`}
            >
              <p className="font-mono text-2xl font-black text-white">{pct.toFixed(2)}%</p>
              <p className="mt-1 text-xs text-slate-400">
                {label} ({uniqueCount} / {visibleTotal})
              </p>
            </button>
          );
        })}

        <div className="rounded-xl border border-white/[0.06] bg-surface-800/75 px-4 py-3.5">
          <p className="font-mono text-2xl font-black text-white">{stats.total_cards.toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-400">{t("home.cardsOwned")}</p>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-surface-800/75 px-4 py-3.5">
          <p className="font-mono text-2xl font-black text-white">{stats.packs_opened.toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-400">{t("home.packsOpened")}</p>
        </div>
      </div>
    </section>
  );
}