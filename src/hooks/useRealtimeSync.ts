import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import i18n from "@/i18n";
import { catalogService } from "@/services/catalogService";
import { mobileNotificationService } from "@/services/mobileNotificationService";
import type { NotificationRecord } from "@/services/notificationService";
import { sessionService } from "@/services/sessionService";
import { getSupabaseClient, hasSupabaseEnv } from "@/services/supabaseClient";
import { usePresenceStore, type OnlinePlatformState } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, ProfileRecord } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";

const HEARTBEAT_INTERVAL_MS = 300_000;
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

    const handleTradeChange = (payload?: { new?: unknown }) => {
      scheduleInvalidate("my-trades", ["my-trades"], 300);
      scheduleInvalidate("incoming-trades-count", ["incoming-trades-count"], 300);
      scheduleInvalidate("pending-trade-card-ids", ["pending-trade-card-ids"], 350);
      scheduleInvalidate("recent-trades", ["recent-trades"], 450);
      if ((payload?.new as { status?: string } | null)?.status === "accepted") {
        scheduleInvalidate(`my-quests-${userId}`, ["my-quests", userId], 450);
      }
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
            if (typeof nextRow.bommel_coins === "number" && nextRow.bommel_coins > cached.bommel_coins) {
              scheduleInvalidate(`my-quests-${userId}`, ["my-quests", userId], 600);
            }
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
        const nextRow = payload.new as {
          catalog_version?: number | null;
          latest_app_version?: string | null;
        } | null;
        const prevRow = payload.old as { latest_app_version?: string | null } | null;
        const cachedCatalog = queryClient.getQueryData<CatalogSnapshot>(["catalog"]);
        if (
          typeof nextRow?.catalog_version !== "number" ||
          !cachedCatalog ||
          nextRow.catalog_version !== cachedCatalog.catalogVersion
        ) {
          scheduleCatalogRefresh();
        }
        scheduleInvalidate("pack-status", ["pack-status"]);
        if (nextRow?.latest_app_version && nextRow.latest_app_version !== prevRow?.latest_app_version) {
          window.dispatchEvent(
            new CustomEvent("bommel-check-update", { detail: { version: nextRow.latest_app_version } }),
          );
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "live_events" }, () => {
        scheduleInvalidate("live-events", ["live-events"], 300);
        scheduleInvalidate("auto-event-status", ["auto-event-status"], 350);
        scheduleInvalidate("pack-status", ["pack-status"], 400);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "auto_event_config" }, () => {
        scheduleInvalidate("auto-event-status", ["auto-event-status"], 300);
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
        const row = payload.new as {
          is_first_discovery?: boolean;
          card_id?: string;
          rarity_id?: string;
          user_id?: string;
        } | null;
        const lang = useUiStore.getState().language;
        if (row?.is_first_discovery) {
          scheduleCatalogRefresh();
          useToastStore.getState().push(
            lang === "de"
              ? "✨ ERSTENTDECKUNG! Eine geheime Karte wurde gerade zum ersten Mal gezogen!"
              : "✨ FIRST DISCOVERY! A hidden Secret card was just discovered for the first time!",
            "success",
            { durationMs: 8000 },
          );
        }
        if (isMobilePlatform() && useUiStore.getState().mobilePushRarePulls && row?.user_id !== userId) {
          const cat = queryClient.getQueryData<CatalogSnapshot>(["catalog"]);
          const pulledCard = row?.card_id ? cat?.cards.find((c) => c.id === row.card_id) : undefined;
          const pulledRarity = row?.rarity_id ? cat?.rarities.find((r) => r.id === row.rarity_id) : undefined;
          const rarityName = pulledRarity
            ? lang === "de"
              ? pulledRarity.name_de
              : pulledRarity.name_en
            : lang === "de"
              ? "Selten"
              : "Rare";
          const cardText = pulledCard ? `#${pulledCard.rank} ${pulledCard.name}` : rarityName;
          void mobileNotificationService.sendMobileNotification({
            title: row?.is_first_discovery
              ? lang === "de"
                ? "✨ Erstentdeckung!"
                : "✨ First Discovery!"
              : lang === "de"
                ? `✨ Seltener Pull (${rarityName})`
                : `✨ Rare Pull (${rarityName})`,
            body:
              lang === "de"
                ? `${cardText} wurde gerade von der Community gezogen!`
                : `${cardText} was just pulled in the community!`,
          });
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
            } else if (row?.type === "trade_received") {
              const from = typeof data.from === "string" && data.from.trim() ? data.from.trim() : "Player";
              const tradeId = typeof data.trade_id === "string" ? data.trade_id : null;
              scheduleInvalidate(`my-trades-${userId}`, ["my-trades", userId], 150);
              useToastStore.getState().push(
                i18n.t(row.title_key || "notifications.tradeReceived", { from }),
                "info",
                {
                  durationMs: 6500,
                  actionLabel: i18n.t("nav.trading"),
                  onAction: () => {
                    if (tradeId) {
                      useTradeDraftStore.getState().setActiveTradeId(tradeId);
                    }
                    useUiStore.getState().setActiveTab("trading");
                  },
                },
              );
              if (isMobilePlatform() && useUiStore.getState().mobilePushTradeRequests) {
                const lang = useUiStore.getState().language;
                void mobileNotificationService.sendMobileNotification({
                  title: lang === "de" ? "Neue Tauschanfrage!" : "New Trade Request!",
                  body:
                    lang === "de"
                      ? `${from} hat dir ein Tauschangebot geschickt.`
                      : `${from} sent you a trade offer.`,
                });
              }
            } else if (row?.type === "trade_accepted") {
              scheduleInvalidate(`user-cards-${userId}`, ["user-cards", userId], 250);
              scheduleInvalidate(`user-stats-${userId}`, ["user-stats", userId], 250);
              scheduleInvalidate(`my-quests-${userId}`, ["my-quests", userId], 400);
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
      .subscribe();

    let disposed = false;
    let presenceChannel: ReturnType<typeof supabase.channel> | null = null;
    let presenceSubscribed = false;
    let trackedPlatform: "mobile" | "desktop" | null = null;

    const syncOnlineIds = () => {
      if (!presenceChannel || disposed) return;
      const state = presenceChannel.presenceState<{ platform?: string }>();
      const next: Record<string, OnlinePlatformState> = {};
      for (const [uid, metas] of Object.entries(state)) {
        if (!Array.isArray(metas) || metas.length === 0) continue;
        let desktop = false;
        let mobile = false;
        for (const meta of metas) {
          if (meta?.platform === "mobile") mobile = true;
          else desktop = true;
        }
        next[uid] = { desktop, mobile };
      }
      usePresenceStore.getState().setOnlinePresence(next);
    };

    const trackCurrentPlatform = (force = false) => {
      if (!presenceChannel || !presenceSubscribed || disposed) return;
      const nextPlatform: "mobile" | "desktop" = isMobilePlatform() ? "mobile" : "desktop";
      if (!force && trackedPlatform === nextPlatform) return;
      trackedPlatform = nextPlatform;
      void presenceChannel.track({
        user_id: userId,
        platform: nextPlatform,
        online_at: new Date().toISOString(),
      });
    };

    const initPresence = async () => {
      const existing = supabase
        .getChannels()
        .find((c) => c.topic === "realtime:bommel-online-presence");
      if (existing) {
        await supabase.removeChannel(existing);
      }
      if (disposed) return;

      const channel = supabase.channel("bommel-online-presence", {
        config: { presence: { key: userId } },
      });
      presenceChannel = channel;

      channel
        .on("presence", { event: "sync" }, syncOnlineIds)
        .on("presence", { event: "join" }, syncOnlineIds)
        .on("presence", { event: "leave" }, syncOnlineIds)
        .subscribe((status) => {
          if (disposed) return;
          if (status === "SUBSCRIBED") {
            presenceSubscribed = true;
            syncOnlineIds();
            trackCurrentPlatform(true);
          } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            presenceSubscribed = false;
          }
        });
    };

    void initPresence();

    void sessionService.startSession().catch(() => {});

    const touchPresence = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      void sessionService.heartbeatSession().catch(() => {});
    };

    const refreshLightweightActive = () => {
      void queryClient.invalidateQueries({ queryKey: ["pack-status"], refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: ["live-events"], refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: ["auto-event-status"], refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: ["notifications", userId], refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"], refetchType: "active" });
      void queryClient.invalidateQueries({ queryKey: ["incoming-trades-count", userId], refetchType: "active" });
    };

    const heartbeatId = window.setInterval(touchPresence, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenSinceMs = Date.now();
        return;
      }
      trackCurrentPlatform(true);
      const hiddenDuration = hiddenSinceMs ? Date.now() - hiddenSinceMs : 0;
      hiddenSinceMs = null;
      if (hiddenDuration >= VISIBILITY_REFETCH_MIN_HIDDEN_MS) {
        touchPresence();
        refreshLightweightActive();
      }
    };
    const onOnline = () => {
      trackCurrentPlatform(true);
      touchPresence();
      refreshLightweightActive();
    };
    const onResize = () => {
      trackCurrentPlatform(false);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("resize", onResize);

    return () => {
      disposed = true;
      presenceSubscribed = false;
      window.clearInterval(heartbeatId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("resize", onResize);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      void supabase.removeChannel(liveChannel);
      if (presenceChannel) {
        void supabase.removeChannel(presenceChannel);
      }
    };
  }, [userId, isApprovedActive, isReviewer, queryClient]);
}
