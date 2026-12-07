import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import { CardFace } from "@/components/card/CardFace";
import { PageLoadState } from "@/components/common/PageLoadState";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { SetLossWarningBox, getBrokenSetsIfRemoved, useActiveCardSets } from "@/features/sets/cardSetLossUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { useCatalog } from "@/hooks/useCatalog";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { collectionService } from "@/services/collectionService";
import { fusionService } from "@/services/fusionService";
import { soundService } from "@/services/soundService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type {
  CardRecord,
  FinishVariantRecord,
  FuseCardsResult,
  ProfileRecord,
  RarityRecord,
  UserCardRecord,
} from "@/types/domain";

const MIN_CARDS = 5;
const MAX_CARDS = 9;
const MAX_CHANCE_PCT = 90;
const FUSION_PAGE_SIZE = 50;

interface FusionRecipe {
  sourceRarity: RarityRecord;
  targetRarity: RarityRecord;
}

interface GroupedCardEntry {
  card: CardRecord;
  copies: UserCardRecord[];
  totalOwnedOfCard: number;
}

function finishAccentClass(finish: FinishVariantRecord): string {
  if (finish.tier_order >= 2) return "border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-200";
  if (finish.tier_order === 1) return "border-cyan-400/45 bg-cyan-500/15 text-cyan-200";
  return "border-white/15 bg-white/[0.06] text-slate-200";
}

function rarityAccentColor(rarity: RarityRecord): string {
  const cfg = rarity.style_config as Record<string, unknown> | null;
  if (cfg && typeof cfg.color === "string" && cfg.color.trim()) return cfg.color;
  if (rarity.slug === "legendary") return "#f59e0b";
  if (rarity.slug === "thumbnails") return "#ec4899";
  if (rarity.slug === "epic") return "#a855f7";
  if (rarity.slug === "rare") return "#3b82f6";
  if (rarity.slug === "uncommon") return "#22c55e";
  return "#94a3b8";
}

function FusionSlotTile({
  card,
  copy,
  isDe,
  onRemove,
}: {
  card: CardRecord;
  copy: UserCardRecord;
  isDe: boolean;
  onRemove: () => void;
}) {
  const { src } = useCardImage(card, "thumb");
  return (
    <div className="group relative flex h-24 flex-col justify-between overflow-hidden rounded-xl border border-amber-400/45 bg-surface-950 p-2">
      <button
        type="button"
        onClick={onRemove}
        title={isDe ? "Entfernen" : "Remove"}
        className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-slate-300 transition hover:bg-rose-500 hover:text-white"
      >
        <X className="h-3 w-3" />
      </button>
      <div className="flex items-center gap-1.5 pr-4">
        {src ? (
          <img
            src={src}
            alt={card.name}
            className="h-10 w-8 shrink-0 rounded object-cover ring-1 ring-white/15"
          />
        ) : (
          <div className="h-10 w-8 shrink-0 rounded bg-surface-800 ring-1 ring-white/10" />
        )}
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold text-white">{card.name}</p>
          <p className="font-mono text-[10px] text-slate-400">#{card.rank}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-1">
        <span
          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-black ${getMintBadgeClass(copy.mint_number)}`}
        >
          #{copy.mint_number}
        </span>
        <div className="flex items-center gap-1">
          {copy.is_locked && (
            <span
              title={isDe ? "Gesperrt" : "Locked"}
              className="flex h-4 w-4 items-center justify-center rounded bg-sky-500/20 text-sky-300"
            >
              <Lock className="h-2.5 w-2.5" />
            </span>
          )}
          {copy.is_traded && (
            <span className="rounded bg-sky-500/20 px-1 py-0.5 text-[9px] font-bold text-sky-300">
              T
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function FusionPage({ profile }: { profile: ProfileRecord }) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const confirmTop3MintFusion = useUiStore((s) => s.confirmTop3MintFusion);
  const isDe = language === "de";

  const catalogQuery = useCatalog();
  const { equipped } = useEquippedCosmetics(profile.id);
  const userCardsQuery = useQuery({
    queryKey: ["user-cards", profile.id],
    queryFn: () => collectionService.fetchUserCards(profile.id),
  });
  const pendingTradeIdsQuery = useQuery({
    queryKey: ["pending-trade-card-ids", profile.id],
    queryFn: () => collectionService.fetchPendingTradeCardIds(profile.id),
  });

  const [selectedSourceRarityId, setSelectedSourceRarityId] = useState<string>("");
  const [selectedFinishId, setSelectedFinishId] = useState<string>("");
  const [selectedCopyIds, setSelectedCopyIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [confirmFuseOpen, setConfirmFuseOpen] = useState(false);

  useEffect(() => {
    setPage(0);
  }, [selectedSourceRarityId, selectedFinishId, search, duplicatesOnly]);
  const [resultModal, setResultModal] = useState<{
    result: FuseCardsResult;
    wasNewCard: boolean;
  } | null>(null);
  const resultBackdropDownRef = useRef(false);

  const catalog = catalogQuery.data;
  const userCards = userCardsQuery.data ?? [];
  const pendingTradeSet = useMemo(
    () => new Set(pendingTradeIdsQuery.data ?? []),
    [pendingTradeIdsQuery.data],
  );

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

  const activeFinishes = useMemo(
    () => [...(catalog?.finishes ?? [])].filter((f) => f.is_active).sort((a, b) => a.tier_order - b.tier_order),
    [catalog?.finishes],
  );

  const recipes = useMemo<FusionRecipe[]>(() => {
    if (!catalog) return [];
    const activeRarities = catalog.rarities.filter((r) => r.is_active);
    const legendary = activeRarities.find((r) => r.slug === "legendary");
    const maxTargetSort = legendary ? legendary.sort_order : 4;

    const rarityHasTargetCard = new Set<string>();
    for (const c of catalog.cards) {
      if (c.status !== "active" || c.is_hidden) continue;
      const hasRate = c.custom_drop_rate !== null && c.custom_drop_rate > 0;
      const hasWeight = (c.custom_drop_weight ?? 1) > 0;
      if (hasRate || hasWeight) rarityHasTargetCard.add(c.rarity_id);
    }

    const sortedLowestFirst = [...activeRarities].sort((a, b) => b.sort_order - a.sort_order);
    const list: FusionRecipe[] = [];

    for (const src of sortedLowestFirst) {
      if (src.sort_order <= maxTargetSort) continue;
      const candidates = activeRarities
        .filter(
          (r) =>
            r.sort_order < src.sort_order &&
            r.sort_order >= maxTargetSort &&
            rarityHasTargetCard.has(r.id),
        )
        .sort((a, b) => b.sort_order - a.sort_order);
      if (candidates.length > 0) {
        list.push({ sourceRarity: src, targetRarity: candidates[0] });
      }
    }
    return list;
  }, [catalog]);

  useEffect(() => {
    if (!selectedSourceRarityId && recipes.length > 0) {
      setSelectedSourceRarityId(recipes[0].sourceRarity.id);
    }
  }, [recipes, selectedSourceRarityId]);

  useEffect(() => {
    if (!selectedFinishId && activeFinishes.length > 0) {
      setSelectedFinishId(activeFinishes[0].id);
    }
  }, [activeFinishes, selectedFinishId]);

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.sourceRarity.id === selectedSourceRarityId) ?? recipes[0] ?? null,
    [recipes, selectedSourceRarityId],
  );

  const activeFinish = useMemo(
    () => activeFinishes.find((f) => f.id === selectedFinishId) ?? activeFinishes[0] ?? null,
    [activeFinishes, selectedFinishId],
  );

  const ownedCardIdsBeforeFusion = useMemo(
    () => new Set(userCards.map((uc) => uc.card_id)),
    [userCards],
  );

  const totalOwnedByCardId = useMemo(() => {
    const map = new Map<string, number>();
    for (const uc of userCards) {
      map.set(uc.card_id, (map.get(uc.card_id) ?? 0) + 1);
    }
    return map;
  }, [userCards]);

  const eligibleAllCopies = useMemo(() => {
    return userCards.filter((uc) => {
      if (uc.is_favorite) return false;
      if (pendingTradeSet.has(uc.id)) return false;
      const card = cardMap.get(uc.card_id);
      if (!card || card.status !== "active") return false;
      return true;
    });
  }, [userCards, pendingTradeSet, cardMap]);

  const countByRarityAndFinish = useMemo(() => {
    const map = new Map<string, number>();
    for (const uc of eligibleAllCopies) {
      const card = cardMap.get(uc.card_id);
      if (!card) continue;
      const key = `${card.rarity_id}:${uc.finish_id}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [eligibleAllCopies, cardMap]);

  const matchingCopies = useMemo(() => {
    if (!activeRecipe || !activeFinish) return [];
    return eligibleAllCopies
      .filter((uc) => {
        const card = cardMap.get(uc.card_id);
        return card?.rarity_id === activeRecipe.sourceRarity.id && uc.finish_id === activeFinish.id;
      })
      .sort((a, b) => {
        const lockDiff = Number(Boolean(a.is_locked)) - Number(Boolean(b.is_locked));
        if (lockDiff !== 0) return lockDiff;
        return b.mint_number - a.mint_number;
      });
  }, [eligibleAllCopies, activeRecipe, activeFinish, cardMap]);

  const matchingCopyMap = useMemo(
    () => new Map(matchingCopies.map((uc) => [uc.id, uc])),
    [matchingCopies],
  );

  const hiddenStatsForSelection = useMemo(() => {
    if (!activeRecipe || !activeFinish) return { favoritedCount: 0, inTradeCount: 0 };
    let favoritedCount = 0;
    let inTradeCount = 0;
    for (const uc of userCards) {
      const card = cardMap.get(uc.card_id);
      if (!card || card.status !== "active") continue;
      if (card.rarity_id !== activeRecipe.sourceRarity.id || uc.finish_id !== activeFinish.id) continue;
      if (uc.is_favorite) favoritedCount += 1;
      else if (pendingTradeSet.has(uc.id)) inTradeCount += 1;
    }
    return { favoritedCount, inTradeCount };
  }, [userCards, cardMap, activeRecipe, activeFinish, pendingTradeSet]);

  useEffect(() => {
    setSelectedCopyIds((prev) => {
      const filtered = prev.filter((id) => matchingCopyMap.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [matchingCopyMap]);

  const selectedSet = useMemo(() => new Set(selectedCopyIds), [selectedCopyIds]);

  const groupedEntries = useMemo<GroupedCardEntry[]>(() => {
    const byCard = new Map<string, UserCardRecord[]>();
    for (const uc of matchingCopies) {
      const list = byCard.get(uc.card_id) ?? [];
      list.push(uc);
      byCard.set(uc.card_id, list);
    }

    const q = search.trim().toLowerCase();
    const entries: GroupedCardEntry[] = [];
    for (const [cardId, copies] of byCard.entries()) {
      const card = cardMap.get(cardId);
      if (!card) continue;
      const totalOwned = totalOwnedByCardId.get(cardId) ?? copies.length;
      if (duplicatesOnly && totalOwned < 2) continue;
      if (q) {
        const matchesName = card.name.toLowerCase().includes(q);
        const matchesRank = String(card.rank).includes(q) || `#${card.rank}`.includes(q);
        if (!matchesName && !matchesRank) continue;
      }
      entries.push({
        card,
        copies,
        totalOwnedOfCard: totalOwned,
      });
    }

    entries.sort((a, b) => {
      if (b.copies.length !== a.copies.length) return b.copies.length - a.copies.length;
      return a.card.rank - b.card.rank;
    });
    return entries;
  }, [matchingCopies, cardMap, totalOwnedByCardId, duplicatesOnly, search]);

  const totalPages = Math.max(1, Math.ceil(groupedEntries.length / FUSION_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedEntries = groupedEntries.slice(
    safePage * FUSION_PAGE_SIZE,
    (safePage + 1) * FUSION_PAGE_SIZE,
  );

  const selectedCopies = useMemo(
    () =>
      selectedCopyIds
        .map((id) => matchingCopyMap.get(id))
        .filter((uc): uc is UserCardRecord => Boolean(uc)),
    [selectedCopyIds, matchingCopyMap],
  );

  const selectedCount = selectedCopies.length;
  const successChancePct = selectedCount >= MIN_CARDS ? Math.min(MAX_CHANCE_PCT, selectedCount * 10) : 0;

  const finishOddsSummary = useMemo(() => {
    if (!activeFinish) return [];
    const labelOf = (f: FinishVariantRecord) => (isDe ? f.name_de : f.name_en);
    return [{ finish: activeFinish, label: labelOf(activeFinish), pct: "100%" }];
  }, [activeFinish, isDe]);

  const handleSelectRecipe = (rarityId: string) => {
    if (rarityId === selectedSourceRarityId) return;
    setSelectedSourceRarityId(rarityId);
    setSelectedCopyIds([]);
  };

  const handleSelectFinish = (finishId: string) => {
    if (finishId === selectedFinishId) return;
    setSelectedFinishId(finishId);
    setSelectedCopyIds([]);
  };

  const addOneCopyOfCard = (entry: GroupedCardEntry) => {
    if (selectedCopyIds.length >= MAX_CARDS) return;
    const nextCopy = entry.copies.find((c) => !selectedSet.has(c.id));
    if (!nextCopy) return;
    setSelectedCopyIds((prev) => [...prev, nextCopy.id]);
  };

  const removeOneCopyOfCard = (entry: GroupedCardEntry) => {
    const selectedFromCard = [...entry.copies].reverse().find((c) => selectedSet.has(c.id));
    if (!selectedFromCard) return;
    setSelectedCopyIds((prev) => prev.filter((id) => id !== selectedFromCard.id));
  };

  const removeSpecificCopy = (copyId: string) => {
    setSelectedCopyIds((prev) => prev.filter((id) => id !== copyId));
  };

  const handleAutoFillDuplicates = () => {
    if (matchingCopies.length === 0) return;

    const byCard = new Map<string, UserCardRecord[]>();
    for (const uc of matchingCopies) {
      const list = byCard.get(uc.card_id) ?? [];
      list.push(uc);
      byCard.set(uc.card_id, list);
    }

    const safeQueues: UserCardRecord[][] = [];
    const top3Queues: UserCardRecord[][] = [];

    const sortedGroups = Array.from(byCard.entries()).sort((a, b) => b[1].length - a[1].length);

    for (const [cardId, copies] of sortedGroups) {
      const unlockedCopies = copies.filter((c) => !c.is_locked).sort((a, b) => b.mint_number - a.mint_number);
      const totalOwned = totalOwnedByCardId.get(cardId) ?? copies.length;
      const spareCount = Math.min(unlockedCopies.length, Math.max(0, totalOwned - 1));
      if (spareCount <= 0) continue;

      const spares = unlockedCopies.slice(0, spareCount);
      const safe = spares.filter((c) => c.mint_number > 3);
      const top3 = spares.filter((c) => c.mint_number <= 3);
      if (safe.length > 0) safeQueues.push(safe);
      if (top3.length > 0) top3Queues.push(top3);
    }

    const picked: UserCardRecord[] = [];

    const drainRoundRobin = (queues: UserCardRecord[][]) => {
      let progress = true;
      while (picked.length < MAX_CARDS && progress) {
        progress = false;
        for (const q of queues) {
          if (picked.length >= MAX_CARDS) break;
          const next = q.shift();
          if (next) {
            picked.push(next);
            progress = true;
          }
        }
      }
    };

    drainRoundRobin(safeQueues);
    if (picked.length < MAX_CARDS) {
      drainRoundRobin(top3Queues);
    }

    if (picked.length === 0) {
      pushToast(
        isDe
          ? "Keine überschüssigen Duplikate für diese Auswahl vorhanden."
          : "No spare duplicates available for this rarity & finish.",
        "error",
      );
      return;
    }

    setSelectedCopyIds(picked.map((c) => c.id));
  };

  const fuseMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const key = crypto.randomUUID();
      return fusionService.fuseCards(ids, key);
    },
    onSuccess: (res) => {
      const wasNew = Boolean(res.result_card && !ownedCardIdsBeforeFusion.has(res.result_card.card_id));
      setSelectedCopyIds([]);
      setResultModal({ result: res, wasNewCard: wasNew });

      if (res.success && res.result_card) {
        const targetRar = rarityMap.get(res.result_card.rarity_id);
        if (targetRar && targetRar.sort_order <= 4) {
          soundService.playMythicalReveal();
        } else {
          soundService.playRareReveal();
        }
      } else {
        soundService.playCardFlip();
      }

      void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-badges", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["user-badge-progress", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["my-quests", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["completed-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["card-set-achievers"] });
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : isDe ? "Fusion fehlgeschlagen" : "Fusion failed", "error");
    },
  });

  const activeSetsQuery = useActiveCardSets();
  const brokenSets = useMemo(
    () => getBrokenSetsIfRemoved(selectedCopyIds, userCards, activeSetsQuery.data ?? []),
    [selectedCopyIds, userCards, activeSetsQuery.data],
  );

  const flaggedCopiesForConfirm = useMemo(() => {
    return selectedCopies.filter((c) => {
      if (c.is_locked) return true;
      if (confirmTop3MintFusion && c.mint_number <= 3) return true;
      return false;
    });
  }, [selectedCopies, confirmTop3MintFusion]);

  const handleRequestFuse = () => {
    if (selectedCount < MIN_CARDS || fuseMutation.isPending) return;
    if (flaggedCopiesForConfirm.length > 0 || brokenSets.length > 0) {
      setConfirmFuseOpen(true);
      return;
    }
    fuseMutation.mutate(selectedCopyIds);
  };

  if (catalogQuery.error || userCardsQuery.error || catalogQuery.isLoading || userCardsQuery.isLoading) {
    return (
      <PageLoadState
        context="FUSION_LOAD"
        label={isDe ? "Lade Fusions-Labor..." : "Loading Fusion Lab..."}
        error={catalogQuery.error ?? userCardsQuery.error}
        onRetry={() => {
          void catalogQuery.refetch();
          void userCardsQuery.refetch();
        }}
      />
    );
  }

  if (!catalog || !activeRecipe || !activeFinish) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-10 text-center text-sm text-slate-400">
        {isDe ? "Keine Fusions-Rezepte verfügbar." : "No fusion recipes available."}
      </div>
    );
  }

  const srcRarityLabel = isDe ? activeRecipe.sourceRarity.name_de : activeRecipe.sourceRarity.name_en;
  const tgtRarityLabel = isDe ? activeRecipe.targetRarity.name_de : activeRecipe.targetRarity.name_en;
  const activeFinishLabel = isDe ? activeFinish.name_de : activeFinish.name_en;

  const resultCardObj = resultModal?.result.result_card
    ? cardMap.get(resultModal.result.result_card.card_id)
    : undefined;
  const resultRarityObj = resultModal?.result.result_card
    ? rarityMap.get(resultModal.result.result_card.rarity_id)
    : undefined;
  const resultFinishObj = resultModal?.result.result_card
    ? finishMap.get(resultModal.result.result_card.finish_id)
    : undefined;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-3 py-4 sm:px-6 sm:py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-black tracking-tight text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/35">
              <Flame className="h-5 w-5" />
            </span>
            <span>{isDe ? "Karten-Fusion" : "Card Fusion"}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {isDe
              ? "Opfere 5–9 Karten derselben Seltenheit & desselben Finishes für bis zu 90 % Chance auf eine höhere Seltenheit (max. Legendär)."
              : "Sacrifice 5–9 cards of the exact same rarity & finish for up to a 90% chance to forge the next rarity tier (up to Legendary)."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
          <span className="rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5">
            {isDe ? "5 Karten = 50 % · 9 Karten = 90 % Max" : "5 cards = 50% · 9 cards = 90% Max"}
          </span>
          <span className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-amber-200">
            {isDe ? "Kein Mischen von Finishes" : "Same finish only (no mixing)"}
          </span>
        </div>
      </div>

      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-surface-900/90 p-5">
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            {isDe ? "1. Seltenheits-Upgrade wählen (bis Legendär)" : "1. Choose rarity trade-up (up to Legendary)"}
          </p>
          <div className="flex flex-wrap gap-2">
            {recipes.map((r) => {
              const active = r.sourceRarity.id === activeRecipe.sourceRarity.id;
              const srcName = isDe ? r.sourceRarity.name_de : r.sourceRarity.name_en;
              const tgtName = isDe ? r.targetRarity.name_de : r.targetRarity.name_en;
              const owned = countByRarityAndFinish.get(`${r.sourceRarity.id}:${activeFinish.id}`) ?? 0;
              return (
                <button
                  key={r.sourceRarity.id}
                  type="button"
                  onClick={() => handleSelectRecipe(r.sourceRarity.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "border-amber-400/70 bg-amber-500/15 text-white shadow-lg shadow-amber-500/10"
                      : "border-white/10 bg-surface-950/70 text-slate-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  <span style={{ color: rarityAccentColor(r.sourceRarity) }}>{srcName}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  <span style={{ color: rarityAccentColor(r.targetRarity) }}>{tgtName}</span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {owned}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            {isDe ? "2. Finish wählen (alle Karten müssen übereinstimmen)" : "2. Choose finish (all cards must match)"}
          </p>
          <div className="flex flex-wrap gap-2">
            {activeFinishes.map((f) => {
              const active = f.id === activeFinish.id;
              const label = isDe ? f.name_de : f.name_en;
              const owned = countByRarityAndFinish.get(`${activeRecipe.sourceRarity.id}:${f.id}`) ?? 0;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleSelectFinish(f.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? `${finishAccentClass(f)} ring-1 ring-white/25`
                      : "border-white/10 bg-surface-950/70 text-slate-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <span>{label}</span>
                  <span className="rounded-md bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                    {owned}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-amber-400/20 bg-gradient-to-br from-surface-900 via-surface-900 to-amber-950/20 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-black text-white">
              <span className="font-mono text-amber-300">
                {selectedCount} / {MAX_CARDS}
              </span>
              <span style={{ color: rarityAccentColor(activeRecipe.sourceRarity) }}>{srcRarityLabel}</span>
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${finishAccentClass(activeFinish)}`}>
                {activeFinishLabel}
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <span className="text-slate-300">1×</span>
              <span style={{ color: rarityAccentColor(activeRecipe.targetRarity) }}>{tgtRarityLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">
                {isDe ? "Finish-Chancen bei Erfolg:" : "Output finish odds:"}
              </span>
              {finishOddsSummary.map((o) => (
                <span
                  key={o.finish.id}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${finishAccentClass(o.finish)}`}
                >
                  {o.pct} {o.label}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFillDuplicates}
              disabled={matchingCopies.length === 0 || fuseMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>{isDe ? "Duplikate füllen" : "Auto-Fill Duplicates"}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCopyIds([])}
              disabled={selectedCount === 0 || fuseMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-surface-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isDe ? "Leeren" : "Clear"}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300">
              {isDe ? "Erfolgschance" : "Success Chance"}{" "}
              <span className="font-normal text-slate-500">
                ({isDe ? "Max. 90 %" : "Max 90%"})
              </span>
            </span>
            <span
              className={`font-mono text-sm font-black ${
                successChancePct >= 80
                  ? "text-emerald-300"
                  : successChancePct >= 50
                    ? "text-amber-300"
                    : "text-slate-500"
              }`}
            >
              {selectedCount < MIN_CARDS
                ? isDe
                  ? `Noch ${MIN_CARDS - selectedCount} Karte(n) nötig`
                  : `Need ${MIN_CARDS - selectedCount} more card(s)`
                : `${successChancePct}%`}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-950 ring-1 ring-white/10">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                successChancePct >= 80
                  ? "bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-300"
                  : successChancePct >= 50
                    ? "bg-gradient-to-r from-orange-500 to-amber-400"
                    : "bg-slate-600/60"
              }`}
              style={{ width: `${(Math.min(MAX_CARDS, selectedCount) / MAX_CARDS) * 100}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {Array.from({ length: MAX_CARDS }).map((_, idx) => {
            const copy = selectedCopies[idx];
            const card = copy ? cardMap.get(copy.card_id) : undefined;
            const isRequiredSlot = idx < MIN_CARDS;
            if (!copy || !card) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={`flex h-24 flex-col items-center justify-center rounded-xl border border-dashed text-center ${
                    isRequiredSlot
                      ? "border-amber-400/30 bg-surface-950/65 text-slate-400"
                      : "border-white/10 bg-surface-950/35 text-slate-500"
                  }`}
                >
                  <span className="font-mono text-[10px] font-bold">
                    {isRequiredSlot ? `#${idx + 1}` : `+10%`}
                  </span>
                  <span className="mt-0.5 text-[10px]">
                    {isRequiredSlot ? (isDe ? "Pflicht" : "Required") : (isDe ? "Bonus" : "Bonus")}
                  </span>
                </div>
              );
            }
            return (
              <FusionSlotTile
                key={copy.id}
                card={card}
                copy={copy}
                isDe={isDe}
                onRemove={() => removeSpecificCopy(copy.id)}
              />
            );
          })}
        </div>

        {brokenSets.length > 0 && <SetLossWarningBox brokenSets={brokenSets} language={language} />}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <span>
              {selectedCount > 0
                ? isDe
                  ? "Bei Fehlschlag werden alle ausgewählten Karten verbraucht (keine Rückerstattung)."
                  : "On failure, all selected cards are consumed with no refund."
                : isDe
                  ? "Wähle mindestens 5 Karten aus deiner Sammlung unten."
                  : "Pick at least 5 eligible cards from your collection below."}
            </span>
          </div>

          <button
            type="button"
            disabled={selectedCount < MIN_CARDS || fuseMutation.isPending}
            onClick={handleRequestFuse}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-6 py-2.5 text-sm font-black text-surface-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Flame className="h-4 w-4" />
            <span>
              {fuseMutation.isPending
                ? isDe
                  ? "Fusioniere..."
                  : "Fusing..."
                : isDe
                  ? `Karten fusionieren (${successChancePct}%)`
                  : `Fuse Cards (${successChancePct}%)`}
            </span>
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              {isDe ? "Verfügbare Karten" : "Eligible Cards"}{" "}
              <span className="font-mono text-xs font-normal text-slate-400">
                ({matchingCopies.length} {isDe ? "Kopien" : "copies"})
              </span>
            </h2>
            <p className="text-[11px] text-slate-500">
              {isDe
                ? "Favoriten & laufende Trades sind geschützt. Höchste Mint-Nummern werden zuerst ausgewählt."
                : "Favorites & cards in pending trades are protected. Highest mint numbers are picked first."}
            </p>
            {(hiddenStatsForSelection.favoritedCount > 0 || hiddenStatsForSelection.inTradeCount > 0) && (
              <p className="mt-1 inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                {hiddenStatsForSelection.favoritedCount > 0 && (
                  <span>
                    {isDe
                      ? `${hiddenStatsForSelection.favoritedCount} als Favorit markiert (ausgeblendet)`
                      : `${hiddenStatsForSelection.favoritedCount} favorited (hidden)`}
                  </span>
                )}
                {hiddenStatsForSelection.inTradeCount > 0 && (
                  <span>
                    {isDe
                      ? `${hiddenStatsForSelection.inTradeCount} in laufendem Tausch (ausgeblendet)`
                      : `${hiddenStatsForSelection.inTradeCount} in pending trade (hidden)`}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isDe ? "Name oder #Rang suchen..." : "Search name or #rank..."}
                className="w-full rounded-xl border border-white/10 bg-surface-900 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none sm:w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => setDuplicatesOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                duplicatesOnly
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
              }`}
            >
              {isDe ? "Nur Duplikate" : "Duplicates only"}
            </button>
          </div>
        </div>

        {groupedEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-10 text-center text-xs text-slate-400">
            <p>
              {isDe
                ? `Keine verfügbaren ${srcRarityLabel} (${activeFinishLabel}) Karten gefunden.`
                : `No eligible ${srcRarityLabel} (${activeFinishLabel}) cards found.`}
            </p>
            {(hiddenStatsForSelection.favoritedCount > 0 || hiddenStatsForSelection.inTradeCount > 0) && (
              <p className="mt-2 text-[11px] text-amber-300">
                {isDe
                  ? "Hinweis: Favoriten und Karten in laufenden Tauschen werden hier ausgeblendet."
                  : "Note: Favorited cards and copies in pending trades are hidden from fusion."}
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {pagedEntries.map((entry) => {
              const selectedOfCard = entry.copies.filter((c) => selectedSet.has(c.id)).length;
              const remaining = entry.copies.length - selectedOfCard;
              const canAdd = remaining > 0 && selectedCount < MAX_CARDS;
              const nextAvailableCopy = entry.copies.find((c) => !selectedSet.has(c.id));
              const lowestMint = entry.copies.reduce(
                (min, c) => (c.mint_number < min ? c.mint_number : min),
                entry.copies[0]?.mint_number ?? 1,
              );
              const displayMint = nextAvailableCopy?.mint_number ?? lowestMint;
              const usingLastCopy = entry.totalOwnedOfCard - selectedOfCard <= 1;

              return (
                <div
                  key={entry.card.id}
                  className={`flex flex-col rounded-2xl border p-2.5 transition ${
                    selectedOfCard > 0
                      ? "border-amber-400/65 bg-amber-500/[0.08] shadow-lg shadow-amber-500/10"
                      : "border-white/[0.07] bg-surface-900/75 hover:border-white/20"
                  }`}
                >
                  <div
                    onClick={() => {
                      if (canAdd) addOneCopyOfCard(entry);
                      else if (selectedOfCard > 0) removeOneCopyOfCard(entry);
                    }}
                    className="cursor-pointer"
                  >
                    <CardFace
                      card={entry.card}
                      rarity={activeRecipe.sourceRarity}
                      finish={activeFinish}
                      mintNumber={displayMint}
                      copyCount={entry.copies.length}
                      isTraded={entry.copies.some((c) => c.is_traded)}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[10px] font-bold ${
                        usingLastCopy && selectedOfCard > 0 ? "text-amber-300" : "text-slate-400"
                      }`}
                    >
                      {selectedOfCard > 0
                        ? `${selectedOfCard} / ${entry.copies.length}`
                        : entry.totalOwnedOfCard === 1
                          ? isDe
                            ? "Letzte Kopie"
                            : "Last copy"
                          : `${entry.copies.length}×`}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={selectedOfCard === 0}
                        onClick={() => removeOneCopyOfCard(entry)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-200 transition hover:bg-surface-700 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => addOneCopyOfCard(entry)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/20 text-amber-200 transition hover:bg-amber-500/35 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-900/75 px-3.5 py-2.5 text-xs">
            <span className="text-slate-400">
              {isDe
                ? `Zeige ${safePage * FUSION_PAGE_SIZE + 1}–${Math.min(groupedEntries.length, (safePage + 1) * FUSION_PAGE_SIZE)} von ${groupedEntries.length}`
                : `Showing ${safePage * FUSION_PAGE_SIZE + 1}–${Math.min(groupedEntries.length, (safePage + 1) * FUSION_PAGE_SIZE)} of ${groupedEntries.length}`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {isDe ? "Zurück" : "Prev"}
              </button>
              <span className="px-2 font-mono font-bold text-slate-300">
                {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={safePage >= totalPages - 1}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                {isDe ? "Weiter" : "Next"}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {confirmFuseOpen &&
        createPortal(
          <div
            onClick={() => setConfirmFuseOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-amber-400/40 bg-[#15161d] p-5 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-white">
                    {flaggedCopiesForConfirm.length > 0
                      ? isDe
                        ? "Geschützte / Top-3-Mint-Karten fusionieren?"
                        : "Fuse protected / Top 3 mint cards?"
                      : isDe
                        ? "Karten-Set-Warnung bestätigen?"
                        : "Confirm Card Set Risk?"}
                  </h3>
                  {flaggedCopiesForConfirm.length > 0 && (
                    <p className="text-xs text-slate-400">
                      {isDe
                        ? "Folgende ausgewählte Karten sind gesperrt oder gehören zu den Top 3 Mints (#1–#3) und werden dauerhaft verbraucht:"
                        : "The following selected cards are locked or Top 3 mints (#1–#3) and will be permanently consumed:"}
                    </p>
                  )}
                </div>
              </div>

              <SetLossWarningBox brokenSets={brokenSets} language={language} />

              {flaggedCopiesForConfirm.length > 0 && (
                <ul className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-white/[0.06] bg-surface-950/75 p-2.5 text-xs">
                  {flaggedCopiesForConfirm.map((uc) => {
                    const card = cardMap.get(uc.card_id);
                    return (
                      <li key={uc.id} className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold text-white">
                          #{card?.rank ?? "?"} {card?.name ?? uc.card_id}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {uc.is_locked && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                              <Lock className="h-2.5 w-2.5" />
                              {isDe ? "Gesperrt" : "Locked"}
                            </span>
                          )}
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(uc.mint_number)}`}
                          >
                            Mint #{uc.mint_number}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {confirmTop3MintFusion && flaggedCopiesForConfirm.some((c) => c.mint_number <= 3) && (
                <p className="text-[11px] text-slate-500">
                  {isDe
                    ? "Du kannst die Top-3-Mint-Warnung in den Einstellungen deaktivieren."
                    : "You can disable the Top 3 mint warning in Profile Settings."}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmFuseOpen(false)}
                  className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
                >
                  {isDe ? "Abbrechen" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={fuseMutation.isPending}
                  onClick={() => {
                    setConfirmFuseOpen(false);
                    fuseMutation.mutate(selectedCopyIds);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-4 py-2 text-xs font-black text-surface-950 hover:brightness-110 disabled:opacity-45"
                >
                  <Flame className="h-3.5 w-3.5" />
                  {isDe ? "Trotzdem fusionieren" : "Fuse anyway"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {resultModal &&
        createPortal(
          <div
            onPointerDown={(e) => {
              resultBackdropDownRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (resultBackdropDownRef.current && e.target === e.currentTarget) {
                setResultModal(null);
              }
              resultBackdropDownRef.current = false;
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#14151c] p-6 text-center shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {resultModal.result.success && resultCardObj && resultRarityObj && resultFinishObj ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      {isDe ? "Fusion erfolgreich!" : "Fusion Succeeded!"}
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      {resultModal.wasNewCard && (
                        <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-surface-950">
                          {isDe ? "NEUE KARTE!" : "NEW CARD!"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mx-auto max-w-[260px]">
                    <Card3DViewer
                      card={resultCardObj}
                      rarity={resultRarityObj}
                      finish={resultFinishObj}
                      mintNumber={resultModal.result.result_card?.mint_number}
                      cardBackSkin={equipped.cardBack}
                    />
                  </div>

                  <div className="space-y-1">
                    <p className="text-base font-black text-white">
                      #{resultCardObj.rank} {resultCardObj.name}
                    </p>
                    <p className="flex items-center justify-center gap-2 text-xs text-slate-300">
                      <span style={{ color: rarityAccentColor(resultRarityObj) }} className="font-bold">
                        {isDe ? resultRarityObj.name_de : resultRarityObj.name_en}
                      </span>
                      <span>·</span>
                      <span className="font-bold">
                        {isDe ? resultFinishObj.name_de : resultFinishObj.name_en}
                      </span>
                      {resultModal.result.result_card?.mint_number && (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(resultModal.result.result_card.mint_number)}`}
                        >
                          Mint #{resultModal.result.result_card.mint_number}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setResultModal(null)}
                    className="w-full rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] py-2.5 text-sm font-black text-surface-950 hover:brightness-110"
                  >
                    {isDe ? "Weiter" : "Continue"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4 py-2">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
                    <XCircle className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xl font-black text-white">
                      {isDe ? "Fusion fehlgeschlagen" : "Fusion Failed"}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {isDe
                        ? `Bei ${resultModal.result.chance_pct} % Chance hat die Fusion leider nicht geklappt. Alle ${resultModal.result.consumed_count} Karten wurden verbraucht.`
                        : `Your ${resultModal.result.chance_pct}% fusion roll missed. All ${resultModal.result.consumed_count} cards were consumed.`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setResultModal(null)}
                    className="w-full rounded-xl border border-white/15 bg-surface-800 py-2.5 text-sm font-bold text-white hover:bg-surface-700"
                  >
                    {isDe ? "Schließen" : "Close"}
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
