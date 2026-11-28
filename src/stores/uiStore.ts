import { create } from "zustand";
import i18n from "@/i18n";
import type { AppLanguage } from "@/types/domain";
import { useTradeDraftStore } from "./tradeDraftStore";

export type NavTab = "home" | "collection" | "index" | "leaderboard" | "trading" | "shop" | "admin";

interface UiState {
  language: AppLanguage;
  soundEnabled: boolean;
  soundVolume: number;
  defaultCollectionLayout: "compact" | "large";
  reducedMotion: boolean;
  acceptingTrades: boolean;
  activeTab: NavTab;
  viewingSettings: boolean;
  viewingUpdates: boolean;
  redeemModalOpen: boolean;
  bugReportModalOpen: boolean;
  viewingFriends: boolean;
  viewingProfileId: string | null;
  viewingCollectionUserId: string | null;
  setLanguage: (lang: AppLanguage) => void;
  setSoundEnabled: (value: boolean) => void;
  setSoundVolume: (volume: number) => void;
  setDefaultCollectionLayout: (layout: "compact" | "large") => void;
  toggleSound: () => void;
  toggleReducedMotion: () => void;
  setAcceptingTrades: (value: boolean) => void;
  setActiveTab: (tab: NavTab) => void;
  openSettings: () => void;
  openUpdates: () => void;
  setRedeemModalOpen: (open: boolean) => void;
  setFriendsModalOpen: (open: boolean) => void;
  openFriends: () => void;
  setBugReportModalOpen: (open: boolean) => void;
  openProfile: (userId: string) => void;
  openUserCollection: (userId: string) => void;
  startTradeWith: (partnerId: string) => void;
}

const storedVol = Number(localStorage.getItem("bommel_volume"));

export const useUiStore = create<UiState>((set) => ({
  language: (localStorage.getItem("bommel_lang") === "en" ? "en" : "de") as AppLanguage,
  soundEnabled: localStorage.getItem("bommel_sound") !== "false",
  soundVolume: Number.isFinite(storedVol) ? Math.max(0, Math.min(100, storedVol)) : 50,
  defaultCollectionLayout: localStorage.getItem("bommel_layout") === "large" ? "large" : "compact",
  reducedMotion: localStorage.getItem("bommel_reduced_motion") === "true",
  acceptingTrades: true,
  activeTab: "home",
  viewingSettings: false,
  viewingUpdates: false,
  redeemModalOpen: false,
  bugReportModalOpen: false,
  viewingFriends: false,
  viewingProfileId: null,
  viewingCollectionUserId: null,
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
  setAcceptingTrades: (acceptingTrades) => set({ acceptingTrades }),
  setActiveTab: (activeTab) =>
    set({ activeTab, viewingProfileId: null, viewingCollectionUserId: null, viewingFriends: false, viewingSettings: false, viewingUpdates: false }),
  openSettings: () =>
    set({ viewingSettings: true, viewingUpdates: false, viewingProfileId: null, viewingFriends: false, viewingCollectionUserId: null }),
  openUpdates: () =>
    set({ viewingUpdates: true, viewingSettings: false, viewingProfileId: null, viewingFriends: false, viewingCollectionUserId: null }),
  setRedeemModalOpen: (redeemModalOpen) => set({ redeemModalOpen }),
  setFriendsModalOpen: (open) => set({ viewingFriends: open, viewingProfileId: null, viewingSettings: false, viewingUpdates: false }),
  openFriends: () =>
    set({ viewingFriends: true, viewingProfileId: null, viewingCollectionUserId: null, viewingSettings: false, viewingUpdates: false }),
  setBugReportModalOpen: (bugReportModalOpen) => set({ bugReportModalOpen }),
  openProfile: (userId) => set({ viewingProfileId: userId, viewingFriends: false, viewingSettings: false, viewingUpdates: false }),
  openUserCollection: (userId) =>
    set({ viewingProfileId: null, viewingFriends: false, viewingSettings: false, viewingUpdates: false, activeTab: "collection", viewingCollectionUserId: userId }),
  startTradeWith: (partnerId) => {
    useTradeDraftStore.getState().setPartner(partnerId);
    set({ activeTab: "trading", viewingProfileId: null, viewingFriends: false, viewingSettings: false, viewingUpdates: false });
  },
}));