import { create } from "zustand";
import type { PendingPackChoice, PulledCardResult } from "@/types/domain";

interface PackSessionState {
  sessionId: number;
  isOpen: boolean;
  mode: "single" | "all";
  packCount: number;
  pulls: PulledCardResult[];
  newCardIds: string[];
  newVariantKeys: string[];
  pendingAnnouncementId: string | null;
  pendingChoices: PendingPackChoice[];
  startSession: (
    mode: "single" | "all",
    packCount: number,
    pulls: PulledCardResult[],
    newCardIds: string[],
    newVariantKeys: string[],
    pendingAnnouncementId?: string | null,
    pendingChoices?: PendingPackChoice[],
  ) => void;
  resolveChoiceInSession: (
    choiceId: string,
    pull: PulledCardResult,
    isNewCard: boolean,
    isNewVariant: boolean,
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
  pendingAnnouncementId: null,
  pendingChoices: [],
  startSession: (
    mode,
    packCount,
    pulls,
    newCardIds,
    newVariantKeys,
    pendingAnnouncementId = null,
    pendingChoices = [],
  ) =>
    set((s) => ({
      sessionId: s.sessionId + 1,
      isOpen: true,
      mode,
      packCount,
      pulls,
      newCardIds,
      newVariantKeys,
      pendingAnnouncementId,
      pendingChoices,
    })),
  resolveChoiceInSession: (choiceId, pull, isNewCard, isNewVariant) =>
    set((s) => {
      const nextChoices = s.pendingChoices.filter((c) => c.choice_id !== choiceId);
      const nextNewCardIds =
        isNewCard && !s.newCardIds.includes(pull.card_id)
          ? [...s.newCardIds, pull.card_id]
          : s.newCardIds;
      const variantKey = `${pull.card_id}:${pull.finish_id}`;
      const nextNewVariantKeys =
        isNewVariant && !s.newVariantKeys.includes(variantKey)
          ? [...s.newVariantKeys, variantKey]
          : s.newVariantKeys;
      return {
        pulls: [...s.pulls, pull],
        pendingChoices: nextChoices,
        newCardIds: nextNewCardIds,
        newVariantKeys: nextNewVariantKeys,
      };
    }),
  closeSession: () =>
    set({
      isOpen: false,
      pulls: [],
      newCardIds: [],
      newVariantKeys: [],
      pendingAnnouncementId: null,
      pendingChoices: [],
    }),
}));
