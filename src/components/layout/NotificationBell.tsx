import { useMemo, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ALL_BADGE_TIERS, pickBadgeText } from "@/config/badges";
import { useClickOutside } from "@/hooks/useClickOutside";
import { useNotifications } from "@/hooks/useNotifications";
import type { NotificationRecord } from "@/services/notificationService";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import { useUiStore } from "@/stores/uiStore";
import type { AppLanguage } from "@/types/domain";

type NotificationCategory = "all" | "trades" | "friends" | "badges" | "other";

const CATEGORY_TABS: NotificationCategory[] = ["all", "trades", "friends", "badges", "other"];

function getNotificationCategory(type: string): Exclude<NotificationCategory, "all"> {
  if (type.startsWith("trade_")) return "trades";
  if (type.startsWith("friend_")) return "friends";
  if (type === "badge_earned" || type.startsWith("badge_")) return "badges";
  return "other";
}

function formatNotificationText(
  notification: NotificationRecord,
  t: (key: string, opts?: Record<string, unknown>) => string,
  lang: AppLanguage,
): string {
  const payload =
    notification.payload && typeof notification.payload === "object" && !Array.isArray(notification.payload)
      ? (notification.payload as Record<string, unknown>)
      : {};

  if (notification.type === "friend_request_received") {
    const name = typeof payload.from_username === "string" ? payload.from_username : "Player";
    return t(notification.title_key, { name, defaultValue: notification.title_key });
  }

  if (notification.type === "friend_request_accepted") {
    const name = typeof payload.by_username === "string" ? payload.by_username : "Player";
    return t(notification.title_key, { name, defaultValue: notification.title_key });
  }

  if (notification.type === "badge_earned") {
    const badgeKey = typeof payload.badge_key === "string" ? payload.badge_key : "";
    const found = ALL_BADGE_TIERS.find((b) => b.tier.key === badgeKey);
    const badgeName = found ? pickBadgeText(found.tier.name, lang) : badgeKey;
    return t(notification.title_key, { badge: badgeName, defaultValue: notification.title_key });
  }

  if (notification.type === "trade_received" || notification.type === "trade_countered") {
    const from = typeof payload.from === "string" && payload.from.trim() ? payload.from.trim() : "Player";
    return t(notification.title_key, { ...payload, from, name: from, defaultValue: notification.title_key });
  }

  return t(notification.title_key, { ...payload, defaultValue: notification.title_key });
}

export function NotificationBell({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openFriends = useUiStore((s) => s.openFriends);
  const openProfile = useUiStore((s) => s.openProfile);
  const openUpdates = useUiStore((s) => s.openUpdates);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationCategory>("all");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { notifications, unreadCount, markAllRead, deleteNotification, clearAll } = useNotifications(userId);

  useClickOutside(containerRef, open, () => setOpen(false));

  const unreadByCategory = useMemo(() => {
    const counts: Record<NotificationCategory, number> = {
      all: 0,
      trades: 0,
      friends: 0,
      badges: 0,
      other: 0,
    };
    for (const n of notifications) {
      if (n.is_read) continue;
      counts.all += 1;
      counts[getNotificationCategory(n.type)] += 1;
    }
    return counts;
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (filter === "all") return notifications;
    return notifications.filter((n) => getNotificationCategory(n.type) === filter);
  }, [notifications, filter]);

  const handleNotificationClick = (n: NotificationRecord) => {
    deleteNotification(n.id);
    const payload =
      n.payload && typeof n.payload === "object" && !Array.isArray(n.payload)
        ? (n.payload as Record<string, unknown>)
        : {};
    if (n.type === "friend_request_received") {
      openFriends();
      setOpen(false);
      return;
    }
    if (n.type === "friend_request_accepted") {
      const byId = typeof payload.by_user_id === "string" ? payload.by_user_id : null;
      if (byId) openProfile(byId);
      else openFriends();
      setOpen(false);
      return;
    }
    if (n.type.startsWith("trade_")) {
      const tradeId = typeof payload.trade_id === "string" ? payload.trade_id : null;
      if (tradeId) {
        useTradeDraftStore.getState().setActiveTradeId(tradeId);
      }
      setActiveTab("trading");
      setOpen(false);
      return;
    }
    if (n.type === "app_update") {
      window.dispatchEvent(new Event("bommel-check-update"));
      openUpdates();
      setOpen(false);
      return;
    }
    if (n.type === "badge_earned" || n.type.startsWith("badge_")) {
      openProfile(userId);
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="mobile-notif-popover fixed inset-x-3 top-14 z-50 rounded-xl border border-white/10 bg-surface-900 p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {t("notifications.title")}
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {t("notifications.markAllRead")}
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3 w-3" />
                  {t("notifications.clearAll")}
                </button>
              )}
            </div>
          </div>

          <div className="mb-2.5 flex flex-wrap gap-1 border-b border-white/[0.07] pb-2">
            {CATEGORY_TABS.map((cat) => {
              const active = filter === cat;
              const unread = unreadByCategory[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    active
                      ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
                      : "bg-surface-800/70 text-slate-400 hover:bg-surface-800 hover:text-slate-200"
                  }`}
                >
                  <span>{t(`notifications.filter.${cat}`)}</span>
                  {unread > 0 && cat !== "all" && (
                    <span className="rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
                      {unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {filteredNotifications.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              {filter === "all" ? t("notifications.empty") : t("notifications.emptyCategory")}
            </p>
          ) : (
            <ul className="bommel-scroll max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredNotifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(n)}
                    className={`w-full rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-surface-800 ${
                      n.is_read ? "bg-surface-800/40 text-slate-400" : "bg-amber-500/15 text-slate-100"
                    }`}
                  >
                    {formatNotificationText(n, t, language)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
