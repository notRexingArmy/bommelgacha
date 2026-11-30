import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { ProfileRecord } from "@/types/domain";
import { isTauriMobile, isTauriRuntime } from "@/utils/platform";
import { sessionService } from "./sessionService";
import { getSupabaseClient, hasSupabaseEnv } from "./supabaseClient";

export function formatAuthError(code: string, err: unknown): Error {
  if (err instanceof Error) {
    return new Error(`[${code}] ${err.message}`);
  }
  if (typeof err === "string") {
    return new Error(`[${code}] ${err}`);
  }
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return new Error(`[${code}] ${(err as { message: string }).message}`);
  }
  return new Error(`[${code}] ${String(err)}`);
}

export const authService = {
  async getCurrentProfile(): Promise<ProfileRecord | null> {
    if (!hasSupabaseEnv()) {
      throw formatAuthError("AUTH-01", "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");
    }
    const supabase = getSupabaseClient();
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw formatAuthError("AUTH-06", sessionErr);
    const userId = sessionData.session?.user.id;
    if (!userId) return null;
    const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (error) throw formatAuthError("AUTH-07", error);
    return data;
  },

  async signInWithDiscord(opts?: { forceAccountPicker?: boolean }): Promise<void> {
    if (!hasSupabaseEnv()) {
      throw formatAuthError("AUTH-01", "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");
    }
    const supabase = getSupabaseClient();
    let redirectTo = "bommelgacha://auth/callback";
    if (isTauriMobile()) {
      redirectTo = "bommelgacha://auth/callback";
    } else if (isTauriRuntime()) {
      try {
        const port = await invoke<number>("start_oauth_loopback");
        redirectTo = `http://127.0.0.1:${port}/auth/callback`;
      } catch {
        redirectTo = "bommelgacha://auth/callback";
      }
    } else {
      redirectTo = `${window.location.origin}/auth/callback`;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "discord",
      options: {
        redirectTo,
        skipBrowserRedirect: isTauriRuntime(),
        ...(opts?.forceAccountPicker ? { queryParams: { prompt: "consent" } } : {}),
      },
    });
    if (error) throw formatAuthError("AUTH-03", error);
    if (isTauriRuntime()) {
      if (!data.url) {
        throw formatAuthError("AUTH-03", "Supabase returned no OAuth URL");
      }
      try {
        await openUrl(data.url);
      } catch (err) {
        throw formatAuthError("AUTH-04", err);
      }
    }
  },

  async handleAuthCallbackUrl(callbackUrl: string): Promise<boolean> {
    if (!hasSupabaseEnv()) return false;
    const parsed = new URL(callbackUrl);
    const oauthError = parsed.searchParams.get("error_description") ?? parsed.searchParams.get("error");
    if (oauthError) {
      throw formatAuthError("AUTH-05", oauthError);
    }
    const code = parsed.searchParams.get("code");
    if (!code) return false;
    const { error } = await getSupabaseClient().auth.exchangeCodeForSession(code);
    if (error) throw formatAuthError("AUTH-05", error);
    return true;
  },

  async subscribeAuthCallbacks(onUrl: (url: string) => void): Promise<() => void> {
    const unlisteners: UnlistenFn[] = [];
    if (isTauriRuntime()) {
      unlisteners.push(await listen<string>("auth-callback", (event) => onUrl(event.payload)));
      try {
        const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
        const initialUrls = await getCurrent().catch(() => null);
        if (initialUrls && initialUrls.length > 0) {
          initialUrls.forEach(onUrl);
        }
        unlisteners.push(await onOpenUrl((urls) => urls.forEach(onUrl)));
      } catch {
      }
    }
    return () => unlisteners.forEach((fn) => fn());
  },

  async updateAcceptingTrades(_userId: string, acceptingTrades: boolean): Promise<void> {
    const { error } = await getSupabaseClient().rpc("set_accepting_trades", {
      p_accepting: acceptingTrades,
    });
    if (error) throw error;
  },

  async signOut(): Promise<void> {
    await sessionService.endSession().catch(() => {});
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) throw error;
  },
};