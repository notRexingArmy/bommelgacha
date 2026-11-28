import { create } from "zustand";

interface TradeDraftState {
  partnerId: string | null;
  parentTradeId: string | null;
  senderCardIds: string[];
  receiverCardIds: string[];
  setPartner: (partnerId: string | null) => void;
  toggleSenderCard: (userCardId: string) => void;
  toggleReceiverCard: (userCardId: string) => void;
  loadCounterOffer: (partnerId: string, parentTradeId: string, senderCardIds: string[], receiverCardIds: string[]) => void;
  reset: () => void;
}

export const useTradeDraftStore = create<TradeDraftState>((set) => ({
  partnerId: null,
  parentTradeId: null,
  senderCardIds: [],
  receiverCardIds: [],
  setPartner: (partnerId) =>
    set((state) => ({
      partnerId,
      parentTradeId: null,
      receiverCardIds: state.partnerId === partnerId ? state.receiverCardIds : [],
    })),
  toggleSenderCard: (userCardId) =>
    set((state) => {
      const exists = state.senderCardIds.includes(userCardId);
      if (exists) return { senderCardIds: state.senderCardIds.filter((id) => id !== userCardId) };
      if (state.senderCardIds.length + state.receiverCardIds.length >= 20) return state;
      return { senderCardIds: [...state.senderCardIds, userCardId] };
    }),
  toggleReceiverCard: (userCardId) =>
    set((state) => {
      const exists = state.receiverCardIds.includes(userCardId);
      if (exists) return { receiverCardIds: state.receiverCardIds.filter((id) => id !== userCardId) };
      if (state.senderCardIds.length + state.receiverCardIds.length >= 20) return state;
      return { receiverCardIds: [...state.receiverCardIds, userCardId] };
    }),
  loadCounterOffer: (partnerId, parentTradeId, senderCardIds, receiverCardIds) =>
    set({ partnerId, parentTradeId, senderCardIds, receiverCardIds }),
  reset: () => set({ partnerId: null, parentTradeId: null, senderCardIds: [], receiverCardIds: [] }),
}));