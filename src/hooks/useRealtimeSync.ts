import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import i18n from "@/i18n";
import { catalogService } from "@/services/catalogService";
import type { NotificationRecord } from "@/services/notificationService";
import { sessionService } from "@/services/sessionService";
import { getSupabaseClient, hasSupabaseEnv } from "@/services/supabaseClient";
import { usePresenceStore } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

const HEARTBEAT_INTERVAL_MS = 240_000;
const VISIBILITY_REFETCH_MIN_HIDDEN_MS = 120_000;

export function useRealtimeSync(
  userId: string | undefined,
  isApprovedActive: boolean,
  isReviewer = false,
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId || !hasSupabaseEnv()) {
      usePresenceStore.getState().clear();
      return;
    }

    const supabase = getSupabaseClient();
    const timers = new Map<string, number>();
    let hiddenSinceMs: number | null = document.visibilityState === "hidden" ? Date.now() : null;

    const scheduleInvalidate = (key: string, queryKey: unknown[], delayMs = 350) => {
      const existing = timers.get(key);
      if (existing !== undefined) window.clearTimeout(existing);
      const id = window.setTimeout(() => {
        timers.delete(key);
        void queryClient.invalidateQueries({ queryKey });
      }, delayMs);
      timers.set(key, id);
    };

    const scheduleCatalogRefresh = () => {
      const existing = timers.get("catalog");
      if (existing !== undefined) window.clearTimeout(existing);
      const id = window.setTimeout(() => {
        timers.delete("catalog");
        catalogService.clearCache();
        void queryClient.invalidateQueries({ queryKey: ["catalog"] });
        void queryClient.invalidateQueries({ queryKey: ["admin-batches"], refetchType: "none" });
      }, 350);
      timers.set("catalog", id);
    };

    const handleTradeChange = () => {
      scheduleInvalidate("my-trades", ["my-trades"], 300);
      scheduleInvalidate("incoming-trades-count", ["incoming-trades-count"], 300);
      scheduleInvalidate("pending-trade-card-ids", ["pending-trade-card-ids"], 350);
      scheduleInvalidate("recent-trades", ["recent-trades"], 450);
    };

    let liveChannel = supabase.channel(`live-${userId}`).on(
      "postgres_changes",
      { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
      (payload) => {
        const nextRow = payload.new as Partial<ProfileRecord> | null;
        if (nextRow && payload.eventType === "UPDATE") {
          const cached = queryClient.getQueryData<ProfileRecord | null>(["auth-profile"]);
          if (cached) {
            const statusOrBanChanged =
              nextRow.status !== cached.status ||
              nextRow.role !== cached.role ||
              nextRow.is_permanently_banned !== cached.is_permanently_banned ||
              nextRow.game_banned_until !== cached.game_banned_until;
            queryClient.setQueryData<ProfileRecord | null>(["auth-profile"], {
              ...cached,
              ...nextRow,
            });
            if (!statusOrBanChanged) return;
          }
        }
        scheduleInvalidate("auth-profile", ["auth-profile"], 250);
      },
    );

    if (!isApprovedActive) {
      liveChannel.subscribe();
      usePresenceStore.getState().clear();
      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        void supabase.removeChannel(liveChannel);
      };
    }

    liveChannel = liveChannel
      .on("postgres_changes", { event: "*", schema: "public", table: "system_config" }, (payload) => {
        scheduleCatalogRefresh();
        scheduleInvalidate("pack-status", ["pack-status"]);
        scheduleInvalidate("live-events", ["live-events"]);
        const nextRow = payload.new as { latest_app_version?: string | null } | null;
        const prevRow = payload.old as { latest_app_version?: string | null } | null;
        if (nextRow?.latest_app_version && nextRow.latest_app_version !== prevRow?.latest_app_version) {
          window.dispatchEvent(
            new CustomEvent("bommel-check-update", { detail: { version: nextRow.latest_app_version } }),
          );
        }
      })
      .on(
        "postgres_changes",
        isReviewer
          ? { event: "*", schema: "public", table: "card_requests" }
          : { event: "*", schema: "public", table: "card_requests", filter: `requester_id=eq.${userId}` },
        () => {
          if (isReviewer) {
            scheduleInvalidate("pending-card-requests-count", ["pending-card-requests-count"], 300);
            scheduleInvalidate("admin-card-requests", ["admin-card-requests"], 400);
          }
          scheduleInvalidate("my-card-requests", ["my-card-requests"], 400);
        },
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "rare_pulls_feed" }, (payload) => {
        scheduleInvalidate("rare-pulls-feed", ["rare-pulls-feed"], 350);
        const row = payload.new as { is_first_discovery?: boolean } | null;
        if (row?.is_first_discovery) {
          scheduleCatalogRefresh();
          const lang = useUiStore.getState().language;
          useToastStore.getState().push(
            lang === "de"
              ? "✨ ERSTENTDECKUNG! Eine geheime Karte wurde gerade zum ersten Mal gezogen!"
              : "✨ FIRST DISCOVERY! A hidden Secret card was just discovered for the first time!",
            "success",
            { durationMs: 8000 },
          );
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "rare_pull_reactions" }, () => {
        scheduleInvalidate("rare-pull-reactions", ["rare-pull-reactions"], 350);
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trades", filter: `sender_id=eq.${userId}` },
        handleTradeChange,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trades", filter: `receiver_id=eq.${userId}` },
        handleTradeChange,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          scheduleInvalidate("notifications", ["notifications", userId], 250);
          if (payload.eventType === "INSERT") {
            const row = payload.new as Partial<NotificationRecord> | null;
            const data =
              row?.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
                ? (row.payload as Record<string, unknown>)
                : {};
            if (row?.type === "friend_request_received") {
              const name = typeof data.from_username === "string" ? data.from_username : "Player";
              useToastStore.getState().push(
                i18n.t("notifications.friendRequestReceived", { name }),
                "info",
                {
                  durationMs: 6500,
                  actionLabel: i18n.t("notifications.openFriends"),
                  onAction: () => useUiStore.getState().openFriends(),
                },
              );
              scheduleInvalidate("friends", ["friends"], 250);
            } else if (row?.type === "friend_request_accepted") {
              const name = typeof data.by_username === "string" ? data.by_username : "Player";
              const byUserId = typeof data.by_user_id === "string" ? data.by_user_id : null;
              useToastStore.getState().push(
                i18n.t("notifications.friendRequestAccepted", { name }),
                "success",
                {
                  durationMs: 6500,
                  actionLabel: byUserId
                    ? i18n.t("notifications.viewProfile")
                    : i18n.t("notifications.openFriends"),
                  onAction: () => {
                    if (byUserId) useUiStore.getState().openProfile(byUserId);
                    else useUiStore.getState().openFriends();
                  },
                },
              );
              scheduleInvalidate("friends", ["friends"], 250);
            } else if (row?.type === "trade_accepted") {
              scheduleInvalidate(`user-cards-${userId}`, ["user-cards", userId], 250);
              scheduleInvalidate(`user-stats-${userId}`, ["user-stats", userId], 250);
            }
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships", filter: `requester_id=eq.${userId}` },
        () => scheduleInvalidate("friends", ["friends"], 350),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships", filter: `addressee_id=eq.${userId}` },
        () => scheduleInvalidate("friends", ["friends"], 350),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "shop_items" }, () => {
        scheduleInvalidate("shop-items", ["shop-items"], 500);
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profile_revert_notices", filter: `user_id=eq.${userId}` },
        () => {
          scheduleInvalidate("profile-revert-notices", ["profile-revert-notices", userId], 150);
          scheduleInvalidate("auth-profile", ["auth-profile"], 200);
          scheduleInvalidate(`user-cards-${userId}`, ["user-cards", userId], 200);
          scheduleInvalidate(`user-stats-${userId}`, ["user-stats", userId], 200);
          scheduleInvalidate("user-badges", ["user-badges"], 200);
          scheduleInvalidate("pack-status", ["pack-status"], 200);
          scheduleInvalidate("leaderboard", ["leaderboard"], 400);
        },
      )
      .subscribe();

    const presenceChannel = supabase.channel("bommel-online-presence", {
      config: { presence: { key: userId } },
    });

    const syncOnlineIds = () => {
      const state = presenceChannel.presenceState();
      usePresenceStore.getState().setOnlineUserIds(Object.keys(state));
    };

    presenceChannel
      .on("presence", { event: "sync" }, syncOnlineIds)
      .on("presence", { event: "join" }, syncOnlineIds)
      .on("presence", { event: "leave" }, syncOnlineIds)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void presenceChannel.track({
            user_id: userId,
            online_at: new Date().toISOString(),
          });
        }
      });

    void sessionService.startSession().catch(() => {});

    const touchPresence = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      void sessionService.heartbeatSession().catch(() => {});
    };

    const heartbeatId = window.setInterval(touchPresence, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenSinceMs = Date.now();
        return;
      }
      const hiddenDuration = hiddenSinceMs ? Date.now() - hiddenSinceMs : 0;
      hiddenSinceMs = null;
      if (hiddenDuration >= VISIBILITY_REFETCH_MIN_HIDDEN_MS) {
        touchPresence();
        void queryClient.invalidateQueries({ refetchType: "active" });
      }
    };
    const onOnline = () => {
      touchPresence();
      void queryClient.invalidateQueries({ refetchType: "active" });
    };
    const onBeforeUnload = () => {
      void sessionService.endSession().catch(() => {});
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      void supabase.removeChannel(liveChannel);
      void supabase.removeChannel(presenceChannel);
    };
  }, [userId, isApprovedActive, isReviewer, queryClient]);
}
