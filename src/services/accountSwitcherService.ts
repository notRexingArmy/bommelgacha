import type { ProfileRecord } from "@/types/domain";
import { sessionService } from "./sessionService";
import { getSupabaseClient } from "./supabaseClient";

const STORAGE_KEY = "bommel_saved_accounts_v1";

export interface SavedAccountEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  role: "admin" | "helper" | "user";
  isInvisible: boolean;
  accessToken: string;
  refreshToken: string;
  savedAt: number;
}

function readAll(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SavedAccountEntry =>
        Boolean(x && typeof x.userId === "string" && typeof x.refreshToken === "string"),
    );
  } catch {
    return [];
  }
}

function writeAll(entries: SavedAccountEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export const accountSwitcherService = {
  listSavedAccounts(): SavedAccountEntry[] {
    return readAll().sort((a, b) => b.savedAt - a.savedAt);
  },

  hasSavedAccounts(): boolean {
    return readAll().length > 0;
  },

  hasAdminSavedAccount(): boolean {
    return readAll().some((e) => e.role === "admin");
  },

  async syncCurrentAccount(profile: ProfileRecord): Promise<void> {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session || session.user.id !== profile.id || !session.refresh_token) return;

    const existing = readAll();
    const nextEntry: SavedAccountEntry = {
      userId: profile.id,
      username: profile.username,
      avatarUrl: profile.avatar_url,
      role: profile.role,
      isInvisible: Boolean(profile.is_invisible),
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      savedAt: Date.now(),
    };

    const filtered = existing.filter((e) => e.userId !== profile.id);
    writeAll([nextEntry, ...filtered]);
  },

  removeSavedAccount(userId: string): void {
    writeAll(readAll().filter((e) => e.userId !== userId));
  },

  async switchToAccount(targetUserId: string, currentProfile: ProfileRecord): Promise<void> {
    await this.syncCurrentAccount(currentProfile);
    const target = readAll().find((e) => e.userId === targetUserId);
    if (!target) {
      throw new Error("Saved account not found");
    }

    await sessionService.endSession().catch(() => {});

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.setSession({
      access_token: target.accessToken,
      refresh_token: target.refreshToken,
    });

    if (error || !data.session) {
      this.removeSavedAccount(targetUserId);
      throw new Error("Session expired for this account. Please add it again.");
    }

    const updated = readAll().map((e) =>
      e.userId === targetUserId
        ? {
            ...e,
            accessToken: data.session!.access_token,
            refreshToken: data.session!.refresh_token,
            savedAt: Date.now(),
          }
        : e,
    );
    writeAll(updated);
  },
};
