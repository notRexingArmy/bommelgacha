import { create } from "zustand";
import type { PulledCardResult } from "@/types/domain";

interface PackSessionState {
  sessionId: number;
  isOpen: boolean;
  mode: "single" | "all";
  packCount: number;
  pulls: PulledCardResult[];
  newCardIds: string[];
  newVariantKeys: string[];
  startSession: (
    mode: "single" | "all",
    packCount: number,
    pulls: PulledCardResult[],
    newCardIds: string[],
    newVariantKeys: string[],
  ) => void;
  closeSession: () => void;
}

export const usePackSessionStore = create<PackSessionState>((set) => ({
  sessionId: 0,
  isOpen: false,
  mode: "single",
  packCount: 1,
  pulls: [],
  newCardIds: [],
  newVariantKeys: [],
  startSession: (mode, packCount, pulls, newCardIds, newVariantKeys) =>
    set((s) => ({
      sessionId: s.sessionId + 1,
      isOpen: true,
      mode,
      packCount,
      pulls,
      newCardIds,
      newVariantKeys,
    })),
  closeSession: () => set({ isOpen: false, pulls: [], newCardIds: [], newVariantKeys: [] }),
}));
