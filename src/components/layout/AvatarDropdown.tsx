import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  Bug,
  Flame,
  LogOut,
  Newspaper,
  PlusCircle,
  Settings,
  Ticket,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { EquippedBadgeIcon } from "@/features/profile/EquippedBadgeIcon";
import { useClickOutside } from "@/hooks/useClickOutside";
import { accountSwitcherService, type SavedAccountEntry } from "@/services/accountSwitcherService";
import { authService } from "@/services/authService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

export function AvatarDropdown({
  profile,
  packsStored,
  packCap,
  onSignedOut,
}: {
  profile: ProfileRecord;
  packsStored: number;
  packCap: number;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [open, setOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>([]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
    void getVersion()
      .then((v) => setAppVersion(v))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    setSavedAccounts(accountSwitcherService.listSavedAccounts());
  }, [open, profile.id]);

  const openSettings = useUiStore((s) => s.openSettings);
  const openUpdates = useUiStore((s) => s.openUpdates);
  const openEconomy = useUiStore((s) => s.openEconomy);
  const setLoginStreakModalOpen = useUiStore((s) => s.setLoginStreakModalOpen);
  const setRedeemModalOpen = useUiStore((s) => s.setRedeemModalOpen);
  const setCardRequestModalOpen = useUiStore((s) => s.setCardRequestModalOpen);
  const setBugReportModalOpen = useUiStore((s) => s.setBugReportModalOpen);
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  useClickOutside(containerRef, open, () => setOpen(false));

  const isAdmin = profile.role === "admin";
  const hasAdminSaved = savedAccounts.some((a) => a.role === "admin");
  const otherSavedAccounts = savedAccounts.filter(
    (a) => a.userId !== profile.id && (isAdmin || a.role === "admin"),
  );
  const showAccountSwitcher = isAdmin || (hasAdminSaved && otherSavedAccounts.length > 0);

  const handleSwitchAccount = async (target: SavedAccountEntry) => {
    if (switchingId) return;
    setSwitchingId(target.userId);
    try {
      await accountSwitcherService.switchToAccount(target.userId, profile);
      setOpen(false);
      queryClient.clear();
      setActiveTab("home");
      pushToast(t("menu.switchedAccountToast", { name: target.username }), "success");
      onSignedOut();
    } catch (err) {
      setSavedAccounts(accountSwitcherService.listSavedAccounts());
      pushToast(err instanceof Error ? err.message : "Switch failed", "error");
    } finally {
      setSwitchingId(null);
    }
  };

  const handleAddAccount = async () => {
    try {
      await accountSwitcherService.syncCurrentAccount(profile);
      setOpen(false);
      await authService.signInWithDiscord({ forceAccountPicker: true });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to start login", "error");
    }
  };

  const handleRemoveSaved = (userId: string) => {
    accountSwitcherService.removeSavedAccount(userId);
    setSavedAccounts(accountSwitcherService.listSavedAccounts());
  };

  const handleLogout = async () => {
    setOpen(false);
    accountSwitcherService.removeSavedAccount(profile.id);
    await authService.signOut();
    onSignedOut();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={profile.username}
        className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-surface-800 transition hover:border-amber-400/60"
      >
        {profile.avatar_url ? (
          <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />
        ) : (
          <span className="text-xs font-extrabold text-white">
            {profile.username.slice(0, 2).toUpperCase()}
          </span>
        )}
      </button>

      {open && (
        <div
          className="bommel-scroll absolute right-0 z-50 mt-2 max-h-[calc(100vh-4.5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#181920] p-2 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 px-2 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-800 text-xs font-extrabold text-white ring-1 ring-white/10">
                  {profile.username.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <EquippedBadgeIcon
                    badgeKey={profile.pinned_badge_family}
                    userId={profile.id}
                    size={18}
                    onBeforeNavigate={() => setOpen(false)}
                  />
                  <p className="truncate text-sm font-extrabold text-white">{profile.username}</p>
                </div>
                <p className="font-mono text-xs text-slate-400">
                  {Math.min(packsStored, packCap)} / {packCap}
                  {packsStored > packCap && (
                    <span className="ml-1 font-bold text-emerald-300">+{packsStored - packCap}</span>
                  )}{" "}
                  packs
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openSettings();
              }}
              title={t("menu.settings")}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>

          <div className="my-1 border-t border-white/[0.08]" />

          <div className="space-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openProfile(profile.id);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-slate-200 hover:bg-white/[0.08]"
            >
              <User className="h-4 w-4 text-sky-400" />
              <span>{t("menu.profile")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setLoginStreakModalOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-semibold text-slate-200 hover:bg-white/[0.08]"
            >
              <span className="inline-flex items-center gap-2.5">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>{t("menu.loginStreak")}</span>
              </span>
              {(profile.login_streak ?? 0) > 0 && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-300">
                  {profile.login_streak}d
                </span>
              )}
            </button>
          </div>

          <div className="my-1.5 border-t border-white/[0.08]" />

          <div className="grid grid-cols-2 gap-1.5 p-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setRedeemModalOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center text-[11px] font-semibold leading-tight text-slate-200 transition hover:border-amber-400/30 hover:bg-white/[0.08]"
            >
              <Ticket className="h-4 w-4 text-amber-400" />
              <span>{t("menu.redeemCode")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setCardRequestModalOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center text-[11px] font-semibold leading-tight text-slate-200 transition hover:border-emerald-400/30 hover:bg-white/[0.08]"
            >
              <PlusCircle className="h-4 w-4 text-emerald-400" />
              <span>{t("menu.requestCard")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openUpdates();
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center text-[11px] font-semibold leading-tight text-slate-200 transition hover:border-sky-400/30 hover:bg-white/[0.08]"
            >
              <Newspaper className="h-4 w-4 text-sky-400" />
              <span>{t("menu.gameUpdates")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setBugReportModalOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center text-[11px] font-semibold leading-tight text-slate-200 transition hover:border-rose-400/30 hover:bg-white/[0.08]"
            >
              <Bug className="h-4 w-4 text-rose-400" />
              <span>{language === "de" ? "Bug / Feature" : "Bug / Feature"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openEconomy();
              }}
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-center text-[11px] font-semibold leading-tight text-slate-200 transition hover:border-amber-400/35 hover:bg-white/[0.08]"
            >
              <BarChart3 className="h-4 w-4 text-amber-400" />
              <span>{language === "de" ? "Wirtschaft & Markt" : "Economy & Stats"}</span>
            </button>
          </div>

          <div className="my-1.5 border-t border-white/[0.08]" />

          {showAccountSwitcher && (
            <>
              <div className="space-y-1 px-1 py-1">
                <p className="flex items-center gap-1.5 px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  <ArrowLeftRight className="h-3 w-3 text-amber-400" />
                  {t("menu.switchAccount")}
                </p>

                {otherSavedAccounts.map((acc) => (
                  <div
                    key={acc.userId}
                    className="flex items-center gap-1 rounded-xl px-1.5 py-1 hover:bg-white/[0.06]"
                  >
                    <button
                      type="button"
                      disabled={Boolean(switchingId)}
                      onClick={() => void handleSwitchAccount(acc)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
                    >
                      {acc.avatarUrl ? (
                        <img src={acc.avatarUrl} alt="" className="h-6 w-6 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-800 text-[10px] font-bold text-white">
                          {acc.username.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate text-xs font-bold text-slate-200">{acc.username}</span>
                      {acc.role === "admin" && (
                        <span className="shrink-0 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                          ADM
                        </span>
                      )}
                      {acc.isInvisible && (
                        <span className="shrink-0 rounded bg-fuchsia-500/20 px-1 py-0.5 text-[9px] font-extrabold text-fuchsia-200">
                          INV
                        </span>
                      )}
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSaved(acc.userId)}
                        title={t("menu.removeSavedAccount")}
                        className="rounded p-1 text-slate-500 hover:bg-white/10 hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleAddAccount()}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-sky-300 hover:bg-sky-500/10"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {t("menu.addAccount")}
                  </button>
                )}
              </div>
              <div className="my-1.5 border-t border-white/[0.08]" />
            </>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex flex-1 items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t("menu.logout")}</span>
            </button>

            {appVersion && (
              <span className="pr-2 font-mono text-[10px] text-slate-500">v{appVersion}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
