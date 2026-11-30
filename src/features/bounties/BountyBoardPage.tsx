import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Coins, Plus, Search, Target, Trash2, X } from "lucide-react";
import { CardFace } from "@/components/card/CardFace";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { bountyService } from "@/services/bountyService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { BountyRecord, ProfileRecord, UserCardRecord } from "@/types/domain";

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
  const { userCards, pendingTradeSet } = useCollectionData(profile.id);
  const bountiesQuery = useQuery({
    queryKey: ["bounties"],
    queryFn: () => bountyService.listBounties(),
    staleTime: 1000 * 30,
  });

  const [filter, setFilter] = useState<"open" | "fulfillable" | "mine" | "completed">("open");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [fulfillTarget, setFulfillTarget] = useState<BountyRecord | null>(null);

  const [cardSearch, setCardSearch] = useState("");
  const [wantedCardId, setWantedCardId] = useState("");
  const [wantedFinishId, setWantedFinishId] = useState<string>("");
  const [rewardCoins, setRewardCoins] = useState(100);
  const [offeredIds, setOfferedIds] = useState<string[]>([]);
  const [offerSearch, setOfferSearch] = useState("");
  const [note, setNote] = useState("");
  const backdropDownRef = useRef(false);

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
    const set = new Set<string>();
    for (const b of allBounties) {
      if (b.status === "open") {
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

  const offerableCopies = useMemo(() => {
    const q = offerSearch.trim().toLowerCase();
    return myCopies
      .filter((uc) => {
        if (uc.is_favorite || uc.is_locked || pendingTradeSet.has(uc.id) || escrowedIds.has(uc.id)) {
          return false;
        }
        const card = cardMap.get(uc.card_id);
        if (!card) return false;
        if (q && !card.name.toLowerCase().includes(q) && !String(card.rank).includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const ra = rarityMap.get(cardMap.get(a.card_id)?.rarity_id ?? "")?.sort_order ?? 99;
        const rb = rarityMap.get(cardMap.get(b.card_id)?.rarity_id ?? "")?.sort_order ?? 99;
        if (ra !== rb) return ra - rb;
        return a.mint_number - b.mint_number;
      })
      .slice(0, 60);
  }, [myCopies, offerSearch, pendingTradeSet, escrowedIds, cardMap, rarityMap]);

  const wantedCardOptions = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return (catalog?.cards ?? [])
      .filter((c) => {
        if (c.is_hidden) return false;
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || String(c.rank).includes(q);
      })
      .slice(0, 40);
  }, [catalog?.cards, cardSearch]);

  const createMutation = useMutation({
    mutationFn: () =>
      bountyService.createBounty({
        wantedCardId,
        wantedFinishId: wantedFinishId || null,
        rewardCoins: Math.max(0, Math.floor(rewardCoins)),
        offeredUserCardIds: offeredIds,
        note: note.trim() || null,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setWantedCardId("");
      setWantedFinishId("");
      setRewardCoins(100);
      setOfferedIds([]);
      setNote("");
      pushToast(language === "de" ? "Kopfgeld veröffentlicht!" : "Bounty posted!", "success");
      void queryClient.invalidateQueries({ queryKey: ["bounties"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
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
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to fulfill bounty", "error"),
  });

  if (!catalog) return <p className="p-6 text-sm text-slate-400">Loading...</p>;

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

      {createOpen &&
        createPortal(
          <div
            onPointerDown={(e) => {
              backdropDownRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (backdropDownRef.current && e.target === e.currentTarget) setCreateOpen(false);
              backdropDownRef.current = false;
            }}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bommel-scroll relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-400/30 bg-[#12131a] p-5 text-xs shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>

              <h2 className="text-lg font-black text-white">
                {language === "de" ? "Neues Kopfgeld ausschreiben" : "Post a New Bounty"}
              </h2>
              <p className="mt-0.5 text-slate-400">
                {language === "de"
                  ? "Gebotene Coins & Karten werden sicher hinterlegt und bei Abbruch/Ablauf (7 Tage) automatisch zurückerstattet."
                  : "Offered coins & cards are held safely in escrow and refunded automatically if cancelled or expired after 7 days."}
              </p>

              <div className="mt-4 space-y-4">
                <div className="space-y-2">
                  <span className="font-bold text-slate-300">
                    {language === "de" ? "1. Gesuchte Karte wählen" : "1. Pick Wanted Card"}
                  </span>
                  <input
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder={language === "de" ? "Kartenname oder Rang..." : "Search card name or rank..."}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
                  />
                  <div className="bommel-scroll grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {wantedCardOptions.map((c) => {
                      const rar = rarityMap.get(c.rarity_id);
                      const active = wantedCardId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setWantedCardId(c.id)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-amber-400 bg-amber-500/20 text-white"
                              : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          <span className="truncate font-bold">
                            #{c.rank} {c.name}
                          </span>
                          <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                            {rar ? (language === "de" ? rar.name_de : rar.name_en) : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-300">
                      {language === "de" ? "Gewünschtes Finish" : "Required Finish"}
                    </span>
                    <select
                      value={wantedFinishId}
                      onChange={(e) => setWantedFinishId(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
                    >
                      <option value="">{language === "de" ? "Jedes Finish" : "Any Finish"}</option>
                      {catalog.finishes.map((f) => (
                        <option key={f.id} value={f.id}>
                          {language === "de" ? f.name_de : f.name_en}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-slate-300">
                      {language === "de"
                        ? `BommelCoins Belohnung (Guthaben: ${profile.bommel_coins.toLocaleString()})`
                        : `BommelCoins Reward (Balance: ${profile.bommel_coins.toLocaleString()})`}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={profile.bommel_coins}
                      value={rewardCoins}
                      onChange={(e) => setRewardCoins(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <span className="font-bold text-slate-300">
                    {language === "de"
                      ? `Optional: Karten zusätzlich anbieten (${offeredIds.length}/5)`
                      : `Optional: Offer Cards Too (${offeredIds.length}/5)`}
                  </span>
                  <input
                    value={offerSearch}
                    onChange={(e) => setOfferSearch(e.target.value)}
                    placeholder={language === "de" ? "Eigene Karten durchsuchen..." : "Filter your unlocked cards..."}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
                  />
                  <div className="bommel-scroll grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {offerableCopies.map((uc) => {
                      const c = cardMap.get(uc.card_id);
                      const f = finishMap.get(uc.finish_id);
                      const selected = offeredIds.includes(uc.id);
                      return (
                        <button
                          key={uc.id}
                          type="button"
                          onClick={() => {
                            setOfferedIds((prev) =>
                              prev.includes(uc.id)
                                ? prev.filter((id) => id !== uc.id)
                                : prev.length < 5
                                  ? [...prev, uc.id]
                                  : prev,
                            );
                          }}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                            selected
                              ? "border-fuchsia-400 bg-fuchsia-500/20 text-white"
                              : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          <span className="truncate font-bold">
                            {c ? `#${c.rank} ${c.name}` : "Card"}
                            {f && f.tier_order > 0 ? ` · ${language === "de" ? f.name_de : f.name_en}` : ""}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[10px] text-amber-300">
                            #{uc.mint_number}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="font-bold text-slate-300">
                    {language === "de" ? "Notiz (optional)" : "Short Note (optional)"}
                  </span>
                  <input
                    maxLength={140}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={language === "de" ? "z.B. Suche niedrigen Mint!" : "e.g. Need this for my set!"}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
                  />
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-300"
                  >
                    {language === "de" ? "Abbrechen" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={
                      !wantedCardId ||
                      (rewardCoins <= 0 && offeredIds.length === 0) ||
                      createMutation.isPending
                    }
                    onClick={() => createMutation.mutate()}
                    className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2 font-extrabold text-surface-950 disabled:opacity-45"
                  >
                    {language === "de" ? "Kopfgeld erstellen" : "Post Bounty"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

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
