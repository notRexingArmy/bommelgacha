import { create } from "zustand";
import i18n from "@/i18n";
import type { AppLanguage, CollectionLayout } from "@/types/domain";
import { useTradeDraftStore } from "./tradeDraftStore";

export type NavTab = "home" | "collection" | "index" | "leaderboard" | "trading" | "shop" | "admin";

export interface RouteSnapshot {
  activeTab: NavTab;
  viewingSettings: boolean;
  viewingUpdates: boolean;
  viewingFriends: boolean;
  viewingProfileId: string | null;
  viewingCollectionUserId: string | null;
}

const INITIAL_ROUTE: RouteSnapshot = {
  activeTab: "home",
  viewingSettings: false,
  viewingUpdates: false,
  viewingFriends: false,
  viewingProfileId: null,
  viewingCollectionUserId: null,
};

function routesEqual(a: RouteSnapshot, b: RouteSnapshot): boolean {
  return (
    a.activeTab === b.activeTab &&
    a.viewingSettings === b.viewingSettings &&
    a.viewingUpdates === b.viewingUpdates &&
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
  reducedMotion: boolean;
  showStreakPopup: boolean;
  confirmShopPurchase: boolean;
  shopPackBuyQty: number;
  acceptingTrades: boolean;
  activeTab: NavTab;
  viewingSettings: boolean;
  viewingUpdates: boolean;
  loginStreakModalOpen: boolean;
  redeemModalOpen: boolean;
  cardRequestModalOpen: boolean;
  bugReportModalOpen: boolean;
  debugExitModalOpen: boolean;
  viewingFriends: boolean;
  viewingProfileId: string | null;
  viewingCollectionUserId: string | null;
  history: RouteSnapshot[];
  historyIndex: number;
  setLanguage: (lang: AppLanguage) => void;
  setSoundEnabled: (value: boolean) => void;
  setSoundVolume: (volume: number) => void;
  setDefaultCollectionLayout: (layout: CollectionLayout) => void;
  toggleSound: () => void;
  toggleReducedMotion: () => void;
  setShowStreakPopup: (value: boolean) => void;
  setConfirmShopPurchase: (value: boolean) => void;
  setShopPackBuyQty: (qty: number) => void;
  setAcceptingTrades: (value: boolean) => void;
  setActiveTab: (tab: NavTab) => void;
  openSettings: () => void;
  openUpdates: () => void;
  setLoginStreakModalOpen: (open: boolean) => void;
  setRedeemModalOpen: (open: boolean) => void;
  setCardRequestModalOpen: (open: boolean) => void;
  setDebugExitModalOpen: (open: boolean) => void;
  setFriendsModalOpen: (open: boolean) => void;
  openFriends: () => void;
  setBugReportModalOpen: (open: boolean) => void;
  openProfile: (userId: string) => void;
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

export const useUiStore = create<UiState>((set) => ({
  language: (localStorage.getItem("bommel_lang") === "en" ? "en" : "de") as AppLanguage,
  soundEnabled: localStorage.getItem("bommel_sound") !== "false",
  soundVolume: Number.isFinite(storedVol) ? Math.max(0, Math.min(100, storedVol)) : 50,
  defaultCollectionLayout: initialCollectionLayout,
  reducedMotion: localStorage.getItem("bommel_reduced_motion") === "true",
  showStreakPopup: localStorage.getItem("bommel_streak_popup") !== "false",
  confirmShopPurchase: localStorage.getItem("bommel_confirm_shop_purchase") !== "false",
  shopPackBuyQty: Number.isFinite(storedPackQty) && storedPackQty >= 1 ? Math.min(10, Math.floor(storedPackQty)) : 1,
  acceptingTrades: true,
  ...INITIAL_ROUTE,
  loginStreakModalOpen: false,
  redeemModalOpen: false,
  cardRequestModalOpen: false,
  bugReportModalOpen: false,
  debugExitModalOpen: false,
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
  setConfirmShopPurchase: (confirmShopPurchase) => {
    localStorage.setItem("bommel_confirm_shop_purchase", String(confirmShopPurchase));
    set({ confirmShopPurchase });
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
      }),
    ),
  openSettings: () =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingSettings: true,
        viewingUpdates: false,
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
        viewingProfileId: null,
        viewingFriends: false,
        viewingCollectionUserId: null,
      }),
    ),
  setLoginStreakModalOpen: (loginStreakModalOpen) => set({ loginStreakModalOpen }),
  setRedeemModalOpen: (redeemModalOpen) => set({ redeemModalOpen }),
  setCardRequestModalOpen: (cardRequestModalOpen) => set({ cardRequestModalOpen }),
  setDebugExitModalOpen: (debugExitModalOpen) => set({ debugExitModalOpen }),
  setFriendsModalOpen: (open) =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingFriends: open,
        viewingProfileId: null,
        viewingSettings: false,
        viewingUpdates: false,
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
      }),
    ),
  setBugReportModalOpen: (bugReportModalOpen) => set({ bugReportModalOpen }),
  openProfile: (userId) =>
    set((state) =>
      navigateTo(state, {
        activeTab: state.activeTab,
        viewingProfileId: userId,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
        viewingCollectionUserId: null,
      }),
    ),
  openUserCollection: (userId) =>
    set((state) =>
      navigateTo(state, {
        activeTab: "collection",
        viewingProfileId: null,
        viewingFriends: false,
        viewingSettings: false,
        viewingUpdates: false,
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
