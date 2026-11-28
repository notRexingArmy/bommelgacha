import { create } from "zustand";
import type { PulledCardResult } from "@/types/domain";

interface PackSessionState {
  isOpen: boolean;
  mode: "single" | "all";
  packCount: number;
  pulls: PulledCardResult[];
  newCardIds: string[];
  startSession: (mode: "single" | "all", packCount: number, pulls: PulledCardResult[], newCardIds: string[]) => void;
  closeSession: () => void;
}

export const usePackSessionStore = create<PackSessionState>((set) => ({
  isOpen: false,
  mode: "single",
  packCount: 1,
  pulls: [],
  newCardIds: [],
  startSession: (mode, packCount, pulls, newCardIds) => set({ isOpen: true, mode, packCount, pulls, newCardIds }),
  closeSession: () => set({ isOpen: false, pulls: [], newCardIds: [] }),
}));