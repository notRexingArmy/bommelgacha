import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogService } from "@/services/catalogService";
import { getSupabaseClient, hasSupabaseEnv } from "@/services/supabaseClient";
import { usePresenceStore } from "@/stores/presenceStore";
import type { ProfileRecord } from "@/types/domain";

const HEARTBEAT_INTERVAL_MS = 90_000;

export function useRealtimeSync(userId: string | undefined, isApprovedActive: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId || !hasSupabaseEnv()) {
      usePresenceStore.getState().clear();
      return;
    }

    const supabase = getSupabaseClient();
    const timers = new Map<string, number>();

    const scheduleInvalidate = (key: string, queryKey: unknown[], delayMs = 250) => {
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
        void queryClient.invalidateQueries({ queryKey: ["admin-batches"] });
      }, 250);
      timers.set("catalog", id);
    };

    const ownProfileChannel = supabase
      .channel(`own-profile-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
        (payload) => {
          const nextRow = payload.new as Partial<ProfileRecord> | null;
          const cached = queryClient.getQueryData<ProfileRecord | null>(["auth-profile"]);
          if (nextRow && cached && payload.eventType === "UPDATE") {
            const changedKeys = Object.keys(nextRow).filter(
              (k) =>
                nextRow[k as keyof ProfileRecord] !== cached[k as keyof ProfileRecord],
            );
            if (changedKeys.length === 1 && changedKeys[0] === "last_seen_at") {
              queryClient.setQueryData<ProfileRecord | null>(["auth-profile"], (prev) =>
                prev
                  ? { ...prev, last_seen_at: nextRow.last_seen_at ?? prev.last_seen_at }
                  : prev,
              );
              return;
            }
          }
          scheduleInvalidate("auth-profile", ["auth-profile"], 150);
          scheduleInvalidate("pack-status", ["pack-status"], 150);
        },
      )
      .subscribe();

    if (!isApprovedActive) {
      usePresenceStore.getState().clear();
      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        void supabase.removeChannel(ownProfileChannel);
      };
    }

    const dbChannel = supabase
      .channel(`db-live-sync-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "system_config" }, () => {
        scheduleCatalogRefresh();
        scheduleInvalidate("pack-status", ["pack-status"]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "rarities" }, () => {
        scheduleCatalogRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "finish_variants" }, () => {
        scheduleCatalogRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "pack_types" }, () => {
        scheduleCatalogRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "cards" }, () => {
        scheduleCatalogRefresh();
        scheduleInvalidate("card-rank-history", ["card-rank-history"]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "card_batches" }, () => {
        scheduleCatalogRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, (payload) => {
        const nextRow = payload.new as Partial<ProfileRecord> | null;
        const targetId = nextRow?.id ?? (payload.old as { id?: string } | null)?.id;
        if (targetId) {
          scheduleInvalidate(`profile-view-${targetId}`, ["profile-view", targetId], 300);
        }
        scheduleInvalidate("leaderboard", ["leaderboard"], 800);
        scheduleInvalidate("friends", ["friends"], 800);
        scheduleInvalidate("approved-players", ["approved-players"], 800);
        scheduleInvalidate("admin-users", ["admin-users"], 800);
        scheduleInvalidate("admin-pending", ["admin-pending"], 500);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_cards" }, (payload) => {
        const row = (payload.new || payload.old) as { user_id?: string; card_id?: string } | null;
        if (row?.user_id) {
          scheduleInvalidate(`user-cards-${row.user_id}`, ["user-cards", row.user_id], 250);
        } else {
          scheduleInvalidate("user-cards", ["user-cards"], 250);
        }
        scheduleInvalidate("card-owners", ["card-owners"], 400);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_stats" }, (payload) => {
        const row = (payload.new || payload.old) as { user_id?: string } | null;
        if (row?.user_id) {
          scheduleInvalidate(`user-stats-${row.user_id}`, ["user-stats", row.user_id], 250);
        } else {
          scheduleInvalidate("user-stats", ["user-stats"], 250);
        }
        scheduleInvalidate("leaderboard", ["leaderboard"], 400);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "rare_pulls_feed" }, () => {
        scheduleInvalidate("rare-pulls-feed", ["rare-pulls-feed"], 200);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "trades" }, () => {
        scheduleInvalidate("my-trades", ["my-trades"], 200);
        scheduleInvalidate("pending-trade-card-ids", ["pending-trade-card-ids"], 200);
        scheduleInvalidate("recent-trades", ["recent-trades"], 300);
        scheduleInvalidate("admin-trades", ["admin-trades"], 300);
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => {
          scheduleInvalidate("notifications", ["notifications", userId], 150);
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => {
        scheduleInvalidate("friends", ["friends"], 200);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_blocks" }, () => {
        scheduleInvalidate("blocked-users", ["blocked-users"], 200);
        scheduleInvalidate("blocked-between", ["blocked-between"], 200);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "redeem_codes" }, () => {
        scheduleInvalidate("admin-codes", ["admin-codes"], 250);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "bug_reports" }, () => {
        scheduleInvalidate("bug-reports", ["bug-reports"], 250);
        scheduleInvalidate("admin-reports", ["admin-reports"], 250);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "admin_audit_logs" }, () => {
        scheduleInvalidate("admin-audit-logs", ["admin-audit-logs"], 300);
      })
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

    const touchPresence = () => {
      if (!navigator.onLine) return;
      void supabase.rpc("touch_presence");
    };

    touchPresence();
    const heartbeatId = window.setInterval(touchPresence, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      touchPresence();
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ refetchType: "active" });
      }
    };
    const onOnline = () => {
      touchPresence();
      void queryClient.invalidateQueries({ refetchType: "active" });
    };
    const onBeforeUnload = () => {
      touchPresence();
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
      touchPresence();
      usePresenceStore.getState().clear();
      void supabase.removeChannel(presenceChannel);
      void supabase.removeChannel(dbChannel);
      void supabase.removeChannel(ownProfileChannel);
    };
  }, [userId, isApprovedActive, queryClient]);
}