import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Coins, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cardRequestService } from "@/services/cardRequestService";
import { gachaService } from "@/services/gachaService";
import { useUiStore, type NavTab } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { AvatarDropdown } from "./AvatarDropdown";
import { NotificationBell } from "./NotificationBell";

const BASE_TABS: NavTab[] = ["home", "collection", "index", "leaderboard", "trading", "shop"];

export function TopNav({ profile, onSignedOut }: { profile: ProfileRecord; onSignedOut: () => void }) {
  const { t } = useTranslation();
  const activeTab = useUiStore((s) => s.activeTab);
  const viewingProfileId = useUiStore((s) => s.viewingProfileId);
  const viewingFriends = useUiStore((s) => s.viewingFriends);
  const viewingSettings = useUiStore((s) => s.viewingSettings);
  const viewingUpdates = useUiStore((s) => s.viewingUpdates);
  const historyIndex = useUiStore((s) => s.historyIndex);
  const historyLength = useUiStore((s) => s.history.length);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const goBack = useUiStore((s) => s.goBack);
  const goForward = useUiStore((s) => s.goForward);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyLength - 1;

  const packStatus = useQuery({
    queryKey: ["pack-status", profile.id],
    queryFn: () => gachaService.getPackStatus(),
    staleTime: 1000 * 30,
  });

  const isReviewer = profile.role === "admin" || profile.role === "helper";

  const pendingRequestsQuery = useQuery({
    queryKey: ["pending-card-requests-count"],
    queryFn: () => cardRequestService.getPendingCount(),
    enabled: isReviewer,
    staleTime: 1000 * 15,
    refetchInterval: 1000 * 30,
  });

  const pendingRequestCount = pendingRequestsQuery.data ?? 0;

  const tabs: NavTab[] = isReviewer ? [...BASE_TABS, "admin"] : BASE_TABS;
  const packsStored = packStatus.data?.packs_stored ?? profile.packs_stored;
  const packCap = packStatus.data?.pack_cap ?? 10;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.07] bg-[#101116]/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-6 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={goBack}
              title={t("nav.back")}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 transition hover:bg-surface-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={goForward}
              title={t("nav.forward")}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 transition hover:bg-surface-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="flex items-center gap-2 text-left"
          >
            <img
              src="/app-icon.png"
              alt="Bommel Gacha"
              draggable={false}
              className="h-7 w-7 rounded-lg object-contain shadow"
            />
            <span className="text-sm font-black tracking-tight text-white">
              Bommel <span className="text-amber-400">Gacha</span>
            </span>
          </button>

          <nav className="flex flex-wrap items-center gap-1">
            {tabs.map((tab) => {
              const active = !viewingProfileId && !viewingFriends && !viewingSettings && !viewingUpdates && activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-white/10 text-white"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  <span>{tab === "admin" && profile.role === "helper" ? t("nav.helper") : t(`nav.${tab}`)}</span>
                  {tab === "admin" && pendingRequestCount > 0 && (
                    <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-black leading-none text-surface-950">
                      {pendingRequestCount > 99 ? "99+" : pendingRequestCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("shop")}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
          >
            <Coins className="h-3.5 w-3.5" />
            <span className="font-mono">{profile.bommel_coins.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-surface-800 px-3 text-xs font-bold text-slate-100 transition hover:bg-surface-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-orange-400" />
            <span className="font-mono">
              {packsStored} / {packCap}
            </span>
          </button>

          <NotificationBell userId={profile.id} />
          <AvatarDropdown
            profile={profile}
            packsStored={packsStored}
            packCap={packCap}
            onSignedOut={onSignedOut}
          />
        </div>
      </div>
    </header>
  );
}