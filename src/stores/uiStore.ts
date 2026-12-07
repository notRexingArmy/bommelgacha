import { create } from "zustand";
import i18n from "@/i18n";
import type { AppLanguage, CollectionLayout } from "@/types/domain";
import { useTradeDraftStore } from "./tradeDraftStore";

export type NavTab = "home" | "collection" | "index" | "fusion" | "sets" | "leaderboard" | "trading" | "bounties" | "shop" | "admin";

export type LayoutWidthMode = "small" | "normal" | "large";

export const LAYOUT_WIDTH_CLASS: Record<LayoutWidthMode, string> = {
  small: "max-w-[1160px]",
  normal: "max-w-[1440px]",
  large: "max-w-[1920px]",
};

export type HomeSectionKey =
  | "recentlyCollected"
  | "yourRarest"
  | "featuredTop"
  | "recentTrades"
  | "rarePulls";

export type HomeSectionsConfig = Record<HomeSectionKey, boolean>;

export type NavVisibilityKey =
  | "collection"
  | "index"
  | "fusion"
  | "trading"
  | "bounties"
  | "shop"
  | "leaderboard"
  | "friends"
  | "quests"
  | "eventPill"
  | "coinsPill"
  | "packsPill";

export type NavVisibilityConfig = Record<NavVisibilityKey, boolean>;

const DEFAULT_NAV_VISIBILITY: NavVisibilityConfig = {
  collection: true,
  index: true,
  fusion: true,
  trading: true,
  bounties: true,
  shop: true,
  leaderboard: true,
  friends: true,
  quests: true,
  eventPill: true,
  coinsPill: true,
  packsPill: true,
};

function loadNavVisibility(): NavVisibilityConfig {
  try {
    const raw = localStorage.getItem("bommel_nav_visibility_v1");
    if (!raw) return { ...DEFAULT_NAV_VISIBILITY };
    const parsed = JSON.parse(raw) as Partial<Record<NavVisibilityKey, unknown>>;
    return {
      collection: parsed.collection !== false,
      index: parsed.index !== false,
      fusion: parsed.fusion !== false,
      trading: parsed.trading !== false,
      bounties: parsed.bounties !== false,
      shop: parsed.shop !== false,
      leaderboard: parsed.leaderboard !== false,
      friends: parsed.friends !== false,
      quests: parsed.quests !== false,
      eventPill: parsed.eventPill !== false,
      coinsPill: parsed.coinsPill !== false,
      packsPill: parsed.packsPill !== false,
    };
  } catch {
    return { ...DEFAULT_NAV_VISIBILITY };
  }
}

const DEFAULT_HOME_SECTIONS: HomeSectionsConfig = {
  recentlyCollected: true,
  yourRarest: true,
  featuredTop: true,
  recentTrades: true,
  rarePulls: true,
};

function loadHomeSections(): HomeSectionsConfig {
  try {
    const raw = localStorage.getItem("bommel_home_sections_v1");
    if (!raw) return { ...DEFAULT_HOME_SECTIONS };
    const parsed = JSON.parse(raw) as Partial<Record<HomeSectionKey, unknown>>;
    return {
      recentlyCollected: parsed.recentlyCollected !== false,
      yourRarest: parsed.yourRarest !== false,
      featuredTop: parsed.featuredTop !== false,
      recentTrades: parsed.recentTrades !== false,
      rarePulls: parsed.rarePulls !== false,
    };
  } catch {
    return { ...DEFAULT_HOME_SECTIONS };
  }
}

export interface RouteSnapshot {
  activeTab: NavTab;
  viewingSettings: boolean;
  viewingUpdates: boolean;
  viewingEconomy: boolean;
  viewingFriends: boolean;
  viewingProfileId: string | null;
  viewingCollectionUserId: string | null;
}

const INITIAL_ROUTE: RouteSnapshot = {
  activeTab: "home",
  viewingSettings: false,
  viewingUpdates: false,
  viewingEconomy: false,
  viewingFriends: false,
  viewingProfileId: null,
  viewingCollectionUserId: null,
};

function routesEqual(a: RouteSnapshot, b: RouteSnapshot): boolean {
  return (
    a.activeTab === b.activeTab &&
    a.viewingSettings === b.viewingSettings &&
    a.viewingUpdates === b.viewingUpdates &&
    a.viewingEconomy === b.viewingEconomy &&
    a.viewingFriends === b.viewingFriends &&
    a.viewingProfileId === b.viewingProfileId &&
    a.viewingCollectionUserId === b.viewingCollectionUserId
  );
}

function navigateTo(
  state: Pick<UiState, "history" | "historyIndex">,
  next: RouteSnapshot,
): Partial<UiState> {
  const current = state.history[state.historyIndex];
  if (current && routesEqual(current, next)) {
    return next;
  }
  const trimmed = state.history.slice(0, state.historyIndex + 1);
  trimmed.push(next);
  const capped = trimmed.length > 50 ? trimmed.slice(trimmed.length - 50) : trimmed;
  return {
    ...next,
    history: capped,
    historyIndex: capped.length - 1,
  };
}

interface UiState {
  language: AppLanguage;
  soundEnabled: boolean;
  soundVolume: number;
  defaultCollectionLayout: CollectionLayout;
  layoutWidth: LayoutWidthMode;
  mobileTopBarOffset: number;
  mobileBottomBarOffset: number;
  reducedMotion: boolean;
  showStreakPopup: boolean;
  showTaskbarPackBadge: boolean;
  mobilePushPacksFull: boolean;
  mobilePushEvents: boolean;
  mobilePushRarePulls: boolean;
  mobilePushTradeRequests: boolean;
  confirmShopPurchase: boolean;
  confirmTop3MintFusion: boolean;
  confirmTradeAccept: boolean;
  tradeDockHoverExpand: boolean;
  csgoPackAnimation: boolean;
  homeSections: HomeSectionsConfig;
  navVisibility: NavVisibilityConfig;
  shopPackBuyQty: number;
  acceptingTrades: boolean;
  activeTab: NavTab;
  viewingSettings: boolean;
  viewingUpdates: boolean;
  viewingEconomy: boolean;
  loginStreakModalOpen: boolean;
  redeemModalOpen: boolean;
  cardRequestModalOpen: boolean;
  bugReportModalOpen: boolean;
  recapModalOpen: boolean;
  questsModalOpen: boolean;
  debugExitModalOpen: boolean;
  debugSimulateUndiscoveredSecret: boolean;
  debugDinoInvincible: boolean;
  viewingFriends: boolean;
  viewingProfileId: string | null;
  viewingProfileBadgeFamily: string | null;
  viewingCollectionUserId: string | null;
  history: RouteSnapshot[];
  historyIndex: number;
  setLanguage: (lang: AppLanguage) => void;
  setSoundEnabled: (value: boolean) => void;
  setSoundVolume: (volume: number) => void;
  setDefaultCollectionLayout: (layout: CollectionLayout) => void;
  setLayoutWidth: (mode: LayoutWidthMode) => void;
  setMobileTopBarOffset: (offset: number) => void;
  setMobileBottomBarOffset: (offset: number) => void;
  resetMobileBarOffsets: () => void;
  toggleSound: () => void;
  toggleReducedMotion: () => void;
  setShowStreakPopup: (value: boolean) => void;
  setShowTaskbarPackBadge: (value: boolean) => void;
  setMobilePushPacksFull: (value: boolean) => void;
  setMobilePushEvents: (value: boolean) => void;
  setMobilePushRarePulls: (value: boolean) => void;
  setMobilePushTradeRequests: (value: boolean) => void;
  setConfirmShopPurchase: (value: boolean) => void;
  setConfirmTop3MintFusion: (value: boolean) => void;
  setConfirmTradeAccept: (value: boolean) => void;
  setTradeDockHoverExpand: (value: boolean) => void;
  setCsgoPackAnimation: (value: boolean) => void;
  setHomeSectionVisible: (key: HomeSectionKey, visible: boolean) => void;
  setNavItemVisible: (key: NavVisibilityKey, visible: boolean) => void;
  resetNavVisibility: () => void;
  setShopPackBuyQty: (qty: number) => void;
  setAcceptingTrades: (value: boolean) => void;
  setActiveTab: (tab: NavTab) => void;
  openSettings: () => void;
  openUpdates: () => void;
  openEconomy: () => void;
  setLoginStreakModalOpen: (open: boolean) => void;
  setRedeemModalOpen: (open: boolean) => void;
  setCardRequestModalOpen: (open: boolean) => void;
  setDebugExitModalOpen: (open: boolean) => void;
  setDebugSimulateUndiscoveredSecret: (value: boolean) => void;
  setDebugDinoInvincible: (value: boolean) => void;
  setFriendsModalOpen: (open: boolean) => void;
  openFriends: () => void;
  setBugReportModalOpen: (open: boolean) => void;
  setRecapModalOpen: (open: boolean) => void;
  setQuestsModalOpen: (open: boolean) => void;
  openProfile: (userId: string) => void;
  openProfileBadge: (userId: string, familyId: string) => void;
  clearProfileBadgeFocus: () => void;
  openUserCollection: (userId: string) => void;
  startTradeWith: (partnerId: string) => void;
  goBack: () => void;
  goForward: () => void;
}

const storedVol = Number(localStorage.getItem("bommel_volume"));
const storedPackQty = Number(localStorage.getItem("bommel_shop_pack_qty"));
const storedLayout = localStorage.getItem("bommel_layout");
const initialCollectionLayout: CollectionLayout =
  storedLayout === "large" || storedLayout === "list" ? storedLayout : "compact";
const storedLayoutWidth = localStorage.getItem("bommel_layout_width");
const initialLayoutWidth: LayoutWidthMode =
  storedLayoutWidth === "small" || storedLayoutWidth === "large" ? storedLayoutWidth : "normal";
const storedMobileTopOffset = Number(localStorage.getItem("bommel_mobile_top_offset"));
const initialMobileTopOffset = Number.isFinite(storedMobileTopOffset)
  ? Math.max(-12, Math.min(64, Math.round(storedMobileTopOffset)))
  : 0;
const storedMobileBottomOffset = Number(localStorage.getItem("bommel_mobile_bottom_offset"));
const initialMobileBottomOffset = Number.isFinite(storedMobileBottomOffset)
  ? Math.max(-12, Math.min(64, Math.round(storedMobileBottomOffset)))
  : 0;

function applyMobileBarCssVars(topOffset: number, bottomOffset: number) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--mobile-top-offset", `${topOffset}px`);
  root.style.setProperty("--mobile-top-pad", `${Math.max(0, topOffset)}px`);
  root.style.setProperty("--mobile-top-shrink", `${Math.min(0, topOffset)}px`);
  root.style.setProperty("--mobile-bottom-offset", `${bottomOffset}px`);
  root.style.setProperty("--mobile-bottom-pad", `${Math.max(0, bottomOffset)}px`);
  root.style.setProperty("--mobile-bottom-shrink", `${Math.min(0, bottomOffset)}px`);
}

applyMobileBarCssVars(initialMobileTopOffset, initialMobileBottomOffset);

export const useUiStore = create<UiState>((set) => ({
  language: (localStorage.getItem("bommel_lang") === "en" ? "en" : "de") as AppLanguage,
  soundEnabled: localStorage.getItem("bommel_sound") !== "false",
  soundVolume: Number.isFinite(storedVol) ? Math.max(0, Math.min(100, storedVol)) : 50,
  defaultCollectionLayout: initialCollectionLayout,
  layoutWidth: initialLayoutWidth,
  mobileTopBarOffset: initialMobileTopOffset,
  mobileBottomBarOffset: initialMobileBottomOffset,
  reducedMotion: localStorage.getItem("bommel_reduced_motion") === "true",
  showStreakPopup: localStorage.getItem("bommel_streak_popup") !== "false",
  showTaskbarPackBadge: localStorage.getItem("bommel_taskbar_pack_badge") === "true",
  mobilePushPacksFull: localStorage.getItem("bommel_push_packs_full") !== "false",
  mobilePushEvents: localStorage.getItem("bommel_push_events") !== "false",
  mobilePushRarePulls: localStorage.getItem("bommel_push_rare_pulls") === "true",
  mobilePushTradeRequests: localStorage.getItem("bommel_push_trade_requests") === "true",
  confirmShopPurchase: localStorage.getItem("bommel_confirm_shop_purchase") !== "false",
  confirmTop3MintFusion: localStorage.getItem("bommel_confirm_top3_mint_fusion") !== "false",
  confirmTradeAccept: localStorage.getItem("bommel_confirm_trade_accept") !== "false",
  tradeDockHoverExpand: localStorage.getItem("bommel_trade_dock_hover_expand") !== "false",
  csgoPackAnimation: localStorage.getItem("bommel_csgo_pack_animation") === "true",
  homeSections: loadHomeSections(),
  navVisibility: loadNavVisibility(),
  shopPackBuyQty: Number.isFinite(storedPackQty) && storedPackQty >= 1 ? Math.min(10, Math.floor(storedPackQty)) : 1,
  acceptingTrades: true,
  ...INITIAL_ROUTE,
  loginStreakModalOpen: false,
  redeemModalOpen: false,
  cardRequestModalOpen: false,
  bugReportModalOpen: false,
  recapModalOpen: false,
  questsModalOpen: false,
  debugExitModalOpen: false,
  debugSimulateUndiscoveredSecret: false,
  debugDinoInvincible: false,
  viewingProfileBadgeFamily: null,
  history: [INITIAL_ROUTE],
  historyIndex: 0,
  setLanguage: (language) => {
    localStorage.setItem("bommel_lang", language);
    void i18n.changeLanguage(language);
    set({ language });
  },
  setSoundEnabled: (soundEnabled) => {
    localStorage.setItem("bommel_sound", String(soundEnabled));
    set({ soundEnabled });
  },
  setSoundVolume: (volume) => {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    localStorage.setItem("bommel_volume", String(clamped));
    set({ soundVolume: clamped });
  },
  setDefaultCollectionLayout: (defaultCollectionLayout) => {
    localStorage.setItem("bommel_layout", defaultCollectionLayout);
    set({ defaultCollectionLayout });
  },
  setLayoutWidth: (layoutWidth) => {
    localStorage.setItem("bommel_layout_width", layoutWidth);
    set({ layoutWidth });
  },
  setMobileTopBarOffset: (offset) =>
    set((state) => {
      const clamped = Math.max(-12, Math.min(64, Math.round(offset)));
      localStorage.setItem("bommel_mobile_top_offset", String(clamped));
      applyMobileBarCssVars(clamped, state.mobileBottomBarOffset);
      return { mobileTopBarOffset: clamped };
    }),
  setMobileBottomBarOffset: (offset) =>
    set((state) => {
      const clamped = Math.max(-12, Math.min(64, Math.round(offset)));
      localStorage.setItem("bommel_mobile_bottom_offset", String(clamped));
      applyMobileBarCssVars(state.mobileTopBarOffset, clamped);
      return { mobileBottomBarOffset: clamped };
    }),
  resetMobileBarOffsets: () => {
    localStorage.setItem("bommel_mobile_top_offset", "0");
    localStorage.setItem("bommel_mobile_bottom_offset", "0");
    applyMobileBarCssVars(0, 0);
    set({ mobileTopBarOffset: 0, mobileBottomBarOffset: 0 });
  },
  toggleSound: () =>
    set((state) => {
      const next = !state.soundEnabled;
      localStorage.setItem("bommel_sound", String(next));
      return { soundEnabled: next };
    }),
  toggleReducedMotion: () =>
    set((state) => {
      const next = !state.reducedMotion;
      localStorage.setItem("bommel_reduced_motion", String(next));
      return { reducedMotion: next };
    }),
  setShowStreakPopup: (showStreakPopup) => {
    localStorage.setItem("bommel_streak_popup", String(showStreakPopup));
    set({ showStreakPopup });
  },
  setShowTaskbarPackBadge: (showTaskbarPackBadge) => {
    localStorage.setItem("bommel_taskbar_pack_badge", String(showTaskbarPackBadge));
    set({ showTaskbarPackBadge });
  },
  setMobilePushPacksFull: (mobilePushPacksFull) => {
    localStorage.setItem("bommel_push_packs_full", String(mobilePushPacksFull));
    set({ mobilePushPacksFull });
  },
  setMobilePushEvents: (mobilePushEvents) => {
    localStorage.setItem("bommel_push_events", String(mobilePushEvents));
    set({ mobilePushEvents });
  },
  setMobilePushRarePulls: (mobilePushRarePulls) => {
    localStorage.setItem("bommel_push_rare_pulls", String(mobilePushRarePulls));
    set({ mobilePushRarePulls });
  },
  setMobilePushTradeRequests: (mobilePushTradeRequests) => {
    localStorage.setItem("bommel_push_trade_requests", String(mobilePushTradeRequests));
    set({ mobilePushTradeRequests });
  },
  setConfirmShopPurchase: (confirmShopPurchase) => {
    localStorage.setItem("bommel_confirm_shop_purchase", String(confirmShopPurchase));
    set({ confirmShopPurchase });
  },
  setConfirmTop3MintFusion: (confirmTop3MintFusion) => {
    localStorage.setItem("bommel_confirm_top3_mint_fusion", String(confirmTop3MintFusion));
    set({ confirmTop3MintFusion });
  },
  setCsgoPackAnimation: (csgoPackAnimation) => {
    localStorage.setItem("bommel_csgo_pack_animation", String(csgoPackAnimation));
    set({ csgoPackAnimation });
  },
  setConfirmTradeAccept: (confirmTradeAccept) => {
    localStorage.setItem("bommel_confirm_trade_accept", String(confirmTradeAccept));
    set({ confirmTradeAccept });
  },
  setTradeDockHoverExpand: (tradeDockHoverExpand) => {
    localStorage.setItem("bommel_trade_dock_hover_expand", String(tradeDockHoverExpand));
    set({ tradeDockHoverExpand });
  },
  setHomeSectionVisible: (key, visible) =>
    set((state) => {
      const next: HomeSectionsConfig = { ...state.homeSections, [key]: visible };
      try {
        localStorage.setItem("bommel_home_sections_v1", JSON.stringify(next));
      } catch {
      }
      return { homeSections: next };
    }),
  setNavItemVisible: (key, visible) =>
    set((state) => {
      const next: NavVisibilityConfig = { ...state.navVisibility, [key]: visible };
      try {
        localStorage.setItem("bommel_nav_visibility_v1", JSON.stringify(next));
      } catch {
      }
      return { navVisibility: next };
    }),
  resetNavVisibility: () => {
    const next: NavVisibilityConfig = { ...DEFAULT_NAV_VISIBILITY };
    try {
      localStorage.setItem("bommel_nav_visibility_v1", JSON.stringify(next));
    } catch {
    }
    set({ navVisibility: next });
  },
  setShopPackBuyQty: (qty) => {
    const clamped = Math.max(1, Math.min(10, Math.floor(qty || 1)));
    localStorage.setItem("bommel_shop_pack_qty", String(clamped));
    set({ shopPackBuyQty: clamped });
  },
  setAcceptingTrades: (acceptingTrades) => set({ acceptingTrades }),
  setActiveTab: (activeTab) =>
    set((state) =>
      navigateTo(state, {
        activeTab,
        viewingProfileId: null,
        viewingCollectionUserId: null,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
      }),
    ),
  openSettings: () =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingSettings: true,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingProfileId: null,
        viewingFriends: false,
        viewingCollectionUserId: null,
      }),
    ),
  openUpdates: () =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingUpdates: true,
        viewingSettings: false,
        viewingEconomy: false,
        viewingProfileId: null,
        viewingFriends: false,
        viewingCollectionUserId: null,
      }),
    ),
  openEconomy: () =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingEconomy: true,
        viewingUpdates: false,
        viewingSettings: false,
        viewingProfileId: null,
        viewingFriends: false,
        viewingCollectionUserId: null,
      }),
    ),
  setLoginStreakModalOpen: (loginStreakModalOpen) => set({ loginStreakModalOpen }),
  setRedeemModalOpen: (redeemModalOpen) => set({ redeemModalOpen }),
  setCardRequestModalOpen: (cardRequestModalOpen) => set({ cardRequestModalOpen }),
  setDebugExitModalOpen: (debugExitModalOpen) => set({ debugExitModalOpen }),
  setDebugSimulateUndiscoveredSecret: (debugSimulateUndiscoveredSecret) => set({ debugSimulateUndiscoveredSecret }),
  setDebugDinoInvincible: (debugDinoInvincible) => set({ debugDinoInvincible }),
  setFriendsModalOpen: (open) =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingFriends: open,
        viewingProfileId: null,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingCollectionUserId: null,
      }),
    ),
  openFriends: () =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingFriends: true,
        viewingProfileId: null,
        viewingCollectionUserId: null,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
      }),
    ),
  setBugReportModalOpen: (bugReportModalOpen) => set({ bugReportModalOpen }),
  setRecapModalOpen: (recapModalOpen) => set({ recapModalOpen }),
  setQuestsModalOpen: (questsModalOpen) => set({ questsModalOpen }),
  openProfile: (userId) =>
    set((state) => ({
      ...navigateTo(state, {
        activeTab: state.activeTab,
        viewingProfileId: userId,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingCollectionUserId: null,
      }),
      viewingProfileBadgeFamily: null,
    })),
  openProfileBadge: (userId, familyId) =>
    set((state) => ({
      ...navigateTo(state, {
        activeTab: state.activeTab,
        viewingProfileId: userId,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingCollectionUserId: null,
      }),
      viewingProfileBadgeFamily: familyId,
    })),
  clearProfileBadgeFocus: () => set({ viewingProfileBadgeFamily: null }),
  openUserCollection: (userId) =>
    set((state) =>
      navigateTo(state, {
        activeTab: "collection",
        viewingProfileId: null,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingCollectionUserId: userId,
      }),
    ),
  startTradeWith: (partnerId) => {
    useTradeDraftStore.getState().setPartner(partnerId);
    set((state) =>
      navigateTo(state, {
        activeTab: "trading",
        viewingProfileId: null,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingEconomy: false,
        viewingCollectionUserId: null,
      }),
    );
  },
  goBack: () =>
    set((state) => {
      if (state.historyIndex <= 0) return {};
      const nextIndex = state.historyIndex - 1;
      const target = state.history[nextIndex];
      return { ...target, historyIndex: nextIndex };
    }),
  goForward: () =>
    set((state) => {
      if (state.historyIndex >= state.history.length - 1) return {};
      const nextIndex = state.historyIndex + 1;
      const target = state.history[nextIndex];
      return { ...target, historyIndex: nextIndex };
    }),
}));
