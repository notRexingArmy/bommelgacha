import { create } from "zustand";

export interface OnlinePlatformState {
  desktop: boolean;
  mobile: boolean;
}

interface PresenceState {
  onlineUserIds: Set<string>;
  onlinePlatforms: Map<string, OnlinePlatformState>;
  setOnlineUserIds: (ids: string[]) => void;
  setOnlinePresence: (entries: Record<string, OnlinePlatformState>) => void;
  clear: () => void;
}

export const usePresenceStore = create<PresenceState>((set) => ({
  onlineUserIds: new Set<string>(),
  onlinePlatforms: new Map<string, OnlinePlatformState>(),
  setOnlineUserIds: (ids) => set({ onlineUserIds: new Set(ids) }),
  setOnlinePresence: (entries) =>
    set({
      onlineUserIds: new Set(Object.keys(entries)),
      onlinePlatforms: new Map(Object.entries(entries)),
    }),
  clear: () =>
    set({
      onlineUserIds: new Set<string>(),
      onlinePlatforms: new Map<string, OnlinePlatformState>(),
    }),
}));