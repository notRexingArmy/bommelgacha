import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { EquippedBadgeIcon } from "@/features/profile/EquippedBadgeIcon";
import { getUsernameStyle } from "@/features/profile/nameStyleUtils";
import { useCatalog } from "@/hooks/useCatalog";
import { useEconomyData } from "@/hooks/useEconomyData";
import { shopService } from "@/services/shopService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

const PAGE_SIZE = 25;

function rowStyle(rank: number): { box: string; rankColor: string } {
  if (rank === 1) return { box: "rounded-xl border border-amber-500/60 bg-amber-500/[0.07]", rankColor: "text-amber-400" };
  if (rank === 2) return { box: "rounded-xl border border-slate-400/50 bg-slate-300/[0.06]", rankColor: "text-slate-200" };
  if (rank === 3) return { box: "rounded-xl border border-orange-500/55 bg-orange-500/[0.07]", rankColor: "text-orange-400" };
  return { box: "border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.025]", rankColor: "text-slate-400" };
}

export function LeaderboardPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const catalogQuery = useCatalog();
  const { leaderboard } = useEconomyData(profile.id);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const catalog = catalogQuery.data;
  const allEntries = leaderboard.data ?? [];
  const myEntry = allEntries.find((e) => e.profile.id === profile.id);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allEntries;
    return allEntries.filter((e) => e.profile.username.toLowerCase().includes(q));
  }, [allEntries, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const visibleUserIds = pageItems.map((e) => e.profile.id);

  const socialCosmeticsQuery = useQuery({
    queryKey: ["equipped-social-cosmetics", visibleUserIds.join(",")],
    queryFn: () => shopService.fetchEquippedSocialCosmetics(visibleUserIds),
    enabled: visibleUserIds.length > 0,
    staleTime: 60_000,
  });
  const socialCosmeticsMap = socialCosmeticsQuery.data ?? {};

  const trackedFinishes = (catalog?.finishes ?? []).filter((f) => f.show_in_stats);
  const visibleCatalogTotal = (catalog?.cards ?? []).filter((c) => !c.is_hidden).length || 1;

  const scoringText = useMemo(() => {
    if (!catalog) return "";
    const raritiesStr = [...catalog.rarities]
      .sort((a, b) => b.sort_order - a.sort_order)
      .map((r) => `${language === "de" ? r.name_de : r.name_en} ${r.base_point_value.toLocaleString()}`)
      .join(", ");
    const finishesStr = catalog.finishes
      .filter((f) => f.tier_order >= 1)
      .sort((a, b) => a.tier_order - b.tier_order)
      .map((f) => `${language === "de" ? f.name_de : f.name_en} ${f.point_multiplier}×`)
      .join(", ");
    return t("leaderboard.scoringPrefix", { rarities: raritiesStr, finishes: finishesStr });
  }, [catalog, language, t]);

  if (leaderboard.error || catalogQuery.error || (leaderboard.isLoading && !leaderboard.data)) {
    return (
      <PageLoadState
        context="LEADERBOARD_LOAD"
        error={leaderboard.error ?? catalogQuery.error}
        onRetry={() => {
          void leaderboard.refetch();
          void catalogQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <div className="space-y-2">
        <h1 className="text-3xl font-black tracking-tight text-white">{t("leaderboard.title")}</h1>
        {scoringText && <p className="max-w-5xl text-xs leading-relaxed text-slate-400">{scoringText}</p>}
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">{t("leaderboard.searchLabel")}</span>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("leaderboard.searchPlaceholder")}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </label>
      </section>

      {myEntry && (
        <p className="text-xs text-slate-300">
          {t("leaderboard.yourRank", { rank: "", total: allEntries.length.toLocaleString() }).split("  ")[0]}{" "}
          <button
            type="button"
            onClick={() => openProfile(profile.id)}
            className="font-mono font-extrabold text-amber-400 underline underline-offset-2 hover:text-amber-300"
          >
            #{myEntry.rank}
          </button>{" "}
          / {allEntries.length.toLocaleString()}
        </p>
      )}

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(1)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-slate-300 hover:bg-surface-800 disabled:opacity-40"
          >
            {t("leaderboard.first")}
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-slate-300 hover:bg-surface-800 disabled:opacity-40"
          >
            {t("leaderboard.prev")}
          </button>
          <span className="px-2 font-mono text-slate-400">
            {t("leaderboard.pageLabel")} <strong className="text-white">{safePage}</strong> / {totalPages} ·{" "}
            {t("leaderboard.resultsCount", { total: filtered.length.toLocaleString() })}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-slate-300 hover:bg-surface-800 disabled:opacity-40"
          >
            {t("leaderboard.next")}
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(totalPages)}
            className="rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-slate-300 hover:bg-surface-800 disabled:opacity-40"
          >
            {t("leaderboard.last")}
          </button>
        </div>
      )}

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-3">
        {pageItems.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">{t("leaderboard.empty")}</p>
        ) : (
          <div className="space-y-1.5">
            {pageItems.map((entry) => {
              const styled = rowStyle(entry.rank);
              const cos = socialCosmeticsMap[entry.profile.id];
              return (
                <div
                  key={entry.profile.id}
                  onClick={() => openProfile(entry.profile.id)}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-4 px-4 py-3 transition ${styled.box}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span className={`w-8 text-center font-mono text-sm font-black ${styled.rankColor}`}>
                      {entry.rank}
                    </span>
                    {entry.profile.avatar_url ? (
                      <img
                        src={entry.profile.avatar_url}
                        alt=""
                        className={`h-9 w-9 rounded-lg object-cover ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                      />
                    ) : (
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg bg-surface-800 text-xs font-extrabold text-white ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                      >
                        {entry.profile.username.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div className="flex items-center gap-2">
                      <EquippedBadgeIcon
                        badgeKey={entry.profile.pinned_badge_family}
                        userId={entry.profile.id}
                        size={22}
                        stopPropagation
                      />
                      <span
                        className={`text-sm font-extrabold ${cos?.nameClass ?? ""}`}
                        style={cos?.nameClass ? undefined : getUsernameStyle(entry.profile)}
                      >
                        {entry.profile.username}
                      </span>
                      {entry.profile.role === "admin" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          <Shield className="h-2.5 w-2.5" /> ADMIN
                        </span>
                      )}
                      {entry.profile.role === "helper" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-300">
                          <Shield className="h-2.5 w-2.5" /> HELPER
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                    <span className="text-sm font-black text-white">
                      {Math.round(entry.stats.total_points).toLocaleString()}
                    </span>
                    <span className="text-slate-400">{t("leaderboard.pts")}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">
                      {entry.stats.unique_cards.toLocaleString()} {t("leaderboard.cards")}
                    </span>
                    {trackedFinishes.length > 0 && (
                      <span className="text-slate-400">
                        (
                        {trackedFinishes.map((f, idx) => {
                          const cnt = entry.stats.finish_counts[f.slug] ?? 0;
                          const pct = Math.min(100, (cnt / visibleCatalogTotal) * 100);
                          const label = (language === "de" ? f.name_de : f.name_en).toUpperCase();
                          return (
                            <span key={f.id}>
                              {idx > 0 && " · "}
                              <span className={f.effect_type === "holo_rainbow" ? "text-fuchsia-300" : "text-cyan-300"}>
                                {pct.toFixed(2)}% {label}
                              </span>
                            </span>
                          );
                        })}
                        )
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}