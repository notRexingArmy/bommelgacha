import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpen,
  Flame,
  Home,
  Layers,
  LayoutGrid,
  ScrollText,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { canAccessSets, canAccessWrapped } from "@/config/featureFlags";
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
  const viewingEconomy = useUiStore((s) => s.viewingEconomy);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const openFriends = useUiStore((s) => s.openFriends);
  const setRecapModalOpen = useUiStore((s) => s.setRecapModalOpen);
  const setQuestsModalOpen = useUiStore((s) => s.setQuestsModalOpen);
  const language = useUiStore((s) => s.language);
  const navVisibility = useUiStore((s) => s.navVisibility);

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

  const noOverlay = !viewingProfileId && !viewingFriends && !viewingSettings && !viewingUpdates && !viewingEconomy;
  const isTabActive = (tab: NavTab) => noOverlay && activeTab === tab;
  const cardsActive =
    isTabActive("collection") ||
    isTabActive("index") ||
    isTabActive("fusion") ||
    (canAccessSets(profile) && isTabActive("sets"));
  const marketActive = isTabActive("trading") || isTabActive("bounties") || isTabActive("shop");
  const communityActive = isTabActive("leaderboard") || viewingFriends;

  const goTab = (tab: NavTab) => {
    setOpenGroup(null);
    setActiveTab(tab);
  };

  const toggleGroup = (g: MobileGroup) => {
    setOpenGroup((prev) => (prev === g ? null : g));
  };

  type MobileItem = {
    id: string;
    label: string;
    active: boolean;
    icon: React.ReactNode;
    badge?: number;
    onClick: () => void;
  };

  const cardsItems: MobileItem[] = (
    [
      navVisibility.collection
        ? {
            id: "collection",
            label: t("nav.collection"),
            active: isTabActive("collection"),
            icon: <Layers className="h-4 w-4 text-sky-400" />,
            onClick: () => goTab("collection"),
          }
        : null,
      navVisibility.index
        ? {
            id: "index",
            label: t("nav.index"),
            active: isTabActive("index"),
            icon: <BookOpen className="h-4 w-4 text-emerald-400" />,
            onClick: () => goTab("index"),
          }
        : null,
      navVisibility.fusion
        ? {
            id: "fusion",
            label: t("nav.fusion"),
            active: isTabActive("fusion"),
            icon: <Flame className="h-4 w-4 text-amber-400" />,
            onClick: () => goTab("fusion"),
          }
        : null,
      canAccessSets(profile)
        ? {
            id: "sets",
            label: "Sets",
            active: isTabActive("sets"),
            icon: <LayoutGrid className="h-4 w-4 text-fuchsia-400" />,
            onClick: () => goTab("sets"),
          }
        : null,
    ] as Array<MobileItem | null>
  ).filter((x): x is MobileItem => x !== null);

  const marketItems: MobileItem[] = (
    [
      navVisibility.trading
        ? {
            id: "trading",
            label: t("nav.trading"),
            active: isTabActive("trading"),
            icon: <ArrowLeftRight className="h-4 w-4 text-amber-400" />,
            badge: incomingTradeCount > 0 ? incomingTradeCount : undefined,
            onClick: () => goTab("trading"),
          }
        : null,
      navVisibility.bounties
        ? {
            id: "bounties",
            label: language === "de" ? "Kopfgeld" : "Bounties",
            active: isTabActive("bounties"),
            icon: <Target className="h-4 w-4 text-emerald-400" />,
            onClick: () => goTab("bounties"),
          }
        : null,
      navVisibility.shop
        ? {
            id: "shop",
            label: t("nav.shop"),
            active: isTabActive("shop"),
            icon: <ShoppingBag className="h-4 w-4 text-rose-400" />,
            onClick: () => goTab("shop"),
          }
        : null,
    ] as Array<MobileItem | null>
  ).filter((x): x is MobileItem => x !== null);

  const communityItems: MobileItem[] = (
    [
      navVisibility.leaderboard
        ? {
            id: "leaderboard",
            label: t("nav.leaderboard"),
            active: isTabActive("leaderboard"),
            icon: <Trophy className="h-4 w-4 text-amber-400" />,
            onClick: () => goTab("leaderboard"),
          }
        : null,
      navVisibility.friends
        ? {
            id: "friends",
            label: t("nav.friends"),
            active: viewingFriends,
            icon: <Users className="h-4 w-4 text-sky-400" />,
            onClick: () => {
              setOpenGroup(null);
              openFriends();
            },
          }
        : null,
      navVisibility.quests
        ? {
            id: "quests",
            label: "Quests",
            active: false,
            icon: <ScrollText className="h-4 w-4 text-emerald-400" />,
            onClick: () => {
              setOpenGroup(null);
              setQuestsModalOpen(true);
            },
          }
        : null,
      canAccessWrapped(profile)
        ? {
            id: "wrapped",
            label: "Wrapped",
            active: false,
            icon: <Sparkles className="h-4 w-4 text-fuchsia-400" />,
            onClick: () => {
              setOpenGroup(null);
              setRecapModalOpen(true);
            },
          }
        : null,
    ] as Array<MobileItem | null>
  ).filter((x): x is MobileItem => x !== null);

  const activeTrayItems =
    openGroup === "cards"
      ? cardsItems
      : openGroup === "market"
        ? marketItems
        : openGroup === "community"
          ? communityItems
          : [];

  const trayColsClass =
    activeTrayItems.length <= 1
      ? "grid-cols-1"
      : activeTrayItems.length === 2
        ? "grid-cols-2"
        : activeTrayItems.length === 3
          ? "grid-cols-3"
          : "grid-cols-2";

  const slotCount =
    1 +
    (cardsItems.length > 0 ? 1 : 0) +
    (marketItems.length > 0 ? 1 : 0) +
    (communityItems.length > 0 ? 1 : 0) +
    (isReviewer ? 1 : 0);

  const barGridColsClass =
    slotCount <= 1
      ? "grid-cols-1"
      : slotCount === 2
        ? "grid-cols-2"
        : slotCount === 3
          ? "grid-cols-3"
          : slotCount === 4
            ? "grid-cols-4"
            : "grid-cols-5";

  return (
    <div
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-40 md:hidden"
    >
      {openGroup && activeTrayItems.length > 1 && (
        <div
          className="mx-3 mb-2 rounded-2xl border border-white/15 bg-[#16171f]/95 p-2 shadow-2xl backdrop-blur-lg"
        >
          <div className={`grid gap-1.5 ${trayColsClass}`}>
            {activeTrayItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold transition ${
                  item.active
                    ? "bg-white/10 text-white"
                    : "bg-surface-900/80 text-slate-300"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {(item.badge ?? 0) > 0 && (
                  <span className="absolute right-2 top-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black text-surface-950">
                    {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <nav
        className="mobile-bottom-bar-nav border-t border-white/10 bg-[#101116]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-md"
      >
        <div className={`grid gap-1 ${barGridColsClass}`}>
          <button
            type="button"
            onClick={() => goTab("home")}
            className={`mobile-bottom-bar-btn flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
              isTabActive("home") ? "bg-white/10 text-amber-300" : "text-slate-400"
            }`}
          >
            <Home className="h-4 w-4" />
            <span>{t("nav.home")}</span>
          </button>

          {cardsItems.length > 0 && (
            <button
              type="button"
              onClick={() => (cardsItems.length === 1 ? cardsItems[0].onClick() : toggleGroup("cards"))}
              className={`mobile-bottom-bar-btn flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
                cardsActive || openGroup === "cards" ? "bg-white/10 text-amber-300" : "text-slate-400"
              }`}
            >
              {cardsItems.length === 1 ? cardsItems[0].icon : <Layers className="h-4 w-4" />}
              <span>{cardsItems.length === 1 ? cardsItems[0].label : t("nav.cardsGroup")}</span>
            </button>
          )}

          {marketItems.length > 0 && (
            <button
              type="button"
              onClick={() => (marketItems.length === 1 ? marketItems[0].onClick() : toggleGroup("market"))}
              className={`mobile-bottom-bar-btn relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
                marketActive || openGroup === "market" ? "bg-white/10 text-amber-300" : "text-slate-400"
              }`}
            >
              {marketItems.length === 1 ? marketItems[0].icon : <ArrowLeftRight className="h-4 w-4" />}
              <span>{marketItems.length === 1 ? marketItems[0].label : t("nav.marketGroup")}</span>
              {navVisibility.trading && incomingTradeCount > 0 && (
                <span className="absolute right-2 top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black leading-none text-surface-950">
                  {incomingTradeCount > 99 ? "99+" : incomingTradeCount}
                </span>
              )}
            </button>
          )}

          {communityItems.length > 0 && (
            <button
              type="button"
              onClick={() =>
                communityItems.length === 1 ? communityItems[0].onClick() : toggleGroup("community")
              }
              className={`mobile-bottom-bar-btn flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
                communityActive || openGroup === "community" ? "bg-white/10 text-amber-300" : "text-slate-400"
              }`}
            >
              {communityItems.length === 1 ? communityItems[0].icon : <Users className="h-4 w-4" />}
              <span>{communityItems.length === 1 ? communityItems[0].label : t("nav.communityGroup")}</span>
            </button>
          )}

          {isReviewer && (
            <button
              type="button"
              onClick={() => goTab("admin")}
              className={`mobile-bottom-bar-btn relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition ${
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
