import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Clover,
  CloudRain,
  Coins,
  Info,
  Layers,
  Package,
  RefreshCw,
  Save,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { adminService } from "@/services/adminService";
import { catalogService } from "@/services/catalogService";
import { getSupabaseClient } from "@/services/supabaseClient";
import { usePresenceStore } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, EconomyLuckUser, EconomyOnlineUser } from "@/types/domain";
import { QuestRewardsSection } from "./QuestRewardsSection";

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
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const onlineIdsList = useMemo(() => Array.from(onlineUserIds).sort(), [onlineUserIds]);
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);

  const [maxExtraPacksDraft, setMaxExtraPacksDraft] = useState(
    String(catalog.maxExtraPacks ?? 20),
  );
  const [tradeRatioEnabledDraft, setTradeRatioEnabledDraft] = useState(
    (catalog.tradeMinValueRatio ?? 0.25) > 0,
  );
  const [tradeRatioPctDraft, setTradeRatioPctDraft] = useState(
    String(Math.round(((catalog.tradeMinValueRatio ?? 0.25) > 0 ? (catalog.tradeMinValueRatio ?? 0.25) : 0.25) * 100)),
  );

  useEffect(() => {
    setMaxExtraPacksDraft(String(catalog.maxExtraPacks ?? 20));
    const ratio = catalog.tradeMinValueRatio ?? 0.25;
    setTradeRatioEnabledDraft(ratio > 0);
    if (ratio > 0) {
      setTradeRatioPctDraft(String(Math.round(ratio * 100)));
    }
  }, [catalog.maxExtraPacks, catalog.tradeMinValueRatio]);

  const updateSystemRulesMutation = useMutation({
    mutationFn: (vars: { maxExtraPacks: number; tradeMinValueRatio: number }) =>
      adminService.updateSystemRules(vars),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Systemregeln gespeichert" : "System rules saved",
        "success",
      );
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save system rules", "error"),
  });

  const [packConfigDrafts, setPackConfigDrafts] = useState<
    Record<string, { limit: number; hours: number; price: number }>
  >({});

  useEffect(() => {
    const next: Record<string, { limit: number; hours: number; price: number }> = {};
    for (const pt of catalog.packTypes) {
      next[pt.id] = {
        limit: pt.daily_purchase_limit ?? 5,
        hours: pt.purchase_cooldown_hours ?? 24,
        price: pt.coin_price,
      };
    }
    setPackConfigDrafts(next);
  }, [catalog.packTypes]);

  const updatePackConfigMutation = useMutation({
    mutationFn: (vars: { packTypeId: string; limit: number; hours: number; price: number }) =>
      adminService.updatePackShopConfig({
        packTypeId: vars.packTypeId,
        dailyPurchaseLimit: vars.limit,
        purchaseCooldownHours: vars.hours,
        coinPrice: vars.price,
      }),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Shop Pack-Konfiguration gespeichert" : "Shop pack configuration saved",
        "success",
      );
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["daily-pack-shop-status"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save pack config", "error"),
  });

  const dashboardQuery = useQuery({
    queryKey: ["admin-economy-dashboard"],
    queryFn: () => adminService.getEconomyDashboard(),
    staleTime: 60_000,
  });

  const liveOnlineProfilesQuery = useQuery({
    queryKey: ["economy-live-online-users", onlineIdsList.join(",")],
    queryFn: async (): Promise<EconomyOnlineUser[]> => {
      if (onlineIdsList.length === 0) return [];
      const { data, error } = await getSupabaseClient()
        .from("profiles")
        .select("id, username, avatar_url, role, name_color, last_seen_at")
        .eq("status", "approved")
        .eq("is_invisible", false)
        .in("id", onlineIdsList);
      if (error || !data) return [];
      return data.map((p) => ({
        user_id: p.id,
        username: p.username,
        avatar_url: p.avatar_url,
        role: p.role,
        name_color: p.name_color,
        last_seen_at: p.last_seen_at,
      }));
    },
    staleTime: 10_000,
  });

  const onlineUsersList = useMemo<EconomyOnlineUser[]>(() => {
    const byId = new Map<string, EconomyOnlineUser>();
    for (const u of dashboardQuery.data?.online_users_list ?? []) {
      byId.set(u.user_id, u);
    }
    for (const u of liveOnlineProfilesQuery.data ?? []) {
      byId.set(u.user_id, u);
    }
    return Array.from(byId.values()).sort((a, b) => a.username.localeCompare(b.username));
  }, [dashboardQuery.data?.online_users_list, liveOnlineProfilesQuery.data]);

  const rarityStyleMap = new Map(
    catalog.rarities.map((r) => [r.id, (r.style_config ?? {}) as Record<string, string | undefined>]),
  );

  const secretCardIds = useMemo(() => {
    const secretRarityIds = new Set(
      catalog.rarities.filter((r) => Boolean(r.is_secret)).map((r) => r.id),
    );
    return new Set(catalog.cards.filter((c) => secretRarityIds.has(c.rarity_id)).map((c) => c.id));
  }, [catalog.cards, catalog.rarities]);

  if (dashboardQuery.isLoading || dashboardQuery.error || !dashboardQuery.data) {
    return (
      <PageLoadState
        context="ECONOMY_LOAD"
        label={language === "de" ? "Lade Wirtschaftsdaten..." : "Loading economy analytics..."}
        error={dashboardQuery.error}
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }

  const data = dashboardQuery.data;
  const topUnpulled = data.rarest_unpulled_cards
    .filter((c) => isAdmin || !secretCardIds.has(c.card_id))
    .slice(0, 10);
  const topTraded = data.most_traded_cards.slice(0, 10);
  const onlinePlayersCount = onlineUsersList.length;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-black text-white">
          {isAdmin
            ? t("admin.economyTitle")
            : language === "de"
              ? "Live-Kennzahlen"
              : "Live Market Metrics"}
        </h2>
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

        <button
          type="button"
          onClick={() => setOnlineModalOpen(true)}
          className="rounded-xl border border-emerald-500/25 bg-surface-900 p-3.5 text-left transition hover:border-emerald-400/70 hover:bg-emerald-500/[0.08]"
        >
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {language === "de" ? "Spieler online" : "Online Players"}
          </span>
          <p className="mt-1 font-mono text-lg font-black text-white">
            {onlinePlayersCount.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold text-emerald-300/80">
            {language === "de" ? "Klicken für Liste" : "Click to view"}
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black text-white">
              <Sparkles className="h-4 w-4 text-fuchsia-400" />
              {t("admin.economyRarestUnpulled")}
            </h3>
            <span className="rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-fuchsia-300">
              Top {topUnpulled.length}/10 · {data.unpulled_card_count} {language === "de" ? "gesamt" : "total"}
            </span>
          </div>
          {topUnpulled.length === 0 ? (
            <p className="py-4 text-center text-slate-500">{t("admin.economyNoneUnpulled")}</p>
          ) : (
            <div className="space-y-1.5">
              {topUnpulled.map((c, idx) => {
                const cfg = rarityStyleMap.get(c.rarity_id) ?? {};
                return (
                  <div
                    key={c.card_id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-6 shrink-0 font-mono text-[11px] font-bold text-slate-500">
                        {idx + 1}.
                      </span>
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
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black text-white">
              <ArrowLeftRight className="h-4 w-4 text-sky-400" />
              {t("admin.economyMostTraded")}
            </h3>
            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              Top {topTraded.length}/10
            </span>
          </div>
          {topTraded.length === 0 ? (
            <p className="py-4 text-center text-slate-500">{t("admin.economyNoTrades")}</p>
          ) : (
            <div className="space-y-1.5">
              {topTraded.map((c, idx) => {
                const cfg = rarityStyleMap.get(c.rarity_id) ?? {};
                return (
                  <div
                    key={c.card_id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-950/75 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-6 shrink-0 font-mono text-[11px] font-bold text-slate-500">
                        {idx + 1}.
                      </span>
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

        <section className="rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-surface-900 via-surface-900 to-emerald-950/20 p-4 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="space-y-1">
                <p className="font-extrabold text-white">
                  {language === "de"
                    ? "So wird der Glücks-Score (Luck Score) berechnet"
                    : "How Luck Score Is Calculated"}
                </p>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  {language === "de"
                    ? `100% = Server-Durchschnitt (${Number(data.luck_avg_per_pack ?? 0).toFixed(2)} Luck-Pts / Pack, mind. 5 Packs). Zählt nur selbst gezogene Pack-Karten – das Zerlegen von Commons/Rares senkt deinen Score NICHT.`
                    : `100% = Server Average (${Number(data.luck_avg_per_pack ?? 0).toFixed(2)} Luck Pts / Pack, min. 5 packs). Counts only self-pulled pack cards — dismantling Commons/Rares does NOT lower your score.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
              <span className="rounded-md border border-fuchsia-400/35 bg-fuchsia-500/15 px-2 py-0.5 text-fuchsia-200">
                Mythical+ = 25
              </span>
              <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                Legendary = 10
              </span>
              <span className="rounded-md border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-purple-200">
                Epic / Thumb = 2
              </span>
              <span className="rounded-md border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-rose-200">
                Bommel = +8
              </span>
              <span className="rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-cyan-200">
                Holo = +1.5
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-emerald-400/15 bg-surface-950/55 p-3.5">
              <h3 className="flex items-center gap-2 text-sm font-black text-white">
                <Clover className="h-4 w-4 text-emerald-400" />
                {t("admin.economyLuckiest")}
              </h3>
              {data.luckiest_users.length === 0 ? (
                <p className="py-4 text-center text-slate-500">{t("admin.economyNoLuckData")}</p>
              ) : (
                <div className="space-y-2">
                  {data.luckiest_users.map((u: EconomyLuckUser, idx: number) => {
                    const mythicalPlus = u.mythical_plus_pulls ?? 0;
                    const legCount = u.legendary_pulls ?? u.leg_plus_pulls ?? 0;
                    const deltaPct = u.luck_score - 100;
                    const barWidth = Math.max(8, Math.min(100, Math.round((u.luck_score / 250) * 100)));
                    return (
                      <div
                        key={u.user_id}
                        className="space-y-1.5 rounded-lg border border-white/[0.06] bg-surface-900/90 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="w-5 font-mono text-slate-500">#{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() => openProfile(u.user_id)}
                              className="truncate font-bold text-sky-300 hover:underline"
                            >
                              {u.username}
                            </button>
                            <span className="font-mono text-[10px] text-slate-400">
                              {u.packs_opened}p · {Number(u.value_per_pack ?? 0).toFixed(2)} pts/p
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-emerald-300/80">
                              {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                            </span>
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono font-extrabold text-emerald-300">
                              {u.luck_score}%
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                            {mythicalPlus > 0 && (
                              <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-fuchsia-200">
                                {mythicalPlus} Myth+
                              </span>
                            )}
                            {legCount > 0 && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                                {legCount} Leg
                              </span>
                            )}
                            {u.bommel_pulls > 0 && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                                {u.bommel_pulls} Bommel
                              </span>
                            )}
                            {u.holo_pulls > 0 && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                                {u.holo_pulls} Holo
                              </span>
                            )}
                            {mythicalPlus === 0 && legCount === 0 && u.bommel_pulls === 0 && u.holo_pulls === 0 && (
                              <span className="text-slate-500">
                                {u.epic_pulls ?? 0} Epic
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5 rounded-xl border border-rose-400/15 bg-surface-950/55 p-3.5">
              <h3 className="flex items-center gap-2 text-sm font-black text-white">
                <CloudRain className="h-4 w-4 text-rose-400" />
                {t("admin.economyUnluckiest")}
              </h3>
              {data.unluckiest_users.length === 0 ? (
                <p className="py-4 text-center text-slate-500">{t("admin.economyNoLuckData")}</p>
              ) : (
                <div className="space-y-2">
                  {data.unluckiest_users.map((u: EconomyLuckUser, idx: number) => {
                    const mythicalPlus = u.mythical_plus_pulls ?? 0;
                    const legCount = u.legendary_pulls ?? u.leg_plus_pulls ?? 0;
                    const deltaPct = u.luck_score - 100;
                    const barWidth = Math.max(6, Math.min(100, Math.round((u.luck_score / 250) * 100)));
                    return (
                      <div
                        key={u.user_id}
                        className="space-y-1.5 rounded-lg border border-white/[0.06] bg-surface-900/90 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="w-5 font-mono text-slate-500">#{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() => openProfile(u.user_id)}
                              className="truncate font-bold text-sky-300 hover:underline"
                            >
                              {u.username}
                            </button>
                            <span className="font-mono text-[10px] text-slate-400">
                              {u.packs_opened}p · {Number(u.value_per_pack ?? 0).toFixed(2)} pts/p
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-rose-300/80">
                              {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                            </span>
                            <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono font-extrabold text-rose-300">
                              {u.luck_score}%
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200">
                              {t("admin.economyDryStreak", { count: u.dry_streak_no_epic })}
                            </span>
                            {mythicalPlus > 0 && (
                              <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-fuchsia-200">
                                {mythicalPlus} Myth+
                              </span>
                            )}
                            {legCount > 0 && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                                {legCount} Leg
                              </span>
                            )}
                            {u.bommel_pulls > 0 && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                                {u.bommel_pulls} Bommel
                              </span>
                            )}
                            {u.holo_pulls > 0 && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                                {u.holo_pulls} Holo
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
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

      {onlineModalOpen &&
        createPortal(
          <div
            onClick={() => setOnlineModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-emerald-500/30 bg-[#15161d] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 text-sm font-black text-white">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  {language === "de" ? "Spieler online" : "Online Players"}
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-300">
                    {onlineUsersList.length}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setOnlineModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {onlineUsersList.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  {language === "de" ? "Aktuell keine Spieler online." : "No players online right now."}
                </p>
              ) : (
                <ul className="bommel-scroll max-h-80 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {onlineUsersList.map((u) => (
                    <li key={u.user_id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOnlineModalOpen(false);
                          openProfile(u.user_id);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-900/80 px-3 py-2 text-left transition hover:border-emerald-400/45 hover:bg-surface-800"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt=""
                              className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                            />
                          ) : (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-800 text-[10px] font-black text-white">
                              {u.username.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span
                            className="truncate font-bold"
                            style={{ color: u.name_color ?? "#ffffff" }}
                          >
                            {u.username}
                          </span>
                          {u.role === "admin" && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                              ADMIN
                            </span>
                          )}
                          {u.role === "helper" && (
                            <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-black text-cyan-300">
                              HELPER
                            </span>
                          )}
                        </div>
                        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>,
          document.body,
        )}

      {isAdmin && (
        <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-black text-white">
                <ArrowLeftRight className="h-4 w-4 text-sky-400" />
                {language === "de" ? "Extra-Packs & Tausch-Regeln" : "Extra Packs & Trading Rules"}
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Lege das Sicherheitslimit für Extra-Packs über 10/10 sowie die Mindest-Fair-Value-Quote beim Tauschen fest."
                  : "Configure the overflow extra-pack limit above 10/10 and the minimum fair-value ratio for trades (or disable it)."}
              </p>
            </div>
            <button
              type="button"
              disabled={updateSystemRulesMutation.isPending}
              onClick={() => {
                const maxExtra = Math.max(0, Math.min(500, Math.round(Number(maxExtraPacksDraft) || 0)));
                const pct = Math.max(1, Math.min(100, Math.round(Number(tradeRatioPctDraft) || 25)));
                updateSystemRulesMutation.mutate({
                  maxExtraPacks: maxExtra,
                  tradeMinValueRatio: tradeRatioEnabledDraft ? Number((pct / 100).toFixed(4)) : 0,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {language === "de" ? "Regeln speichern" : "Save Rules"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">
                  {language === "de" ? "Max. Extra-Packs über 10/10" : "Max Extra Packs Above 10/10"}
                </span>
                <span className="font-mono text-[11px] text-emerald-300">
                  Max Total: {10 + Math.max(0, Math.min(500, Math.round(Number(maxExtraPacksDraft) || 0)))}
                </span>
              </div>
              <input
                type="number"
                min={0}
                max={500}
                value={maxExtraPacksDraft}
                onChange={(e) => setMaxExtraPacksDraft(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 font-mono text-xs text-white"
              />
              <p className="text-[11px] text-slate-400">
                {language === "de"
                  ? "Standard: 20 Extra-Packs (z.B. aus Promo-Codes oder Quests neben 10/10)."
                  : "Default: 20 extra overflow packs (from promo codes, quests, streaks, etc.)."}
              </p>
            </div>

            <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 font-bold text-white">
                  <input
                    type="checkbox"
                    checked={tradeRatioEnabledDraft}
                    onChange={(e) => setTradeRatioEnabledDraft(e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                  <span>
                    {language === "de" ? "Tausch-Wertverhältnis aktivieren" : "Enable Trade Fair-Value Ratio"}
                  </span>
                </label>
                <span className="font-mono text-[11px] text-sky-300">
                  {tradeRatioEnabledDraft
                    ? `${Math.max(1, Math.min(100, Math.round(Number(tradeRatioPctDraft) || 25)))}% min`
                    : language === "de"
                      ? "Deaktiviert"
                      : "Disabled"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[0, 10, 25, 50, 75].map((preset) => {
                  const isActive =
                    preset === 0
                      ? !tradeRatioEnabledDraft
                      : tradeRatioEnabledDraft && Math.round(Number(tradeRatioPctDraft) || 0) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        if (preset === 0) {
                          setTradeRatioEnabledDraft(false);
                        } else {
                          setTradeRatioEnabledDraft(true);
                          setTradeRatioPctDraft(String(preset));
                        }
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                        isActive
                          ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                          : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                      }`}
                    >
                      {preset === 0 ? (language === "de" ? "Aus" : "Off") : `${preset}%`}
                    </button>
                  );
                })}
                {tradeRatioEnabledDraft && (
                  <div className="ml-auto flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={tradeRatioPctDraft}
                      onChange={(e) => setTradeRatioPctDraft(e.target.value)}
                      className="w-16 rounded-lg border border-white/10 bg-surface-900 px-2 py-1 font-mono text-xs text-white"
                    />
                    <span className="font-mono text-slate-400">%</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-black text-white">
                <Package className="h-4 w-4 text-amber-400" />
                {language === "de" ? "Shop Pack-Limit & Cooldown" : "Shop Pack Limit & Reset Window"}
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Lege fest, wie viele Packs Spieler pro Zeitraum im Shop kaufen können und wie viel sie kosten."
                  : "Configure how many packs players can buy per reset window in the shop and their coin price."}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {catalog.packTypes.map((pt) => {
              const draft = packConfigDrafts[pt.id] ?? {
                limit: pt.daily_purchase_limit ?? 5,
                hours: pt.purchase_cooldown_hours ?? 24,
                price: pt.coin_price,
              };
              return (
                <div
                  key={pt.id}
                  className="grid grid-cols-1 items-end gap-3 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3 sm:grid-cols-[1fr_130px_130px_130px_auto]"
                >
                  <div>
                    <p className="text-xs font-extrabold text-white">
                      {language === "de" ? pt.name_de : pt.name_en}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {pt.cards_per_pack} {language === "de" ? "Karten/Pack" : "cards/pack"} ·{" "}
                      {draft.limit} / {draft.hours}h
                    </p>
                  </div>

                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {language === "de" ? "Max Packs" : "Max Packs"}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={draft.limit}
                      onChange={(e) =>
                        setPackConfigDrafts((prev) => ({
                          ...prev,
                          [pt.id]: {
                            ...draft,
                            limit: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {language === "de" ? "Reset (Stunden)" : "Reset (Hours)"}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={draft.hours}
                      onChange={(e) =>
                        setPackConfigDrafts((prev) => ({
                          ...prev,
                          [pt.id]: {
                            ...draft,
                            hours: Math.max(1, Math.min(168, Number(e.target.value) || 1)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {language === "de" ? "Preis (Coins)" : "Price (Coins)"}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={draft.price}
                      onChange={(e) =>
                        setPackConfigDrafts((prev) => ({
                          ...prev,
                          [pt.id]: {
                            ...draft,
                            price: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={updatePackConfigMutation.isPending}
                    onClick={() =>
                      updatePackConfigMutation.mutate({
                        packTypeId: pt.id,
                        limit: draft.limit,
                        hours: draft.hours,
                        price: draft.price,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {language === "de" ? "Speichern" : "Save"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {isAdmin && <QuestRewardsSection />}
    </div>
  );
}
