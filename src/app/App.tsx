import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Bug } from "lucide-react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { PageLoadState } from "@/components/common/PageLoadState";
import { TopNav } from "@/components/layout/TopNav";
import { UpdateBanner } from "@/components/layout/UpdateBanner";
import { UpdateSplashScreen } from "@/components/layout/UpdateSplashScreen";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { CHANGELOG_ENTRIES } from "@/config/changelog";
import { GAME_CONFIG } from "@/config/gameConfig";
import { canAccessSets } from "@/config/featureFlags";
import { BannedScreen } from "@/features/auth/BannedScreen";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { PendingApprovalScreen } from "@/features/auth/PendingApprovalScreen";
import { DebugExitModal } from "@/features/admin/DebugExitModal";
import { HomePage } from "@/features/home/HomePage";
import { isGameBanned, isTradeBanned } from "@/features/profile/banUtils";
import { LoginStreakClaimPopup } from "@/features/profile/LoginStreakClaimPopup";
import { TradeBannedNotice } from "@/features/trading/TradeBannedNotice";
import { useAppUpdater } from "@/hooks/useAppUpdater";
import { useAuth } from "@/hooks/useAuth";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { accountSwitcherService } from "@/services/accountSwitcherService";
import { gachaService } from "@/services/gachaService";
import { liveEventService } from "@/services/liveEventService";
import { mobileNotificationService } from "@/services/mobileNotificationService";
import { soundService } from "@/services/soundService";
import { getBerlinDateKey, getMsUntilNextBerlinMidnight, streakService } from "@/services/streakService";
import { useToastStore } from "@/stores/toastStore";
import { LAYOUT_WIDTH_CLASS, useUiStore } from "@/stores/uiStore";
import type { LoginStreakClaimResult } from "@/types/domain";
import { isMobilePlatform, isTauriDesktop } from "@/utils/platform";
import { updateTaskbarPackBadge } from "@/utils/taskbarBadge";
import { ReconnectOverlay } from "./ReconnectOverlay";

const AdminPage = lazy(() => import("@/features/admin/AdminPage").then((m) => ({ default: m.AdminPage })));
const CollectionPage = lazy(() => import("@/features/collection/CollectionPage").then((m) => ({ default: m.CollectionPage })));
const FusionPage = lazy(() => import("@/features/fusion/FusionPage").then((m) => ({ default: m.FusionPage })));
const IndexPage = lazy(() => import("@/features/index/IndexPage").then((m) => ({ default: m.IndexPage })));
const LeaderboardPage = lazy(() => import("@/features/leaderboard/LeaderboardPage").then((m) => ({ default: m.LeaderboardPage })));
const EconomyPage = lazy(() => import("@/features/economy/EconomyPage").then((m) => ({ default: m.EconomyPage })));
const SetsPage = lazy(() => import("@/features/sets/SetsPage").then((m) => ({ default: m.SetsPage })));
const BugReportModal = lazy(() => import("@/features/profile/BugReportModal").then((m) => ({ default: m.BugReportModal })));
const CardRequestModal = lazy(() => import("@/features/profile/CardRequestModal").then((m) => ({ default: m.CardRequestModal })));
const FriendsPage = lazy(() => import("@/features/profile/FriendsPage").then((m) => ({ default: m.FriendsPage })));
const LoginStreakModal = lazy(() => import("@/features/profile/LoginStreakModal").then((m) => ({ default: m.LoginStreakModal })));
const ProfilePage = lazy(() => import("@/features/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const RedeemCodeModal = lazy(() => import("@/features/shop/RedeemCodeModal").then((m) => ({ default: m.RedeemCodeModal })));
const ShopPage = lazy(() => import("@/features/shop/ShopPage").then((m) => ({ default: m.ShopPage })));
const TradingPage = lazy(() => import("@/features/trading/TradingPage").then((m) => ({ default: m.TradingPage })));
const GameUpdatesPage = lazy(() => import("@/features/updates/GameUpdatesPage").then((m) => ({ default: m.GameUpdatesPage })));
const RecapModal = lazy(() => import("@/features/recap/RecapModal").then((m) => ({ default: m.RecapModal })));
const QuestsModal = lazy(() => import("@/features/quests/QuestsModal").then((m) => ({ default: m.QuestsModal })));
const BountyBoardPage = lazy(() => import("@/features/bounties/BountyBoardPage").then((m) => ({ default: m.BountyBoardPage })));

export function App() {
  const { t } = useTranslation();
  const updater = useAppUpdater();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { profile, isLoading, refetch, authError, clearAuthError } = useAuth();
  const activeTab = useUiStore((s) => s.activeTab);
  const viewingProfileId = useUiStore((s) => s.viewingProfileId);
  const viewingFriends = useUiStore((s) => s.viewingFriends);
  const viewingSettings = useUiStore((s) => s.viewingSettings);
  const viewingUpdates = useUiStore((s) => s.viewingUpdates);
  const viewingEconomy = useUiStore((s) => s.viewingEconomy);
  const layoutWidth = useUiStore((s) => s.layoutWidth);
  const language = useUiStore((s) => s.language);
  const showTaskbarPackBadge = useUiStore((s) => s.showTaskbarPackBadge);
  const mobilePushPacksFull = useUiStore((s) => s.mobilePushPacksFull);
  const setLoginStreakModalOpen = useUiStore((s) => s.setLoginStreakModalOpen);
  const setDebugExitModalOpen = useUiStore((s) => s.setDebugExitModalOpen);
  const claimedForUserRef = useRef<string | null>(null);
  const hydratedPrefsRef = useRef<string | null>(null);
  const checkedVersionForUserRef = useRef<string | null>(null);
  const [berlinDayKey, setBerlinDayKey] = useState<string>(() => getBerlinDateKey());
  const [streakSyncSeq, setStreakSyncSeq] = useState(0);
  const [streakClaimPopup, setStreakClaimPopup] = useState<LoginStreakClaimResult | null>(null);

  const gameBanned = isGameBanned(profile);
  const isApprovedActive = Boolean(
    updater.phase === "ready" && profile && profile.status === "approved" && !gameBanned,
  );

  const isReviewer = Boolean(profile && (profile.role === "admin" || profile.role === "helper"));
  useRealtimeSync(profile?.id, isApprovedActive, isReviewer);

  useEffect(() => {
    const syncScrollLock = () => {
      const locked = Boolean(document.querySelector(".fixed.inset-0, [data-scroll-lock='true']"));
      document.documentElement.classList.toggle("bommel-scroll-locked", locked);
    };
    syncScrollLock();
    const observer = new MutationObserver(syncScrollLock);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-scroll-lock"],
    });
    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("bommel-scroll-locked");
    };
  }, []);

  const taskbarPackStatusQuery = useQuery({
    queryKey: ["pack-status", profile?.id],
    queryFn: () => gachaService.getPackStatus(),
    enabled: Boolean(
      isApprovedActive &&
        ((isTauriDesktop() && showTaskbarPackBadge) || (isMobilePlatform() && mobilePushPacksFull)),
    ),
    staleTime: 1000 * 60,
  });

  useEffect(() => {
    if (!isApprovedActive || !isTauriDesktop() || !showTaskbarPackBadge) {
      void updateTaskbarPackBadge(null);
      return;
    }
    void updateTaskbarPackBadge(taskbarPackStatusQuery.data?.packs_stored ?? 0);
  }, [isApprovedActive, showTaskbarPackBadge, taskbarPackStatusQuery.data?.packs_stored]);

  const liveEventsForPushQuery = useQuery({
    queryKey: ["live-events"],
    queryFn: () => liveEventService.listActiveEvents(),
    enabled: Boolean(isApprovedActive && isMobilePlatform() && mobilePushPacksFull),
    staleTime: 1000 * 30,
  });

  useEffect(() => {
    if (!isApprovedActive || !isMobilePlatform() || !mobilePushPacksFull || profile?.debug_mode_active) {
      void mobileNotificationService.cancelPacksFullNotification();
      return;
    }

    void mobileNotificationService.ensurePermission();
    const status = taskbarPackStatusQuery.data;
    if (!status || taskbarPackStatusQuery.isFetching) return;

    if (status.packs_stored >= status.pack_cap) {
      void mobileNotificationService.cancelPacksFullNotification();
      return;
    }

    const nowMs = Date.now();
    const activeEvents = (liveEventsForPushQuery.data ?? []).filter(
      (ev) => new Date(ev.ends_at).getTime() > nowMs,
    );
    const regenMult = activeEvents.reduce(
      (max, ev) => Math.max(max, Number(ev.pack_regen_multiplier) || 1),
      1,
    );
    const effectiveRegenSeconds = Math.max(10, Math.round(GAME_CONFIG.PACK_REGEN_SECONDS / regenMult));
    const fetchedAt = taskbarPackStatusQuery.dataUpdatedAt || nowMs;
    const elapsedSinceFetch = Math.max(0, Math.floor((nowMs - fetchedAt) / 1000));
    const firstPackRem = Math.max(0, status.next_pack_in_seconds - elapsedSinceFetch);
    const remainingAfterFirst = Math.max(0, status.pack_cap - status.packs_stored - 1);
    const totalSeconds = firstPackRem + remainingAfterFirst * effectiveRegenSeconds;
    if (totalSeconds < 15) {
      void mobileNotificationService.cancelPacksFullNotification();
      return;
    }
    const fullAt = new Date(nowMs + totalSeconds * 1000);
    void mobileNotificationService.schedulePacksFullNotification(fullAt, status.pack_cap, language);
  }, [
    isApprovedActive,
    mobilePushPacksFull,
    profile?.debug_mode_active,
    language,
    taskbarPackStatusQuery.isFetching,
    taskbarPackStatusQuery.dataUpdatedAt,
    taskbarPackStatusQuery.data?.packs_stored,
    taskbarPackStatusQuery.data?.pack_cap,
    taskbarPackStatusQuery.data?.next_pack_in_seconds,
    liveEventsForPushQuery.data,
  ]);

  const { equipped: ownEquipped } = useEquippedCosmetics(isApprovedActive ? profile?.id : undefined);

  useEffect(() => {
    soundService.setActiveSoundTheme(ownEquipped.soundPack?.soundTheme ?? "default");
  }, [ownEquipped.soundPack?.soundTheme]);

  useEffect(() => {
    if (!profile) return;
    if (profile.role === "admin" || accountSwitcherService.hasAdminSavedAccount()) {
      void accountSwitcherService.syncCurrentAccount(profile);
    }
  }, [profile]);

  useEffect(() => {
    if (!profile?.id) {
      hydratedPrefsRef.current = null;
      return;
    }
    if (hydratedPrefsRef.current === profile.id) return;
    hydratedPrefsRef.current = profile.id;
    const store = useUiStore.getState();
    const layout = profile.default_collection_layout;
    store.setDefaultCollectionLayout(layout === "large" || layout === "list" ? layout : "compact");
    store.setSoundEnabled(profile.sound_enabled ?? true);
    store.setSoundVolume(profile.sound_volume ?? 50);
    store.setAcceptingTrades(profile.accepting_trades ?? true);
  }, [profile]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        useUiStore.getState().goBack();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        useUiStore.getState().goForward();
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        useUiStore.getState().goBack();
      } else if (e.button === 4) {
        e.preventDefault();
        useUiStore.getState().goForward();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  useEffect(() => {
    if (!profile?.id || !isApprovedActive) {
      checkedVersionForUserRef.current = null;
      return;
    }
    if (checkedVersionForUserRef.current === profile.id) return;
    checkedVersionForUserRef.current = profile.id;

    const checkInstalledVersion = async () => {
      let runningVersion: string | null = null;
      if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
        try {
          runningVersion = await getVersion();
        } catch {
          runningVersion = null;
        }
      }
      if (!runningVersion) {
        runningVersion = CHANGELOG_ENTRIES[0]?.version ?? null;
      }
      if (!runningVersion) return;

      const profileKey = `bommel_last_seen_app_version_${profile.id}`;
      let lastSeen: string | null = null;
      let justUpdated: string | null = null;
      try {
        lastSeen = localStorage.getItem(profileKey);
        justUpdated = localStorage.getItem("bommel_just_updated_version");
      } catch {
        return;
      }

      const upgradedProfile = Boolean(lastSeen && lastSeen !== runningVersion);
      const justInstalledThisVersion = Boolean(justUpdated && justUpdated === runningVersion);

      try {
        localStorage.setItem(profileKey, runningVersion);
        if (justInstalledThisVersion) {
          localStorage.removeItem("bommel_just_updated_version");
        }
      } catch {
      }

      if (upgradedProfile || justInstalledThisVersion) {
        useUiStore.getState().openUpdates();
      }
    };

    void checkInstalledVersion();
  }, [profile?.id, isApprovedActive]);

  useEffect(() => {
    const syncBerlinDay = () => {
      const nextKey = getBerlinDateKey();
      setBerlinDayKey((prev) => (prev === nextKey ? prev : nextKey));
    };

    const delayMs = getMsUntilNextBerlinMidnight() + 1500;
    const midnightTimeout = window.setTimeout(syncBerlinDay, delayMs);
    const pollInterval = window.setInterval(syncBerlinDay, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncBerlinDay();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", syncBerlinDay);

    return () => {
      window.clearTimeout(midnightTimeout);
      window.clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", syncBerlinDay);
    };
  }, [berlinDayKey, streakSyncSeq]);

  useEffect(() => {
    if (!profile?.id || !isApprovedActive) {
      claimedForUserRef.current = null;
      return;
    }
    const claimKey = `${profile.id}:${berlinDayKey}`;
    if (claimedForUserRef.current === claimKey) return;
    claimedForUserRef.current = claimKey;
    void streakService
      .claimDailyStreak()
      .then((res) => {
        setStreakSyncSeq((n) => n + 1);
        const syncedDay = getBerlinDateKey();
        if (syncedDay !== berlinDayKey) {
          setBerlinDayKey(syncedDay);
        }
        if (res.claimed_now) {
          if (useUiStore.getState().showStreakPopup) {
            setStreakClaimPopup(res);
          } else {
            pushToast(
              res.reward_packs > 0
                ? t("streak.claimedWithPacksToast", {
                    streak: res.streak,
                    coins: res.reward_coins,
                    packs: res.reward_packs,
                  })
                : t("streak.claimedToast", { streak: res.streak, coins: res.reward_coins }),
              "success",
            );
          }
          void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
          void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
          void queryClient.invalidateQueries({ queryKey: ["daily-pack-shop-status", profile.id] });
          void queryClient.invalidateQueries({ queryKey: ["user-badges", profile.id] });
          void queryClient.invalidateQueries({ queryKey: ["user-badge-progress", profile.id] });
          void queryClient.invalidateQueries({ queryKey: ["my-quests", profile.id] });
        }
      })
      .catch(() => {
        if (claimedForUserRef.current === claimKey) {
          claimedForUserRef.current = null;
        }
      });
  }, [profile?.id, isApprovedActive, berlinDayKey, pushToast, queryClient, t]);

  if (updater.phase !== "ready") {
    return (
      <>
        <UpdateSplashScreen
          phase={updater.phase}
          version={updater.activeVersion}
          currentVersion={updater.currentVersion}
          progress={updater.progress}
          downloadedBytes={updater.downloadedBytes}
          totalBytes={updater.totalBytes}
          error={updater.error}
          onRetry={() => void updater.retryUpdate()}
        />
        <ReconnectOverlay />
      </>
    );
  }

  if (isLoading) {
    return (
      <PageLoadState
        fullScreen
        context="BOOT_AUTH"
        label={language === "de" ? "Lade Bommel Gacha..." : "Loading Bommel Gacha..."}
        error={authError}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!profile) {
    return (
      <>
        <LoginScreen externalError={authError} onStartLogin={clearAuthError} />
        <ToastContainer />
        <ReconnectOverlay />
      </>
    );
  }

  if (gameBanned) {
    return (
      <>
        <BannedScreen profile={profile} onRecheck={() => void refetch()} />
        <ToastContainer />
        <ReconnectOverlay />
      </>
    );
  }

  if (profile.status !== "approved") {
    return (
      <>
        <PendingApprovalScreen profile={profile} onRecheck={() => void refetch()} />
        <ToastContainer />
        <ReconnectOverlay />
      </>
    );
  }

  const renderMain = () => {
    if (viewingSettings) return <SettingsPage profile={profile} onSignedOut={() => void refetch()} />;
    if (viewingUpdates) return <GameUpdatesPage />;
    if (viewingEconomy) return <EconomyPage />;
    if (viewingFriends) return <FriendsPage userId={profile.id} currentProfile={profile} />;
    if (viewingProfileId) return <ProfilePage currentProfile={profile} profileId={viewingProfileId} />;
    if (activeTab === "home") return <HomePage profile={profile} />;
    if (activeTab === "collection") return <CollectionPage profile={profile} />;
    if (activeTab === "fusion") return <FusionPage profile={profile} />;
    if (activeTab === "sets" && canAccessSets(profile)) return <SetsPage profile={profile} />;
    if (activeTab === "index") return <IndexPage profile={profile} />;
    if (activeTab === "leaderboard") return <LeaderboardPage profile={profile} />;
    if (activeTab === "trading") {
      return isTradeBanned(profile) ? <TradeBannedNotice profile={profile} /> : <TradingPage profile={profile} />;
    }
    if (activeTab === "bounties") {
      return isTradeBanned(profile) ? <TradeBannedNotice profile={profile} /> : <BountyBoardPage profile={profile} />;
    }
    if (activeTab === "shop") return <ShopPage profile={profile} />;
    if (activeTab === "admin" && (profile.role === "admin" || profile.role === "helper")) {
      return <AdminPage profile={profile} />;
    }
    return <HomePage profile={profile} />;
  };

  return (
    <div className="min-h-screen bg-surface-950 text-slate-100">
      {profile.role === "admin" && profile.debug_mode_active && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fuchsia-400/35 bg-fuchsia-950/75 px-6 py-2 text-xs text-fuchsia-100">
          <span className="inline-flex items-center gap-2 font-bold">
            <Bug className="h-4 w-4 text-fuchsia-300" />
            {t("admin.debugBannerText")}
            {profile.debug_unlimited_packs && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200 ring-1 ring-emerald-400/40">
                {t("admin.debugUnlimitedBadge")}
              </span>
            )}
            {profile.debug_unlimited_coins && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 ring-1 ring-amber-400/40">
                {language === "de" ? "Unendlich Coins" : "Unlimited Coins"}
              </span>
            )}
            {profile.debug_unlock_all_shop && (
              <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200 ring-1 ring-cyan-400/40">
                {language === "de" ? "Alle Shop-Items" : "All Shop Items"}
              </span>
            )}
            {(() => {
              const localEv = profile.debug_local_event as { ends_at?: string } | null | undefined;
              const isLocalActive = Boolean(localEv?.ends_at && new Date(localEv.ends_at).getTime() > Date.now());
              if (!isLocalActive) return null;
              return (
                <span className="rounded-full bg-fuchsia-500/30 px-2 py-0.5 text-[10px] font-extrabold text-fuchsia-100 ring-1 ring-fuchsia-300/50">
                  {language === "de" ? "Lokales Event" : "Local Event"}
                </span>
              );
            })()}
          </span>
          <button
            type="button"
            onClick={() => setDebugExitModalOpen(true)}
            className="rounded-lg bg-fuchsia-400 px-3 py-1 text-[11px] font-extrabold text-surface-950 hover:bg-fuchsia-300"
          >
            {t("admin.debugExitBtn")}
          </button>
        </div>
      )}
      <UpdateBanner
        update={updater.pendingUpdate}
        onInstall={() => void updater.installPendingUpdate()}
      />
      <TopNav profile={profile} onSignedOut={() => void refetch()} />
      <main className={`mobile-main-bottom-pad mx-auto w-full ${LAYOUT_WIDTH_CLASS[layoutWidth]} pb-24 md:pb-0`}>
        <Suspense fallback={<PageLoadState context="PAGE_CHUNK" />}>
          {renderMain()}
        </Suspense>
      </main>
      <MobileBottomNav profile={profile} />
      {profile.role === "admin" && <DebugExitModal userId={profile.id} />}
      <Suspense fallback={null}>
        <LoginStreakModal profile={profile} />
        <RedeemCodeModal userId={profile.id} />
        <CardRequestModal profile={profile} />
        <BugReportModal profile={profile} />
        <RecapModal profile={profile} />
        <QuestsModal profile={profile} />
      </Suspense>
      {streakClaimPopup && (
        <LoginStreakClaimPopup
          claim={streakClaimPopup}
          onOpenCalendar={() => setLoginStreakModalOpen(true)}
          onClose={() => setStreakClaimPopup(null)}
        />
      )}
      <ToastContainer />
      <ReconnectOverlay />
    </div>
  );
}