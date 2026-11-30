import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { canAccessWrapped } from "@/config/featureFlags";
import { useClickOutside } from "@/hooks/useClickOutside";
import { cardRequestService } from "@/services/cardRequestService";
import { gachaService } from "@/services/gachaService";
import { tradeService } from "@/services/tradeService";
import { useUiStore, type NavTab } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { AvatarDropdown } from "./AvatarDropdown";
import { NotificationBell } from "./NotificationBell";

type NavGroupId = "cards" | "market" | "community";

export function TopNav({ profile, onSignedOut }: { profile: ProfileRecord; onSignedOut: () => void }) {
  const { t } = useTranslation();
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
  const packsStored = packStatus.data?.packs_stored ?? profile.packs_stored;
  const packCap = packStatus.data?.pack_cap ?? 10;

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
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-3 py-2 md:gap-4 md:px-6 md:py-2.5">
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
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <ScrollText className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{language === "de" ? "Quests" : "Quests"}</span>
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
