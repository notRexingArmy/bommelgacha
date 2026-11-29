import { invoke } from "@tauri-apps/api/core";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

let client: SupabaseClient<Database> | null = null;
const memoryAuthStorage = new Map<string, string>();

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const resilientAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (memoryAuthStorage.has(key)) {
      return memoryAuthStorage.get(key) ?? null;
    }
    if (isTauriRuntime()) {
      try {
        const diskValue = await invoke<string | null>("auth_storage_get", { key });
        if (diskValue !== null) {
          memoryAuthStorage.set(key, diskValue);
          return diskValue;
        }
      } catch {
      }
    }
    try {
      const localValue = window.localStorage.getItem(key);
      if (localValue !== null) {
        memoryAuthStorage.set(key, localValue);
        if (isTauriRuntime()) {
          void invoke("auth_storage_set", { key, value: localValue }).catch(() => {});
        }
        return localValue;
      }
    } catch {
    }
    return null;
  },

  async setItem(key: string, value: string): Promise<void> {
    memoryAuthStorage.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
    if (isTauriRuntime()) {
      try {
        await invoke("auth_storage_set", { key, value });
      } catch {
      }
    }
  },

  async removeItem(key: string): Promise<void> {
    memoryAuthStorage.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
    }
    if (isTauriRuntime()) {
      try {
        await invoke("auth_storage_remove", { key });
      } catch {
      }
    }
  },
};

export function hasSupabaseEnv(): boolean {
  return Boolean(url && anonKey && !url.includes("YOUR_PROJECT_ID"));
}

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!url || !anonKey) {
    throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");
  }
  if (!client) {
    client = createClient<Database>(url, anonKey, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !isTauriRuntime(),
        storage: resilientAuthStorage,
      },
    });
  }
  return client;
}
