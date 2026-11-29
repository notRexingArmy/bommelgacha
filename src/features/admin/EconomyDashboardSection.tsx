import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Clover,
  CloudRain,
  Coins,
  Layers,
  Package,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminService } from "@/services/adminService";
import { getSupabaseClient } from "@/services/supabaseClient";
import { usePresenceStore } from "@/stores/presenceStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot } from "@/types/domain";

export function EconomyDashboardSection({
  catalog,
  isAdmin = true,
}: {
  catalog: CatalogSnapshot;
  isAdmin?: boolean;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const onlineIdsList = useMemo(() => Array.from(onlineUserIds).sort(), [onlineUserIds]);

  const dashboardQuery = useQuery({
    queryKey: ["admin-economy-dashboard"],
    queryFn: () => adminService.getEconomyDashboard(),
    staleTime: 30_000,
  });

  const liveOnlineQuery = useQuery({
    queryKey: ["economy-live-online", onlineIdsList.join(",")],
    queryFn: async () => {
      if (onlineIdsList.length === 0) return 0;
      const { count, error } = await getSupabaseClient()
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .eq("is_invisible", false)
        .in("id", onlineIdsList);
      if (error) return onlineIdsList.length;
      return count ?? 0;
    },
    staleTime: 10_000,
  });

  const rarityStyleMap = new Map(
    catalog.rarities.map((r) => [r.id, (r.style_config ?? {}) as Record<string, string | undefined>]),
  );

  if (dashboardQuery.isLoading) {
    return <p className="p-4 text-xs text-slate-400">Loading economy analytics...</p>;
  }

  if (dashboardQuery.error || !dashboardQuery.data) {
    return (
      <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-4 text-xs text-rose-200">
        {dashboardQuery.error instanceof Error ? dashboardQuery.error.message : "Failed to load economy dashboard"}
      </div>
    );
  }

  const data = dashboardQuery.data;
  const onlinePlayersCount =
    onlineIdsList.length > 0 ? (liveOnlineQuery.data ?? onlineIdsList.length) : (data.online_players ?? 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-black text-white">{t("admin.economyTitle")}</h2>
        <button
          type="button"
          onClick={() => void dashboardQuery.refetch()}
          disabled={dashboardQuery.isFetching}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-bold text-slate-200 hover:bg-surface-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${dashboardQuery.isFetching ? "animate-spin" : ""}`} />
          {t("admin.economyRefresh")}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className="rounded-xl border border-amber-500/25 bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Coins className="h-3.5 w-3.5" /> {t("admin.economyCoinsTotal")}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {data.total_coins_in_circulation.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
            {t("admin.economyAvgPerUser", { avg: data.average_coins.toLocaleString() })}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-300">
            <Package className="h-3.5 w-3.5" /> {t("home.packsOpened")}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {data.total_packs_opened.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
            <Layers className="h-3.5 w-3.5" /> {t("admin.economyTotalCards")}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {data.total_cards_owned.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <ArrowLeftRight className="h-3.5 w-3.5" /> {t("admin.economyAcceptedTrades")}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {data.total_accepted_trades.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
            <Sparkles className="h-3.5 w-3.5" /> {t("admin.economyUnpulledCount")}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {data.unpulled_card_count.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-surface-900 p-3.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
            <Users className="h-3.5 w-3.5" /> {language === "de" ? "Spieler gesamt" : "Total Players"}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {(data.total_players ?? data.total_active_players).toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/25 bg-surface-900 p-3.5">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {language === "de" ? "Spieler online" : "Online Players"}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {onlinePlayersCount.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
            <Sparkles className="h-4 w-4 text-fuchsia-400" />
            {t("admin.economyRarestUnpulled")}
            <span className="rounded-full bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[10px] text-fuchsia-300">
              {data.rarest_unpulled_cards.length}
            </span>
          </h3>
          {data.rarest_unpulled_cards.length === 0 ? (
            <p className="py-4 text-center text-slate-500">{t("admin.economyNoneUnpulled")}</p>
          ) : (
            <div className="bommel-scroll max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {data.rarest_unpulled_cards.map((c) => {
                const cfg = rarityStyleMap.get(c.rarity_id) ?? {};
                return (
                  <div
                    key={c.card_id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-10 shrink-0 font-mono font-bold text-amber-300">#{c.rank}</span>
                      <span className="truncate font-semibold text-white">{c.name}</span>
                    </div>
                    <span
                      className="shrink-0 rounded px-2 py-0.5 text-[10px] font-extrabold uppercase"
                      style={{
                        backgroundColor: cfg.badgeBg ?? "#1e2530",
                        color: cfg.badgeText ?? "#cbd5e1",
                      }}
                    >
                      {language === "de" ? c.rarity_name_de : c.rarity_name_en}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
            <ArrowLeftRight className="h-4 w-4 text-sky-400" />
            {t("admin.economyMostTraded")}
          </h3>
          {data.most_traded_cards.length === 0 ? (
            <p className="py-4 text-center text-slate-500">{t("admin.economyNoTrades")}</p>
          ) : (
            <div className="bommel-scroll max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {data.most_traded_cards.map((c) => {
                const cfg = rarityStyleMap.get(c.rarity_id) ?? {};
                return (
                  <div
                    key={c.card_id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-10 shrink-0 font-mono font-bold text-amber-300">#{c.rank}</span>
                      <span className="truncate font-semibold text-white">{c.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase"
                        style={{
                          backgroundColor: cfg.badgeBg ?? "#1e2530",
                          color: cfg.badgeText ?? "#cbd5e1",
                        }}
                      >
                        {language === "de" ? c.rarity_name_de : c.rarity_name_en}
                      </span>
                      <span className="font-mono font-extrabold text-sky-300">{c.trade_count}×</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {isAdmin && (
          <>
            <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
                <Clover className="h-4 w-4 text-emerald-400" />
                {t("admin.economyLuckiest")}
              </h3>
              {data.luckiest_users.length === 0 ? (
                <p className="py-4 text-center text-slate-500">{t("admin.economyNoLuckData")}</p>
              ) : (
                <div className="space-y-1.5">
                  {data.luckiest_users.map((u, idx) => (
                    <div
                      key={u.user_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 font-mono text-slate-500">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => openProfile(u.user_id)}
                          className="font-bold text-sky-300 hover:underline"
                        >
                          {u.username}
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          {u.packs_opened}p · {u.holo_pulls}H · {u.bommel_pulls}B · {u.leg_plus_pulls}L+
                        </span>
                      </div>
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono font-extrabold text-emerald-300">
                        {u.luck_score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
                <CloudRain className="h-4 w-4 text-rose-400" />
                {t("admin.economyUnluckiest")}
              </h3>
              {data.unluckiest_users.length === 0 ? (
                <p className="py-4 text-center text-slate-500">{t("admin.economyNoLuckData")}</p>
              ) : (
                <div className="space-y-1.5">
                  {data.unluckiest_users.map((u, idx) => (
                    <div
                      key={u.user_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 font-mono text-slate-500">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => openProfile(u.user_id)}
                          className="font-bold text-sky-300 hover:underline"
                        >
                          {u.username}
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          {u.packs_opened}p · {t("admin.economyDryStreak", { count: u.dry_streak_no_epic })}
                        </span>
                      </div>
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono font-extrabold text-rose-300">
                        {u.luck_score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
          <Coins className="h-4 w-4 text-amber-400" />
          {t("admin.economyTopCoinHolders")}
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {data.top_coin_holders.map((u, idx) => (
            <div
              key={u.user_id}
              className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-surface-950/75 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-slate-500">#{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => openProfile(u.user_id)}
                  className="truncate font-bold text-sky-300 hover:underline"
                >
                  {u.username}
                </button>
              </div>
              <span className="shrink-0 font-mono font-extrabold text-amber-300">
                {u.bommel_coins.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
