import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronRight, Coins, Hash, Heart, Lock, Package, Star, Unlock, Users, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { SetLossWarningBox, getBrokenSetsIfRemoved, useActiveCardSets } from "@/features/sets/cardSetLossUtils";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { collectionService } from "@/services/collectionService";
import { wishlistService } from "@/services/wishlistService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, FinishVariantRecord, UserCardRecord } from "@/types/domain";
import {
  computeCardDropBreakdown,
  computeDiminishingPoints,
  computeDismantleCoins,
  computeFinishProbabilities,
} from "./collectionUtils";

interface CardDetailModalProps {
  card: CardRecord;
  catalog: CatalogSnapshot;
  copies: UserCardRecord[];
  pendingTradeSet: Set<string>;
  isOwnCollection: boolean;
  isMutating: boolean;
  currentUserId?: string;
  ownerUserId?: string;
  initialFinishId?: string | null;
  onClose: () => void;
  onToggleFavorite: (copy: UserCardRecord) => void;
  onDismantle: (copy: UserCardRecord) => void;
  onOpenOwners: (card: CardRecord) => void;
}

function finishColorClass(finish: FinishVariantRecord): string {
  if (finish.effect_type === "holo_rainbow") return "text-fuchsia-300";
  if (finish.effect_type === "glitch") return "text-cyan-300";
  if (finish.effect_type === "custom_gradient") return "text-indigo-300";
  return "text-slate-100";
}

function formatChance(prob: number): { pct: string; oneIn: string } {
  const pctNum = prob * 100;
  const pct = pctNum < 0.01 ? pctNum.toFixed(5) : pctNum < 1 ? pctNum.toFixed(4) : pctNum.toFixed(2);
  const oneIn = prob > 0 ? Math.max(1, Math.round(1 / prob)).toLocaleString() : "—";
  return { pct: `${pct}%`, oneIn };
}

export function CardDetailModal({
  card,
  catalog,
  copies,
  pendingTradeSet,
  isOwnCollection,
  isMutating,
  currentUserId,
  ownerUserId,
  initialFinishId = null,
  onClose,
  onToggleFavorite,
  onDismantle,
  onOpenOwners,
}: CardDetailModalProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const { equipped: ownerCosmetics } = useEquippedCosmetics(ownerUserId ?? currentUserId);
  const [showManageCopies, setShowManageCopies] = useState(false);
  const [manageFinishFilter, setManageFinishFilter] = useState<string>("all");
  const [selectedHistoryCopyId, setSelectedHistoryCopyId] = useState<string | null>(null);
  const [selectedPreviewFinishId, setSelectedPreviewFinishId] = useState<string | null>(initialFinishId);
  const [confirmDismantleCopy, setConfirmDismantleCopy] = useState<UserCardRecord | null>(null);
  const backdropDownRef = useRef(false);

  const activeSetsQuery = useActiveCardSets(isOwnCollection);
  const activeSets = activeSetsQuery.data ?? [];
  const isCardInAnySet = activeSets.some((s) => s.card_ids.includes(card.id));

  const cachedOwnCardsQuery = useQuery({
    queryKey: ["user-cards", currentUserId ?? ""],
    queryFn: () => collectionService.fetchUserCards(currentUserId!),
    enabled: Boolean(isOwnCollection && currentUserId && isCardInAnySet && copies.length <= 1),
    staleTime: 1000 * 60 * 5,
  });

  const brokenSetsForConfirm = useMemo(() => {
    if (!confirmDismantleCopy || !isOwnCollection || copies.length > 1 || !isCardInAnySet) return [];
    const pool = cachedOwnCardsQuery.data ?? copies;
    return getBrokenSetsIfRemoved([confirmDismantleCopy.id], pool, activeSets);
  }, [confirmDismantleCopy, isOwnCollection, copies, isCardInAnySet, cachedOwnCardsQuery.data, activeSets]);

  const lockMutation = useMutation({
    mutationFn: (vars: { userCardId: string; nextValue: boolean }) =>
      collectionService.toggleLock(vars.userCardId, vars.nextValue),
    onSuccess: (_data, vars) => {
      pushToast(
        vars.nextValue
          ? language === "de"
            ? "Karte gesperrt"
            : "Card locked"
          : language === "de"
            ? "Karte entsperrt"
            : "Card unlocked",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const wishlistQuery = useQuery({
    queryKey: ["user-wishlist", currentUserId],
    queryFn: () => wishlistService.fetchUserWishlist(currentUserId!),
    enabled: Boolean(currentUserId),
  });

  const ownCardsForWishlistQuery = useQuery({
    queryKey: ["user-cards", currentUserId],
    queryFn: () => collectionService.fetchUserCards(currentUserId!),
    enabled: Boolean(currentUserId && !isOwnCollection),
  });

  const wishlistMutation = useMutation({
    mutationFn: (finishId: string | null) => wishlistService.toggleWishlistItem(card.id, finishId),
    onSuccess: (res) => {
      pushToast(res.wishlisted ? t("wishlist.addedToast") : t("wishlist.removedToast"), "success");
      void queryClient.invalidateQueries({ queryKey: ["user-wishlist", currentUserId] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const rarity = catalog.rarities.find((r) => r.id === card.rarity_id)!;
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const sortedFinishes = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );
  const sortedCopies = useMemo(
    () =>
      [...copies].sort((a, b) => {
        if (a.mint_number !== b.mint_number) return a.mint_number - b.mint_number;
        return (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0);
      }),
    [copies, finishMap],
  );

  const highestFinishCopy = useMemo(() => {
    let best: UserCardRecord | null = null;
    let bestTier = -1;
    for (const c of sortedCopies) {
      const tier = finishMap.get(c.finish_id)?.tier_order ?? 0;
      if (tier > bestTier) {
        bestTier = tier;
        best = c;
      }
    }
    return best;
  }, [sortedCopies, finishMap]);

  useEffect(() => {
    if (sortedCopies.length === 0) {
      setSelectedHistoryCopyId(null);
    } else if (!selectedHistoryCopyId || !sortedCopies.some((c) => c.id === selectedHistoryCopyId)) {
      const preferredCopy = initialFinishId
        ? sortedCopies.find((c) => c.finish_id === initialFinishId)
        : undefined;
      setSelectedHistoryCopyId(preferredCopy?.id ?? highestFinishCopy?.id ?? sortedCopies[0].id);
    }
  }, [sortedCopies, selectedHistoryCopyId, highestFinishCopy, initialFinishId]);

  const copyIdsKey = sortedCopies.map((c) => c.id).join(",");
  const copiesHistoryQuery = useQuery({
    queryKey: ["card-copies-history", card.id, copyIdsKey],
    queryFn: () => collectionService.fetchCardCopiesHistory(sortedCopies),
    enabled: sortedCopies.length > 0,
    staleTime: 1000 * 30,
  });

  const activeHistoryCopy =
    sortedCopies.find((c) => c.id === selectedHistoryCopyId) ?? highestFinishCopy ?? sortedCopies[0] ?? null;
  const activeCopyHistory = activeHistoryCopy ? copiesHistoryQuery.data?.[activeHistoryCopy.id] ?? null : null;

  const previewFinish =
    (activeHistoryCopy ? finishMap.get(activeHistoryCopy.finish_id) : undefined) ??
    (selectedPreviewFinishId ? finishMap.get(selectedPreviewFinishId) : undefined) ??
    finishMap.get(highestFinishCopy?.finish_id ?? "") ??
    sortedFinishes[0];
  const primaryCopy = sortedCopies.find((c) => c.is_favorite) ?? sortedCopies[0] ?? null;
  const isPinned = sortedCopies.some((c) => c.is_favorite);

  const basePts = card.custom_point_value ?? rarity.base_point_value;
  const diminishingTotal = computeDiminishingPoints(card, rarity, sortedCopies, finishMap);
  const dropBreakdown = computeCardDropBreakdown(card, catalog);
  const cardProb = dropBreakdown.cardProb;
  const cardsPerPack = catalog.packTypes.find((p) => p.slug === "classic")?.cards_per_pack ?? 3;
  const packProb = 1 - Math.pow(1 - cardProb, cardsPerPack);
  const tierChance = formatChance(dropBreakdown.rarityTierProb);
  const cardChance = formatChance(cardProb);
  const packChance = formatChance(packProb);
  const finishProbs = computeFinishProbabilities(catalog.finishes);

  const earliestObtainedRank = useMemo(() => {
    const withRank = [...sortedCopies]
      .sort((a, b) => a.obtained_at.localeCompare(b.obtained_at))
      .find((c) => c.rank_when_obtained !== null && c.rank_when_obtained !== undefined);
    return withRank?.rank_when_obtained ?? (sortedCopies.length > 0 ? card.rank : null);
  }, [sortedCopies, card.rank]);

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/10 bg-[#14151b] p-4 shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-[270px_1fr]">
          <div className="flex flex-col items-center pt-1">
            {previewFinish && (
              <Card3DViewer
                card={card}
                rarity={rarity}
                finish={previewFinish}
                mintNumber={activeHistoryCopy?.mint_number ?? sortedCopies[0]?.mint_number ?? null}
                copyCount={sortedCopies.length}
                isFavorite={isPinned}
                inPendingTrade={sortedCopies.some((c) => pendingTradeSet.has(c.id))}
                cardBackSkin={ownerCosmetics.cardBack}
              />
            )}
          </div>

          <div className="space-y-5 pr-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-black tracking-tight text-white">
                  <span className={card.rank === 69 ? "rank-69-number" : undefined}>#{card.rank}</span> {card.name}
                </h2>
                {activeHistoryCopy && activeHistoryCopy.mint_number > 0 && (
                  <span
                    title={`Mint #${activeHistoryCopy.mint_number}`}
                    className={`rounded-md border px-2 py-0.5 font-mono text-xs font-black ${getMintBadgeClass(activeHistoryCopy.mint_number)}`}
                  >
                    Mint #{activeHistoryCopy.mint_number}
                  </span>
                )}
              </div>
              <p className="mt-1 font-mono text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {language === "de" ? rarity.name_de : rarity.name_en}
              </p>
              {rarity.is_secret && (
                <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/15 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200">
                  {card.first_discovered_at ? (
                    <>
                      <span>
                        ✨ {language === "de" ? "Erstentdeckung von" : "First Discovered by"}
                      </span>
                      {card.first_discovered_by ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            openProfile(card.first_discovered_by!);
                          }}
                          className="font-black text-amber-300 underline-offset-2 hover:underline"
                        >
                          {catalog.sourceUsers?.[card.first_discovered_by] ?? "Player"}
                        </button>
                      ) : (
                        <span className="font-black text-amber-300">Player</span>
                      )}
                      <span className="text-fuchsia-200/75">
                        ·{" "}
                        {new Date(card.first_discovered_at).toLocaleDateString(
                          language === "de" ? "de-DE" : "en-US",
                        )}
                      </span>
                    </>
                  ) : (
                    <span>
                      🔒{" "}
                      {language === "de"
                        ? "Unentdeckte Geheimkarte (nur für Admins sichtbar)"
                        : "Undiscovered Secret Card (Admin-only preview)"}
                    </span>
                  )}
                </div>
              )}
              {card.description && card.description.trim().length > 0 && (
                <p className="mt-2.5 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3 py-2 text-xs italic text-slate-300">
                  {card.description}
                </p>
              )}
            </div>

            <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[175px_1fr] sm:gap-y-2.5">
              {rarity.is_secret && (
                <>
                  <dt className="text-slate-400">
                    {language === "de" ? "Erstentdeckung" : "First Discovered"}
                  </dt>
                  <dd className="font-semibold text-fuchsia-200">
                    {card.first_discovered_at ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {card.first_discovered_by ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              openProfile(card.first_discovered_by!);
                            }}
                            className="font-black text-amber-300 underline-offset-2 hover:underline"
                          >
                            {catalog.sourceUsers?.[card.first_discovered_by] ?? "Player"}
                          </button>
                        ) : (
                          <span className="font-black text-amber-300">Player</span>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {new Date(card.first_discovered_at).toLocaleString(
                            language === "de" ? "de-DE" : "en-US",
                            { dateStyle: "medium", timeStyle: "short" },
                          )}
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {language === "de" ? "Noch unentdeckt" : "Undiscovered"}
                      </span>
                    )}
                  </dd>
                </>
              )}

              <dt className="text-slate-400">{t("collection.scoreValue")}</dt>
              <dd className="font-mono font-bold">
                {sortedFinishes.map((f, idx) => (
                  <span key={f.id}>
                    {idx > 0 && <span className="mx-1 text-slate-600">/</span>}
                    <span className={finishColorClass(f)} title={language === "de" ? f.name_de : f.name_en}>
                      {Math.round(basePts * f.point_multiplier).toLocaleString()}
                    </span>
                  </span>
                ))}
              </dd>

              <dt className="text-slate-400">{t("collection.yourCardScore")}</dt>
              <dd className="font-semibold text-white">
                <span className="font-mono">{Math.round(diminishingTotal).toLocaleString()} pts</span>{" "}
                <span className="text-slate-400">
                  {t("collection.allCopiesCount", { count: sortedCopies.length })}
                </span>
              </dd>

              <dt className="text-slate-400">
                {language === "de" ? "Seltenheits-Chance" : "Rarity Tier Rate"}
              </dt>
              <dd className="font-mono text-slate-200">
                {dropBreakdown.isFixedOverride ? (
                  <span className="text-amber-300">
                    {language === "de" ? "Eigene Fix-Rate" : "Custom fixed rate"}
                  </span>
                ) : (
                  <>
                    {tierChance.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: tierChance.oneIn })})
                  </>
                )}
              </dd>

              <dt className="text-slate-400">
                {language === "de" ? "Diese Karte" : "This Card"}
              </dt>
              <dd className="font-mono text-slate-200">
                {cardChance.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: cardChance.oneIn })}) ·{" "}
                {packChance.pct} {t("collection.perPack")}
                {!dropBreakdown.isFixedOverride && dropBreakdown.poolSize > 0 && (
                  <span className="text-slate-400">
                    {" "}
                    · {(dropBreakdown.withinRarityProb * 100).toFixed(1)}%{" "}
                    {language === "de"
                      ? `im Pool (${dropBreakdown.poolSize} Karten)`
                      : `in tier (${dropBreakdown.poolSize} cards)`}
                  </span>
                )}
              </dd>

              {sortedFinishes
                .filter((f) => f.tier_order >= 1)
                .map((f) => {
                  const combined = formatChance(cardProb * (finishProbs.get(f.id) ?? 0));
                  const label = language === "de" ? f.name_de : f.name_en;
                  return (
                    <div key={f.id} className="contents">
                      <dt className="text-slate-400">{t("collection.finishChance", { finish: label })}</dt>
                      <dd className={`font-mono ${finishColorClass(f)}`}>
                        {combined.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: combined.oneIn })})
                      </dd>
                    </div>
                  );
                })}

              <dt className="text-slate-400">{t("collection.youOwn")}</dt>
              <dd className="flex flex-wrap items-center gap-1.5 text-slate-200">
                {sortedFinishes.map((f) => {
                  const matchingCopies = sortedCopies.filter((c) => c.finish_id === f.id);
                  const cnt = matchingCopies.length;
                  const rawLabel = language === "de" ? f.name_de : f.name_en;
                  const label = f.tier_order >= 1 ? rawLabel.toUpperCase() : rawLabel.toLowerCase();
                  const isPreviewing = previewFinish?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={cnt === 0}
                      onClick={() => {
                        if (matchingCopies.length > 0) {
                          setSelectedHistoryCopyId(matchingCopies[0].id);
                          setSelectedPreviewFinishId(f.id);
                        }
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition disabled:cursor-default disabled:border-transparent disabled:bg-transparent disabled:px-0.5 ${
                        cnt > 0
                          ? isPreviewing
                            ? "border-amber-400/65 bg-amber-500/15 ring-1 ring-amber-400/30"
                            : "border-white/10 bg-surface-900 hover:border-white/25"
                          : "text-slate-500"
                      }`}
                    >
                      <span className={cnt > 0 ? finishColorClass(f) : "text-slate-500"}>
                        {cnt} {label}
                      </span>
                    </button>
                  );
                })}
              </dd>

              <dt className="text-slate-400">{t("collection.rankWhenObtained")}</dt>
              <dd className="font-mono font-bold text-slate-200">
                {earliestObtainedRank ? `#${earliestObtainedRank}` : "—"}
              </dd>

              <dt className="text-slate-400">{language === "de" ? "Quelle" : "Source"}</dt>
              <dd className="font-semibold text-white">
                {(() => {
                  const publisherName = card.source_user_id
                    ? catalog.sourceUsers?.[card.source_user_id] ?? null
                    : null;
                  const customSource = card.source_label?.trim() || null;
                  const sourceMatchesAccount =
                    Boolean(card.source_user_id) &&
                    (!customSource ||
                      (publisherName !== null && customSource.toLowerCase() === publisherName.toLowerCase()));
                  if (sourceMatchesAccount && card.source_user_id) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          openProfile(card.source_user_id!);
                        }}
                        className="text-amber-300 hover:underline"
                      >
                        {publisherName ?? customSource ?? "Profile"}
                      </button>
                    );
                  }
                  const matchedAccountEntry = customSource
                    ? Object.entries(catalog.sourceUsers ?? {}).find(
                        ([, uname]) => uname.toLowerCase() === customSource.toLowerCase(),
                      )
                    : undefined;
                  if (matchedAccountEntry) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          openProfile(matchedAccountEntry[0]);
                        }}
                        className="text-amber-300 hover:underline"
                      >
                        {matchedAccountEntry[1]}
                      </button>
                    );
                  }
                  return <span>{customSource ?? publisherName ?? "—"}</span>;
                })()}
              </dd>

              {card.source_user_id && (
                <>
                  <dt className="text-slate-400">
                    {language === "de" ? "Veröffentlicht von" : "Published by"}
                  </dt>
                  <dd className="font-semibold text-white">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        openProfile(card.source_user_id!);
                      }}
                      className="text-amber-300 hover:underline"
                    >
                      {catalog.sourceUsers?.[card.source_user_id] ?? card.source_label ?? "Profile"}
                    </button>
                  </dd>
                </>
              )}
            </dl>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isOwnCollection && primaryCopy && (
                <>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => onToggleFavorite(primaryCopy)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                      isPinned
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-surface-800 text-slate-200 hover:bg-surface-700"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${isPinned ? "fill-amber-400 text-amber-400" : ""}`} />
                    {isPinned ? t("collection.unpinFavorite") : t("collection.pinFavorite")}
                  </button>

                  {(() => {
                    const lockTarget = activeHistoryCopy ?? primaryCopy;
                    const locked = Boolean(lockTarget.is_locked);
                    return (
                      <button
                        type="button"
                        disabled={isMutating || lockMutation.isPending}
                        onClick={() =>
                          lockMutation.mutate({ userCardId: lockTarget.id, nextValue: !locked })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                          locked
                            ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                            : "border-white/10 bg-surface-800 text-slate-200 hover:bg-surface-700"
                        }`}
                      >
                        {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        {locked
                          ? language === "de"
                            ? "Entsperren"
                            : "Unlock"
                          : language === "de"
                            ? "Sperren"
                            : "Lock"}
                        {sortedCopies.length > 1 && (
                          <span className="font-mono text-[10px] opacity-80">#{lockTarget.mint_number}</span>
                        )}
                      </button>
                    );
                  })()}
                </>
              )}

              <button
                type="button"
                onClick={() => onOpenOwners(card)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-bold text-slate-100 hover:bg-surface-700"
              >
                <Users className="h-3.5 w-3.5" />
                {t("collection.viewOwners")}
              </button>

              {isOwnCollection && sortedCopies.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowManageCopies((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-surface-700"
                >
                  {showManageCopies ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  {t("collection.manageCopies", { count: sortedCopies.length })}
                </button>
              )}
            </div>

            {currentUserId && (() => {
              const myWishlist = wishlistQuery.data ?? [];
              const myOwnedCopies = isOwnCollection
                ? sortedCopies
                : (ownCardsForWishlistQuery.data ?? []).filter((uc) => uc.card_id === card.id);
              const isWishlisted = (fid: string) =>
                myWishlist.some((w) => w.card_id === card.id && w.finish_id === fid);

              return (
                <div className="space-y-2 rounded-xl border border-white/[0.06] bg-surface-950/60 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                      <Heart className="h-3.5 w-3.5 text-rose-400" />
                      {t("wishlist.toggleHeading")}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{myWishlist.length} / 20</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sortedFinishes.map((f) => {
                      const ownsFinish = myOwnedCopies.some((c) => c.finish_id === f.id);
                      const active = isWishlisted(f.id);
                      const label = language === "de" ? f.name_de : f.name_en;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          disabled={wishlistMutation.isPending || (ownsFinish && !active)}
                          onClick={() => wishlistMutation.mutate(f.id)}
                          title={ownsFinish ? t("wishlist.alreadyOwned") : undefined}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            active
                              ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                              : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                          }`}
                        >
                          <Heart className={`h-3 w-3 ${active ? "fill-rose-400 text-rose-400" : ""}`} />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {isOwnCollection && showManageCopies && sortedCopies.length > 0 && (() => {
              const ownedFinishIds = new Set(sortedCopies.map((c) => c.finish_id));
              const filteredCopies =
                manageFinishFilter === "all"
                  ? sortedCopies
                  : sortedCopies.filter((c) => c.finish_id === manageFinishFilter);
              const dismantlableCopies = filteredCopies.filter((c) => !c.is_traded);
              const totalDismantleValue = dismantlableCopies.reduce((sum, copy) => {
                const fin = finishMap.get(copy.finish_id);
                return sum + (fin ? computeDismantleCoins(card, rarity, fin) : 0);
              }, 0);

              return (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-surface-950/80 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setManageFinishFilter("all");
                          if (highestFinishCopy) {
                            setSelectedHistoryCopyId(highestFinishCopy.id);
                            setSelectedPreviewFinishId(highestFinishCopy.finish_id);
                          }
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          manageFinishFilter === "all"
                            ? "bg-amber-500 text-surface-950"
                            : "bg-surface-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {language === "de" ? "Alle" : "All"} ({sortedCopies.length})
                      </button>
                      {ownedFinishIds.size > 1 &&
                        sortedFinishes
                          .filter((f) => ownedFinishIds.has(f.id))
                          .map((f) => {
                            const matching = sortedCopies.filter((c) => c.finish_id === f.id);
                            const cnt = matching.length;
                            const active = manageFinishFilter === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setManageFinishFilter(f.id);
                                  setSelectedPreviewFinishId(f.id);
                                  if (matching.length > 0 && activeHistoryCopy?.finish_id !== f.id) {
                                    setSelectedHistoryCopyId(matching[0].id);
                                  }
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  active
                                    ? "bg-amber-500 text-surface-950"
                                    : "bg-surface-900 text-slate-300 hover:bg-surface-800"
                                }`}
                              >
                                {language === "de" ? f.name_de : f.name_en} ({cnt})
                              </button>
                            );
                          })}
                    </div>
                    <span className="font-mono text-[11px] text-amber-300">
                      {dismantlableCopies.length}/{filteredCopies.length}{" "}
                      {language === "de" ? "zerlegbar" : "dismantlable"} · +{totalDismantleValue.toLocaleString()}{" "}
                      {language === "de" ? "Coins" : "coins"}
                    </span>
                  </div>

                  <div className="bommel-scroll max-h-60 space-y-1.5 overflow-y-auto pr-1">
                    {filteredCopies.map((copy) => {
                      const finish = finishMap.get(copy.finish_id);
                      if (!finish) return null;
                      const coins = computeDismantleCoins(card, rarity, finish);
                      const inTrade = pendingTradeSet.has(copy.id);
                      const isSelected = activeHistoryCopy?.id === copy.id;
                      return (
                        <div
                          key={copy.id}
                          onClick={() => {
                            setSelectedHistoryCopyId(copy.id);
                            setSelectedPreviewFinishId(copy.finish_id);
                          }}
                          className={`cursor-pointer rounded-xl border px-3 py-2 transition ${
                            isSelected
                              ? "border-amber-400/45 bg-amber-500/[0.08]"
                              : "border-white/[0.05] bg-surface-900/90 hover:border-white/15"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black leading-none ${getMintBadgeClass(copy.mint_number)}`}
                              >
                                #{copy.mint_number}
                              </span>
                              <span className={`font-bold ${finishColorClass(finish)}`}>
                                {language === "de" ? finish.name_de : finish.name_en}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500">
                                {new Date(copy.obtained_at).toLocaleDateString()}
                              </span>
                              {copy.is_locked && (
                                <span className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                  <Lock className="h-2.5 w-2.5" />
                                  {language === "de" ? "Gesperrt" : "Locked"}
                                </span>
                              )}
                              {copy.is_traded && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  <ArrowLeftRight className="h-3 w-3" /> {t("collection.tradedLocked")}
                                </span>
                              )}
                              {inTrade && (
                                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                  {t("card.inPendingTrade")}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={isMutating || lockMutation.isPending}
                                onClick={() =>
                                  lockMutation.mutate({
                                    userCardId: copy.id,
                                    nextValue: !copy.is_locked,
                                  })
                                }
                                title={
                                  copy.is_locked
                                    ? language === "de"
                                      ? "Entsperren"
                                      : "Unlock copy"
                                    : language === "de"
                                      ? "Sperren (Schutz vor Tausch/Zerlegen/Fusion)"
                                      : "Lock copy (requires confirm to trade/dismantle/fuse)"
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                  copy.is_locked
                                    ? "border-sky-400/60 bg-sky-500/15 text-sky-300"
                                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-sky-200"
                                }`}
                              >
                                {copy.is_locked ? (
                                  <Lock className="h-3.5 w-3.5" />
                                ) : (
                                  <Unlock className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => onToggleFavorite(copy)}
                                title={copy.is_favorite ? t("collection.unpinFavorite") : t("collection.pinFavorite")}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                  copy.is_favorite
                                    ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-amber-200"
                                }`}
                              >
                                <Star className={`h-3.5 w-3.5 ${copy.is_favorite ? "fill-amber-400" : ""}`} />
                              </button>
                              {!copy.is_traded ? (
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => {
                                    const setsAtRisk =
                                      isOwnCollection && isCardInAnySet && copies.length <= 1
                                        ? getBrokenSetsIfRemoved(
                                            [copy.id],
                                            cachedOwnCardsQuery.data ?? copies,
                                            activeSets,
                                          )
                                        : [];
                                    if (copy.is_locked || setsAtRisk.length > 0) {
                                      setConfirmDismantleCopy(copy);
                                    } else {
                                      onDismantle(copy);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                                >
                                  <Coins className="h-3 w-3" />
                                  +{coins.toLocaleString()}
                                </button>
                              ) : (
                                <span className="rounded-lg border border-white/[0.06] bg-surface-950 px-2 py-1 text-[10px] font-semibold text-slate-500">
                                  {language === "de" ? "Getauscht" : "Traded"}
                                </span>
                              )}
                            </div>
                          </div>
                          {inTrade && !copy.is_traded && (
                            <p className="mt-1.5 flex items-center gap-1 text-[10px] text-amber-300">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {t("collection.pendingTradeWarn")}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-3 border-t border-white/[0.07] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Hash className="h-3.5 w-3.5 text-amber-400" />
                  {language === "de" ? "Mint & Handelsverlauf" : "Mint & Trade History"}
                </h3>
                <span className="font-mono text-[11px] text-slate-400">
                  {language === "de"
                    ? `Insgesamt gemintet: ${card.mint_counter.toLocaleString()}`
                    : `Total minted: ${card.mint_counter.toLocaleString()}`}
                </span>
              </div>

              {!activeHistoryCopy ? (
                <p className="text-xs text-slate-500">
                  {language === "de"
                    ? "Keine Kopie dieser Karte im Besitz."
                    : "No copy of this card owned."}
                </p>
              ) : (
                <div className="space-y-3">
                  {sortedCopies.length > 1 && (
                    <div className="bommel-scroll flex flex-wrap gap-1.5">
                      {sortedCopies.map((copy) => {
                        const fin = finishMap.get(copy.finish_id);
                        const active = copy.id === activeHistoryCopy.id;
                        const finLabel = fin ? (language === "de" ? fin.name_de : fin.name_en) : "";
                        return (
                          <button
                            key={copy.id}
                            type="button"
                            onClick={() => {
                              setSelectedHistoryCopyId(copy.id);
                              setSelectedPreviewFinishId(copy.finish_id);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                              active
                                ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                                : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                            }`}
                          >
                            <span>#{copy.mint_number}</span>
                            {fin && <span className={finishColorClass(fin)}>{finLabel}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-surface-950/70 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-xs font-black ${getMintBadgeClass(activeHistoryCopy.mint_number)}`}
                        >
                          Mint #{activeHistoryCopy.mint_number.toLocaleString()}
                        </span>
                        {(() => {
                          const fin = finishMap.get(activeHistoryCopy.finish_id);
                          if (!fin) return null;
                          return (
                            <span className={`font-mono text-[11px] font-bold uppercase ${finishColorClass(fin)}`}>
                              {language === "de" ? fin.name_de : fin.name_en}
                            </span>
                          );
                        })()}
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">
                        {new Date(activeHistoryCopy.obtained_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                      <Package className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="text-slate-400">
                        {activeHistoryCopy.origin === "admin"
                          ? language === "de"
                            ? "Vergeben an:"
                            : "Granted to:"
                          : activeHistoryCopy.origin === "fusion"
                            ? language === "de"
                              ? "Fusioniert von:"
                              : "Fused by:"
                            : language === "de"
                              ? "Gezogen von:"
                              : "Opened by:"}
                      </span>
                      {activeCopyHistory?.originalOwnerId ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            openProfile(activeCopyHistory.originalOwnerId!);
                          }}
                          className="font-bold text-amber-300 hover:underline"
                        >
                          {activeCopyHistory.originalOwnerUsername ?? "Unknown"}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-200">
                          {copiesHistoryQuery.isLoading ? "..." : "—"}
                        </span>
                      )}
                    </div>

                    <div className="border-t border-white/[0.06] pt-2.5">
                      {copiesHistoryQuery.isLoading ? (
                        <p className="text-[11px] text-slate-500">
                          {language === "de" ? "Lade Handelsverlauf..." : "Loading trade history..."}
                        </p>
                      ) : (activeCopyHistory?.trades.length ?? 0) === 0 ? (
                        <p className="text-[11px] text-slate-500">
                          {language === "de"
                            ? "Nie getauscht — noch beim Erstbesitzer."
                            : "Never traded — still with the original opener."}
                        </p>
                      ) : (
                        <ul className="bommel-scroll max-h-36 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                          {(activeCopyHistory?.trades ?? []).map((ev) => (
                            <li
                              key={`${ev.tradeId}-${ev.tradedAt}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-surface-900/75 px-2.5 py-1.5"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <ArrowLeftRight className="h-3 w-3 shrink-0 text-sky-400" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    openProfile(ev.fromUserId);
                                  }}
                                  className="font-bold text-slate-200 hover:text-amber-300 hover:underline"
                                >
                                  {ev.fromUsername}
                                </button>
                                <span className="text-slate-500">→</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    openProfile(ev.toUserId);
                                  }}
                                  className="font-bold text-amber-300 hover:underline"
                                >
                                  {ev.toUsername}
                                </button>
                              </div>
                              <span className="font-mono text-[10px] text-slate-400">
                                {new Date(ev.tradedAt).toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {confirmDismantleCopy && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setConfirmDismantleCopy(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-amber-400/35 bg-[#15161d] p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                <Lock className="h-4 w-4" />
              </span>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-white">
                  {confirmDismantleCopy.is_locked
                    ? language === "de"
                      ? "Gesperrte Karte zerlegen?"
                      : "Dismantle locked card?"
                    : language === "de"
                      ? "Karte zerlegen?"
                      : "Dismantle card?"}
                </h3>
                {confirmDismantleCopy.is_locked && (
                  <p className="text-xs text-slate-400">
                    {language === "de"
                      ? `#${card.rank} ${card.name} (Mint #${confirmDismantleCopy.mint_number}) ist gesperrt. Bist du sicher, dass du diese Kopie dauerhaft zerlegen möchtest?`
                      : `#${card.rank} ${card.name} (Mint #${confirmDismantleCopy.mint_number}) is locked. Are you sure you want to permanently dismantle this copy?`}
                  </p>
                )}
              </div>
            </div>

            <SetLossWarningBox brokenSets={brokenSetsForConfirm} language={language} />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDismantleCopy(null)}
                className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
              >
                {language === "de" ? "Abbrechen" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  const target = confirmDismantleCopy;
                  setConfirmDismantleCopy(null);
                  onDismantle(target);
                }}
                className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-45"
              >
                {language === "de" ? "Trotzdem zerlegen" : "Dismantle anyway"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}