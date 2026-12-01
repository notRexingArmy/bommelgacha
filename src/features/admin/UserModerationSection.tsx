import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Ban,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Hash,
  History,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";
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

type ModSubTab = "economy" | "bans" | "sessions" | "badges";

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
  const openProfile = useUiStore((s) => s.openProfile);
  const isDe = language === "de";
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

  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [subTab, setSubTab] = useState<ModSubTab>("economy");
  const [coinsDelta, setCoinsDelta] = useState(0);
  const [packsDelta, setPacksDelta] = useState(0);
  const [cardSearch, setCardSearch] = useState("");
  const [grantCardId, setGrantCardId] = useState(catalog.cards[0]?.id ?? "");
  const [grantFinishId, setGrantFinishId] = useState(catalog.finishes[0]?.id ?? "");
  const [grantMintInput, setGrantMintInput] = useState("");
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

  const filteredGrantCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    const list = catalog.cards.filter((c) => c.status === "active");
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.rank).includes(q) ||
        `#${c.rank}`.includes(q),
    );
  }, [catalog.cards, cardSearch]);

  useEffect(() => {
    if (filteredGrantCards.length > 0 && !filteredGrantCards.some((c) => c.id === grantCardId)) {
      setGrantCardId(filteredGrantCards[0].id);
    }
  }, [filteredGrantCards, grantCardId]);

  const selectedGrantCard = useMemo(
    () => catalog.cards.find((c) => c.id === grantCardId) ?? null,
    [catalog.cards, grantCardId],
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
          ? isDe
            ? "Helfer-Rolle zugewiesen"
            : "Assigned Helper role"
          : isDe
            ? "Helfer-Rolle entfernt"
            : "Removed Helper role",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const setLeaderboardInvisibleMutation = useMutation({
    mutationFn: (vars: { userId: string; hidden: boolean; username: string }) =>
      adminService.setLeaderboardInvisible(vars.userId, vars.hidden).then(() => vars),
    onSuccess: (vars) => {
      pushToast(
        vars.hidden
          ? isDe
            ? `${vars.username} wird auf der Rangliste ausgeblendet`
            : `${vars.username} is now hidden from Leaderboard`
          : isDe
            ? `${vars.username} ist auf der Rangliste wieder sichtbar`
            : `${vars.username} is now visible on Leaderboard`,
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Action failed", "error"),
  });

  const users = usersQuery.data ?? [];
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (!q) return true;
        return u.username.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aOn = onlineUserIds.has(a.id) ? 1 : 0;
        const bOn = onlineUserIds.has(b.id) ? 1 : 0;
        if (aOn !== bOn) return bOn - aOn;
        return a.username.localeCompare(b.username);
      });
  }, [users, userSearch, onlineUserIds]);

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
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-economy-dashboard"] });
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    },
  });

  const untilIso = () => new Date(Date.now() + banHours * 3600_000).toISOString();

  const handleGrantCard = () => {
    if (!selected || !grantCardId) return;
    const card = catalog.cards.find((c) => c.id === grantCardId);
    const finish = catalog.finishes.find((f) => f.id === grantFinishId);
    const parsedMint = grantMintInput.trim() ? Math.floor(Number(grantMintInput.trim())) : null;
    if (parsedMint !== null && (!Number.isFinite(parsedMint) || parsedMint < 1)) {
      pushToast(isDe ? "Mint-Nummer muss mindestens 1 sein" : "Mint number must be at least 1", "error");
      return;
    }

    const payload: Record<string, unknown> = {
      card_id: grantCardId,
      finish_id: grantFinishId,
    };
    if (parsedMint !== null) payload.mint_number = parsedMint;

    moderate.mutate({
      action: "grant_card",
      payload,
      successMessage: `Granted #${card?.rank ?? "?"} ${card?.name ?? ""} (${finish?.name_en ?? "Normal"}${parsedMint ? ` · Mint #${parsedMint}` : ""}) to ${selected.username}`,
    });
    setGrantMintInput("");
  };

  return (
    <div className="grid grid-cols-1 gap-4 text-xs lg:grid-cols-[290px_1fr]">
      <aside className="flex flex-col rounded-2xl border border-white/[0.07] bg-surface-900 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-extrabold uppercase tracking-wider text-slate-300">
            {isDe ? "Spieler" : "Players"}
          </span>
          <span className="font-mono text-[11px] text-slate-500">{filteredUsers.length}</span>
        </div>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder={isDe ? "Spieler suchen..." : "Search players..."}
            className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </div>

        <div className="bommel-scroll max-h-[580px] space-y-1 overflow-y-auto pr-1">
          {filteredUsers.map((u) => {
            const active = u.id === selectedUserId;
            const isOnline = onlineUserIds.has(u.id);
            const bansCount = getActiveProfileBans(u).length;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUserId(u.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? "border-amber-400/60 bg-amber-500/15 text-white"
                    : "border-transparent bg-surface-950/60 text-slate-300 hover:border-white/10 hover:bg-surface-800/80"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative shrink-0">
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt="" className="h-7 w-7 rounded-lg object-cover" />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-800 text-[10px] font-black text-white">
                        {u.username.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    {isOnline && (
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#14151c] bg-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate font-bold">{u.username}</span>
                      {u.role === "admin" && (
                        <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-black text-amber-300">
                          ADM
                        </span>
                      )}
                      {u.role === "helper" && (
                        <span className="rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] font-black text-cyan-300">
                          HLP
                        </span>
                      )}
                      {u.is_invisible && (
                        <EyeOff className="h-3 w-3 shrink-0 text-fuchsia-300" />
                      )}
                      {u.is_leaderboard_invisible && (
                        <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-black text-amber-300">
                          LB
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {u.bommel_coins.toLocaleString()} coins
                    </span>
                  </div>
                </div>
                {bansCount > 0 && (
                  <span className="shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-rose-300">
                    {bansCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        {!selected ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-slate-500">
            <User className="h-8 w-8 text-slate-600" />
            <p className="text-sm font-bold text-slate-300">
              {isDe ? "Spieler links auswählen" : "Select a player from the list"}
            </p>
            <p className="max-w-xs text-xs text-slate-500">
              {isDe
                ? "Verwalte Coins, Packs, Karten-Vergaben (inkl. Mint #), Sperren, Sessions und Abzeichen."
                : "Manage coins, packs, card grants (with custom Mint #), bans, sessions, and badges."}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950/85 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {selected.avatar_url ? (
                    <img
                      src={selected.avatar_url}
                      alt=""
                      className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-800 text-sm font-black text-white">
                      {selected.username.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openProfile(selected.id)}
                        className="text-base font-black text-white hover:text-amber-300 hover:underline"
                      >
                        {selected.username}
                      </button>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-300">
                        {selected.role}
                      </span>
                      {onlineUserIds.has(selected.id) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Online
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t("admin.userDismantledSummary", { count: selected.dismantled_total ?? 0 })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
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
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition disabled:opacity-50 ${
                        selected.role === "helper"
                          ? "border-cyan-400/55 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                          : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
                      }`}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      {selected.role === "helper"
                        ? isDe
                          ? "Helfer: AN"
                          : "Helper: ON"
                        : isDe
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
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition disabled:opacity-50 ${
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

                  <button
                    type="button"
                    disabled={setLeaderboardInvisibleMutation.isPending}
                    onClick={() =>
                      setLeaderboardInvisibleMutation.mutate({
                        userId: selected.id,
                        hidden: !selected.is_leaderboard_invisible,
                        username: selected.username,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition disabled:opacity-50 ${
                      selected.is_leaderboard_invisible
                        ? "border-amber-400/55 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                        : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
                    }`}
                  >
                    {selected.is_leaderboard_invisible ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        {isDe ? "Rangliste: Versteckt" : "Leaderboard: Hidden"}
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        {isDe ? "Auf Rangliste verstecken" : "Hide from Leaderboard"}
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-white/[0.06] bg-surface-900 px-3 py-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">Coins</span>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-black text-amber-300">
                    <Coins className="h-3.5 w-3.5" />
                    {selected.bommel_coins.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-surface-900 px-3 py-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">Packs</span>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-black text-orange-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    {livePack ? `${livePack.packs} / ${packCap}` : selected.packs_stored}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-surface-900 px-3 py-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">
                    {isDe ? "Nächstes Pack" : "Next Pack"}
                  </span>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-black text-sky-300">
                    <Clock className="h-3.5 w-3.5" />
                    {livePack
                      ? livePack.packs >= packCap
                        ? t("admin.packTimerFull")
                        : formatMmSs(livePack.nextInSeconds)
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-surface-900 px-3 py-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">Streak</span>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-black text-white">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    {selected.login_streak ?? 0}d
                    <span className="text-[10px] font-normal text-slate-500">
                      (max {selected.longest_login_streak ?? 0}d)
                    </span>
                  </p>
                </div>
              </div>

              {activeBans.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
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

            <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] pb-3">
              {(
                [
                  { id: "economy", label: isDe ? "Coins, Packs & Karten" : "Economy & Cards", icon: Gift },
                  {
                    id: "bans",
                    label: isDe ? "Sperren" : "Bans",
                    icon: Ban,
                    count: activeBans.length > 0 ? activeBans.length : undefined,
                  },
                  {
                    id: "sessions",
                    label: isDe ? "Sessions" : "Sessions",
                    icon: History,
                    count: (sessionsQuery.data ?? []).length,
                  },
                  {
                    id: "badges",
                    label: isDe ? "Abzeichen" : "Badges",
                    icon: Award,
                    count: selectedBadgeSet.size,
                  },
                ] as Array<{ id: ModSubTab; label: string; icon: typeof Gift; count?: number }>
              ).map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold transition ${
                      active
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {subTab === "economy" && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
                  <p className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <Coins className="h-4 w-4 text-amber-400" />
                    {isDe ? "Coins & Packs anpassen" : "Adjust Coins & Packs"}
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-slate-400">BommelCoin (+/-)</span>
                      <input
                        type="number"
                        value={coinsDelta}
                        onChange={(e) => setCoinsDelta(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-slate-400">Packs (+/-)</span>
                      <input
                        type="number"
                        value={packsDelta}
                        onChange={(e) => setPacksDelta(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[100, 500, 1000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setCoinsDelta((c) => c + v)}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-200 hover:bg-amber-500/20"
                      >
                        +{v} coins
                      </button>
                    ))}
                    {[1, 5, 10].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setPacksDelta((p) => p + v)}
                        className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-orange-200 hover:bg-orange-500/20"
                      >
                        +{v} packs
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                    >
                      <Coins className="h-3.5 w-3.5" /> {isDe ? "Anwenden" : "Apply"}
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {isDe ? "Timer zurücksetzen" : "Reset Timer"}
                    </button>
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
                  <p className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <Gift className="h-4 w-4 text-emerald-400" />
                    {isDe ? "Karte vergeben (mit Mint #)" : "Grant Card (with Mint #)"}
                  </p>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={cardSearch}
                      onChange={(e) => setCardSearch(e.target.value)}
                      placeholder={isDe ? "Karte nach Name oder #Rang filtern..." : "Filter card by name or #rank..."}
                      className="w-full rounded-xl border border-white/10 bg-surface-900 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400/60 focus:outline-none"
                    />
                  </div>

                  <select
                    value={grantCardId}
                    onChange={(e) => setGrantCardId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-white"
                  >
                    {filteredGrantCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.rank} {c.name} (Mints: {c.mint_counter})
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="text-slate-400">Finish</span>
                      <select
                        value={grantFinishId}
                        onChange={(e) => setGrantFinishId(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-white"
                      >
                        {catalog.finishes.map((f) => (
                          <option key={f.id} value={f.id}>
                            {isDe ? f.name_de : f.name_en}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Hash className="h-3 w-3 text-amber-400" />
                        {isDe ? "Mint # (optional)" : "Mint # (optional)"}
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={grantMintInput}
                        onChange={(e) => setGrantMintInput(e.target.value)}
                        placeholder={
                          selectedGrantCard
                            ? `Auto (#${selectedGrantCard.mint_counter + 1})`
                            : "Auto"
                        }
                        className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white placeholder:text-slate-500"
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    {isDe
                      ? "Wird z. B. Mint #1 vergeben, rücken bestehende Kopien automatisch nach (#1 → #2, #2 → #3 usw.)."
                      : "Entering a specific Mint # (e.g. 1) automatically shifts existing copies up (#1 → #2, #2 → #3, etc.)."}
                  </p>

                  <button
                    type="button"
                    disabled={moderate.isPending || !grantCardId}
                    onClick={handleGrantCard}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    {isDe ? "Kopie vergeben" : "Grant Copy"}
                  </button>
                </div>
              </div>
            )}

            {subTab === "bans" && (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-surface-950 p-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-slate-400">
                      {isDe ? "Dauer wählen" : "Ban Duration"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: "1h", h: 1 },
                        { label: "24h", h: 24 },
                        { label: "7d", h: 168 },
                        { label: "30d", h: 720 },
                      ].map((preset) => (
                        <button
                          key={preset.h}
                          type="button"
                          onClick={() => {
                            setPermBan(false);
                            setBanHours(preset.h);
                          }}
                          className={`rounded-lg border px-3 py-1.5 font-mono font-bold transition ${
                            !permBan && banHours === preset.h
                              ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                              : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPermBan((v) => !v)}
                        className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                          permBan
                            ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                            : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                        }`}
                      >
                        Permanent
                      </button>
                    </div>
                  </div>

                  <label className="space-y-1">
                    <span className="block text-slate-400">
                      {isDe ? "Stunden (manuell)" : "Custom hours"}
                    </span>
                    <input
                      type="number"
                      min={1}
                      disabled={permBan}
                      value={banHours}
                      onChange={(e) => setBanHours(Math.max(1, Number(e.target.value) || 1))}
                      className="w-28 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-white disabled:opacity-40"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    disabled={moderate.isPending}
                    onClick={() =>
                      moderate.mutate({
                        action: "set_bans",
                        payload: { trade_banned_until: untilIso() },
                        successMessage: `Trade-banned ${selected.username} for ${banHours}h`,
                      })
                    }
                    className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-left font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    Trade Ban ({banHours}h)
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
                    onClick={() =>
                      moderate.mutate({
                        action: "set_bans",
                        payload: { profile_edit_banned_until: untilIso() },
                        successMessage: `Profile-edit banned ${selected.username} for ${banHours}h`,
                      })
                    }
                    className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-left font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    Profile Ban ({banHours}h)
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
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
                    className="rounded-xl border border-orange-500/45 bg-orange-500/15 px-3.5 py-2.5 text-left font-bold text-orange-200 hover:bg-orange-500/25"
                  >
                    {isDe ? "Kartenvorschlag-Ban" : "Card Submission Ban"} ({permBan ? "Perm" : `${banHours}h`})
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
                    onClick={() =>
                      moderate.mutate({
                        action: "set_bans",
                        payload: {
                          bug_report_banned_until: permBan ? null : untilIso(),
                          is_bug_report_permanently_banned: permBan,
                        },
                        successMessage: permBan
                          ? `Permanently bug-report banned ${selected.username}`
                          : `Bug-report banned ${selected.username} for ${banHours}h`,
                      })
                    }
                    className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-left font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    {isDe ? "Bug-Report-Ban" : "Bug Report Ban"} ({permBan ? "Perm" : `${banHours}h`})
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/45 bg-purple-500/15 px-3.5 py-2.5 text-left font-bold text-purple-200 hover:bg-purple-500/25"
                  >
                    <Trophy className="h-3.5 w-3.5" /> Leaderboard Ban ({permBan ? "Perm" : `${banHours}h`})
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2.5 text-left font-bold text-white hover:bg-rose-500"
                  >
                    <Ban className="h-3.5 w-3.5" /> Game Ban ({permBan ? "Perm" : `${banHours}h`})
                  </button>
                  <button
                    type="button"
                    disabled={moderate.isPending}
                    onClick={() =>
                      moderate.mutate({
                        action: "set_bans",
                        payload: {
                          trade_banned_until: null,
                          profile_edit_banned_until: null,
                          card_request_banned_until: null,
                          is_card_request_permanently_banned: false,
                          bug_report_banned_until: null,
                          is_bug_report_permanently_banned: false,
                          leaderboard_banned_until: null,
                          is_leaderboard_permanently_banned: false,
                          game_banned_until: null,
                          is_permanently_banned: false,
                        },
                        successMessage: `Cleared all bans for ${selected.username}`,
                      })
                    }
                    className="rounded-xl border border-white/15 bg-surface-800 px-3.5 py-2.5 text-left font-bold text-slate-200 hover:bg-surface-700"
                  >
                    {isDe ? "Alle Sperren aufheben" : "Clear All Bans"}
                  </button>
                </div>
              </div>
            )}

            {subTab === "sessions" && (
              <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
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
                  <div className="bommel-scroll max-h-80 space-y-1.5 overflow-y-auto pr-1">
                    {(sessionsQuery.data ?? []).map((sess) => {
                      const ongoing = isSessionOngoing(sess);
                      const locale = isDe ? "de-DE" : "en-GB";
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
            )}

            {subTab === "badges" && (
              <div className="space-y-3 rounded-2xl border border-white/10 bg-surface-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-2 font-bold text-white">
                    <Award className="h-4 w-4 text-amber-400" />
                    {t("admin.userBadgesHeading", { name: selected.username })}
                  </p>
                  <span className="font-mono text-[11px] text-slate-400">
                    {selectedBadgeSet.size} / {BADGE_FAMILIES.reduce((s, f) => s + f.tiers.length, 0)}
                  </span>
                </div>

                <div className="bommel-scroll max-h-96 space-y-2.5 overflow-y-auto pr-1">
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
                                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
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
            )}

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
          </>
        )}
      </section>
    </div>
  );
}
