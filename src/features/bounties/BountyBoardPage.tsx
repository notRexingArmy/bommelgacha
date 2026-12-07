import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Coins, Plus, Search, Target, Trash2, X } from "lucide-react";
import { CardFace } from "@/components/card/CardFace";
import { PageLoadState } from "@/components/common/PageLoadState";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { bountyService } from "@/services/bountyService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { BountyRecord, ProfileRecord, UserCardRecord } from "@/types/domain";
import { CreateBountyModal, type SubmitBountyPayload } from "./CreateBountyModal";

function formatExpiry(iso: string, lang: "de" | "en"): string {
  const diffMs = Math.max(0, new Date(iso).getTime() - Date.now());
  const hrs = Math.floor(diffMs / 3600_000);
  const days = Math.floor(hrs / 24);
  if (days > 0) return lang === "de" ? `${days}T übrig` : `${days}d left`;
  return lang === "de" ? `${hrs}Std übrig` : `${hrs}h left`;
}

export function BountyBoardPage({ profile }: { profile: ProfileRecord }) {
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const catalogQuery = useCatalog();
  const { userCards, pendingTradeIds, pendingTradeSet } = useCollectionData(profile.id);
  const bountiesQuery = useQuery({
    queryKey: ["bounties"],
    queryFn: () => bountyService.listBounties(),
    staleTime: 1000 * 30,
  });

  const [filter, setFilter] = useState<"open" | "fulfillable" | "mine" | "completed">("open");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [fulfillTarget, setFulfillTarget] = useState<BountyRecord | null>(null);

  const refreshInventory = useCallback(() => {
    void userCards.refetch();
    void pendingTradeIds.refetch();
    void bountiesQuery.refetch();
  }, [userCards.refetch, pendingTradeIds.refetch, bountiesQuery.refetch]);

  const catalog = catalogQuery.data;
  const myCopies = userCards.data ?? [];
  const allBounties = bountiesQuery.data ?? [];

  const cardMap = useMemo(
    () => new Map((catalog?.cards ?? []).map((c) => [c.id, c])),
    [catalog?.cards],
  );
  const rarityMap = useMemo(
    () => new Map((catalog?.rarities ?? []).map((r) => [r.id, r])),
    [catalog?.rarities],
  );
  const finishMap = useMemo(
    () => new Map((catalog?.finishes ?? []).map((f) => [f.id, f])),
    [catalog?.finishes],
  );

  const escrowedIds = useMemo(() => {
    const nowMs = Date.now();
    const set = new Set<string>();
    for (const b of allBounties) {
      if (b.status === "open" && new Date(b.expires_at).getTime() > nowMs) {
        for (const id of b.offered_user_card_ids ?? []) set.add(id);
      }
    }
    return set;
  }, [allBounties]);

  const getEligibleCopiesForBounty = (b: BountyRecord): UserCardRecord[] => {
    return myCopies
      .filter(
        (uc) =>
          uc.card_id === b.wanted_card_id &&
          (!b.wanted_finish_id || uc.finish_id === b.wanted_finish_id) &&
          !pendingTradeSet.has(uc.id) &&
          !escrowedIds.has(uc.id),
      )
      .sort((a, bCopy) => a.mint_number - bCopy.mint_number);
  };

  const filteredBounties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBounties.filter((b) => {
      if (filter === "open" && b.status !== "open") return false;
      if (filter === "completed" && b.status !== "fulfilled") return false;
      if (filter === "mine" && b.poster_id !== profile.id) return false;
      if (filter === "fulfillable") {
        if (b.status !== "open" || b.poster_id === profile.id) return false;
        if (getEligibleCopiesForBounty(b).length === 0) return false;
      }
      if (q) {
        const card = cardMap.get(b.wanted_card_id);
        const matchesCard =
          card?.name.toLowerCase().includes(q) ||
          String(card?.rank ?? "").includes(q) ||
          b.poster_username.toLowerCase().includes(q);
        if (!matchesCard) return false;
      }
      return true;
    });
  }, [allBounties, filter, search, profile.id, cardMap, myCopies, pendingTradeSet, escrowedIds]);

  const createMutation = useMutation({
    mutationFn: (payload: SubmitBountyPayload) =>
      bountyService.createBounty({
        wantedCardId: payload.wantedCardId,
        wantedFinishId: payload.wantedFinishId,
        rewardCoins: payload.rewardCoins,
        offeredUserCardIds: payload.offeredUserCardIds,
        note: payload.note,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      pushToast(language === "de" ? "Kopfgeld veröffentlicht!" : "Bounty posted!", "success");
      void queryClient.invalidateQueries({ queryKey: ["bounties"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["pending-trade-card-ids", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to post bounty", "error"),
  });

  const cancelMutation = useMutation({
    mutationFn: (bountyId: string) => bountyService.cancelBounty(bountyId),
    onSuccess: (res) => {
      pushToast(
        res.refunded_coins > 0
          ? language === "de"
            ? `Kopfgeld abgebrochen (+${res.refunded_coins} Coins erstattet)`
            : `Bounty cancelled (+${res.refunded_coins} Coins refunded)`
          : language === "de"
            ? "Kopfgeld abgebrochen"
            : "Bounty cancelled",
        "info",
      );
      void queryClient.invalidateQueries({ queryKey: ["bounties"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["pending-trade-card-ids", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to cancel bounty", "error"),
  });

  const fulfillMutation = useMutation({
    mutationFn: (vars: { bountyId: string; userCardId: string }) =>
      bountyService.fulfillBounty({
        bountyId: vars.bountyId,
        userCardId: vars.userCardId,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: (res) => {
      setFulfillTarget(null);
      pushToast(
        language === "de"
          ? `Kopfgeld erfüllt! +${res.coins_received} Coins & ${res.cards_received} Karte(n) erhalten.`
          : `Bounty fulfilled! Received +${res.coins_received} Coins & ${res.cards_received} card(s).`,
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["bounties"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["my-quests", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to fulfill bounty", "error"),
  });

  if (catalogQuery.error || bountiesQuery.error || !catalog) {
    return (
      <PageLoadState
        context="BOUNTY_LOAD"
        error={catalogQuery.error ?? bountiesQuery.error}
        onRetry={() => {
          void catalogQuery.refetch();
          void bountiesQuery.refetch();
        }}
      />
    );
  }

  const baseFinish = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order)[0];

  return (
    <div className="w-full space-y-5 px-3 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <Target className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              {language === "de" ? "Kopfgeld-Tafel" : "Bounty Board"}
            </h1>
            <p className="text-xs text-slate-400">
              {language === "de"
                ? "Biete BommelCoins und/oder Karten für eine gesuchte Karte – andere Spieler können direkt annehmen."
                : "Offer BommelCoins and/or cards for a specific card so other players can fulfill the trade instantly."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-4 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          {language === "de" ? "Kopfgeld ausschreiben" : "Post Bounty"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-3.5">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: "open", de: "Offen", en: "Open" },
              { id: "fulfillable", de: "Erfüllbar", en: "Can Fulfill" },
              { id: "mine", de: "Meine", en: "Mine" },
              { id: "completed", de: "Erledigt", en: "Completed" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 font-bold transition ${
                filter === tab.id
                  ? "bg-amber-500 text-surface-950"
                  : "border border-white/10 bg-surface-950 text-slate-300 hover:text-white"
              }`}
            >
              {language === "de" ? tab.de : tab.en}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={language === "de" ? "Karte oder Spieler suchen..." : "Search card or player..."}
            className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </div>
      </div>

      {bountiesQuery.isLoading ? (
        <p className="py-10 text-center text-xs text-slate-400">Loading bounties...</p>
      ) : filteredBounties.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-10 text-center text-xs text-slate-400">
          {language === "de" ? "Keine Kopfgelder gefunden." : "No bounties found matching your filter."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredBounties.map((b) => {
            const wantedCard = cardMap.get(b.wanted_card_id);
            const wantedRarity = wantedCard ? rarityMap.get(wantedCard.rarity_id) : undefined;
            const wantedFinish = b.wanted_finish_id ? finishMap.get(b.wanted_finish_id) : baseFinish;
            const isMine = b.poster_id === profile.id;
            const eligibleCopies = b.status === "open" && !isMine ? getEligibleCopiesForBounty(b) : [];

            return (
              <div
                key={b.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 text-xs ${
                  eligibleCopies.length > 0
                    ? "border-emerald-400/40 bg-gradient-to-br from-emerald-500/10 via-surface-900 to-surface-950"
                    : "border-white/[0.08] bg-surface-900"
                }`}
              >
                <div className="flex gap-4">
                  <div className="w-[105px] shrink-0 sm:w-[120px]">
                    {wantedCard && wantedRarity && wantedFinish && (
                      <CardFace card={wantedCard} rarity={wantedRarity} finish={wantedFinish} compact />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          {language === "de" ? "GESUCHT" : "WANTED"}
                        </p>
                        <h3 className="text-sm font-black text-white">
                          {wantedCard ? `#${wantedCard.rank} ${wantedCard.name}` : b.wanted_card_id}
                        </h3>
                        <span className="mt-0.5 inline-block rounded-md border border-white/10 bg-surface-950 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                          {b.wanted_finish_id && wantedFinish
                            ? language === "de"
                              ? wantedFinish.name_de
                              : wantedFinish.name_en
                            : language === "de"
                              ? "Jedes Finish"
                              : "Any Finish"}
                        </span>
                      </div>

                      {b.status === "open" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-surface-950 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatExpiry(b.expires_at, language)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          {language === "de" ? "Erfüllt" : "Fulfilled"}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-surface-950/75 p-2.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {language === "de" ? "BELOHNUNG" : "REWARD"}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {b.reward_coins > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-xs font-black text-amber-200">
                            <Coins className="h-3.5 w-3.5" />
                            {b.reward_coins.toLocaleString()} Coins
                          </span>
                        )}
                        {(b.offered_cards_snapshot ?? []).map((snap) => {
                          const c = cardMap.get(snap.card_id);
                          const f = finishMap.get(snap.finish_id);
                          return (
                            <span
                              key={snap.user_card_id}
                              className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-400/30 bg-fuchsia-500/10 px-2 py-0.5 text-[11px] font-bold text-fuchsia-100"
                            >
                              {c ? `#${c.rank} ${c.name}` : "Card"}
                              {f && f.tier_order > 0 ? ` (${language === "de" ? f.name_de : f.name_en})` : ""}
                              {snap.mint_number > 0 && (
                                <span
                                  className={`rounded border px-1 font-mono text-[9px] font-black ${getMintBadgeClass(snap.mint_number)}`}
                                >
                                  #{snap.mint_number}
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {b.note && <p className="text-[11px] italic text-slate-300">"{b.note}"</p>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <button
                    type="button"
                    onClick={() => openProfile(b.poster_id)}
                    className="flex items-center gap-2 text-left"
                  >
                    {b.poster_avatar_url ? (
                      <img src={b.poster_avatar_url} alt="" className="h-6 w-6 rounded-md object-cover" />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-surface-800 text-[10px] font-bold text-white">
                        {b.poster_username.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="font-bold hover:underline" style={{ color: b.poster_name_color ?? "#ffffff" }}>
                      {b.poster_username}
                    </span>
                  </button>

                  {b.status === "open" ? (
                    isMine || profile.role === "admin" ? (
                      <button
                        type="button"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {language === "de" ? "Abbrechen & erstatten" : "Cancel & Refund"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={eligibleCopies.length === 0}
                        onClick={() => setFulfillTarget(b)}
                        className={`rounded-xl px-4 py-1.5 font-extrabold transition ${
                          eligibleCopies.length > 0
                            ? "bg-gradient-to-r from-emerald-400 to-amber-400 text-surface-950 shadow hover:brightness-110"
                            : "border border-white/10 bg-surface-800 text-slate-500"
                        }`}
                      >
                        {eligibleCopies.length > 0
                          ? language === "de"
                            ? `Kopfgeld erfüllen (${eligibleCopies.length})`
                            : `Fulfill Bounty (${eligibleCopies.length})`
                          : language === "de"
                            ? "Keine passende Kopie"
                            : "No Matching Copy"}
                      </button>
                    )
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {b.fulfiller_username
                        ? language === "de"
                          ? `Erfüllt von ${b.fulfiller_username}`
                          : `Fulfilled by ${b.fulfiller_username}`
                        : ""}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CreateBountyModal
        open={createOpen}
        profile={profile}
        catalog={catalog}
        myCopies={myCopies}
        pendingTradeSet={pendingTradeSet}
        escrowedIds={escrowedIds}
        isSyncingInventory={userCards.isFetching || pendingTradeIds.isFetching || bountiesQuery.isFetching}
        isSubmitting={createMutation.isPending}
        onRefreshInventory={refreshInventory}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => createMutation.mutate(payload)}
      />

      {fulfillTarget &&
        createPortal(
          <div
            onClick={() => setFulfillTarget(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-emerald-400/35 bg-[#12131a] p-5 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-white">
                  {language === "de" ? "Kopie zum Tausch wählen" : "Pick Copy to Trade"}
                </h3>
                <button
                  type="button"
                  onClick={() => setFulfillTarget(null)}
                  className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-slate-400">
                {language === "de"
                  ? "Wähle aus, welche Kopie du abgeben möchtest. Du erhältst sofort die Belohnung."
                  : "Choose which copy to give away. You will receive the bounty reward immediately."}
              </p>
              <div className="bommel-scroll max-h-64 space-y-2 overflow-y-auto">
                {getEligibleCopiesForBounty(fulfillTarget).map((copy) => {
                  const fin = finishMap.get(copy.finish_id);
                  return (
                    <button
                      key={copy.id}
                      type="button"
                      disabled={fulfillMutation.isPending}
                      onClick={() =>
                        fulfillMutation.mutate({ bountyId: fulfillTarget.id, userCardId: copy.id })
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2.5 text-left transition hover:border-emerald-400/50 hover:bg-emerald-500/10"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-black ${getMintBadgeClass(copy.mint_number)}`}
                        >
                          Mint #{copy.mint_number}
                        </span>
                        <span className="font-bold text-white">
                          {fin ? (language === "de" ? fin.name_de : fin.name_en) : "Normal"}
                        </span>
                        {copy.is_favorite && (
                          <span className="text-[10px] font-bold text-amber-300">★ Favorite</span>
                        )}
                        {copy.is_locked && (
                          <span className="text-[10px] font-bold text-rose-300">🔒 Locked</span>
                        )}
                      </div>
                      <span className="font-extrabold text-emerald-300">
                        {language === "de" ? "Auswählen →" : "Send →"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
