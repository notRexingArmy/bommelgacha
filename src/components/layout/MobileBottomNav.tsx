import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpen,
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
import { tradeService } from "@/services/tradeService";
import { useUiStore, type NavTab } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

type MobileGroup = "cards" | "market" | "community";

export function MobileBottomNav({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const activeTab = useUiStore((s) => s.activeTab);
  const viewingProfileId = useUiStore((s) => s.viewingProfileId);
  const viewingFriends = useUiStore((s) => s.viewingFriends);
  const viewingSettings = useUiStore((s) => s.viewingSettings);
  const viewingUpdates = useUiStore((s) => s.viewingUpdates);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const openFriends = useUiStore((s) => s.openFriends);
  const setRecapModalOpen = useUiStore((s) => s.setRecapModalOpen);
  const setQuestsModalOpen = useUiStore((s) => s.setQuestsModalOpen);
  const language = useUiStore((s) => s.language);

  const [openGroup, setOpenGroup] = useState<MobileGroup | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  useClickOutside(barRef, openGroup !== null, () => setOpenGroup(null));

  const isReviewer = profile.role === "admin" || profile.role === "helper";

  const pendingRequestsQuery = useQuery({
    queryKey: ["pending-card-requests-count"],
    queryFn: () => cardRequestService.getPendingCount(),
    enabled: isReviewer,
    staleTime: 1000 * 120,
  });

  const incomingTradesQuery = useQuery({
    queryKey: ["incoming-trades-count", profile.id],
    queryFn: () => tradeService.getIncomingPendingCount(profile.id),
    staleTime: 1000 * 120,
  });

  const pendingRequestCount = pendingRequestsQuery.data ?? 0;
  const incomingTradeCount = incomingTradesQuery.data ?? 0;

  const noOverlay = !viewingProfileId && !viewingFriends && !viewingSettings && !viewingUpdates;
  const isTabActive = (tab: NavTab) => noOverlay && activeTab === tab;
  const cardsActive = isTabActive("collection") || isTabActive("index") || isTabActive("fusion");
  const marketActive = isTabActive("trading") || isTabActive("bounties") || isTabActive("shop");
  const communityActive = isTabActive("leaderboard") || viewingFriends;

  const goTab = (tab: NavTab) => {
    setOpenGroup(null);
    setActiveTab(tab);
  };

  const toggleGroup = (g: MobileGroup) => {
    setOpenGroup((prev) => (prev === g ? null : g));
  };

  return (
    <div
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-40 md:hidden"
    >
      {openGroup && (
        <div className="mx-3 mb-2 rounded-2xl border border-white/15 bg-[#16171f]/95 p-2 shadow-2xl backdrop-blur-lg">
          {openGroup === "cards" && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => goTab("collection")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("collection")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <Layers className="h-4 w-4 text-sky-400" />
                <span>{t("nav.collection")}</span>
              </button>
              <button
                type="button"
                onClick={() => goTab("index")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("index")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <span>{t("nav.index")}</span>
              </button>
              <button
                type="button"
                onClick={() => goTab("fusion")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("fusion")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <Flame className="h-4 w-4 text-amber-400" />
                <span>{t("nav.fusion")}</span>
              </button>
            </div>
          )}

          {openGroup === "market" && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => goTab("trading")}
                className={`relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("trading")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <ArrowLeftRight className="h-4 w-4 text-amber-400" />
                <span>{t("nav.trading")}</span>
                {incomingTradeCount > 0 && (
                  <span className="absolute right-2 top-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black text-surface-950">
                    {incomingTradeCount > 99 ? "99+" : incomingTradeCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => goTab("bounties")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("bounties")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <Target className="h-4 w-4 text-emerald-400" />
                <span>{language === "de" ? "Kopfgeld" : "Bounties"}</span>
              </button>
              <button
                type="button"
                onClick={() => goTab("shop")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("shop")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <ShoppingBag className="h-4 w-4 text-rose-400" />
                <span>{t("nav.shop")}</span>
              </button>
            </div>
          )}

          {openGroup === "community" && (
            <div className={`grid gap-1.5 ${canAccessWrapped(profile) ? "grid-cols-2" : "grid-cols-3"}`}>
              <button
                type="button"
                onClick={() => goTab("leaderboard")}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  isTabActive("leaderboard")
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <Trophy className="h-4 w-4 text-amber-400" />
                <span>{t("nav.leaderboard")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenGroup(null);
                  openFriends();
                }}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  viewingFriends
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                <Users className="h-4 w-4 text-sky-400" />
                <span>{t("nav.friends")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenGroup(null);
                  setQuestsModalOpen(true);
                }}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-surface-900/80 px-2 py-2.5 text-xs font-bold text-slate-300 transition hover:text-white"
              >
                <ScrollText className="h-4 w-4 text-emerald-400" />
                <span>Quests</span>
              </button>
              {canAccessWrapped(profile) && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenGroup(null);
                    setRecapModalOpen(true);
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-xl bg-surface-900/80 px-2 py-2.5 text-xs font-bold text-slate-300 transition hover:text-white"
                >
                  <Sparkles className="h-4 w-4 text-fuchsia-400" />
                  <span>Wrapped</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <nav
        className="border-t border-white/10 bg-[#101116]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-md"
      >
        <div className={`grid gap-1 ${isReviewer ? "grid-cols-5" : "grid-cols-4"}`}>
          <button
            type="button"
            onClick={() => goTab("home")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
              isTabActive("home") ? "bg-white/10 text-amber-300" : "text-slate-400"
            }`}
          >
            <Home className="h-4 w-4" />
            <span>{t("nav.home")}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleGroup("cards")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
              cardsActive || openGroup === "cards" ? "bg-white/10 text-amber-300" : "text-slate-400"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>{t("nav.cardsGroup")}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleGroup("market")}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
              marketActive || openGroup === "market" ? "bg-white/10 text-amber-300" : "text-slate-400"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span>{t("nav.marketGroup")}</span>
            {incomingTradeCount > 0 && (
              <span className="absolute right-2 top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black leading-none text-surface-950">
                {incomingTradeCount > 99 ? "99+" : incomingTradeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleGroup("community")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
              communityActive || openGroup === "community" ? "bg-white/10 text-amber-300" : "text-slate-400"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>{t("nav.communityGroup")}</span>
          </button>

          {isReviewer && (
            <button
              type="button"
              onClick={() => goTab("admin")}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
                isTabActive("admin") ? "bg-white/10 text-amber-300" : "text-slate-400"
              }`}
            >
              <Shield className="h-4 w-4" />
              <span>{profile.role === "helper" ? t("nav.helper") : t("nav.admin")}</span>
              {pendingRequestCount > 0 && (
                <span className="absolute right-2 top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black leading-none text-surface-950">
                  {pendingRequestCount > 99 ? "99+" : pendingRequestCount}
                </span>
              )}
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
