import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Coins,
  Crown,
  Globe,
  Package,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { CardFace } from "@/components/card/CardFace";
import { canAccessWrapped } from "@/config/featureFlags";
import { useCatalog } from "@/hooks/useCatalog";
import { recapService } from "@/services/recapService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord, RecapPeriodType, RecapScope } from "@/types/domain";

function formatPeriodRange(startIso: string, endIso: string, lang: "de" | "en"): string {
  const start = new Date(startIso);
  const end = new Date(new Date(endIso).getTime() - 1000);
  const locale = lang === "de" ? "de-DE" : "en-US";
  const fmt = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", year: "numeric" });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function RecapModal({ profile }: { profile: ProfileRecord }) {
  const open = useUiStore((s) => s.recapModalOpen);
  const setOpen = useUiStore((s) => s.setRecapModalOpen);
  const openProfile = useUiStore((s) => s.openProfile);
  const language = useUiStore((s) => s.language);
  const backdropDownRef = useRef(false);

  const [scope, setScope] = useState<RecapScope>("user");
  const [periodType, setPeriodType] = useState<RecapPeriodType>("monthly");
  const [selectedMode, setSelectedMode] = useState<"latest" | "current" | string>("latest");

  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;

  const availableQuery = useQuery({
    queryKey: ["recap-available", periodType, scope, profile.id],
    queryFn: () => recapService.listAvailableRecaps(periodType, scope),
    enabled: open,
    staleTime: 1000 * 60 * 5,
  });

  const liveCurrent = selectedMode === "current";
  const periodKeyParam =
    selectedMode === "latest" || selectedMode === "current" ? null : selectedMode;

  const recapQuery = useQuery({
    queryKey: ["recap-wrapped", periodType, scope, selectedMode, profile.id],
    queryFn: () =>
      recapService.fetchRecap({
        periodType,
        periodKey: periodKeyParam,
        scope,
        liveCurrent,
      }),
    enabled: open,
    staleTime: 1000 * 60 * 5,
  });

  const periodOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [
      {
        value: "latest",
        label:
          language === "de"
            ? `Letzter abgeschlossener (${availableQuery.data?.latest_completed_key ?? "..."})`
            : `Latest Completed (${availableQuery.data?.latest_completed_key ?? "..."})`,
      },
      {
        value: "current",
        label:
          language === "de"
            ? "Aktueller Zeitraum (Live-Vorschau)"
            : "Current Period (Live Preview)",
      },
    ];
    const latestKey = availableQuery.data?.latest_completed_key;
    for (const saved of availableQuery.data?.saved_periods ?? []) {
      if (saved.period_key === latestKey) continue;
      opts.push({
        value: saved.period_key,
        label: saved.period_key,
      });
    }
    return opts;
  }, [availableQuery.data, language]);

  if (!open || !canAccessWrapped(profile)) return null;

  const recap = recapQuery.data;
  const stats = recap?.stats;

  const luckiest = stats?.luckiest_pull ?? null;
  const luckiestCard = luckiest && catalog ? catalog.cards.find((c) => c.id === luckiest.card_id) : undefined;
  const luckiestRarity = luckiest && catalog ? catalog.rarities.find((r) => r.id === luckiest.rarity_id) : undefined;
  const luckiestFinish = luckiest && catalog ? catalog.finishes.find((f) => f.id === luckiest.finish_id) : undefined;

  const retentionText =
    periodType === "weekly"
      ? language === "de"
        ? "Wochen-Wraps werden 30 Tage gespeichert"
        : "Weekly wraps are saved for 30 days"
      : periodType === "monthly"
        ? language === "de"
          ? "Monats-Wraps werden 6 Monate gespeichert"
          : "Monthly wraps are saved for 6 months"
        : language === "de"
          ? "Jahres-Wraps bleiben dauerhaft gespeichert"
          : "Yearly wraps are saved forever";

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          setOpen(false);
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#12131a] p-4 shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="space-y-4 pr-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/25 to-fuchsia-500/20 text-amber-300">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {language === "de" ? "Bommel Wrapped / Rückblick" : "Bommel Wrapped / Recap"}
              </h2>
              <p className="text-xs text-slate-400">{retentionText}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-surface-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setScope("user");
                  setSelectedMode("latest");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  scope === "user"
                    ? "bg-amber-500 text-surface-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                {language === "de" ? "Mein Wrapped" : "My Wrapped"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope("global");
                  setSelectedMode("latest");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  scope === "global"
                    ? "bg-fuchsia-500 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {language === "de" ? "Global" : "Global"}
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-white/10 bg-surface-950 p-1 text-xs">
              {(
                [
                  { id: "weekly", de: "Woche", en: "Weekly" },
                  { id: "monthly", de: "Monat", en: "Monthly" },
                  { id: "yearly", de: "Jahr", en: "Yearly" },
                ] as const
              ).map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => {
                    setPeriodType(pt.id);
                    setSelectedMode("latest");
                  }}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    periodType === pt.id
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {language === "de" ? pt.de : pt.en}
                </button>
              ))}
            </div>

            <select
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value)}
              className="rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400/60 focus:outline-none"
            >
              {periodOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {recapQuery.isLoading ? (
          <div className="py-16 text-center text-sm text-slate-400">
            {language === "de" ? "Rückblick wird geladen..." : "Generating your wrapped..."}
          </div>
        ) : recapQuery.error ? (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
            {recapQuery.error instanceof Error ? recapQuery.error.message : "Failed to load recap"}
          </div>
        ) : recap && stats ? (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-900/80 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 font-bold text-white">
                <Calendar className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-mono text-amber-300">{recap.period_key}</span>
                <span className="text-slate-400">
                  ({formatPeriodRange(recap.period_start, recap.period_end, language)})
                </span>
              </span>
              <span className="rounded-full border border-white/10 bg-surface-950 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {recap.is_completed
                  ? language === "de"
                    ? "Abgeschlossen"
                    : "Completed"
                  : language === "de"
                    ? "Live-Vorschau"
                    : "Live Preview"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-amber-500/15 via-surface-900 to-surface-950 p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <Package className="h-3.5 w-3.5" />
                  {language === "de" ? "Packs geöffnet" : "Packs Opened"}
                </div>
                <p className="mt-2 font-mono text-2xl font-black text-white sm:text-3xl">
                  {stats.packs_opened.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {stats.cards_pulled.toLocaleString()}{" "}
                  {language === "de" ? "Karten gezogen" : "cards pulled"}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-emerald-500/15 via-surface-900 to-surface-950 p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  <Coins className="h-3.5 w-3.5" />
                  {language === "de" ? "Coins verdient" : "Coins Earned"}
                </div>
                <p className="mt-2 font-mono text-2xl font-black text-white sm:text-3xl">
                  +{stats.coins_earned.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {language === "de" ? "Gesamt im Zeitraum" : "Total earned"}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-sky-500/15 via-surface-900 to-surface-950 p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  {language === "de" ? "Abgeschlossene Trades" : "Trades Completed"}
                </div>
                <p className="mt-2 font-mono text-2xl font-black text-white sm:text-3xl">
                  {stats.trades_completed.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {language === "de" ? "Akzeptierte Tausche" : "Accepted trades"}
                </p>
              </div>

              {scope === "user" ? (
                <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-fuchsia-500/15 via-surface-900 to-surface-950 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                    <Trophy className="h-3.5 w-3.5" />
                    {language === "de" ? "Rang-Veränderung" : "Rank Change"}
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <p className="font-mono text-2xl font-black text-white sm:text-3xl">
                      {stats.current_rank ? `#${stats.current_rank}` : "—"}
                    </p>
                    {stats.rank_change !== null && stats.rank_change !== undefined && (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-xs font-black ${
                          stats.rank_change > 0
                            ? "bg-emerald-500/20 text-emerald-300"
                            : stats.rank_change < 0
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {stats.rank_change > 0 ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : stats.rank_change < 0 ? (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        ) : null}
                        {stats.rank_change > 0 ? `+${stats.rank_change}` : stats.rank_change}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {stats.previous_rank
                      ? language === "de"
                        ? `Vorher #${stats.previous_rank}`
                        : `Previously #${stats.previous_rank}`
                      : language === "de"
                        ? "Aktuelle Rangliste"
                        : "Current leaderboard"}
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-fuchsia-500/15 via-surface-900 to-surface-950 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                    <Users className="h-3.5 w-3.5" />
                    {language === "de" ? "Aktive Spieler" : "Active Players"}
                  </div>
                  <p className="mt-2 font-mono text-2xl font-black text-white sm:text-3xl">
                    {(stats.active_players ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {language === "de" ? "Haben Packs geöffnet" : "Opened packs"}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[260px_1fr]">
              <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-400/20 bg-gradient-to-b from-amber-500/10 via-surface-900 to-surface-950 p-4">
                <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                  <Crown className="h-3.5 w-3.5" />
                  {language === "de" ? "Glücklichster Pull" : "Luckiest Pull"}
                </p>
                {luckiest && luckiestCard && luckiestRarity && luckiestFinish ? (
                  <div className="w-[170px] space-y-2">
                    <CardFace
                      card={luckiestCard}
                      rarity={luckiestRarity}
                      finish={luckiestFinish}
                      mintNumber={luckiest.mint_number > 0 ? luckiest.mint_number : undefined}
                      compact
                    />
                    <div className="text-center text-xs">
                      <p className="truncate font-extrabold text-white">
                        #{luckiest.rank} {luckiest.card_name}
                      </p>
                      <p className="font-mono text-[11px] text-amber-300">
                        {luckiest.points.toLocaleString()} pts
                      </p>
                      {scope === "global" && luckiest.puller_username && (
                        <button
                          type="button"
                          onClick={() => {
                            if (luckiest.puller_user_id) {
                              setOpen(false);
                              openProfile(luckiest.puller_user_id);
                            }
                          }}
                          className="mt-0.5 text-[11px] font-bold text-sky-300 hover:underline"
                        >
                          {language === "de" ? "Gezogen von" : "Pulled by"} {luckiest.puller_username}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-500">
                    {language === "de" ? "Keine Pulls in diesem Zeitraum." : "No pulls recorded in this period."}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    {language === "de" ? "Besondere Pulls" : "Special Pull Highlights"}
                  </h3>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/10 p-3">
                      <p className="font-mono text-xl font-black text-fuchsia-200">
                        {stats.holo_pulls.toLocaleString()}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                        Holo
                      </p>
                    </div>
                    <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-3">
                      <p className="font-mono text-xl font-black text-cyan-200">
                        {stats.bommel_pulls.toLocaleString()}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        Bommel
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-3">
                      <p className="font-mono text-xl font-black text-amber-200">
                        {stats.rare_plus_pulls.toLocaleString()}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {language === "de" ? "Legendär+" : "Legendary+"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    {scope === "user"
                      ? language === "de"
                        ? "Meistgetauschter Freund"
                        : "Most Traded Friend"
                      : language === "de"
                        ? "Aktivster Trader"
                        : "Most Active Trader"}
                  </h3>
                  {stats.most_traded_friend ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        openProfile(stats.most_traded_friend!.user_id);
                      }}
                      className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3.5 py-2.5 text-left transition hover:border-white/15"
                    >
                      <div className="flex items-center gap-2.5">
                        {stats.most_traded_friend.avatar_url ? (
                          <img
                            src={stats.most_traded_friend.avatar_url}
                            alt=""
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-800 text-xs font-bold text-white">
                            {stats.most_traded_friend.username.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span
                          className="text-sm font-black hover:underline"
                          style={{ color: stats.most_traded_friend.name_color ?? "#ffffff" }}
                        >
                          {stats.most_traded_friend.username}
                        </span>
                      </div>
                      <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 font-mono text-xs font-bold text-sky-200">
                        {stats.most_traded_friend.trade_count}{" "}
                        {language === "de" ? "Trades" : "trades"}
                      </span>
                    </button>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      {language === "de" ? "Keine Trades in diesem Zeitraum." : "No trades in this period."}
                    </p>
                  )}
                </div>

                {scope === "global" && stats.top_collector && (
                  <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      {language === "de" ? "Meiste Packs geöffnet" : "Top Pack Opener"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        openProfile(stats.top_collector!.user_id);
                      }}
                      className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3.5 py-2.5 text-left transition hover:border-white/15"
                    >
                      <div className="flex items-center gap-2.5">
                        {stats.top_collector.avatar_url ? (
                          <img
                            src={stats.top_collector.avatar_url}
                            alt=""
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-800 text-xs font-bold text-white">
                            {stats.top_collector.username.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span
                          className="text-sm font-black hover:underline"
                          style={{ color: stats.top_collector.name_color ?? "#ffffff" }}
                        >
                          {stats.top_collector.username}
                        </span>
                      </div>
                      <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-200">
                        {stats.top_collector.packs_opened.toLocaleString()} Packs
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
