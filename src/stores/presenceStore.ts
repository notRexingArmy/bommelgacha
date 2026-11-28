import { create } from "zustand";

interface PresenceState {
  onlineUserIds: Set<string>;
  setOnlineUserIds: (ids: string[]) => void;
  clear: () => void;
}

export const usePresenceStore = create<PresenceState>((set) => ({
  onlineUserIds: new Set<string>(),
  setOnlineUserIds: (ids) => set({ onlineUserIds: new Set(ids) }),
  clear: () => set({ onlineUserIds: new Set<string>() }),
}));