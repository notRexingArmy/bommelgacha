import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Flame,
  Home,
  Layers,
  ScrollText,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { canAccessWrapped } from "@/config/featureFlags";
import { GAME_CONFIG } from "@/config/gameConfig";
import { useClickOutside } from "@/hooks/useClickOutside";
import { cardRequestService } from "@/services/cardRequestService";
import { gachaService } from "@/services/gachaService";
import { liveEventService } from "@/services/liveEventService";
import { mobileNotificationService } from "@/services/mobileNotificationService";
import { questService } from "@/services/questService";
import { tradeService } from "@/services/tradeService";
import { useToastStore } from "@/stores/toastStore";
import { LAYOUT_WIDTH_CLASS, useUiStore, type NavTab } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { AvatarDropdown } from "./AvatarDropdown";
import { NotificationBell } from "./NotificationBell";

type NavGroupId = "cards" | "market" | "community";

function formatShortCountdown(targetIso: string, nowMs: number): string {
  const diffMs = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins < 60) return `${Math.max(1, totalMins)}m`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function TopNav({ profile, onSignedOut }: { profile: ProfileRecord; onSignedOut: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const activeTab = useUiStore((s) => s.activeTab);
  const viewingProfileId = useUiStore((s) => s.viewingProfileId);
  const viewingFriends = useUiStore((s) => s.viewingFriends);
  const viewingSettings = useUiStore((s) => s.viewingSettings);
  const viewingUpdates = useUiStore((s) => s.viewingUpdates);
  const historyIndex = useUiStore((s) => s.historyIndex);
  const historyLength = useUiStore((s) => s.history.length);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const openFriends = useUiStore((s) => s.openFriends);
  const setRecapModalOpen = useUiStore((s) => s.setRecapModalOpen);
  const setQuestsModalOpen = useUiStore((s) => s.setQuestsModalOpen);
  const language = useUiStore((s) => s.language);
  const layoutWidth = useUiStore((s) => s.layoutWidth);
  const goBack = useUiStore((s) => s.goBack);
  const goForward = useUiStore((s) => s.goForward);

  const [openGroup, setOpenGroup] = useState<NavGroupId | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  useClickOutside(navRef, openGroup !== null, () => setOpenGroup(null));

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyLength - 1;

  const packStatus = useQuery({
    queryKey: ["pack-status", profile.id],
    queryFn: () => gachaService.getPackStatus(),
    staleTime: 1000 * 30,
  });

  const isReviewer = profile.role === "admin" || profile.role === "helper";

  const pendingRequestsQuery = useQuery({
    queryKey: ["pending-card-requests-count"],
    queryFn: () => cardRequestService.getPendingCount(),
    enabled: isReviewer,
    staleTime: 1000 * 120,
  });

  const pendingRequestCount = pendingRequestsQuery.data ?? 0;

  const incomingTradesQuery = useQuery({
    queryKey: ["incoming-trades-count", profile.id],
    queryFn: () => tradeService.getIncomingPendingCount(profile.id),
    staleTime: 1000 * 120,
  });

  const incomingTradeCount = incomingTradesQuery.data ?? 0;

  const questsQuery = useQuery({
    queryKey: ["my-quests", profile.id],
    queryFn: () => questService.fetchMyQuests(),
    staleTime: 1000 * 60 * 3,
  });

  const claimableQuestCount =
    (questsQuery.data?.daily ?? []).filter((q) => !q.claimed && q.progress >= q.target).length +
    (questsQuery.data?.weekly ?? []).filter((q) => !q.claimed && q.progress >= q.target).length;

  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenEventIdsRef = useRef<Set<string> | null>(null);
  const lastTriggerCheckRef = useRef<string | null>(null);

  const liveEventsQuery = useQuery({
    queryKey: ["live-events"],
    queryFn: () => liveEventService.listActiveEvents(),
    staleTime: 1000 * 30,
  });

  const autoEventQuery = useQuery({
    queryKey: ["auto-event-status"],
    queryFn: () => liveEventService.getAutoEventStatus(),
    staleTime: 1000 * 30,
  });

  const activeLiveEvents = (liveEventsQuery.data ?? []).filter((ev) => new Date(ev.ends_at).getTime() > nowMs);
  const currentLiveEvent = activeLiveEvents[0] ?? null;
  const autoEventCfg = autoEventQuery.data;

  const packSpeedMult = activeLiveEvents.reduce(
    (max, ev) => Math.max(max, Number(ev.pack_regen_multiplier) || 1),
    1,
  );
  const effectiveRegenSeconds = Math.max(10, Math.round(GAME_CONFIG.PACK_REGEN_SECONDS / packSpeedMult));
  const baseStoredPacks = packStatus.data?.packs_stored ?? profile.packs_stored;
  const packCap = packStatus.data?.pack_cap ?? 10;
  const lastRegenIso = packStatus.data?.last_pack_regen_at ?? profile.last_pack_regen_at;
  const nextPackInSeconds = packStatus.data?.next_pack_in_seconds;

  const elapsedSinceRegenSec = lastRegenIso
    ? Math.max(0, Math.floor((nowMs - new Date(lastRegenIso).getTime()) / 1000))
    : 0;
  const optimisticGained = Math.floor(elapsedSinceRegenSec / effectiveRegenSeconds);
  const packsStored =
    baseStoredPacks >= packCap ? packCap : Math.min(packCap, baseStoredPacks + optimisticGained);

  useEffect(() => {
    if (baseStoredPacks >= packCap) return;
    const waitSeconds =
      typeof nextPackInSeconds === "number" && nextPackInSeconds > 0
        ? Math.min(nextPackInSeconds, effectiveRegenSeconds)
        : effectiveRegenSeconds;
    const id = window.setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: ["pack-status", profile.id] });
    }, (waitSeconds + 1) * 1000);
    return () => window.clearTimeout(id);
  }, [baseStoredPacks, packCap, nextPackInSeconds, effectiveRegenSeconds, lastRegenIso, profile.id, queryClient]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!currentLiveEvent) return;
    const endMs = new Date(currentLiveEvent.ends_at).getTime();
    const delayMs = Math.max(100, endMs - Date.now() + 150);
    if (delayMs > 86_400_000) return;
    const id = window.setTimeout(() => {
      setNowMs(Date.now());
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status", profile.id] });
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [currentLiveEvent, profile.id, queryClient]);

  useEffect(() => {
    const cfg = autoEventQuery.data;
    if (!cfg) return;
    if (cfg.triggered) {
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
    }
    if (
      cfg.enabled &&
      cfg.next_trigger_at &&
      new Date(cfg.next_trigger_at).getTime() <= nowMs &&
      lastTriggerCheckRef.current !== cfg.next_trigger_at
    ) {
      lastTriggerCheckRef.current = cfg.next_trigger_at;
      void queryClient.invalidateQueries({ queryKey: ["auto-event-status"] });
    }
  }, [autoEventQuery.data, nowMs, queryClient]);

  useEffect(() => {
    const list = liveEventsQuery.data;
    if (!list) return;
    if (seenEventIdsRef.current === null) {
      seenEventIdsRef.current = new Set(list.map((ev) => ev.id));
      return;
    }
    const newlyStarted = list.filter((ev) => !seenEventIdsRef.current!.has(ev.id));
    for (const ev of list) {
      seenEventIdsRef.current.add(ev.id);
    }
    if (newlyStarted.length > 0) {
      const ev = newlyStarted[0];
      const title = language === "de" ? ev.title_de : ev.title_en;
      const desc = (language === "de" ? ev.description_de : ev.description_en) || title;
      pushToast(
        language === "de" ? `Live Event gestartet: ${title}` : `Live Event started: ${title}`,
        "info",
      );
      if (isMobilePlatform()) {
        if (useUiStore.getState().mobilePushEvents) {
          void mobileNotificationService.sendMobileNotification({
            title: language === "de" ? `Live Event: ${title}` : `Live Event: ${title}`,
            body: desc,
          });
        }
      } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification("Bommel Gacha — Live Event!", { body: title });
        } catch {
        }
      }
    }
  }, [liveEventsQuery.data, language, pushToast]);

  const noOverlay = !viewingProfileId && !viewingFriends && !viewingSettings && !viewingUpdates;
  const isTabActive = (tab: NavTab) => noOverlay && activeTab === tab;
  const cardsActive = isTabActive("collection") || isTabActive("index") || isTabActive("fusion");
  const marketActive = isTabActive("trading") || isTabActive("bounties") || isTabActive("shop");
  const communityActive = isTabActive("leaderboard") || viewingFriends;

  const goTab = (tab: NavTab) => {
    setOpenGroup(null);
    setActiveTab(tab);
  };

  const toggleGroup = (group: NavGroupId) => {
    setOpenGroup((prev) => (prev === group ? null : group));
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.07] bg-[#101116]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className={`mx-auto flex w-full ${LAYOUT_WIDTH_CLASS[layoutWidth]} items-center justify-between gap-2 px-3 py-2 md:gap-4 md:px-6 md:py-2.5`}>
        <div className="flex items-center gap-2 md:gap-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={goBack}
              title={t("nav.back")}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 transition hover:bg-surface-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={goForward}
              title={t("nav.forward")}
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 transition hover:bg-surface-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 md:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => goTab("home")}
            className="flex items-center gap-2 text-left"
          >
            <img
              src="/app-icon.png"
              alt="Bommel Gacha"
              draggable={false}
              className="h-7 w-7 rounded-lg object-contain shadow"
            />
            <span className="hidden text-sm font-black tracking-tight text-white sm:inline">
              Bommel <span className="text-amber-400">Gacha</span>
            </span>
          </button>

          <nav ref={navRef} className="hidden flex-wrap items-center gap-1 md:flex">
            <button
              type="button"
              onClick={() => goTab("home")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                isTabActive("home")
                  ? "bg-white/10 text-white"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              <span>{t("nav.home")}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleGroup("cards")}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  cardsActive || openGroup === "cards"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <span>{t("nav.cardsGroup")}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${openGroup === "cards" ? "rotate-180" : ""}`}
                />
              </button>

              {openGroup === "cards" && (
                <div className="absolute left-0 z-50 mt-2 w-44 rounded-xl border border-white/10 bg-[#181920] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => goTab("collection")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("collection")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5 text-sky-400" />
                    <span>{t("nav.collection")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goTab("index")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("index")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{t("nav.index")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goTab("fusion")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("fusion")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    <span>{t("nav.fusion")}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleGroup("market")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  marketActive || openGroup === "market"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <span>{t("nav.marketGroup")}</span>
                {incomingTradeCount > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black leading-none text-surface-950">
                    {incomingTradeCount > 99 ? "99+" : incomingTradeCount}
                  </span>
                )}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${openGroup === "market" ? "rotate-180" : ""}`}
                />
              </button>

              {openGroup === "market" && (
                <div className="absolute left-0 z-50 mt-2 w-44 rounded-xl border border-white/10 bg-[#181920] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => goTab("trading")}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("trading")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-amber-400" />
                      <span>{t("nav.trading")}</span>
                    </span>
                    {incomingTradeCount > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black leading-none text-surface-950">
                        {incomingTradeCount > 99 ? "99+" : incomingTradeCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => goTab("bounties")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("bounties")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Target className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{language === "de" ? "Kopfgeld-Tafel" : "Bounty Board"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goTab("shop")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("shop")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <ShoppingBag className="h-3.5 w-3.5 text-rose-400" />
                    <span>{t("nav.shop")}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleGroup("community")}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  communityActive || openGroup === "community"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <span>{t("nav.communityGroup")}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${openGroup === "community" ? "rotate-180" : ""}`}
                />
              </button>

              {openGroup === "community" && (
                <div className="absolute left-0 z-50 mt-2 w-44 rounded-xl border border-white/10 bg-[#181920] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => goTab("leaderboard")}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      isTabActive("leaderboard")
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 text-amber-400" />
                    <span>{t("nav.leaderboard")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenGroup(null);
                      openFriends();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      viewingFriends
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 text-sky-400" />
                    <span>{t("nav.friends")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenGroup(null);
                      setQuestsModalOpen(true);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ScrollText className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{language === "de" ? "Quests" : "Quests"}</span>
                    </span>
                    {claimableQuestCount > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 font-mono text-[10px] font-black leading-none text-surface-950">
                        {claimableQuestCount}
                      </span>
                    )}
                  </button>
                  {canAccessWrapped(profile) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenGroup(null);
                        setRecapModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
                      <span>{language === "de" ? "Wrapped / Rückblick" : "Wrapped / Recap"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {isReviewer && (
              <button
                type="button"
                onClick={() => goTab("admin")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isTabActive("admin")
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <Shield className="h-3.5 w-3.5 text-amber-400" />
                <span>{profile.role === "helper" ? t("nav.helper") : t("nav.admin")}</span>
                {pendingRequestCount > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black leading-none text-surface-950">
                    {pendingRequestCount > 99 ? "99+" : pendingRequestCount}
                  </span>
                )}
              </button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 md:gap-2">
          {currentLiveEvent ? (
            <button
              type="button"
              onClick={() => goTab("home")}
              title={language === "de" ? currentLiveEvent.title_de : currentLiveEvent.title_en}
              className="hidden h-8 items-center gap-1 rounded-full border border-fuchsia-400/50 bg-fuchsia-500/20 px-2.5 text-[11px] font-bold text-fuchsia-200 transition hover:bg-fuchsia-500/30 sm:inline-flex"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-fuchsia-300" />
              <span className="font-mono">
                LIVE · {formatShortCountdown(currentLiveEvent.ends_at, nowMs)}
              </span>
            </button>
          ) : autoEventCfg?.enabled && autoEventCfg.next_trigger_at ? (
            <button
              type="button"
              onClick={() => goTab("home")}
              title={
                language === "de"
                  ? "Zeit bis zum nächsten automatischen Event"
                  : "Time until next automatic event"
              }
              className="hidden h-8 items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 sm:inline-flex"
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <span className="font-mono">
                {language === "de" ? "Event" : "Event"} ·{" "}
                {formatShortCountdown(autoEventCfg.next_trigger_at, nowMs)}
              </span>
            </button>
          ) : null}

          {claimableQuestCount > 0 && (
            <button
              type="button"
              onClick={() => setQuestsModalOpen(true)}
              title={
                language === "de"
                  ? `${claimableQuestCount} Quest-Belohnung(en) abholbereit`
                  : `${claimableQuestCount} quest reward(s) ready to claim`
              }
              className="relative inline-flex h-8 items-center gap-1 rounded-full border border-emerald-400/55 bg-emerald-500/20 px-2.5 text-[11px] font-extrabold text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.25)] transition hover:bg-emerald-500/30"
            >
              <ScrollText className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span className="font-mono">{claimableQuestCount}</span>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
            </button>
          )}

          <button
            type="button"
            onClick={() => goTab("shop")}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/25 md:gap-1.5 md:px-3 md:text-xs"
          >
            <Coins className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono">{profile.bommel_coins.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => goTab("home")}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/10 bg-surface-800 px-2.5 text-[11px] font-bold text-slate-100 transition hover:bg-surface-700 md:gap-1.5 md:px-3 md:text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <span className="font-mono">
              {packsStored}/{packCap}
            </span>
          </button>

          <NotificationBell userId={profile.id} />
          <AvatarDropdown
            profile={profile}
            packsStored={packsStored}
            packCap={packCap}
            onSignedOut={onSignedOut}
          />
        </div>
      </div>
    </header>
  );
}
