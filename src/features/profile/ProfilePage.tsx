import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, Ban, Check, Clock, Edit3, FolderOpen, Heart, LayoutGrid, Monitor, Shield, Smartphone, Sparkles, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { canAccessSets } from "@/config/featureFlags";
import { PageLoadState } from "@/components/common/PageLoadState";
import { CardDetailModal } from "@/features/collection/CardDetailModal";
import { ProgressStrip } from "@/features/home/ProgressStrip";
import { OwnersModal } from "@/features/index/OwnersModal";
import { useCardImage } from "@/hooks/useCardImage";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useEconomyData } from "@/hooks/useEconomyData";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { useSocialData } from "@/hooks/useSocialData";
import { cardSetService } from "@/services/cardSetService";
import { collectionService } from "@/services/collectionService";
import { settingsService } from "@/services/settingsService";
import { wishlistService } from "@/services/wishlistService";
import { usePresenceStore } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { BadgesShowcase } from "./BadgesShowcase";
import { normalizeProfileSectionOrder } from "./CustomizeProfileModal";
import { EquippedBadgeIcon } from "./EquippedBadgeIcon";
import { getActiveProfileBans, isTradeBanned } from "./banUtils";
import { UserCompletedSetsModal } from "./UserCompletedSetsModal";
import {
  getBannerGradientStyle,
  getThemeCardStyle,
  getUsernameStyle,
  resolveBannerMode,
} from "./nameStyleUtils";
import { formatLastOnline } from "./presenceUtils";

function BannerBackdrop({ card, positionY, zoom }: { card: CardRecord; positionY: number; zoom: number }) {
  const { src } = useCardImage(card);
  const clampedZoom = Math.max(50, Math.min(250, zoom || 100));
  const scale = clampedZoom / 100;
  if (!src) return null;
  if (clampedZoom < 100) {
    return (
      <>
        <img
          src={src}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
          style={{ objectPosition: `50% ${positionY}%` }}
        />
        <img
          src={src}
          alt={card.name}
          className="relative mx-auto h-full object-cover opacity-85"
          style={{
            width: `${clampedZoom}%`,
            objectPosition: `50% ${positionY}%`,
            WebkitMaskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
            maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
          }}
        />
      </>
    );
  }
  return (
    <img
      src={src}
      alt={card.name}
      className="h-full w-full object-cover opacity-80"
      style={{
        objectPosition: `50% ${positionY}%`,
        transform: `scale(${scale})`,
        transformOrigin: `50% ${positionY}%`,
      }}
    />
  );
}

export function ProfilePage({ currentProfile, profileId }: { currentProfile: ProfileRecord; profileId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const openUserCollection = useUiStore((s) => s.openUserCollection);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const startTradeWith = useUiStore((s) => s.startTradeWith);
  const openSettings = useUiStore((s) => s.openSettings);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const onlinePlatforms = usePresenceStore((s) => s.onlinePlatforms);
  const isOwn = currentProfile.id === profileId;

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localIsMobile, setLocalIsMobile] = useState(() => isMobilePlatform());
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);
  const [setsModalOpen, setSetsModalOpen] = useState(false);

  const { pendingTradeSet, toggleFavorite, dismantleCard } = useCollectionData(profileId);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    const onResize = () => setLocalIsMobile(isMobilePlatform());
    window.addEventListener("resize", onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const catalogQuery = useCatalog();
  const { equipped } = useEquippedCosmetics(profileId);
  const { leaderboard } = useEconomyData(currentProfile.id);
  const { friends, sendFriend } = useSocialData(currentProfile.id);

  const profileQuery = useQuery({
    queryKey: ["profile-view", profileId],
    queryFn: () => collectionService.fetchProfileById(profileId),
  });
  const statsQuery = useQuery({
    queryKey: ["user-stats", profileId],
    queryFn: () => collectionService.fetchUserStats(profileId),
  });
  const cardsQuery = useQuery({
    queryKey: ["user-cards", profileId],
    queryFn: () => collectionService.fetchUserCards(profileId),
  });
  const wishlistQuery = useQuery({
    queryKey: ["user-wishlist", profileId],
    queryFn: () => wishlistService.fetchUserWishlist(profileId),
  });

  const blockStatusQuery = useQuery({
    queryKey: ["block-status", currentProfile.id, profileId],
    queryFn: () => settingsService.getBlockStatus(currentProfile.id, profileId),
    enabled: !isOwn,
  });
  const myBlockedQuery = useQuery({
    queryKey: ["blocked-users", currentProfile.id],
    queryFn: () => settingsService.listBlocked(currentProfile.id),
    enabled: !isOwn,
  });

  const isBlockedByMe =
    blockStatusQuery.data?.blockedByMe ??
    (myBlockedQuery.data ?? []).some((b) => b.blocked_profile.id === profileId);
  const isBlockedByThem = blockStatusQuery.data?.blockedByThem ?? false;

  const toggleBlockMutation = useMutation({
    mutationFn: () =>
      isBlockedByMe
        ? settingsService.unblockByTarget(currentProfile.id, profileId)
        : settingsService.blockUser(currentProfile.id, profileId),
    onSuccess: () => {
      pushToast(isBlockedByMe ? "Player unblocked" : "Player blocked", "info");
      void queryClient.invalidateQueries({ queryKey: ["blocked-users", currentProfile.id] });
      void queryClient.invalidateQueries({ queryKey: ["blocked-between", currentProfile.id, profileId] });
      void queryClient.invalidateQueries({ queryKey: ["block-status", currentProfile.id, profileId] });
    },
  });

  const completedSetsQuery = useQuery({
    queryKey: ["completed-sets", profileId],
    queryFn: () => cardSetService.listCompletedSets(profileId),
    enabled: canAccessSets(currentProfile),
    staleTime: 1000 * 60,
  });

  const catalog = catalogQuery.data;
  const profile = isOwn ? (profileQuery.data ?? currentProfile) : profileQuery.data;

  if (catalogQuery.error || (!isOwn && profileQuery.error) || !catalog || !profile) {
    return (
      <PageLoadState
        context="PROFILE_LOAD"
        error={catalogQuery.error ?? (!isOwn ? profileQuery.error : null)}
        onRetry={() => {
          void catalogQuery.refetch();
          void profileQuery.refetch();
        }}
      />
    );
  }

  if (!isOwn && profile.is_invisible && currentProfile.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center">
        <p className="text-base font-bold text-white">Profile unavailable</p>
        <p className="mt-1 text-xs text-slate-400">You cannot view this player&apos;s profile.</p>
      </div>
    );
  }

  const isOnline = isOwn || onlineUserIds.has(profile.id);
  const trackedPlatform = onlinePlatforms.get(profile.id);
  const onlinePlatform = trackedPlatform
    ? isOwn
      ? {
          desktop: trackedPlatform.desktop || !localIsMobile,
          mobile: trackedPlatform.mobile || localIsMobile,
        }
      : trackedPlatform
    : isOwn
      ? { desktop: !localIsMobile, mobile: localIsMobile }
      : undefined;
  const lastOnlineText = formatLastOnline(profile.last_seen_at, language, nowMs);

  const activeBans = getActiveProfileBans(profile);
  const eitherTradeBanned = isTradeBanned(profile) || isTradeBanned(currentProfile);
  const bannerMode = resolveBannerMode(profile);
  const bannerCard =
    bannerMode === "card" && profile.banner_card_id
      ? catalog.cards.find((c) => c.id === profile.banner_card_id) ?? null
      : null;
  const lbRank = leaderboard.data?.find((e) => e.profile.id === profile.id)?.rank;
  const existingFriend = (friends.data ?? []).find((f) => f.other_profile.id === profile.id);
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));
  const cardById = new Map(catalog.cards.map((c) => [c.id, c]));
  const favorites = (cardsQuery.data ?? [])
    .filter((uc) => uc.is_favorite && cardById.has(uc.card_id))
    .sort((a, b) => {
      const rankA = cardById.get(a.card_id)?.rank ?? Number.MAX_SAFE_INTEGER;
      const rankB = cardById.get(b.card_id)?.rank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      const tierA = finishMap.get(a.finish_id)?.tier_order ?? 0;
      const tierB = finishMap.get(b.finish_id)?.tier_order ?? 0;
      if (tierA !== tierB) return tierB - tierA;
      return new Date(a.obtained_at).getTime() - new Date(b.obtained_at).getTime();
    })
    .slice(0, 12);
  const rarestCards = (() => {
    const byCard = new Map<
      string,
      {
        card: NonNullable<ReturnType<typeof cardById.get>>;
        rarity: NonNullable<ReturnType<typeof rarityMap.get>>;
        bestCopy: NonNullable<typeof cardsQuery.data>[number];
        bestFinish: NonNullable<ReturnType<typeof finishMap.get>>;
        lowestMint: number;
        copyCount: number;
        isFavorite: boolean;
      }
    >();

    for (const uc of cardsQuery.data ?? []) {
      const card = cardById.get(uc.card_id);
      if (!card || card.is_hidden) continue;
      const rarity = rarityMap.get(card.rarity_id);
      const finish = finishMap.get(uc.finish_id);
      if (!rarity || !finish) continue;
      const existing = byCard.get(card.id);
      if (!existing) {
        byCard.set(card.id, {
          card,
          rarity,
          bestCopy: uc,
          bestFinish: finish,
          lowestMint: uc.mint_number,
          copyCount: 1,
          isFavorite: Boolean(uc.is_favorite),
        });
      } else {
        existing.copyCount += 1;
        if (uc.is_favorite) existing.isFavorite = true;
        if (uc.mint_number < existing.lowestMint) {
          existing.lowestMint = uc.mint_number;
        }
        if (
          finish.tier_order > existing.bestFinish.tier_order ||
          (finish.tier_order === existing.bestFinish.tier_order && uc.mint_number < existing.bestCopy.mint_number)
        ) {
          existing.bestCopy = uc;
          existing.bestFinish = finish;
        }
      }
    }

    return Array.from(byCard.values())
      .sort((a, b) => {
        if (a.card.rank !== b.card.rank) return a.card.rank - b.card.rank;
        return b.bestFinish.tier_order - a.bestFinish.tier_order;
      })
      .slice(0, 12);
  })();
  const recentPulls = (cardsQuery.data ?? [])
    .filter((uc) => {
      const card = cardById.get(uc.card_id);
      return Boolean(card && !card.is_hidden && rarityMap.has(card.rarity_id) && finishMap.has(uc.finish_id));
    })
    .slice(0, 12);
  const baseFinish = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order)[0];
  const sortedWishlist = [...(wishlistQuery.data ?? [])]
    .filter((item) => cardById.has(item.card_id))
    .sort((a, b) => {
      const cardA = cardById.get(a.card_id);
      const cardB = cardById.get(b.card_id);
      const rankA = cardA?.rank ?? Number.MAX_SAFE_INTEGER;
      const rankB = cardB?.rank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      const rarA = cardA ? (rarityMap.get(cardA.rarity_id)?.sort_order ?? 999) : 999;
      const rarB = cardB ? (rarityMap.get(cardB.rarity_id)?.sort_order ?? 999) : 999;
      if (rarA !== rarB) return rarA - rarB;
      const tierA = a.finish_id ? (finishMap.get(a.finish_id)?.tier_order ?? 0) : -1;
      const tierB = b.finish_id ? (finishMap.get(b.finish_id)?.tier_order ?? 0) : -1;
      if (tierA !== tierB) return tierB - tierA;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
  const joinedDate = new Date(profile.created_at).toLocaleDateString();

  return (
    <div className="w-full space-y-6 px-6 py-5">
      <section
        className="overflow-hidden rounded-3xl border border-white/[0.07] bg-surface-900 shadow-2xl"
        style={getThemeCardStyle(profile.theme_color)}
      >
        <div
          className="relative aspect-[16/5] min-h-[12rem] w-full overflow-hidden bg-[#22242e] sm:aspect-[4/1]"
          style={
            bannerMode === "gradient"
              ? getBannerGradientStyle(
                  profile.banner_gradient_from,
                  profile.banner_gradient_to,
                  profile.theme_color,
                )
              : undefined
          }
        >
          {bannerCard && (
            <BannerBackdrop
              card={bannerCard}
              positionY={profile.banner_position_y ?? 50}
              zoom={profile.banner_zoom ?? 100}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface-900 via-surface-900/15 to-transparent" />
          <div className="absolute right-4 top-3 flex items-center gap-2 text-[11px]">
            {bannerCard && (
              <span className="rounded-full bg-black/65 px-2.5 py-1 font-mono font-semibold text-slate-200 backdrop-blur">
                #{bannerCard.rank} {bannerCard.name}
              </span>
            )}
            <span className="rounded-full bg-black/65 px-2.5 py-1 text-slate-300 backdrop-blur">
              {t("profile.joined", { date: joinedDate })}
            </span>
          </div>
        </div>

        <div className="relative -mt-10 flex flex-wrap items-start justify-between gap-4 px-6 pb-6">
          <div className="flex items-start gap-4">
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className={`h-20 w-20 rounded-2xl border-4 border-surface-900 object-cover ${
                      equipped.profileFrame?.ringClass ?? ""
                    }`}
                  />
                ) : (
                  <div
                    className={`flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-surface-900 bg-indigo-600 text-2xl font-black text-white ${
                      equipped.profileFrame?.ringClass ?? ""
                    }`}
                  >
                    {profile.username.slice(0, 2).toUpperCase()}
                  </div>
                )}
                {isOnline ? (
                  onlinePlatform?.desktop && onlinePlatform?.mobile ? (
                    <span
                      title="Online (Desktop & Mobile)"
                      className="absolute -right-2 -top-1 flex items-center gap-0.5 rounded-full border-2 border-surface-900 bg-emerald-400 px-1.5 py-0.5 text-surface-950 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                    >
                      <Monitor className="h-3 w-3" />
                      <Smartphone className="h-3 w-3" />
                    </span>
                  ) : onlinePlatform?.mobile ? (
                    <span
                      title="Online (Mobile)"
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-900 bg-emerald-400 text-surface-950 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span
                      title="Online (Desktop)"
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-900 bg-emerald-400 text-surface-950 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                    </span>
                  )
                ) : (
                  <span
                    title={lastOnlineText}
                    className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-surface-900 bg-slate-500"
                  />
                )}
              </div>
              {lbRank && (() => {
                const rankBoxClass =
                  lbRank === 1
                    ? "border-amber-300/80 bg-gradient-to-b from-amber-300/30 via-yellow-500/20 to-amber-700/25 shadow-[0_0_20px_rgba(251,191,36,0.35)] hover:border-amber-200"
                    : lbRank === 2
                      ? "border-slate-200/75 bg-gradient-to-b from-slate-200/25 via-slate-400/20 to-slate-600/25 shadow-[0_0_18px_rgba(226,232,240,0.28)] hover:border-white"
                      : lbRank === 3
                        ? "border-orange-400/75 bg-gradient-to-b from-orange-400/25 via-amber-700/25 to-orange-950/35 shadow-[0_0_18px_rgba(249,115,22,0.28)] hover:border-orange-300"
                        : "border-white/10 bg-surface-950/90 hover:border-amber-400/50 hover:bg-surface-800";
                const rankTextClass =
                  lbRank === 1
                    ? "text-amber-200"
                    : lbRank === 2
                      ? "text-slate-100"
                      : lbRank === 3
                        ? "text-orange-200"
                        : "text-white";
                const rankLabelClass =
                  lbRank === 1
                    ? "text-amber-300/90"
                    : lbRank === 2
                      ? "text-slate-200/90"
                      : lbRank === 3
                        ? "text-orange-300/90"
                        : "text-slate-400";
                return (
                  <button
                    type="button"
                    onClick={() => setActiveTab("leaderboard")}
                    title={t("nav.leaderboard")}
                    className={`flex w-20 flex-col items-center justify-center rounded-2xl border px-2 py-1.5 transition ${rankBoxClass}`}
                  >
                    <span className={`font-mono text-base font-black leading-none ${rankTextClass}`}>
                      #{lbRank}
                    </span>
                    <span className={`mt-1 text-[9px] font-bold uppercase tracking-[0.18em] ${rankLabelClass}`}>
                      {t("profile.rankBadge")}
                    </span>
                  </button>
                );
              })()}
            </div>

            <div className="pt-11">
              <div className="flex flex-wrap items-center gap-2">
                <EquippedBadgeIcon badgeKey={profile.pinned_badge_family} userId={profile.id} size={28} />
                <h1
                  className={`text-2xl font-black ${equipped.nameStyle?.className ?? ""}`}
                  style={equipped.nameStyle ? undefined : getUsernameStyle(profile)}
                >
                  {profile.username}
                </h1>
                {profile.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    <Shield className="h-3 w-3" /> ADMIN
                  </span>
                )}
                {profile.role === "helper" && (
                  <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-300 ring-1 ring-cyan-400/30">
                    <Shield className="h-3 w-3" /> HELPER
                  </span>
                )}
                {profile.is_invisible && (
                  <span className="inline-flex items-center gap-1 rounded bg-fuchsia-500/20 px-2 py-0.5 text-[11px] font-bold text-fuchsia-200 ring-1 ring-fuchsia-400/40">
                    {t("admin.invisibleBadge")}
                  </span>
                )}
                {isOnline ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Online
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface-950/75 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                    <span className="h-2 w-2 rounded-full bg-slate-500" />
                    {lastOnlineText}
                  </span>
                )}
              </div>
              {profile.bio && <p className="mt-1 max-w-xl text-xs text-slate-300">{profile.bio}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwn ? (
              <button
                type="button"
                onClick={openSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-surface-950 hover:bg-amber-400"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {t("profile.editProfile")}
              </button>
            ) : (
              <>
                {profile.accepting_trades && !isBlockedByMe && !isBlockedByThem && !eitherTradeBanned && (
                  <button
                    type="button"
                    onClick={() => startTradeWith(profile.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-surface-950 hover:bg-amber-400"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    {t("profile.sendTrade")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(existingFriend) || isBlockedByMe || isBlockedByThem || sendFriend.isPending}
                  onClick={() => sendFriend.mutate(profile.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700 disabled:opacity-55"
                >
                  {existingFriend ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      {existingFriend.status === "accepted" ? t("friends.title") : t("friends.sentPending")}
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      {t("profile.addFriend")}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={toggleBlockMutation.isPending}
                  onClick={() => toggleBlockMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/45"
                >
                  <Ban className="h-3.5 w-3.5" />
                  {isBlockedByMe ? "Unblock" : "Block"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => openUserCollection(profile.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {t("profile.viewCollection")}
            </button>
            {canAccessSets(currentProfile) && (
              <button
                type="button"
                onClick={() => setSetsModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/15 px-3.5 py-2 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {language === "de" ? "Karten-Sets" : "Card Sets"} ({completedSetsQuery.data?.length ?? 0})
              </button>
            )}
          </div>
        </div>
      </section>

      {!isOwn && (isBlockedByThem || isBlockedByMe) && (
        <section className="flex items-start gap-3 rounded-2xl border border-rose-500/45 bg-rose-950/35 px-4 py-3.5">
          <Ban className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div className="space-y-0.5 text-xs">
            <p className="font-extrabold text-rose-200">
              {isBlockedByThem && isBlockedByMe
                ? language === "de"
                  ? "Gegenseitige Blockierung"
                  : "Mutual Block Active"
                : isBlockedByThem
                  ? language === "de"
                    ? "Dieser Spieler hat dich blockiert"
                    : "This player has blocked you"
                  : language === "de"
                    ? "Du hast diesen Spieler blockiert"
                    : "You have blocked this player"}
            </p>
            <p className="text-rose-200/80">
              {isBlockedByThem && isBlockedByMe
                ? language === "de"
                  ? "Ihr habt euch gegenseitig blockiert. Tauschanfragen, Freundschaftsanfragen und Kopfgelder sind deaktiviert."
                  : "You and this player have blocked each other. Trading, friend requests, and bounties between you are disabled."
                : isBlockedByThem
                  ? language === "de"
                    ? "Du kannst keine Tausch- oder Freundschaftsanfragen senden und keine Kopfgelder dieses Spielers erfüllen. Du kannst diese Person bei Bedarf ebenfalls blockieren."
                    : "You cannot send friend requests, trades, or fulfill their bounties. You can still block them using the Block button."
                  : language === "de"
                    ? "Tauschanfragen, Freundschaftsanfragen und Kopfgelder zwischen euch sind deaktiviert."
                    : "Trading, friend requests, and bounties between you are disabled."}
            </p>
          </div>
        </section>
      )}

      {activeBans.length > 0 && (
        <section className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-300">
            <AlertTriangle className="h-4 w-4" />
            Active Account Restrictions
          </div>
          <div className="flex flex-wrap gap-2">
            {activeBans.map((ban) => (
              <div
                key={ban.key}
                className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-surface-950/80 px-3 py-2 text-xs"
              >
                <span className="font-extrabold text-rose-200">{ban.label}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-[11px] text-rose-300/90">{ban.durationLabel}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {statsQuery.data && (
        <ProgressStrip
          stats={statsQuery.data}
          catalog={catalog}
          userCards={cardsQuery.data}
          showOpenCollectionLink={false}
          showPoints
        />
      )}

      <BadgesShowcase
        profileId={profile.id}
        pinnedFamily={profile.pinned_badge_family ?? null}
        isOwn={isOwn}
      />

      {normalizeProfileSectionOrder(profile.profile_section_order).map((secKey) => {
        if (secKey === "favorites") {
          return (
            <section key="favorites" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">{t("profile.favorites")}</h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {favorites.length} / 12
                </span>
              </div>
              {favorites.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-500">
                  {t("profile.noFavorites")}
                </div>
              ) : (
                <div className="bommel-scroll -mx-4 flex gap-4 overflow-x-auto overflow-y-hidden px-4 py-3">
                  {favorites.map((uc) => {
                    const card = catalog.cards.find((c) => c.id === uc.card_id);
                    const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
                    const finish = finishMap.get(uc.finish_id);
                    if (!card || !rarity || !finish) return null;
                    return (
                      <div key={uc.id} className="w-[215px] shrink-0">
                        <CardFace
                          card={card}
                          rarity={rarity}
                          finish={finish}
                          mintNumber={uc.mint_number}
                          isFavorite
                          onClick={() => setDetailCardId(card.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        }

        if (secKey === "rarest") {
          return (
            <section key="rarest" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-300">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  {language === "de" ? "Seltenste Karten" : "Rarest Cards"}
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {rarestCards.length} / 12
                </span>
              </div>
              {rarestCards.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-500">
                  {language === "de" ? "Noch keine Karten gesammelt." : "No cards collected yet."}
                </div>
              ) : (
                <div className="bommel-scroll -mx-4 flex gap-4 overflow-x-auto overflow-y-hidden px-4 py-3">
                  {rarestCards.map((item) => (
                    <div key={item.card.id} className="w-[215px] shrink-0">
                      <CardFace
                        card={item.card}
                        rarity={item.rarity}
                        finish={item.bestFinish}
                        mintNumber={item.lowestMint}
                        copyCount={item.copyCount}
                        isFavorite={item.isFavorite}
                        onClick={() => setDetailCardId(item.card.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        }

        if (secKey === "recent") {
          return (
            <section key="recent" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-300">
                  <Clock className="h-4 w-4 text-sky-400" />
                  {language === "de" ? "Zuletzt gezogen" : "Recently Pulled"}
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {recentPulls.length} / 12
                </span>
              </div>
              {recentPulls.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-500">
                  {language === "de" ? "Noch keine Karten gezogen." : "No cards pulled yet."}
                </div>
              ) : (
                <div className="bommel-scroll -mx-4 flex gap-4 overflow-x-auto overflow-y-hidden px-4 py-3">
                  {recentPulls.map((uc) => {
                    const card = cardById.get(uc.card_id);
                    const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
                    const finish = finishMap.get(uc.finish_id);
                    if (!card || !rarity || !finish) return null;
                    return (
                      <div key={uc.id} className="w-[215px] shrink-0">
                        <CardFace
                          card={card}
                          rarity={rarity}
                          finish={finish}
                          mintNumber={uc.mint_number}
                          isTraded={uc.is_traded}
                          isFavorite={uc.is_favorite}
                          onClick={() => setDetailCardId(card.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        }

        return (
          <section key="wishlist" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-300">
                <Heart className="h-4 w-4 text-rose-400" />
                {t("wishlist.title")}
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                {(wishlistQuery.data ?? []).length} / 10
              </span>
            </div>
            {(wishlistQuery.data ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-500">
                {t("wishlist.empty")}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
                {sortedWishlist.map((item) => {
                  const card = cardById.get(item.card_id);
                  const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
                  const finish = item.finish_id ? finishMap.get(item.finish_id) ?? baseFinish : baseFinish;
                  if (!card || !rarity || !finish) return null;
                  return (
                    <div key={item.id} className="space-y-1.5">
                      <CardFace
                        card={card}
                        rarity={rarity}
                        finish={finish}
                        onClick={() => setDetailCardId(card.id)}
                      />
                      <p className="truncate text-center text-[11px] font-semibold text-rose-300">
                        {item.finish_id
                          ? language === "de"
                            ? finish.name_de
                            : finish.name_en
                          : t("wishlist.anyFinish")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      {detailCardId && (() => {
        const detailCard = catalog.cards.find((c) => c.id === detailCardId);
        if (!detailCard) return null;
        return (
          <CardDetailModal
            card={detailCard}
            catalog={catalog}
            copies={(cardsQuery.data ?? []).filter((uc) => uc.card_id === detailCard.id)}
            pendingTradeSet={pendingTradeSet}
            isOwnCollection={isOwn}
            currentUserId={currentProfile.id}
            ownerUserId={profileId}
            isMutating={toggleFavorite.isPending || dismantleCard.isPending}
            onClose={() => setDetailCardId(null)}
            onToggleFavorite={(copy) =>
              toggleFavorite.mutate({ userCardId: copy.id, nextValue: !copy.is_favorite })
            }
            onDismantle={(copy) => dismantleCard.mutate(copy.id)}
            onOpenOwners={setOwnersCard}
          />
        );
      })()}

      {ownersCard && (
        <OwnersModal
          card={ownersCard}
          catalog={catalog}
          currentUserId={currentProfile.id}
          onClose={() => setOwnersCard(null)}
        />
      )}

      {setsModalOpen && (
        <UserCompletedSetsModal
          username={profile.username}
          completedSets={completedSetsQuery.data ?? []}
          catalog={catalog}
          isLoading={completedSetsQuery.isLoading}
          onClose={() => setSetsModalOpen(false)}
        />
      )}
    </div>
  );
}