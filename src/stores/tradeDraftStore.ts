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
  pruneInvalidIds: (validSenderIds: Set<string> | null, validReceiverIds: Set<string> | null) => void;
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
      senderCardIds: state.partnerId === partnerId ? state.senderCardIds : [],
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
  pruneInvalidIds: (validSenderIds, validReceiverIds) =>
    set((state) => {
      const nextSender = validSenderIds
        ? Array.from(new Set(state.senderCardIds)).filter((id) => validSenderIds.has(id))
        : Array.from(new Set(state.senderCardIds));
      const nextReceiver = validReceiverIds
        ? Array.from(new Set(state.receiverCardIds)).filter((id) => validReceiverIds.has(id))
        : Array.from(new Set(state.receiverCardIds));
      if (
        nextSender.length === state.senderCardIds.length &&
        nextReceiver.length === state.receiverCardIds.length
      ) {
        return state;
      }
      return { senderCardIds: nextSender, receiverCardIds: nextReceiver };
    }),
  loadCounterOffer: (partnerId, parentTradeId, senderCardIds, receiverCardIds, senderCoins = 0, receiverCoins = 0) =>
    set({
      partnerId,
      parentTradeId,
      activeTradeId: null,
      senderCardIds: Array.from(new Set(senderCardIds)),
      receiverCardIds: Array.from(new Set(receiverCardIds)),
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
