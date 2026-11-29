import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronRight, Coins, Heart, Star, Users, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import { collectionService } from "@/services/collectionService";
import { wishlistService } from "@/services/wishlistService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, FinishVariantRecord, UserCardRecord } from "@/types/domain";
import {
  computeCardDropProbability,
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
  const [showManageCopies, setShowManageCopies] = useState(false);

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

  const rankHistoryQuery = useQuery({
    queryKey: ["card-rank-history", card.id],
    queryFn: () => collectionService.fetchCardRankHistory(card.id),
  });

  const rarity = catalog.rarities.find((r) => r.id === card.rarity_id)!;
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const sortedFinishes = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );
  const sortedCopies = useMemo(
    () =>
      [...copies].sort(
        (a, b) => (finishMap.get(b.finish_id)?.tier_order ?? 0) - (finishMap.get(a.finish_id)?.tier_order ?? 0),
      ),
    [copies, finishMap],
  );

  const previewFinish = finishMap.get(sortedCopies[0]?.finish_id ?? "") ?? sortedFinishes[0];
  const primaryCopy = sortedCopies.find((c) => c.is_favorite) ?? sortedCopies[0] ?? null;
  const isPinned = sortedCopies.some((c) => c.is_favorite);

  const basePts = card.custom_point_value ?? rarity.base_point_value;
  const diminishingTotal = computeDiminishingPoints(card, rarity, sortedCopies, finishMap);
  const cardProb = computeCardDropProbability(card, catalog);
  const cardsPerPack = catalog.packTypes.find((p) => p.slug === "classic")?.cards_per_pack ?? 3;
  const packProb = 1 - Math.pow(1 - cardProb, cardsPerPack);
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
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/10 bg-[#14151b] p-6 shadow-2xl"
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
                copyCount={sortedCopies.length}
                isFavorite={isPinned}
                inPendingTrade={sortedCopies.some((c) => pendingTradeSet.has(c.id))}
              />
            )}
          </div>

          <div className="space-y-5 pr-4">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-white">
                #{card.rank} {card.name}
              </h2>
              <p className="mt-1 font-mono text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {language === "de" ? rarity.name_de : rarity.name_en}
              </p>
              {card.description && card.description.trim().length > 0 && (
                <p className="mt-2.5 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3 py-2 text-xs italic text-slate-300">
                  {card.description}
                </p>
              )}
            </div>

            <dl className="grid grid-cols-[175px_1fr] gap-x-4 gap-y-2.5 text-xs">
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

              <dt className="text-slate-400">{t("collection.dropChance")}</dt>
              <dd className="font-mono text-slate-200">
                {cardChance.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: cardChance.oneIn })}) ·{" "}
                {packChance.pct} {t("collection.perPack")}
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
              <dd className="text-slate-200">
                {sortedFinishes.map((f, idx) => {
                  const cnt = sortedCopies.filter((c) => c.finish_id === f.id).length;
                  const rawLabel = language === "de" ? f.name_de : f.name_en;
                  const label = f.tier_order >= 1 ? rawLabel.toUpperCase() : rawLabel.toLowerCase();
                  return (
                    <span key={f.id}>
                      {idx > 0 && <span className="mx-1.5 text-slate-600">·</span>}
                      <span className={cnt > 0 ? finishColorClass(f) : "text-slate-400"}>
                        {cnt} {label}
                      </span>
                    </span>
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

            {isOwnCollection && showManageCopies && sortedCopies.length > 0 && (
              <div className="bommel-scroll max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-white/[0.06] bg-surface-950/70 p-2.5 text-xs">
                {sortedCopies.map((copy) => {
                  const finish = finishMap.get(copy.finish_id);
                  if (!finish) return null;
                  const coins = computeDismantleCoins(card, rarity, finish);
                  const inTrade = pendingTradeSet.has(copy.id);
                  return (
                    <div key={copy.id} className="rounded-lg bg-surface-900 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${finishColorClass(finish)}`}>
                            {language === "de" ? finish.name_de : finish.name_en}
                          </span>
                          {copy.is_traded && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                              <ArrowLeftRight className="h-3 w-3" /> {t("collection.tradedLocked")}
                            </span>
                          )}
                          {inTrade && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              {t("card.inPendingTrade")}
                            </span>
                          )}
                        </div>
                        {!copy.is_traded && (
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => onDismantle(copy)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <Coins className="h-3 w-3" />
                            {t("collection.dismantle", { coins })}
                          </button>
                        )}
                      </div>
                      {inTrade && !copy.is_traded && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-300">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          {t("collection.pendingTradeWarn")}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="mb-2 text-xs font-bold text-white">{t("collection.rankHistory")}</h3>
              {(rankHistoryQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">{t("collection.noRankHistory")}</p>
              ) : (
                <ul className="bommel-scroll max-h-40 list-disc space-y-1 overflow-y-auto pl-5 font-mono text-[11px] text-slate-400">
                  {(rankHistoryQuery.data ?? []).map((entry) => (
                    <li key={entry.id}>
                      {new Date(entry.changed_at).toLocaleString()}:{" "}
                      <span className="text-slate-200">
                        #{entry.old_rank} → #{entry.new_rank}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}