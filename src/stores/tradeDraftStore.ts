import { create } from "zustand";
import { GAME_CONFIG } from "@/config/gameConfig";

interface TradeDraftState {
  partnerId: string | null;
  parentTradeId: string | null;
  activeTradeId: string | null;
  senderCardIds: string[];
  receiverCardIds: string[];
  senderCoins: number;
  receiverCoins: number;
  setPartner: (partnerId: string | null) => void;
  setActiveTradeId: (tradeId: string | null) => void;
  toggleSenderCard: (userCardId: string) => void;
  toggleReceiverCard: (userCardId: string) => void;
  setSenderCoins: (coins: number) => void;
  setReceiverCoins: (coins: number) => void;
  loadCounterOffer: (
    partnerId: string,
    parentTradeId: string,
    senderCardIds: string[],
    receiverCardIds: string[],
    senderCoins?: number,
    receiverCoins?: number,
  ) => void;
  reset: () => void;
}

export const useTradeDraftStore = create<TradeDraftState>((set) => ({
  partnerId: null,
  parentTradeId: null,
  activeTradeId: null,
  senderCardIds: [],
  receiverCardIds: [],
  senderCoins: 0,
  receiverCoins: 0,
  setPartner: (partnerId) =>
    set((state) => ({
      partnerId,
      parentTradeId: null,
      activeTradeId: partnerId ? null : state.activeTradeId,
      receiverCardIds: state.partnerId === partnerId ? state.receiverCardIds : [],
      senderCoins: state.partnerId === partnerId ? state.senderCoins : 0,
      receiverCoins: state.partnerId === partnerId ? state.receiverCoins : 0,
    })),
  setActiveTradeId: (activeTradeId) =>
    set((state) => ({
      activeTradeId,
      partnerId: activeTradeId ? null : state.partnerId,
    })),
  toggleSenderCard: (userCardId) =>
    set((state) => {
      const exists = state.senderCardIds.includes(userCardId);
      if (exists) return { senderCardIds: state.senderCardIds.filter((id) => id !== userCardId) };
      if (state.senderCardIds.length + state.receiverCardIds.length >= GAME_CONFIG.MAX_TRADE_CARDS) return state;
      return { senderCardIds: [...state.senderCardIds, userCardId] };
    }),
  toggleReceiverCard: (userCardId) =>
    set((state) => {
      const exists = state.receiverCardIds.includes(userCardId);
      if (exists) return { receiverCardIds: state.receiverCardIds.filter((id) => id !== userCardId) };
      if (state.senderCardIds.length + state.receiverCardIds.length >= GAME_CONFIG.MAX_TRADE_CARDS) return state;
      return { receiverCardIds: [...state.receiverCardIds, userCardId] };
    }),
  setSenderCoins: (coins) =>
    set({ senderCoins: Math.max(0, Math.min(10000000, Math.floor(coins || 0))) }),
  setReceiverCoins: (coins) =>
    set({ receiverCoins: Math.max(0, Math.min(10000000, Math.floor(coins || 0))) }),
  loadCounterOffer: (partnerId, parentTradeId, senderCardIds, receiverCardIds, senderCoins = 0, receiverCoins = 0) =>
    set({
      partnerId,
      parentTradeId,
      activeTradeId: null,
      senderCardIds,
      receiverCardIds,
      senderCoins: Math.max(0, Math.floor(senderCoins || 0)),
      receiverCoins: Math.max(0, Math.floor(receiverCoins || 0)),
    }),
  reset: () =>
    set({
      partnerId: null,
      parentTradeId: null,
      senderCardIds: [],
      receiverCardIds: [],
      senderCoins: 0,
      receiverCoins: 0,
    }),
}));
