import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { useSocialData } from "@/hooks/useSocialData";
import { useTradeData } from "@/hooks/useTradeData";
import { shopService } from "@/services/shopService";
import { tradeService } from "@/services/tradeService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { isTradeBanned } from "./banUtils";
import { getUsernameStyle } from "./nameStyleUtils";
import { EquippedBadgeIcon } from "./EquippedBadgeIcon";

export function FriendsPage({
  userId,
  currentProfile,
}: {
  userId: string;
  currentProfile: ProfileRecord;
}) {
  const { t } = useTranslation();
  const { language, openProfile, startTradeWith, openUserCollection } = useUiStore();
  const { friends, sendFriend, respondFriend, removeFriend } = useSocialData(userId);
  const { players } = useTradeData(userId);

  const wishlistMatchesQuery = useQuery({
    queryKey: ["wishlist-trade-matches", userId],
    queryFn: () => tradeService.getWishlistMatches(),
    staleTime: 1000 * 60,
  });

  const matchByUserId = useMemo(
    () => new Map((wishlistMatchesQuery.data ?? []).map((m) => [m.user_id, m])),
    [wishlistMatchesQuery.data],
  );

  const [usernameQuery, setUsernameQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const list = friends.data ?? [];
  const accepted = list.filter((f) => f.status === "accepted");
  const pending = list.filter((f) => f.status === "pending");
  const friendUserIds = useMemo(() => list.map((f) => f.other_profile.id).sort(), [list]);
  const socialCosmeticsQuery = useQuery({
    queryKey: ["equipped-social-cosmetics", friendUserIds.join(",")],
    queryFn: () => shopService.fetchEquippedSocialCosmetics(friendUserIds),
    enabled: friendUserIds.length > 0,
    staleTime: 60_000,
  });
  const socialCosmeticsMap = socialCosmeticsQuery.data ?? {};
  const linkedIds = useMemo(() => new Set(list.map((f) => f.other_profile.id)), [list]);

  const addablePlayers = useMemo(
    () => (players.data ?? []).filter((p) => !linkedIds.has(p.id)),
    [players.data, linkedIds],
  );

  const suggestions = useMemo(() => {
    const q = usernameQuery.trim().toLowerCase();
    if (!q) return [];
    return addablePlayers.filter((p) => p.username.toLowerCase().includes(q)).slice(0, 6);
  }, [addablePlayers, usernameQuery]);

  const matchedPlayer = useMemo(() => {
    if (selectedId) return addablePlayers.find((p) => p.id === selectedId) ?? null;
    const q = usernameQuery.trim().toLowerCase();
    return addablePlayers.find((p) => p.username.toLowerCase() === q) ?? null;
  }, [addablePlayers, usernameQuery, selectedId]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedPlayer) return;
    sendFriend.mutate(matchedPlayer.id, {
      onSuccess: () => {
        setUsernameQuery("");
        setSelectedId(null);
      },
    });
  };

  const selfTradeBanned = isTradeBanned(currentProfile);

  if (friends.error || (friends.isLoading && !friends.data)) {
    return (
      <PageLoadState
        context="FRIENDS_LOAD"
        error={friends.error}
        onRetry={() => void friends.refetch()}
      />
    );
  }

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <h1 className="text-3xl font-black tracking-tight text-white">{t("friends.title")}</h1>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3 text-sm font-bold text-white">{t("friends.addFriendHeading")}</h2>
        <form onSubmit={handleSend} className="relative flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <input
              type="text"
              value={usernameQuery}
              onChange={(e) => {
                setUsernameQuery(e.target.value);
                setSelectedId(null);
              }}
              placeholder={t("friends.usernamePlaceholder")}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            {suggestions.length > 0 && !selectedId && (
              <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-white/10 bg-surface-900 shadow-2xl">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setUsernameQuery(p.username);
                      setSelectedId(p.id);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-surface-800"
                  >
                    <span className="font-bold" style={getUsernameStyle(p)}>
                      {p.username}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!matchedPlayer || sendFriend.isPending}
            className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {t("friends.sendRequest")}
          </button>
        </form>
      </section>

      {pending.length > 0 && (
        <section className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
          <h2 className="text-sm font-bold text-white">{t("friends.pendingRequests")}</h2>
          {pending.map((f) => {
            const cos = socialCosmeticsMap[f.other_profile.id];
            return (
              <div
                key={f.friendship_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/60 px-4 py-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => openProfile(f.other_profile.id)}
                  className="flex items-center gap-3 text-left"
                >
                  {f.other_profile.avatar_url ? (
                    <img
                      src={f.other_profile.avatar_url}
                      alt=""
                      className={`h-9 w-9 rounded-lg object-cover ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                    />
                  ) : (
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg bg-surface-800 font-bold text-white ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                    >
                      {f.other_profile.username.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <EquippedBadgeIcon
                    badgeKey={f.other_profile.pinned_badge_family}
                    userId={f.other_profile.id}
                    size={20}
                    stopPropagation
                  />
                  <span
                    className={`font-bold hover:underline ${cos?.nameClass ?? ""}`}
                    style={cos?.nameClass ? undefined : getUsernameStyle(f.other_profile)}
                  >
                    {f.other_profile.username}
                  </span>
                </button>

                {f.direction === "incoming" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => respondFriend.mutate({ id: f.friendship_id, status: "accepted" })}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" /> {t("friends.accept")}
                    </button>
                    <button
                      type="button"
                      onClick={() => respondFriend.mutate({ id: f.friendship_id, status: "declined" })}
                      className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-slate-300 hover:bg-surface-700"
                    >
                      {t("friends.decline")}
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-400">{t("friends.sentPending")}</span>
                )}
              </div>
            );
          })}
        </section>
      )}

      <section className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="text-sm font-bold text-white">
          {t("friends.yourFriendsCount", { count: accepted.length })}
        </h2>

        {accepted.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">{t("friends.empty")}</p>
        ) : (
          <div className="space-y-2">
            {accepted.map((f) => {
              const canTrade =
                f.other_profile.accepting_trades && !selfTradeBanned && !isTradeBanned(f.other_profile);
              const match = matchByUserId.get(f.other_profile.id);
              const cos = socialCosmeticsMap[f.other_profile.id];
              return (
                <div
                  key={f.friendship_id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                    match?.is_mutual
                      ? "border-emerald-400/35 bg-emerald-500/[0.06]"
                      : "border-white/[0.06] bg-surface-950/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openProfile(f.other_profile.id)}
                    className="flex flex-wrap items-center gap-3 text-left"
                  >
                    {f.other_profile.avatar_url ? (
                      <img
                        src={f.other_profile.avatar_url}
                        alt=""
                        className={`h-9 w-9 rounded-lg object-cover ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                      />
                    ) : (
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg bg-surface-800 font-bold text-white ring-1 ring-white/10 ${cos?.frameClass ?? ""}`}
                      >
                        {f.other_profile.username.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <EquippedBadgeIcon
                      badgeKey={f.other_profile.pinned_badge_family}
                      userId={f.other_profile.id}
                      size={20}
                      stopPropagation
                    />
                    <span
                      className={`text-sm font-bold hover:underline ${cos?.nameClass ?? ""}`}
                      style={cos?.nameClass ? undefined : getUsernameStyle(f.other_profile)}
                    >
                      {f.other_profile.username}
                    </span>
                    {match?.is_mutual ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                        <Sparkles className="h-2.5 w-2.5" />
                        {language === "de" ? "Beidseitiger Tausch-Match" : "Mutual Trade Match"}
                      </span>
                    ) : match ? (
                      <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        {language === "de" ? "Wunschlisten-Match" : "Wishlist Match"}
                      </span>
                    ) : null}
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openProfile(f.other_profile.id)}
                      className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      {t("friends.profile")}
                    </button>
                    {canTrade && (
                      <button
                        type="button"
                        onClick={() => startTradeWith(f.other_profile.id)}
                        className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
                      >
                        {t("friends.trade")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openUserCollection(f.other_profile.id)}
                      className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      {t("friends.collection")}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriend.mutate(f.friendship_id)}
                      className="rounded-lg border border-rose-500/45 bg-rose-950/30 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-900/45"
                    >
                      {t("friends.remove")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}