import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authService, formatAuthError } from "@/services/authService";
import { catalogService } from "@/services/catalogService";
import { getSupabaseClient, hasSupabaseEnv } from "@/services/supabaseClient";
import type { ProfileRecord } from "@/types/domain";

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return formatAuthError("AUTH-00", err).message;
}

export function useAuth() {
  const queryClient = useQueryClient();
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const handledUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!hasSupabaseEnv()) return;

    let cancelled = false;
    let disposeCallbacks: (() => void) | undefined;

    const { data: authListener } = getSupabaseClient().auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    });

    void authService
      .subscribeAuthCallbacks(async (url) => {
        let dedupeKey = url;
        try {
          const code = new URL(url).searchParams.get("code");
          if (code) dedupeKey = `code:${code}`;
        } catch {
        }
        if (handledUrlsRef.current.has(dedupeKey)) return;
        handledUrlsRef.current.add(dedupeKey);
        setCallbackError(null);
        try {
          const ok = await authService.handleAuthCallbackUrl(url);
          if (!ok) {
            setCallbackError(`[AUTH-05] Callback URL missing code parameter: ${url}`);
            return;
          }
          await queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
        } catch (err) {
          setCallbackError(extractErrorMessage(err));
        }
      })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          disposeCallbacks = fn;
        }
      });

    return () => {
      cancelled = true;
      disposeCallbacks?.();
      authListener.subscription.unsubscribe();
    };
  }, [queryClient]);

  const query = useQuery<ProfileRecord | null>({
    queryKey: ["auth-profile"],
    queryFn: async () => {
      if (hasSupabaseEnv()) {
        const { data: sessionData } = await getSupabaseClient().auth.getSession();
        if (sessionData.session?.user.id) {
          void queryClient.prefetchQuery({
            queryKey: ["catalog"],
            queryFn: () => catalogService.fetchCatalog(),
            staleTime: 1000 * 60 * 5,
          });
        }
      }
      return authService.getCurrentProfile();
    },
    staleTime: 1000 * 60,
    retry: false,
  });

  const clearAuthError = useCallback(() => {
    setCallbackError(null);
  }, []);

  const authError = callbackError ?? (query.error ? extractErrorMessage(query.error) : null);

  return {
    profile: query.data ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
    authError,
    clearAuthError,
  };
}