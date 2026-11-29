import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Ban, Clock, Coins, Eye, EyeOff, Flame, Gift, History, RotateCcw, Sparkles, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BADGE_FAMILIES, pickBadgeText } from "@/config/badges";
import { getActiveProfileBans } from "@/features/profile/banUtils";
import { adminService } from "@/services/adminService";
import { badgeService } from "@/services/badgeService";
import { sessionService } from "@/services/sessionService";
import { usePresenceStore } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, UserSessionRecord } from "@/types/domain";
import { UserSessionModal } from "./UserSessionModal";

function computeLivePackTimer(
  packsStored: number,
  lastRegenIso: string,
  packCap: number,
  regenSeconds: number,
  nowMs: number,
): { packs: number; nextInSeconds: number } {
  if (packsStored >= packCap) return { packs: packsStored, nextInSeconds: 0 };
  const lastMs = new Date(lastRegenIso).getTime();
  const elapsedSec = Math.max(0, Math.floor((nowMs - lastMs) / 1000));
  const earned = Math.floor(elapsedSec / regenSeconds);
  const packs = Math.min(packCap, packsStored + earned);
  if (packs >= packCap) return { packs, nextInSeconds: 0 };
  const remainder = elapsedSec % regenSeconds;
  return { packs, nextInSeconds: Math.max(1, regenSeconds - remainder) };
}

function formatMmSs(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function UserModerationSection({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminService.listAllUsers(),
  });
  const sysCfgQuery = useQuery({
    queryKey: ["admin-system-config"],
    queryFn: () => adminService.getSystemConfig(),
    staleTime: 60_000,
  });

  const [selectedUserId, setSelectedUserId] = useState("");
  const [coinsDelta, setCoinsDelta] = useState(0);
  const [packsDelta, setPacksDelta] = useState(0);
  const [grantCardId, setGrantCardId] = useState(catalog.cards[0]?.id ?? "");
  const [grantFinishId, setGrantFinishId] = useState(catalog.finishes[0]?.id ?? "");
  const [banHours, setBanHours] = useState(24);
  const [permBan, setPermBan] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [inspectingSession, setInspectingSession] = useState<UserSessionRecord | null>(null);

  useEffect(() => {
    if (!selectedUserId) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [selectedUserId]);

  const selectedBadgesQuery = useQuery({
    queryKey: ["user-badges", selectedUserId],
    queryFn: () => badgeService.fetchUserBadges(selectedUserId),
    enabled: Boolean(selectedUserId),
  });

  const sessionsQuery = useQuery({
    queryKey: ["admin-user-sessions", selectedUserId],
    queryFn: () => sessionService.listUserSessions(selectedUserId),
    enabled: Boolean(selectedUserId),
  });

  const isSessionOngoing = (session: UserSessionRecord) => {
    if (session.ended_at !== null) return false;
    if (onlineUserIds.has(session.user_id)) return true;
    return nowMs - new Date(session.last_active_at).getTime() < 3 * 60_000;
  };

  const selectedBadgeSet = useMemo(
    () => new Set((selectedBadgesQuery.data ?? []).map((b) => b.badge_key)),
    [selectedBadgesQuery.data],
  );

  const toggleBadgeMutation = useMutation({
    mutationFn: (vars: { badgeKey: string; grant: boolean }) =>
      badgeService.adminSetUserBadge(selectedUserId, vars.badgeKey, vars.grant),
    onSuccess: (_data, vars) => {
      pushToast(vars.grant ? t("admin.badgeGranted") : t("admin.badgeRemoved"), "success");
      void queryClient.invalidateQueries({ queryKey: ["user-badges", selectedUserId] });
      void queryClient.invalidateQueries({ queryKey: ["badge-percentages"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const setRoleMutation = useMutation({
    mutationFn: (vars: { userId: string; role: "user" | "helper" }) =>
      adminService.setUserRole(vars.userId, vars.role),
    onSuccess: (_data, vars) => {
      pushToast(
        vars.role === "helper"
          ? language === "de"
            ? "Helfer-Rolle zugewiesen"
            : "Assigned Helper role"
          : language === "de"
            ? "Helfer-Rolle entfernt"
            : "Removed Helper role",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const users = usersQuery.data ?? [];
  const selected = users.find((u) => u.id === selectedUserId) ?? null;
  const activeBans = selected ? getActiveProfileBans(selected) : [];
  const packCap = sysCfgQuery.data?.pack_cap ?? 10;
  const regenSeconds = sysCfgQuery.data?.pack_regen_seconds ?? 600;
  const livePack = selected
    ? computeLivePackTimer(selected.packs_stored, selected.last_pack_regen_at, packCap, regenSeconds, nowMs)
    : null;

  const moderate = useMutation({
    mutationFn: (vars: { action: string; payload: Record<string, unknown>; successMessage: string }) =>
      adminService.moderateUser(selectedUserId, vars.action, vars.payload).then(() => vars.successMessage),
    onSuccess: (msg) => {
      pushToast(msg, "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    },
  });

  const untilIso = () => new Date(Date.now() + banHours * 3600_000).toISOString();

  const handleGrantCard = () => {
    if (!selected) return;
    const card = catalog.cards.find((c) => c.id === grantCardId);
    const finish = catalog.finishes.find((f) => f.id === grantFinishId);
    moderate.mutate({
      action: "grant_card",
      payload: { card_id: grantCardId, finish_id: grantFinishId },
      successMessage: `Granted #${card?.rank ?? "?"} ${card?.name ?? ""} (${finish?.name_en ?? "Normal"}) to ${selected.username}`,
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          className="min-w-[260px] rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
        >
          <option value="">Select user...</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.username} ({u.role}{u.is_invisible ? " · INVISIBLE" : ""}) · {u.bommel_coins} coins
            </option>
          ))}
        </select>

        {selected && activeBans.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeBans.map((b) => (
              <span
                key={b.key}
                className="rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-200"
              >
                {b.label} · {b.durationLabel}
              </span>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-surface-950 px-4 py-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {selected.bommel_coins.toLocaleString()} coins
            </span>
            {livePack && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-orange-300">
                <Sparkles className="h-3.5 w-3.5" />
                {livePack.packs} / {packCap} packs
              </span>
            )}
            {livePack && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-mono text-xs font-bold text-sky-300">
                <Clock className="h-3.5 w-3.5" />
                {livePack.packs >= packCap
                  ? t("admin.packTimerFull")
                  : t("admin.packTimerNext", { time: formatMmSs(livePack.nextInSeconds) })}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-300">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              {t("admin.userStreakSummary", {
                current: selected.login_streak ?? 0,
                longest: selected.longest_login_streak ?? 0,
              })}
            </span>
            <span className="font-mono text-xs text-slate-400">
              {t("admin.userDismantledSummary", { count: selected.dismantled_total ?? 0 })}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {selected.role !== "admin" && (
                <button
                  type="button"
                  disabled={setRoleMutation.isPending}
                  onClick={() =>
                    setRoleMutation.mutate({
                      userId: selected.id,
                      role: selected.role === "helper" ? "user" : "helper",
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition disabled:opacity-50 ${
                    selected.role === "helper"
                      ? "border-cyan-400/55 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                      : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {selected.role === "helper"
                    ? language === "de"
                      ? "Helfer-Rolle: AN"
                      : "Helper Role: ON"
                    : language === "de"
                      ? "Zum Helfer machen"
                      : "Make Helper"}
                </button>
              )}
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  moderate.mutate({
                    action: "set_invisible",
                    payload: { is_invisible: !selected.is_invisible },
                    successMessage: selected.is_invisible
                      ? t("admin.userVisibleToast", { name: selected.username })
                      : t("admin.userInvisibleToast", { name: selected.username }),
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition disabled:opacity-50 ${
                  selected.is_invisible
                    ? "border-fuchsia-400/55 bg-fuchsia-500/20 text-fuchsia-200 hover:bg-fuchsia-500/30"
                    : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
                }`}
              >
                {selected.is_invisible ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    {t("admin.invisibleOnBtn")}
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    {t("admin.invisibleOffBtn")}
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Economy &amp; Packs</p>
            <label className="block space-y-1">
              <span className="text-slate-400">BommelCoin Delta (+/-)</span>
              <input
                type="number"
                value={coinsDelta}
                onChange={(e) => setCoinsDelta(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Packs Delta (+/-)</span>
              <input
                type="number"
                value={packsDelta}
                onChange={(e) => setPacksDelta(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  moderate.mutate({
                    action: "adjust_economy",
                    payload: { coins_delta: coinsDelta, packs_delta: packsDelta },
                    successMessage: `Adjusted ${selected.username}: ${coinsDelta >= 0 ? "+" : ""}${coinsDelta} coins, ${packsDelta >= 0 ? "+" : ""}${packsDelta} packs`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-surface-950 hover:bg-amber-400"
              >
                <Coins className="h-3.5 w-3.5" /> Apply
              </button>
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  moderate.mutate({
                    action: "adjust_economy",
                    payload: { reset_timer: true },
                    successMessage: `Reset pack regen timer for ${selected.username}`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-slate-200 hover:bg-surface-700"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Timer
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Grant Card</p>
            <select
              value={grantCardId}
              onChange={(e) => setGrantCardId(e.target.value)}
              className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
            >
              {catalog.cards.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.rank} {c.name}
                </option>
              ))}
            </select>
            <select
              value={grantFinishId}
              onChange={(e) => setGrantFinishId(e.target.value)}
              className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
            >
              {catalog.finishes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name_de} / {f.name_en}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={moderate.isPending}
              onClick={handleGrantCard}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
            >
              <Gift className="h-3.5 w-3.5" /> Grant Copy
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Timed &amp; Permanent Bans</p>
            <label className="block space-y-1">
              <span className="text-slate-400">Duration (hours)</span>
              <input
                type="number"
                min={1}
                disabled={permBan}
                value={banHours}
                onChange={(e) => setBanHours(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white disabled:opacity-45"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-rose-300">
              <input type="checkbox" checked={permBan} onChange={() => setPermBan((v) => !v)} className="accent-rose-500" />
              <span>Permanent (applies to Card Submission, Leaderboard &amp; Game Ban)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: { trade_banned_until: untilIso() },
                    successMessage: `Trade-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Trade Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: { profile_edit_banned_until: untilIso() },
                    successMessage: `Profile-edit banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Profile Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      card_request_banned_until: permBan ? null : untilIso(),
                      is_card_request_permanently_banned: permBan,
                    },
                    successMessage: permBan
                      ? `Permanently card-submission banned ${selected.username}`
                      : `Card-submission banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="rounded-lg border border-orange-500/45 bg-orange-500/15 px-2.5 py-1 font-semibold text-orange-200 hover:bg-orange-500/25"
              >
                {language === "de" ? "Kartenvorschlag-Ban" : "Card Submission Ban"}
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      leaderboard_banned_until: permBan ? null : untilIso(),
                      is_leaderboard_permanently_banned: permBan,
                    },
                    successMessage: permBan
                      ? `Permanently leaderboard-banned ${selected.username}`
                      : `Leaderboard-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-purple-500/45 bg-purple-500/15 px-2.5 py-1 font-semibold text-purple-200 hover:bg-purple-500/25"
              >
                <Trophy className="h-3 w-3" /> Leaderboard Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      game_banned_until: permBan ? null : untilIso(),
                      is_permanently_banned: permBan,
                    },
                    successMessage: permBan
                      ? `Permanently game-banned ${selected.username}`
                      : `Game-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-500"
              >
                <Ban className="h-3 w-3" /> Game Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      trade_banned_until: null,
                      profile_edit_banned_until: null,
                      card_request_banned_until: null,
                      is_card_request_permanently_banned: false,
                      leaderboard_banned_until: null,
                      is_leaderboard_permanently_banned: false,
                      game_banned_until: null,
                      is_permanently_banned: false,
                    },
                    successMessage: `Cleared all bans for ${selected.username}`,
                  })
                }
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-slate-300 hover:bg-surface-700"
              >
                Clear All
              </button>
            </div>
          </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 font-bold text-white">
                <History className="h-4 w-4 text-sky-400" />
                {t("admin.sessionsHeading", { name: selected.username })}
              </p>
              <span className="font-mono text-[11px] text-slate-400">
                {(sessionsQuery.data ?? []).length}
              </span>
            </div>

            {(sessionsQuery.data ?? []).length === 0 ? (
              <p className="py-3 text-xs text-slate-500">{t("admin.sessionsEmpty")}</p>
            ) : (
              <div className="bommel-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {(sessionsQuery.data ?? []).map((sess) => {
                  const ongoing = isSessionOngoing(sess);
                  const locale = language === "de" ? "de-DE" : "en-GB";
                  const startStr = new Date(sess.started_at).toLocaleString(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  });
                  const endStr = new Date(sess.ended_at ?? sess.last_active_at).toLocaleString(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  });
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      onClick={() => setInspectingSession(sess)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-surface-900/75 px-3 py-2 text-left transition hover:border-amber-400/50 hover:bg-surface-800/80"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {ongoing ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                            {t("admin.sessionOngoing")}
                          </span>
                        ) : (
                          <span className="rounded-full border border-white/10 bg-surface-950 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                            {t("admin.sessionFinished")}
                          </span>
                        )}
                        <span className="font-mono text-xs font-bold text-white">{startStr}</span>
                        {!ongoing && (
                          <span className="font-mono text-[11px] text-slate-400">→ {endStr}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                        <span>{sess.snapshot.stats.total_cards} cards</span>
                        <span>{sess.snapshot.stats.packs_opened} packs</span>
                        <span className="text-amber-300">{sess.snapshot.bommel_coins} coins</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 font-bold text-white">
                <Award className="h-4 w-4 text-amber-400" />
                {t("admin.userBadgesHeading", { name: selected.username })}
              </p>
              <span className="font-mono text-[11px] text-slate-400">
                {selectedBadgeSet.size} / {BADGE_FAMILIES.reduce((s, f) => s + f.tiers.length, 0)}
              </span>
            </div>

            <div className="bommel-scroll max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {BADGE_FAMILIES.map((family) => (
                <div
                  key={family.id}
                  className="rounded-lg border border-white/[0.06] bg-surface-900/70 p-2.5"
                >
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {pickBadgeText(family.label, language)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {family.tiers.map((tier) => {
                      const hasBadge = selectedBadgeSet.has(tier.key);
                      return (
                        <button
                          key={tier.key}
                          type="button"
                          disabled={toggleBadgeMutation.isPending}
                          onClick={() =>
                            toggleBadgeMutation.mutate({ badgeKey: tier.key, grant: !hasBadge })
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                            hasBadge
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200"
                              : "border-white/10 bg-surface-950 text-slate-400 hover:border-amber-400/50 hover:text-amber-200"
                          }`}
                        >
                          {pickBadgeText(tier.name, language)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {inspectingSession && (
            <UserSessionModal
              session={inspectingSession}
              user={selected}
              catalog={catalog}
              isOngoing={isSessionOngoing(inspectingSession)}
              onClose={() => setInspectingSession(null)}
              onReverted={() => {
                void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
                void queryClient.invalidateQueries({ queryKey: ["admin-user-sessions", selectedUserId] });
                void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
                void queryClient.invalidateQueries({ queryKey: ["user-cards", selectedUserId] });
                void queryClient.invalidateQueries({ queryKey: ["user-stats", selectedUserId] });
                void queryClient.invalidateQueries({ queryKey: ["user-badges", selectedUserId] });
                void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}