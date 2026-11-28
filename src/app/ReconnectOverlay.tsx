import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, WifiOff } from "lucide-react";
import { useUiStore } from "@/stores/uiStore";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

async function pingSupabase(): Promise<boolean> {
  if (!navigator.onLine) return false;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return navigator.onLine;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: SUPABASE_ANON_KEY },
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok || res.status < 500;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function ReconnectOverlay() {
  const queryClient = useQueryClient();
  const language = useUiStore((s) => s.language);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [checking, setChecking] = useState(false);
  const wasOfflineRef = useRef(!navigator.onLine);
  const failCountRef = useRef(0);

  const checkConnection = useCallback(
    async (immediate = false) => {
      if (!navigator.onLine) {
        failCountRef.current = 2;
        wasOfflineRef.current = true;
        setOffline(true);
        return;
      }
      setChecking(true);
      const ok = await pingSupabase();
      setChecking(false);

      if (ok) {
        failCountRef.current = 0;
        const recovered = wasOfflineRef.current;
        wasOfflineRef.current = false;
        setOffline(false);
        if (recovered) {
          void queryClient.invalidateQueries({ refetchType: "active" });
        }
      } else {
        failCountRef.current += 1;
        if (immediate || failCountRef.current >= 2) {
          wasOfflineRef.current = true;
          setOffline(true);
        }
      }
    },
    [queryClient],
  );

  useEffect(() => {
    void checkConnection(true);

    const onOffline = () => {
      failCountRef.current = 2;
      wasOfflineRef.current = true;
      setOffline(true);
    };
    const onOnline = () => {
      void checkConnection(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkConnection(false);
      }
    };

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkConnection]);

  useEffect(() => {
    const intervalMs = offline ? 5000 : 15000;
    const id = window.setInterval(() => {
      void checkConnection(false);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [offline, checkConnection]);

  if (!offline) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-surface-950/95 p-6 backdrop-blur-md">
      <section className="flex w-full max-w-md flex-col items-center rounded-3xl border border-amber-500/35 bg-surface-900 p-8 text-center shadow-2xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
          <WifiOff className="h-8 w-8 animate-pulse" />
        </div>

        <h2 className="mt-5 text-xl font-black tracking-tight text-white">
          {language === "de" ? "Keine Internetverbindung" : "No Internet Connection"}
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {language === "de"
            ? "Bommel Gacha benötigt eine aktive Internetverbindung, um Live-Daten mit dem Server zu synchronisieren."
            : "Bommel Gacha requires an active internet connection to sync live data with the server."}
        </p>

        <button
          type="button"
          disabled={checking}
          onClick={() => void checkConnection(true)}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-55"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
          {checking
            ? language === "de"
              ? "Verbindung wird geprüft..."
              : "Checking connection..."
            : language === "de"
              ? "Erneut verbinden"
              : "Retry Connection"}
        </button>
      </section>
    </div>
  );
}