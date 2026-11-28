import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, Award, Ban, Check, Edit3, FolderOpen, Shield, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { useCardImage } from "@/hooks/useCardImage";
import { useCatalog } from "@/hooks/useCatalog";
import { useEconomyData } from "@/hooks/useEconomyData";
import { useSocialData } from "@/hooks/useSocialData";
import { collectionService } from "@/services/collectionService";
import { settingsService } from "@/services/settingsService";
import { usePresenceStore } from "@/stores/presenceStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";
import { getActiveProfileBans, isTradeBanned } from "./banUtils";
import {
  getBannerGradientStyle,
  getThemeCardStyle,
  getUsernameStyle,
  resolveBannerMode,
} from "./nameStyleUtils";
import { formatLastOnline } from "./presenceUtils";

function BannerBackdrop({ card, positionY }: { card: CardRecord; positionY: number }) {
  const { src } = useCardImage(card);
  return src ? (
    <img
      src={src}
      alt={card.name}
      className="h-full w-full object-cover opacity-65"
      style={{ objectPosition: `50% ${positionY}%` }}
    />
  ) : null;
}

export function ProfilePage({ currentProfile, profileId }: { currentProfile: ProfileRecord; profileId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const openUserCollection = useUiStore((s) => s.openUserCollection);
  const startTradeWith = useUiStore((s) => s.startTradeWith);
  const openSettings = useUiStore((s) => s.openSettings);
  const onlineUserIds = usePresenceStore((s) => s.onlineUserIds);
  const isOwn = currentProfile.id === profileId;

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const catalogQuery = useCatalog();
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

  const blockedBetweenQuery = useQuery({
    queryKey: ["blocked-between", currentProfile.id, profileId],
    queryFn: () => settingsService.isBlockedBetween(currentProfile.id, profileId),
    enabled: !isOwn,
  });
  const myBlockedQuery = useQuery({
    queryKey: ["blocked-users", currentProfile.id],
    queryFn: () => settingsService.listBlocked(currentProfile.id),
    enabled: !isOwn,
  });

  const isBlockedByMe = (myBlockedQuery.data ?? []).some((b) => b.blocked_profile.id === profileId);

  const toggleBlockMutation = useMutation({
    mutationFn: () =>
      isBlockedByMe
        ? settingsService.unblockByTarget(currentProfile.id, profileId)
        : settingsService.blockUser(currentProfile.id, profileId),
    onSuccess: () => {
      pushToast(isBlockedByMe ? "Player unblocked" : "Player blocked", "info");
      void queryClient.invalidateQueries({ queryKey: ["blocked-users", currentProfile.id] });
      void queryClient.invalidateQueries({ queryKey: ["blocked-between", currentProfile.id, profileId] });
    },
  });

  const catalog = catalogQuery.data;
  const profile = isOwn ? (profileQuery.data ?? currentProfile) : profileQuery.data;

  if (!catalog || !profile) return <p className="p-6 text-sm text-slate-400">Loading profile...</p>;

  if (!isOwn && blockedBetweenQuery.data && !isBlockedByMe) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center">
        <p className="text-base font-bold text-white">Profile unavailable</p>
        <p className="mt-1 text-xs text-slate-400">You cannot view this player&apos;s profile.</p>
      </div>
    );
  }

  const isOnline = isOwn || onlineUserIds.has(profile.id);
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
  const favorites = (cardsQuery.data ?? []).filter((uc) => uc.is_favorite).slice(0, 8);
  const joinedDate = new Date(profile.created_at).toLocaleDateString();

  return (
    <div className="w-full space-y-6 px-6 py-5">
      <section
        className="overflow-hidden rounded-3xl border border-white/[0.07] bg-surface-900 shadow-2xl"
        style={getThemeCardStyle(profile.theme_color)}
      >
        <div
          className="relative h-48 w-full bg-[#22242e]"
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
          {bannerCard && <BannerBackdrop card={bannerCard} positionY={profile.banner_position_y ?? 50} />}
          <div className="absolute inset-0 bg-gradient-to-t from-surface-900 via-surface-900/30 to-transparent" />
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

        <div className="relative -mt-10 flex flex-wrap items-end justify-between gap-4 px-6 pb-6">
          <div className="flex items-end gap-4">
            <div className="relative">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-20 w-20 rounded-2xl border-4 border-surface-900 object-cover" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-surface-900 bg-indigo-600 text-2xl font-black text-white">
                  {profile.username.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span
                title={isOnline ? "Online" : lastOnlineText}
                className={`absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-surface-900 ${
                  isOnline ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" : "bg-slate-500"
                }`}
              />
              {lbRank && (
                <span className="absolute -bottom-2 -right-2 rounded-lg border border-amber-400/50 bg-surface-950 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                  #{lbRank}
                </span>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black" style={getUsernameStyle(profile)}>
                  {profile.username}
                </h1>
                {profile.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    <Shield className="h-3 w-3" /> ADMIN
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
                {profile.accepting_trades && !isBlockedByMe && !blockedBetweenQuery.data && !eitherTradeBanned && (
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
                  disabled={Boolean(existingFriend) || isBlockedByMe || sendFriend.isPending}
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
          </div>
        </div>
      </section>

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
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
            <p className="text-[11px] uppercase text-slate-400">{t("home.points")}</p>
            <p className="mt-1 font-mono text-xl font-black text-white">{statsQuery.data.total_points.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
            <p className="text-[11px] uppercase text-slate-400">{t("leaderboard.unique")}</p>
            <p className="mt-1 font-mono text-xl font-black text-amber-300">{statsQuery.data.unique_cards}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
            <p className="text-[11px] uppercase text-slate-400">{t("home.cardsOwned")}</p>
            <p className="mt-1 font-mono text-xl font-black text-white">{statsQuery.data.total_cards}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
            <p className="text-[11px] uppercase text-slate-400">{t("home.packsOpened")}</p>
            <p className="mt-1 font-mono text-xl font-black text-white">{statsQuery.data.packs_opened}</p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <Award className="h-4 w-4 text-amber-400" />
          {t("profile.badges")}
        </div>
        <p className="mt-2 text-xs text-slate-500">{t("profile.badgesSoon")}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">{t("profile.favorites")}</h2>
        {favorites.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-500">
            {t("profile.noFavorites")}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-6">
            {favorites.map((uc) => {
              const card = catalog.cards.find((c) => c.id === uc.card_id);
              const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
              const finish = finishMap.get(uc.finish_id);
              if (!card || !rarity || !finish) return null;
              return <CardFace key={uc.id} card={card} rarity={rarity} finish={finish} isFavorite />;
            })}
          </div>
        )}
      </section>
    </div>
  );
}