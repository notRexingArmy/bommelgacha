import { TopNav } from "@/components/layout/TopNav";
import { UpdateBanner } from "@/components/layout/UpdateBanner";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { AdminPage } from "@/features/admin/AdminPage";
import { BannedScreen } from "@/features/auth/BannedScreen";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { PendingApprovalScreen } from "@/features/auth/PendingApprovalScreen";
import { CollectionPage } from "@/features/collection/CollectionPage";
import { HomePage } from "@/features/home/HomePage";
import { IndexPage } from "@/features/index/IndexPage";
import { LeaderboardPage } from "@/features/leaderboard/LeaderboardPage";
import { isGameBanned, isTradeBanned } from "@/features/profile/banUtils";
import { BugReportModal } from "@/features/profile/BugReportModal";
import { FriendsPage } from "@/features/profile/FriendsPage";
import { ProfilePage } from "@/features/profile/ProfilePage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { RedeemCodeModal } from "@/features/shop/RedeemCodeModal";
import { ShopPage } from "@/features/shop/ShopPage";
import { TradeBannedNotice } from "@/features/trading/TradeBannedNotice";
import { TradingPage } from "@/features/trading/TradingPage";
import { GameUpdatesPage } from "@/features/updates/GameUpdatesPage";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useUiStore } from "@/stores/uiStore";
import { ReconnectOverlay } from "./ReconnectOverlay";

export function App() {
  const { profile, isLoading, refetch, authError, clearAuthError } = useAuth();
  const activeTab = useUiStore((s) => s.activeTab);
  const viewingProfileId = useUiStore((s) => s.viewingProfileId);
  const viewingFriends = useUiStore((s) => s.viewingFriends);
  const viewingSettings = useUiStore((s) => s.viewingSettings);
  const viewingUpdates = useUiStore((s) => s.viewingUpdates);

  const gameBanned = isGameBanned(profile);

  useRealtimeSync(profile?.id, Boolean(profile && profile.status === "approved" && !gameBanned));

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-950 text-sm text-slate-400">
        Loading Bommel Gacha...
      </div>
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
    if (viewingFriends) return <FriendsPage userId={profile.id} currentProfile={profile} />;
    if (viewingProfileId) return <ProfilePage currentProfile={profile} profileId={viewingProfileId} />;
    if (activeTab === "home") return <HomePage profile={profile} />;
    if (activeTab === "collection") return <CollectionPage profile={profile} />;
    if (activeTab === "index") return <IndexPage profile={profile} />;
    if (activeTab === "leaderboard") return <LeaderboardPage profile={profile} />;
    if (activeTab === "trading") {
      return isTradeBanned(profile) ? <TradeBannedNotice profile={profile} /> : <TradingPage profile={profile} />;
    }
    if (activeTab === "shop") return <ShopPage />;
    if (activeTab === "admin" && profile.role === "admin") return <AdminPage />;
    return <HomePage profile={profile} />;
  };

  return (
    <div className="min-h-screen bg-surface-950 text-slate-100">
      <UpdateBanner />
      <TopNav profile={profile} onSignedOut={() => void refetch()} />
      <main className="mx-auto w-full max-w-[1440px]">{renderMain()}</main>
      <RedeemCodeModal userId={profile.id} />
      <BugReportModal userId={profile.id} />
      <ToastContainer />
      <ReconnectOverlay />
    </div>
  );
}