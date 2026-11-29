import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Clock, Coins, Flame, Layers, Package, RotateCcw, Search, Sparkles, Trophy, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { collectionService } from "@/services/collectionService";
import { sessionService } from "@/services/sessionService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, ProfileRecord, UserSessionRecord } from "@/types/domain";

interface SessionCardSummary {
  key: string;
  rank: number;
  name: string;
  rarityName: string;
  rarityBg: string;
  rarityText: string;
  finishName: string;
  finishSlug: string;
  count: number;
}

export function UserSessionModal({
  session,
  user,
  catalog,
  isOngoing,
  onClose,
  onReverted,
}: {
  session: UserSessionRecord;
  user: ProfileRecord;
  catalog: CatalogSnapshot;
  isOngoing: boolean;
  onClose: () => void;
  onReverted: () => void;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const locale = language === "de" ? "de-DE" : "en-GB";

  const [cardSearch, setCardSearch] = useState("");
  const [reason, setReason] = useState("");
  const [confirmStep, setConfirmStep] = useState(false);

  const liveStatsQuery = useQuery({
    queryKey: ["user-stats", user.id],
    queryFn: () => collectionService.fetchUserStats(user.id),
    enabled: isOngoing,
  });

  const liveCardsQuery = useQuery({
    queryKey: ["user-cards", user.id],
    queryFn: () => collectionService.fetchUserCards(user.id),
    enabled: isOngoing,
  });

  const revertMutation = useMutation({
    mutationFn: () => sessionService.revertUserToSession(session.id, reason),
    onSuccess: () => {
      pushToast(t("admin.sessionRevertedToast", { name: user.username }), "success");
      onReverted();
      onClose();
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : "Revert failed", "error");
      setConfirmStep(false);
    },
  });

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);

  const displayStats = useMemo(() => {
    if (isOngoing && liveStatsQuery.data) {
      return {
        totalPoints: Math.round(liveStatsQuery.data.total_points),
        uniqueCards: liveStatsQuery.data.unique_cards,
        totalCards: liveStatsQuery.data.total_cards,
        packsOpened: liveStatsQuery.data.packs_opened,
        bommelCoins: user.bommel_coins,
        packsStored: user.packs_stored,
        loginStreak: user.login_streak ?? 0,
      };
    }
    return {
      totalPoints: Math.round(session.snapshot.stats.total_points),
      uniqueCards: session.snapshot.stats.unique_cards,
      totalCards: session.snapshot.stats.total_cards,
      packsOpened: session.snapshot.stats.packs_opened,
      bommelCoins: session.snapshot.bommel_coins,
      packsStored: session.snapshot.packs_stored,
      loginStreak: session.snapshot.login_streak,
    };
  }, [isOngoing, liveStatsQuery.data, user, session.snapshot]);

  const cardRows = useMemo<SessionCardSummary[]>(() => {
    const sourceCards = isOngoing && liveCardsQuery.data ? liveCardsQuery.data : session.snapshot.cards;
    const grouped = new Map<string, SessionCardSummary>();
    for (const copy of sourceCards) {
      const card = cardMap.get(copy.card_id);
      const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
      const finish = finishMap.get(copy.finish_id);
      const key = `${copy.card_id}:${copy.finish_id}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const cfg = (rarity?.style_config ?? {}) as Record<string, string | undefined>;
        grouped.set(key, {
          key,
          rank: card?.rank ?? copy.rank_when_obtained ?? 9999,
          name: card?.name ?? copy.card_id.slice(0, 8),
          rarityName: rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "?",
          rarityBg: cfg.badgeBg ?? "#1e2530",
          rarityText: cfg.badgeText ?? "#cbd5e1",
          finishName: finish ? (language === "de" ? finish.name_de : finish.name_en) : "Normal",
          finishSlug: finish?.slug ?? "normal",
          count: 1,
        });
      }
    }
    const q = cardSearch.trim().toLowerCase();
    return Array.from(grouped.values())
      .filter((r) => !q || r.name.toLowerCase().includes(q) || String(r.rank).includes(q) || `#${r.rank}`.includes(q))
      .sort((a, b) => a.rank - b.rank || a.finishSlug.localeCompare(b.finishSlug));
  }, [isOngoing, liveCardsQuery.data, session.snapshot.cards, cardMap, rarityMap, finishMap, language, cardSearch]);

  const startedLabel = new Date(session.started_at).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
  const endIso = session.ended_at ?? session.last_active_at;
  const endedLabel = new Date(endIso).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "medium",
  });

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-surface-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-white">
                {t("admin.sessionDetailTitle", { name: user.username })}
              </h2>
              {isOngoing ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  {t("admin.sessionOngoing")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                  {t("admin.sessionFinished")}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-amber-400" />
                {t("admin.sessionLoggedIn")}: <strong className="font-mono text-slate-200">{startedLabel}</strong>
              </span>
              <span>
                {isOngoing ? t("admin.sessionLastHeartbeat") : t("admin.sessionEndedAt")}:{" "}
                <strong className="font-mono text-slate-200">{endedLabel}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.07] bg-surface-950 px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
              <Trophy className="h-3 w-3 text-amber-400" /> {t("profile.points")}
            </span>
            <p className="mt-0.5 font-mono text-sm font-black text-white">
              {displayStats.totalPoints.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-surface-950 px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
              <Layers className="h-3 w-3 text-sky-400" /> {t("profile.unique")} / {t("home.cardsOwned")}
            </span>
            <p className="mt-0.5 font-mono text-sm font-black text-white">
              {displayStats.uniqueCards.toLocaleString()} / {displayStats.totalCards.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-surface-950 px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
              <Package className="h-3 w-3 text-orange-400" /> {t("home.packsOpened")}
            </span>
            <p className="mt-0.5 font-mono text-sm font-black text-white">
              {displayStats.packsOpened.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-surface-950 px-3 py-2">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
              <Coins className="h-3 w-3 text-amber-300" /> Coins · Packs · Streak
            </span>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-black text-amber-300">
              <span>{displayStats.bommelCoins.toLocaleString()}</span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-0.5 text-orange-300">
                <Sparkles className="h-3 w-3" /> {displayStats.packsStored}
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-0.5 text-slate-200">
                <Flame className="h-3 w-3 text-amber-400" /> {displayStats.loginStreak}d
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex min-h-0 flex-1 flex-col rounded-xl border border-white/[0.08] bg-surface-950/70 p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              {t("admin.sessionCardsHeading", { count: cardRows.length, copies: displayStats.totalCards })}
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={cardSearch}
                onChange={(e) => setCardSearch(e.target.value)}
                placeholder={t("collection.search")}
                className="w-48 rounded-lg border border-white/10 bg-surface-900 py-1 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>
          </div>

          {cardRows.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">{t("admin.sessionNoCards")}</p>
          ) : (
            <div className="bommel-scroll max-h-64 space-y-1 overflow-y-auto pr-1 text-xs">
              {cardRows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-900/75 px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-10 shrink-0 font-mono text-[11px] font-bold text-amber-300">
                      #{row.rank}
                    </span>
                    <span className="truncate font-semibold text-white">{row.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                      style={{ backgroundColor: row.rarityBg, color: row.rarityText }}
                    >
                      {row.rarityName}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        row.finishSlug === "bommel"
                          ? "border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-200"
                          : row.finishSlug === "holo"
                            ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-200"
                            : "border-white/10 bg-surface-950 text-slate-300"
                      }`}
                    >
                      {row.finishName} ×{row.count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2.5 rounded-xl border border-rose-500/35 bg-rose-950/20 p-3.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <span>{t("admin.revertProfileHeading")}</span>
          </div>
          <p className="text-[11px] text-slate-300">{t("admin.revertProfileHint")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("admin.revertReasonPlaceholder")}
              className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-400/60 focus:outline-none"
            />
            {!confirmStep ? (
              <button
                type="button"
                onClick={() => setConfirmStep(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-600/20 px-3.5 py-2 font-bold text-rose-200 hover:bg-rose-600/35"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t("admin.revertToSessionBtn")}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={revertMutation.isPending}
                  onClick={() => revertMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("admin.confirmRevertBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStep(false)}
                  className="rounded-lg border border-white/10 bg-surface-800 px-3 py-2 text-slate-300 hover:bg-surface-700"
                >
                  {t("bulk.cancel")}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
