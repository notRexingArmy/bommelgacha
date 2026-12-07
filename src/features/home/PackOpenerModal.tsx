import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, FastForward, Scissors, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { extractCardCustomStyle } from "@/config/effectRegistries";
import { getPackAnimationCssVars, PACK_ANIMATION_CONFIG, scaledPackMs } from "@/config/packAnimationConfig";
import { formatCopyBadge } from "@/features/collection/copyBadgeUtils";
import { CsgoCaseOpener } from "@/features/home/CsgoCaseOpener";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { gachaService } from "@/services/gachaService";
import { soundService } from "@/services/soundService";
import { usePackSessionStore } from "@/stores/packSessionStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import { isMobilePlatform } from "@/utils/platform";
import type {
  CardRecord,
  CatalogSnapshot,
  FinishVariantRecord,
  PendingPackChoice,
  PulledCardResult,
  RarityRecord,
  UserCardRecord,
  UserStatsRecord,
} from "@/types/domain";
import "./packReveal.css";

function resolveNewBadgeText(
  cardId: string,
  finish: FinishVariantRecord,
  newCardIdSet: Set<string>,
  newVariantKeySet: Set<string>,
  t: (key: string) => string,
): string | null {
  const isNewCard = newCardIdSet.has(cardId);
  const isNewVariant = newVariantKeySet.has(`${cardId}:${finish.id}`);
  if (finish.slug === "bommel" && (isNewCard || isNewVariant)) {
    return t("packReveal.newBommel");
  }
  if (finish.slug === "holo" && (isNewCard || isNewVariant)) {
    return t("packReveal.newHolo");
  }
  if (isNewCard) {
    return t("packReveal.newCard");
  }
  return null;
}

function rarityAccentColor(rarity: RarityRecord, card?: CardRecord): string {
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  if (rarity.allow_per_card_border_color) {
    const custom = extractCardCustomStyle(card);
    if (custom?.primaryColor) return custom.primaryColor;
    if (card?.custom_border_color) return card.custom_border_color;
  }
  if (rarity.border_effect_type === "rainbow_animated") return "#f472b6";
  if (rarity.border_effect_type === "lightning") return String(cfg.defaultColor ?? "#38bdf8");
  if (rarity.border_effect_type === "gradient_vertical") return "#fb923c";
  if (rarity.border_effect_type === "metallic_shine") return "#facc15";
  return String(cfg.badgeText ?? cfg.color ?? "#cbd5e1");
}

export function PackOpenerModal({
  catalog,
  userCards = [],
  userId,
  packsRemaining = 0,
  isOpeningNext = false,
  onOpenNextPack,
  onOpenAllRemaining,
  onToggleFavorite,
}: {
  catalog: CatalogSnapshot;
  userCards?: UserCardRecord[];
  userId?: string;
  packsRemaining?: number;
  isOpeningNext?: boolean;
  onOpenNextPack?: () => void;
  onOpenAllRemaining?: () => void;
  onToggleFavorite?: (userCardId: string, nextValue: boolean) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { equipped } = useEquippedCosmetics(userId);
  const packSkin = equipped.packWrapper;
  const cardBackSkin = equipped.cardBack;
  const {
    sessionId,
    isOpen,
    mode,
    packCount,
    pulls,
    newCardIds,
    newVariantKeys,
    pendingAnnouncementId,
    pendingChoices,
    resolveChoiceInSession,
    closeSession,
  } = usePackSessionStore();
  const newCardIdSet = useMemo(() => new Set(newCardIds), [newCardIds]);
  const newVariantKeySet = useMemo(() => new Set(newVariantKeys), [newVariantKeys]);
  const language = useUiStore((s) => s.language);
  const reducedMotion = useUiStore((s) => s.reducedMotion);
  const csgoPackAnimation = useUiStore((s) => s.csgoPackAnimation);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  const [phase, setPhase] = useState<
    "sealed" | "slicing" | "flying" | "csgo" | "spotlight" | "revealing" | "choosing" | "done"
  >("sealed");
  const [cutProgress, setCutProgress] = useState(0);
  const [cutDirection, setCutDirection] = useState<1 | -1>(1);
  const [isDraggingCut, setIsDraggingCut] = useState(false);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [specialBanner, setSpecialBanner] = useState(false);
  const [localFavMap, setLocalFavMap] = useState<Record<string, boolean>>({});
  const [secretStages, setSecretStages] = useState<Record<number, "disguised" | "cracking" | "revealed">>({});
  const [spotlightFakeoutStage, setSpotlightFakeoutStage] = useState<"idle" | "disguised" | "cracking" | "revealed">("idle");
  const [screenShaking, setScreenShaking] = useState(false);
  const [chosenCardId, setChosenCardId] = useState<string | null>(null);
  const [isResolvingChoice, setIsResolvingChoice] = useState(false);
  const [choiceInitialTotal, setChoiceInitialTotal] = useState(0);
  const [choiceIntroStage, setChoiceIntroStage] = useState<"idle" | "suspense" | "charging" | "exploding">("idle");

  const sliceDragRef = useRef<{ active: boolean; lastX: number; width: number; progress: number; tickBucket: number }>({
    active: false,
    lastX: 0,
    width: 220,
    progress: 0,
    tickBucket: 0,
  });

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const userCardById = useMemo(() => new Map(userCards.map((uc) => [uc.id, uc])), [userCards]);

  const isCopyFavorited = (userCardId: string): boolean => {
    if (userCardId in localFavMap) return localFavMap[userCardId];
    return userCardById.get(userCardId)?.is_favorite ?? false;
  };

  const handleToggleFavorite = (userCardId: string) => {
    if (!onToggleFavorite) return;
    const prev = isCopyFavorited(userCardId);
    const next = !prev;
    setLocalFavMap((m) => ({ ...m, [userCardId]: next }));
    void Promise.resolve(onToggleFavorite(userCardId, next)).catch((err: unknown) => {
      setLocalFavMap((m) => ({ ...m, [userCardId]: prev }));
      pushToast(err instanceof Error ? err.message : "Failed to update favorite", "error");
    });
  };

  const combinedCopiesByCardId = useMemo(() => {
    const byId = new Map<string, Pick<UserCardRecord, "id" | "card_id" | "finish_id">>();
    for (const uc of userCards) {
      byId.set(uc.id, { id: uc.id, card_id: uc.card_id, finish_id: uc.finish_id });
    }
    for (const p of pulls) {
      if (p.auto_dismantled) continue;
      byId.set(p.user_card_id, { id: p.user_card_id, card_id: p.card_id, finish_id: p.finish_id });
    }
    const grouped = new Map<string, Pick<UserCardRecord, "finish_id">[]>();
    for (const copy of byId.values()) {
      const list = grouped.get(copy.card_id) ?? [];
      list.push(copy);
      grouped.set(copy.card_id, list);
    }
    return grouped;
  }, [userCards, pulls]);

  const disguiseRarity = useMemo(() => {
    const nonSecrets = catalog.rarities.filter((r) => !r.is_secret);
    return (
      nonSecrets.find((r) => r.slug === "common") ??
      nonSecrets.find((r) => r.slug === "uncommon") ??
      [...nonSecrets].sort((a, b) => b.sort_order - a.sort_order)[0] ??
      catalog.rarities[0]
    );
  }, [catalog.rarities]);

  const sortedByBest = useMemo(() => {
    return [...pulls].sort((a, b) => {
      const ra = rarityMap.get(a.rarity_id)?.sort_order ?? 99;
      const rb = rarityMap.get(b.rarity_id)?.sort_order ?? 99;
      if (ra !== rb) return ra - rb;
      const fa = finishMap.get(a.finish_id)?.tier_order ?? 0;
      const fb = finishMap.get(b.finish_id)?.tier_order ?? 0;
      if (fa !== fb) return fb - fa;
      const ca = cardMap.get(a.card_id)?.rank ?? 9999;
      const cb = cardMap.get(b.card_id)?.rank ?? 9999;
      return ca - cb;
    });
  }, [pulls, rarityMap, finishMap, cardMap]);

  const mythicalSpotlights = useMemo(
    () =>
      sortedByBest.filter((p) => {
        const r = rarityMap.get(p.rarity_id);
        return Boolean(r && (r.is_secret || r.triggers_custom_reveal || r.sort_order <= 3));
      }),
    [sortedByBest, rarityMap],
  );

  const orderedPulls = mode === "all" ? sortedByBest : pulls;

  const raritySummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of pulls) counts.set(p.rarity_id, (counts.get(p.rarity_id) ?? 0) + 1);
    return [...catalog.rarities]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({ rarity: r, count: counts.get(r.id) ?? 0 }))
      .filter((x) => x.count > 0);
  }, [pulls, catalog.rarities]);

  const totalAutoDismantled = useMemo(
    () =>
      pulls.reduce(
        (acc, p) => {
          if (p.auto_dismantled) {
            acc.count += 1;
            acc.coins += p.auto_dismantle_coins ?? 0;
          }
          return acc;
        },
        { count: 0, coins: 0 },
      ),
    [pulls],
  );

  const bestPull = sortedByBest[0] ?? null;
  const bestCard = bestPull ? cardMap.get(bestPull.card_id) : undefined;
  const bestRarity = bestPull ? rarityMap.get(bestPull.rarity_id) : undefined;

  const useCsgoForSingle = Boolean(
    mode === "single" &&
      csgoPackAnimation &&
      !reducedMotion &&
      !isMobilePlatform() &&
      (typeof window === "undefined" || window.innerWidth >= 768),
  );

  const sessionSnapshotRef = useRef({
    mode,
    reducedMotion,
    useCsgoForSingle,
    pullCount: orderedPulls.length,
    spotlightCount: mythicalSpotlights.length,
    pendingChoiceCount: pendingChoices.length,
    firstSpotlightIsSecret: Boolean(
      mythicalSpotlights[0] && rarityMap.get(mythicalSpotlights[0].rarity_id)?.is_secret,
    ),
  });
  sessionSnapshotRef.current = {
    mode,
    reducedMotion,
    useCsgoForSingle,
    pullCount: orderedPulls.length,
    spotlightCount: mythicalSpotlights.length,
    pendingChoiceCount: pendingChoices.length,
    firstSpotlightIsSecret: Boolean(
      mythicalSpotlights[0] && rarityMap.get(mythicalSpotlights[0].rarity_id)?.is_secret,
    ),
  };

  useEffect(() => {
    if (!isOpen) return;
    const snap = sessionSnapshotRef.current;
    setSpecialBanner(false);
    setSpotlightIndex(0);
    setCutProgress(0);
    setCutDirection(1);
    setIsDraggingCut(false);
    setFlippedIndices([]);
    setLocalFavMap({});
    setScreenShaking(false);
    setChosenCardId(null);
    setIsResolvingChoice(false);
    setChoiceInitialTotal(snap.pendingChoiceCount);
    setChoiceIntroStage("idle");
    setSpotlightFakeoutStage(snap.reducedMotion ? "revealed" : "idle");

    if (snap.pullCount === 0 && snap.pendingChoiceCount > 0) {
      setSecretStages({});
      setSpecialBanner(true);
      setPhase("choosing");
      soundService.playMythicalReveal();
      return;
    }

    if (snap.reducedMotion) {
      const revealedSecrets: Record<number, "disguised" | "cracking" | "revealed"> = {};
      orderedPulls.forEach((p, idx) => {
        if (rarityMap.get(p.rarity_id)?.is_secret) {
          revealedSecrets[idx] = "revealed";
        }
      });
      setSecretStages(revealedSecrets);
      setFlippedIndices(Array.from({ length: snap.pullCount }, (_, i) => i));
      if (snap.pendingChoiceCount > 0) {
        setSpecialBanner(true);
        setPhase("choosing");
      } else {
        setPhase("done");
      }
      return;
    }

    setSecretStages({});

    if (snap.mode === "all") {
      setPhase("slicing");
      soundService.playPackTear();
      const timer = window.setTimeout(() => {
        const latest = sessionSnapshotRef.current;
        if (latest.spotlightCount > 0) {
          setSpecialBanner(!latest.firstSpotlightIsSecret);
          setPhase("spotlight");
          if (latest.firstSpotlightIsSecret) {
            soundService.playCardFlip();
          } else {
            soundService.playMythicalReveal();
          }
        } else if (latest.pendingChoiceCount > 0) {
          setSpecialBanner(true);
          setFlippedIndices(Array.from({ length: latest.pullCount }, (_, i) => i));
          setPhase("choosing");
          soundService.playMythicalReveal();
        } else {
          soundService.playCardFlip();
          setFlippedIndices(Array.from({ length: latest.pullCount }, (_, i) => i));
          setPhase("done");
        }
      }, scaledPackMs(PACK_ANIMATION_CONFIG.OPEN_ALL_TEAR_MS));
      return () => window.clearTimeout(timer);
    }

    if (snap.mode === "single" && snap.useCsgoForSingle) {
      soundService.playPackTear();
      setPhase("csgo");
      return;
    }

    setPhase("sealed");
  }, [isOpen, sessionId]);

  const triggerSingleSlice = () => {
    if (phase !== "sealed") return;
    setIsDraggingCut(false);
    sliceDragRef.current.active = false;
    setCutProgress(100);
    setPhase("slicing");
    soundService.playPackTear();
  };

  useEffect(() => {
    if (!isOpen || mode !== "single" || phase !== "slicing") return;
    const t1 = window.setTimeout(() => {
      setPhase("flying");
      soundService.playCardFlip();
    }, scaledPackMs(PACK_ANIMATION_CONFIG.SINGLE_SLICE_MS));
    return () => window.clearTimeout(t1);
  }, [isOpen, mode, phase]);

  useEffect(() => {
    if (!isOpen || mode !== "single" || phase !== "flying") return;
    const t2 = window.setTimeout(() => {
      setPhase("revealing");
    }, scaledPackMs(PACK_ANIMATION_CONFIG.SINGLE_FLY_MS));
    return () => window.clearTimeout(t2);
  }, [isOpen, mode, phase]);

  const hasPendingSingleSecret = useMemo(
    () =>
      orderedPulls.some((pull, idx) => {
        const r = rarityMap.get(pull.rarity_id);
        return Boolean(r?.is_secret) && secretStages[idx] !== "revealed";
      }),
    [orderedPulls, rarityMap, secretStages],
  );

  const isAnimatingSingleSecret = useMemo(
    () => Object.values(secretStages).some((s) => s === "disguised" || s === "cracking"),
    [secretStages],
  );

  useEffect(() => {
    if (!isOpen || mode !== "single" || phase !== "revealing") return;
    if (isAnimatingSingleSecret || choiceIntroStage !== "idle") return;

    const nextIdx = orderedPulls.findIndex((_, i) => !flippedIndices.includes(i));
    if (nextIdx === -1) {
      if (hasPendingSingleSecret) return;
      if (pendingChoices.length > 0) {
        const choiceStartTimer = window.setTimeout(() => {
          setChoiceIntroStage("suspense");
        }, scaledPackMs(950));
        return () => window.clearTimeout(choiceStartTimer);
      }
      const doneTimer = window.setTimeout(() => {
        setPhase("done");
      }, scaledPackMs(PACK_ANIMATION_CONFIG.DONE_SETTLE_MS));
      return () => window.clearTimeout(doneTimer);
    }

    const nextPull = orderedPulls[nextIdx];
    const nextRarity = nextPull ? rarityMap.get(nextPull.rarity_id) : undefined;
    const isSecret = Boolean(nextRarity?.is_secret);
    const isRare = Boolean(nextRarity && (nextRarity.triggers_custom_reveal || nextRarity.sort_order <= 3));
    const delay =
      flippedIndices.length === 0
        ? scaledPackMs(PACK_ANIMATION_CONFIG.FIRST_CARD_FLIP_DELAY_MS)
        : isRare && !isSecret
          ? scaledPackMs(PACK_ANIMATION_CONFIG.RARE_CARD_FLIP_DELAY_MS)
          : scaledPackMs(PACK_ANIMATION_CONFIG.NORMAL_CARD_FLIP_DELAY_MS);

    const timer = window.setTimeout(() => {
      if (isSecret) {
        soundService.playCardFlip();
        setSecretStages((prev) => ({ ...prev, [nextIdx]: "disguised" }));
      } else if (isRare) {
        setSpecialBanner(true);
        soundService.playMythicalReveal();
      } else {
        soundService.playCardFlip();
      }
      setFlippedIndices((prev) => (prev.includes(nextIdx) ? prev : [...prev, nextIdx]));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [isOpen, mode, phase, flippedIndices, orderedPulls, rarityMap, isAnimatingSingleSecret, hasPendingSingleSecret, choiceIntroStage, pendingChoices.length]);

  useEffect(() => {
    if (!isOpen || choiceIntroStage === "idle") return;
    if (choiceIntroStage === "suspense") {
      const tSuspense = window.setTimeout(() => {
        setChoiceIntroStage("charging");
        setScreenShaking(true);
        soundService.playSecretFakeoutSting();
      }, scaledPackMs(900));
      return () => window.clearTimeout(tSuspense);
    }
    if (choiceIntroStage === "charging") {
      const tCharge = window.setTimeout(() => {
        setChoiceIntroStage("exploding");
        soundService.playMythicalReveal();
      }, scaledPackMs(1100));
      return () => window.clearTimeout(tCharge);
    }
    if (choiceIntroStage === "exploding") {
      const tExplode = window.setTimeout(() => {
        setChoiceIntroStage("idle");
        setScreenShaking(false);
        setSpecialBanner(true);
        setPhase("choosing");
      }, scaledPackMs(680));
      return () => window.clearTimeout(tExplode);
    }
  }, [isOpen, choiceIntroStage]);

  useEffect(() => {
    if (!isOpen || mode !== "single" || reducedMotion) return;
    const activeEntry = Object.entries(secretStages).find(([, stage]) => stage === "disguised" || stage === "cracking");
    if (!activeEntry) return;
    const targetIdx = Number(activeEntry[0]);
    const stage = activeEntry[1];

    if (stage === "disguised") {
      const crackTimer = window.setTimeout(() => {
        setScreenShaking(true);
        soundService.playSecretFakeoutSting();
        setSecretStages((prev) => ({ ...prev, [targetIdx]: "cracking" }));
      }, 950);
      return () => window.clearTimeout(crackTimer);
    }

    if (stage === "cracking") {
      const revealTimer = window.setTimeout(() => {
        setSpecialBanner(true);
        setScreenShaking(false);
        setSecretStages((prev) => ({ ...prev, [targetIdx]: "revealed" }));
      }, 580);
      return () => window.clearTimeout(revealTimer);
    }
  }, [isOpen, mode, reducedMotion, secretStages]);

  useEffect(() => {
    if (!isOpen || mode !== "all" || phase !== "spotlight") return;
    const spot = mythicalSpotlights[spotlightIndex];
    const spotRar = spot ? rarityMap.get(spot.rarity_id) : undefined;
    if (!spotRar?.is_secret || reducedMotion) {
      setSpotlightFakeoutStage("revealed");
      setScreenShaking(false);
      return;
    }

    setSpotlightFakeoutStage("disguised");
    setScreenShaking(false);

    const crackTimer = window.setTimeout(() => {
      setScreenShaking(true);
      soundService.playSecretFakeoutSting();
      setSpotlightFakeoutStage("cracking");
    }, 950);

    const revealTimer = window.setTimeout(() => {
      setSpecialBanner(true);
      setScreenShaking(false);
      setSpotlightFakeoutStage("revealed");
    }, 950 + 580);

    return () => {
      window.clearTimeout(crackTimer);
      window.clearTimeout(revealTimer);
    };
  }, [isOpen, mode, phase, spotlightIndex, mythicalSpotlights, rarityMap, reducedMotion]);

  if (!isOpen) return null;

  const hasAnyUnrevealedSecretInSession = orderedPulls.some((pull, idx) => {
    const r = rarityMap.get(pull.rarity_id);
    if (!r?.is_secret) return false;
    if (mode === "single") {
      return secretStages[idx] !== "revealed";
    }
    if (phase === "done") return false;
    if (phase === "spotlight") {
      const currentSpot = mythicalSpotlights[spotlightIndex];
      if (currentSpot?.user_card_id === pull.user_card_id) {
        return spotlightFakeoutStage !== "revealed";
      }
      return mythicalSpotlights.slice(spotlightIndex).some((s) => s.user_card_id === pull.user_card_id);
    }
    return true;
  });

  const isSpotlightLocked =
    phase === "spotlight" &&
    Boolean(mythicalSpotlights[spotlightIndex] && rarityMap.get(mythicalSpotlights[spotlightIndex].rarity_id)?.is_secret) &&
    spotlightFakeoutStage !== "revealed";

  const canSkip =
    !hasAnyUnrevealedSecretInSession &&
    !isAnimatingSingleSecret &&
    !isSpotlightLocked &&
    choiceIntroStage === "idle" &&
    phase !== "choosing";

  const canCloseOrFinish =
    phase === "done" &&
    pendingChoices.length === 0 &&
    !hasAnyUnrevealedSecretInSession &&
    !isAnimatingSingleSecret;

  const handleSkip = () => {
    if (!canSkip) return;
    setFlippedIndices(orderedPulls.map((_, i) => i));
    if (pendingChoices.length > 0) {
      setSpecialBanner(true);
      setPhase("choosing");
      soundService.playMythicalReveal();
    } else {
      setPhase("done");
    }
  };

  const handleCsgoComplete = () => {
    const allIndices = orderedPulls.map((_, i) => i);
    setFlippedIndices(allIndices);
    const secretIndices: Record<number, "disguised" | "cracking" | "revealed"> = {};
    orderedPulls.forEach((p, idx) => {
      if (rarityMap.get(p.rarity_id)?.is_secret) {
        secretIndices[idx] = "disguised";
      }
    });
    if (Object.keys(secretIndices).length > 0) {
      setSecretStages(secretIndices);
      setPhase("revealing");
      return;
    }
    if (pendingChoices.length > 0) {
      setSpecialBanner(true);
      soundService.playMythicalReveal();
      setPhase("choosing");
      return;
    }
    const hasSpecial = orderedPulls.some((p) => {
      const r = rarityMap.get(p.rarity_id);
      return Boolean(r && (r.triggers_custom_reveal || r.sort_order <= 3));
    });
    if (hasSpecial) setSpecialBanner(true);
    setPhase("done");
  };

  const handleNextSpotlight = () => {
    if (isSpotlightLocked) return;
    if (spotlightIndex + 1 < mythicalSpotlights.length) {
      const nextSpot = mythicalSpotlights[spotlightIndex + 1];
      const nextIsSecret = Boolean(nextSpot && rarityMap.get(nextSpot.rarity_id)?.is_secret);
      setSpotlightIndex((i) => i + 1);
      if (nextIsSecret) {
        soundService.playCardFlip();
      } else {
        soundService.playMythicalReveal();
      }
    } else if (pendingChoices.length > 0) {
      setFlippedIndices(orderedPulls.map((_, i) => i));
      setSpecialBanner(true);
      setPhase("choosing");
      soundService.playMythicalReveal();
    } else {
      setFlippedIndices(orderedPulls.map((_, i) => i));
      setPhase("done");
    }
  };

  const activeChoice: PendingPackChoice | null = phase === "choosing" ? pendingChoices[0] ?? null : null;
  const activeChoiceRarity = activeChoice ? rarityMap.get(activeChoice.rarity_id) : undefined;
  const activeChoiceFinish = activeChoice ? finishMap.get(activeChoice.finish_id) : undefined;
  const choiceAccent = activeChoiceRarity ? rarityAccentColor(activeChoiceRarity) : "#f59e0b";

  const handlePickChoiceCard = async (cardId: string) => {
    if (!activeChoice || isResolvingChoice) return;
    setIsResolvingChoice(true);
    setChosenCardId(cardId);
    soundService.playMythicalReveal();

    try {
      let resolvedPull: PulledCardResult;
      const ownedBefore = userCards.some((uc) => uc.card_id === cardId);
      const ownedVariantBefore = userCards.some(
        (uc) => uc.card_id === cardId && uc.finish_id === activeChoice.finish_id,
      );

      if (activeChoice.is_local_preview) {
        const cardObj = cardMap.get(cardId);
        resolvedPull = {
          user_card_id: `preview-chosen-${Date.now()}`,
          card_id: cardId,
          rarity_id: activeChoice.rarity_id,
          finish_id: activeChoice.finish_id,
          mint_number: 1,
          rank_when_obtained: cardObj?.rank ?? null,
          obtained_at: new Date().toISOString(),
        };
      } else {
        const res = await gachaService.resolvePackChoice(activeChoice.choice_id, cardId);
        resolvedPull = res.pull;
        if (userId) {
          if (res.stats) {
            queryClient.setQueryData<UserStatsRecord>(["user-stats", userId], res.stats);
          } else {
            void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
          }
          const newRecord: UserCardRecord = {
            id: resolvedPull.user_card_id,
            user_id: userId,
            card_id: resolvedPull.card_id,
            finish_id: resolvedPull.finish_id,
            mint_number: resolvedPull.mint_number,
            rank_when_obtained: resolvedPull.rank_when_obtained ?? null,
            original_owner_id: userId,
            origin: "pack",
            is_traded: false,
            is_favorite: false,
            is_locked: false,
            is_mint_hidden: false,
            obtained_at: resolvedPull.obtained_at,
          };
          const cachedCards = queryClient.getQueryData<UserCardRecord[]>(["user-cards", userId]);
          if (cachedCards && !cachedCards.some((c) => c.id === newRecord.id)) {
            queryClient.setQueryData<UserCardRecord[]>(["user-cards", userId], [newRecord, ...cachedCards]);
          }
          void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
          void queryClient.invalidateQueries({ queryKey: ["my-quests", userId] });
          void queryClient.invalidateQueries({ queryKey: ["user-badges", userId], refetchType: "none" });
        }
      }

      await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 120 : 620));

      const remainingAfter = pendingChoices.length - 1;
      const nextPullCount = pulls.length + 1;
      resolveChoiceInSession(activeChoice.choice_id, resolvedPull, !ownedBefore, !ownedVariantBefore);
      setChosenCardId(null);
      setIsResolvingChoice(false);

      if (remainingAfter <= 0) {
        setFlippedIndices(Array.from({ length: nextPullCount }, (_, i) => i));
        setPhase("done");
      }
    } catch (err) {
      setChosenCardId(null);
      setIsResolvingChoice(false);
      pushToast(err instanceof Error ? err.message : "Failed to claim chosen card", "error");
    }
  };

  const flushPendingAnnouncement = () => {
    const annId = pendingAnnouncementId;
    if (annId) {
      void gachaService
        .flushPackAnnouncements(annId)
        .then((count) => {
          if (count > 0) {
            void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
          }
        })
        .catch(() => {});
    }
  };

  const handleClosePack = () => {
    if (!canCloseOrFinish) return;
    flushPendingAnnouncement();
    closeSession();
  };

  const handleOpenNextPack = () => {
    if (!canCloseOrFinish || isOpeningNext || packsRemaining <= 0 || !onOpenNextPack) return;
    flushPendingAnnouncement();
    onOpenNextPack();
  };

  const handleOpenAllRemaining = () => {
    if (!canCloseOrFinish || isOpeningNext || packsRemaining <= 1 || !onOpenAllRemaining) return;
    flushPendingAnnouncement();
    onOpenAllRemaining();
  };

  const handleViewCollection = () => {
    if (!canCloseOrFinish) return;
    handleClosePack();
    setActiveTab("collection");
  };

  const handleTearPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    setIsDraggingCut(true);
    sliceDragRef.current = {
      active: true,
      lastX: e.clientX,
      width: Math.max(140, rect.width),
      progress: cutProgress,
      tickBucket: Math.floor(cutProgress / 25),
    };
  };

  const handleTearPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sliceDragRef.current.active) return;
    const rawDx = e.clientX - sliceDragRef.current.lastX;
    if (Math.abs(rawDx) < 0.5) return;
    sliceDragRef.current.lastX = e.clientX;
    if (sliceDragRef.current.progress < 12) {
      setCutDirection(rawDx >= 0 ? 1 : -1);
    }
    const deltaPct = (Math.abs(rawDx) / (sliceDragRef.current.width * 0.92)) * 100;
    const nextPct = Math.min(100, sliceDragRef.current.progress + deltaPct);
    sliceDragRef.current.progress = nextPct;
    const rounded = Math.round(nextPct);
    setCutProgress(rounded);

    const nextBucket = Math.floor(rounded / 25);
    if (nextBucket > sliceDragRef.current.tickBucket && rounded < 98) {
      sliceDragRef.current.tickBucket = nextBucket;
      soundService.playSliceTick(rounded);
    }

    if (rounded >= 98) {
      sliceDragRef.current.active = false;
      setIsDraggingCut(false);
      triggerSingleSlice();
    }
  };

  const handleTearPointerUp = () => {
    if (!sliceDragRef.current.active) return;
    sliceDragRef.current.active = false;
    setIsDraggingCut(false);
    if (sliceDragRef.current.progress >= 82) {
      triggerSingleSlice();
    }
  };

  const activeSpotlight = phase === "spotlight" ? mythicalSpotlights[spotlightIndex] : null;
  const spotCard = activeSpotlight ? cardMap.get(activeSpotlight.card_id) : undefined;
  const spotRarity = activeSpotlight ? rarityMap.get(activeSpotlight.rarity_id) : undefined;
  const spotFinish = activeSpotlight ? finishMap.get(activeSpotlight.finish_id) : undefined;
  const isSecretSpotlightActive = Boolean(spotRarity?.is_secret);
  const spotEffectiveRarity =
    spotRarity && isSecretSpotlightActive && spotlightFakeoutStage !== "revealed" && disguiseRarity
      ? disguiseRarity
      : spotRarity;
  const spotAccent = spotEffectiveRarity ? rarityAccentColor(spotEffectiveRarity, spotCard) : "#f59e0b";

  const nextUnflippedIdx = orderedPulls.findIndex((_, i) => !flippedIndices.includes(i));

  const animCssVars = getPackAnimationCssVars();
  const flipTransitionMs = scaledPackMs(PACK_ANIMATION_CONFIG.CARD_FLIP_TRANSITION_MS);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] m-0 flex flex-col items-center justify-start overflow-y-auto px-3 py-5 backdrop-blur-md sm:justify-center sm:p-6"
      style={{
        ...(animCssVars as React.CSSProperties),
        background:
          phase === "choosing"
            ? `radial-gradient(circle at 50% 45%, ${choiceAccent}3a 0%, rgba(10, 10, 14, 0.98) 68%)`
            : phase === "spotlight"
              ? `radial-gradient(circle at 50% 45%, ${spotAccent}33 0%, rgba(10, 10, 14, 0.98) 65%)`
              : "radial-gradient(circle at 50% 35%, rgba(45, 22, 20, 0.94) 0%, rgba(12, 10, 12, 0.98) 70%)",
      }}
    >
      {specialBanner && !reducedMotion && (
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-amber-500/15 via-fuchsia-500/10 to-transparent animate-rare-flash" />
      )}

      <div
        className={`relative z-10 my-auto flex w-full max-w-[1260px] flex-col items-center gap-4 sm:gap-6 ${
          screenShaking && !reducedMotion ? "animate-secret-shake" : ""
        }`}
      >
        {phase === "csgo" && (
          <CsgoCaseOpener
            catalog={catalog}
            pulls={orderedPulls}
            pendingChoices={pendingChoices}
            language={language}
            canSkip={canSkip}
            onComplete={handleCsgoComplete}
          />
        )}

        {mode === "all" && phase === "slicing" && (
          <>
            <h2 className="text-lg font-extrabold text-white">
              {t("packReveal.bursting", { count: packCount })}
            </h2>
            <div
              className="animate-pack-tear my-10 flex h-60 w-44 flex-col items-center justify-center rounded-xl border border-white/20 bg-gradient-to-b from-[#3b373b] via-[#262328] to-[#1a181c] shadow-[0_0_50px_rgba(245,158,11,0.35)]"
              style={
                packSkin
                  ? {
                      background: packSkin.gradient,
                      borderColor: packSkin.border,
                    }
                  : undefined
              }
            >
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl border p-1.5 shadow-xl"
                style={
                  packSkin
                    ? { background: `${packSkin.accent}22`, borderColor: `${packSkin.accent}88` }
                    : {
                        background: "linear-gradient(135deg, rgba(249,115,22,0.22), rgba(251,191,36,0.22))",
                        borderColor: "rgba(251,191,36,0.55)",
                      }
                }
              >
                <img
                  src="/app-icon.png"
                  alt="Bommel Gacha"
                  draggable={false}
                  className="h-full w-full rounded-xl object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]"
                />
              </div>
              <span className="mt-3 text-xs font-black uppercase tracking-[0.25em] text-white">
                {packSkin?.label ?? "BOMMEL PACK"}
              </span>
            </div>
          </>
        )}

        {mode === "single" && (phase === "sealed" || phase === "slicing") && (() => {
          const packAccent = packSkin?.accent ?? "#fbbf24";
          const packBorder = packSkin?.border ?? "rgba(255,255,255,0.18)";
          const packGradient =
            packSkin?.gradient ?? "linear-gradient(180deg, #3b373b 0%, #262328 55%, #1a181c 100%)";
          const peelLift = (cutProgress / 100) * 14;
          const peelDeg = cutDirection * (cutProgress / 100) * 11;
          const bladeLeftPct = cutDirection >= 0 ? cutProgress : 100 - cutProgress;

          return (
            <div className="flex flex-col items-center gap-5 py-6">
              <div className="text-center">
                <h2 className="text-xl font-black tracking-tight text-white">
                  {phase === "sealed"
                    ? cutProgress > 5
                      ? language === "de"
                        ? `Schneide auf... ${cutProgress}%`
                        : `Slicing open... ${cutProgress}%`
                      : language === "de"
                        ? "Langsam oben aufschneiden"
                        : "Slice the top open slowly"
                    : t("packReveal.tearing")}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {phase === "sealed"
                    ? language === "de"
                      ? "Streiche langsam über die Schnittlinie, bis das Pack aufreißt"
                      : "Drag across the dotted cut line to peel the foil flap open"
                    : "3 cards emerging..."}
                </p>
              </div>

              <div className="relative my-4 flex flex-col items-center">
                {phase === "slicing" && (
                  <div
                    className="animate-pack-burst pointer-events-none absolute -top-24 h-44 w-56 rounded-full blur-2xl"
                    style={{
                      background: `radial-gradient(circle at 50% 80%, ${packAccent}bb 0%, ${packAccent}44 45%, transparent 75%)`,
                    }}
                  />
                )}

                <div
                  className={`relative w-[228px] select-none ${phase === "slicing" ? "animate-pack-drop" : ""}`}
                  style={{ "--rip-dir": cutDirection } as React.CSSProperties}
                >
                  <div
                    onPointerDown={phase === "sealed" ? handleTearPointerDown : undefined}
                    onPointerMove={phase === "sealed" ? handleTearPointerMove : undefined}
                    onPointerUp={phase === "sealed" ? handleTearPointerUp : undefined}
                    onPointerCancel={phase === "sealed" ? handleTearPointerUp : undefined}
                    className={`touch-none relative z-20 flex h-16 w-full cursor-ew-resize flex-col justify-between overflow-hidden rounded-t-xl border border-b-0 px-3 py-2.5 ${
                      phase === "slicing" ? "animate-foil-rip" : isDraggingCut ? "" : "transition-transform duration-150"
                    }`}
                    style={{
                      backgroundImage: packGradient,
                      backgroundSize: "100% 334px",
                      backgroundPosition: "0 0",
                      backgroundRepeat: "no-repeat",
                      borderColor: cutProgress > 0 ? packAccent : packBorder,
                      transformOrigin: cutDirection >= 0 ? "right bottom" : "left bottom",
                      transform:
                        phase === "sealed" && cutProgress > 0
                          ? `translateY(-${peelLift.toFixed(1)}px) rotate(${peelDeg.toFixed(2)}deg)`
                          : undefined,
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundImage:
                          "linear-gradient(45deg, transparent 25%, rgba(255,255,255,0.06) 50%, transparent 75%)",
                        backgroundSize: "100% 334px",
                        backgroundPosition: "0 0",
                        backgroundRepeat: "no-repeat",
                      }}
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-2.5 opacity-60"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(90deg, rgba(255,255,255,0.5) 0 3px, transparent 3px 7px)",
                      }}
                    />
                    <div className="relative z-10 mt-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                      <span className="inline-flex items-center gap-1" style={{ color: packAccent }}>
                        <Scissors className="h-3.5 w-3.5" />
                        {language === "de" ? "HIER SCHNEIDEN" : "SLICE HERE"}
                      </span>
                      <span className="font-mono text-[10px] font-black text-white/85">
                        {cutProgress > 0 ? `${cutProgress}%` : "→ → →"}
                      </span>
                    </div>

                    <div
                      className="relative z-10 h-[3px] w-full rounded-full border-t border-dashed"
                      style={{ borderColor: `${packAccent}99` }}
                    >
                      <div
                        className="absolute top-[-2px] h-[4px] rounded-full transition-all duration-75"
                        style={{
                          left: cutDirection >= 0 ? "0%" : `${100 - cutProgress}%`,
                          width: `${cutProgress}%`,
                          backgroundColor: "#ffffff",
                          boxShadow: `0 0 12px ${packAccent}, 0 0 4px #ffffff`,
                        }}
                      />
                      {phase === "sealed" && (
                        <span
                          className="pointer-events-none absolute top-[-10px] -translate-x-1/2 rounded-full border border-white/40 bg-black/75 p-1 shadow-md transition-all duration-75"
                          style={{
                            left: `${Math.min(96, Math.max(4, bladeLeftPct))}%`,
                            color: packAccent,
                          }}
                        >
                          <Scissors className={`h-3 w-3 ${cutDirection < 0 ? "-scale-x-100" : ""}`} />
                        </span>
                      )}
                    </div>
                  </div>

                  {phase === "sealed" && cutProgress > 0 && (
                    <div className="pointer-events-none relative z-15 -my-1 flex h-2.5 w-full items-center overflow-hidden">
                      <div
                        className="h-full transition-all duration-75"
                        style={{
                          marginLeft: cutDirection >= 0 ? "0%" : `${100 - cutProgress}%`,
                          width: `${cutProgress}%`,
                          background: `linear-gradient(180deg, transparent 0%, #ffffff 45%, ${packAccent} 55%, transparent 100%)`,
                          opacity: 0.35 + (cutProgress / 100) * 0.65,
                          boxShadow: `0 0 ${Math.round(8 + (cutProgress / 100) * 20)}px ${packAccent}`,
                        }}
                      />
                    </div>
                  )}

                  <div
                    className="relative z-10 flex h-[270px] w-full flex-col items-center justify-between overflow-hidden rounded-b-xl border border-t-0 px-5 py-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
                    style={{
                      backgroundImage: packGradient,
                      backgroundSize: "100% 334px",
                      backgroundPosition: "0 -64px",
                      backgroundRepeat: "no-repeat",
                      borderColor: packBorder,
                      boxShadow:
                        cutProgress > 0
                          ? `0 24px 60px rgba(0,0,0,0.75), 0 -4px ${12 + Math.round(cutProgress * 0.2)}px ${packAccent}55`
                          : "0 24px 60px rgba(0,0,0,0.75)",
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundImage:
                          "linear-gradient(45deg, transparent 25%, rgba(255,255,255,0.06) 50%, transparent 75%)",
                        backgroundSize: "100% 334px",
                        backgroundPosition: "0 -64px",
                        backgroundRepeat: "no-repeat",
                      }}
                    />

                    <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-slate-300">
                      {packSkin?.label ?? "CLASSIC SERIES"}
                    </span>

                    <div className="flex flex-col items-center text-center">
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-2xl border p-1.5 shadow-xl"
                        style={
                          packSkin
                            ? { background: `${packSkin.accent}22`, borderColor: `${packSkin.accent}88` }
                            : {
                                background: "linear-gradient(135deg, rgba(249,115,22,0.22), rgba(251,191,36,0.22))",
                                borderColor: "rgba(251,191,36,0.55)",
                              }
                        }
                      >
                        <img
                          src="/app-icon.png"
                          alt="Bommel Gacha"
                          draggable={false}
                          className="h-full w-full rounded-xl object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]"
                        />
                      </div>
                      <span
                        className="mt-4 text-xs font-extrabold uppercase tracking-[0.28em]"
                        style={{ color: packAccent }}
                      >
                        BOMMEL
                      </span>
                      <span className="text-2xl font-black tracking-wider text-white">GACHA</span>
                    </div>

                    <span className="rounded-md border border-white/15 bg-black/45 px-3 py-1 font-mono text-[11px] font-bold tracking-widest text-slate-200">
                      3 CARDS
                    </span>

                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-3 opacity-50"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 3px, transparent 3px 7px)",
                      }}
                    />
                  </div>
                </div>
              </div>

              {phase === "sealed" && (
                <button
                  type="button"
                  onClick={triggerSingleSlice}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/15 hover:text-white"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  {language === "de" ? "Schnell aufreißen" : "Quick Open"}
                </button>
              )}
            </div>
          );
        })()}

        {phase === "spotlight" && spotCard && spotEffectiveRarity && spotRarity && spotFinish && (
          <div className="relative flex flex-col items-center gap-5 py-4">
            <div
              className="pointer-events-none absolute h-[420px] w-[420px] rounded-full opacity-30 blur-3xl animate-spin-slow"
              style={{
                background: `conic-gradient(from 0deg, transparent, ${spotAccent}, transparent, ${spotAccent}, transparent)`,
              }}
            />
            <div className="relative z-10 text-center">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1 font-mono text-xs font-black uppercase tracking-[0.2em]"
                style={{ borderColor: `${spotAccent}99`, color: spotAccent, backgroundColor: `${spotAccent}1f` }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {(language === "de" ? spotEffectiveRarity.name_de : spotEffectiveRarity.name_en).toUpperCase()} PULL!
              </span>
              {mythicalSpotlights.length > 1 && (
                <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                  {spotlightIndex + 1} / {mythicalSpotlights.length}
                </p>
              )}
            </div>

            <div
              key={activeSpotlight?.user_card_id}
              className={`animate-spotlight-pop relative z-10 w-[260px] ${
                isSecretSpotlightActive && spotlightFakeoutStage === "cracking" ? "animate-secret-crack" : ""
              }`}
            >
              {(() => {
                const showSecretFirstDiscovery =
                  Boolean(activeSpotlight?.is_first_discovery) &&
                  (!isSecretSpotlightActive || spotlightFakeoutStage === "revealed");
                if (showSecretFirstDiscovery) {
                  return (
                    <div className="mb-2 w-full rounded-lg border border-fuchsia-300/80 bg-gradient-to-r from-fuchsia-600 via-purple-500 to-amber-500 px-2.5 py-1 text-center text-xs font-black uppercase tracking-wider text-white shadow-[0_0_16px_rgba(232,121,249,0.65)]">
                      ✨ {language === "de" ? "ERSTENTDECKUNG!" : "FIRST DISCOVERY!"}
                    </div>
                  );
                }
                const newLabel = resolveNewBadgeText(
                  spotCard.id,
                  spotFinish,
                  newCardIdSet,
                  newVariantKeySet,
                  t,
                );
                return newLabel ? (
                  <div className="mb-2 w-full rounded-lg border border-emerald-300/70 bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 px-2.5 py-1 text-center text-xs font-black uppercase tracking-wider text-surface-950 shadow-[0_0_16px_rgba(16,185,129,0.55)]">
                    {newLabel}
                  </div>
                ) : null;
              })()}
              <div className="relative">
                <CardFace
                  card={spotCard}
                  rarity={spotEffectiveRarity}
                  finish={spotFinish}
                  mintNumber={activeSpotlight?.mint_number ?? null}
                  isFavorite={activeSpotlight ? isCopyFavorited(activeSpotlight.user_card_id) : false}
                  alwaysShowFavorite
                  onToggleFavorite={
                    activeSpotlight && onToggleFavorite
                      ? () => handleToggleFavorite(activeSpotlight.user_card_id)
                      : undefined
                  }
                  copyBadgeText={formatCopyBadge(
                    combinedCopiesByCardId.get(spotCard.id) ?? [],
                    catalog.finishes,
                    language,
                  )}
                />
                {isSecretSpotlightActive && spotlightFakeoutStage === "cracking" && (
                  <div
                    className="pointer-events-none absolute inset-0 z-30 rounded-[14px] border-2 border-purple-300/90"
                    style={{
                      background:
                        "radial-gradient(circle at 50% 50%, rgba(232,121,249,0.45), rgba(15,8,28,0.8) 70%)",
                      boxShadow: "0 0 40px rgba(168,85,247,0.85)",
                    }}
                  />
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isSpotlightLocked}
                onClick={handleNextSpotlight}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-6 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {spotlightIndex + 1 < mythicalSpotlights.length ? "Next Rare Pull" : t("packReveal.continue")}
                <ChevronRight className="h-4 w-4" />
              </button>
              {canSkip && (
                <button
                  type="button"
                  onClick={handleSkip}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-surface-700"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  {t("packReveal.skip")}
                </button>
              )}
            </div>
          </div>
        )}

        {phase === "choosing" && activeChoice && activeChoiceRarity && activeChoiceFinish && (
          <div className="relative flex w-full max-w-3xl flex-col items-center gap-4 py-2 sm:gap-6 sm:py-4">
            <div
              className="pointer-events-none absolute h-[280px] w-[280px] rounded-full opacity-35 blur-3xl animate-spin-slow sm:h-[460px] sm:w-[460px]"
              style={{
                background: `conic-gradient(from 0deg, transparent, ${choiceAccent}, transparent, ${choiceAccent}, transparent)`,
              }}
            />
            <div className="relative z-10 space-y-1.5 text-center sm:space-y-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-mono text-[10px] font-black uppercase tracking-[0.18em] sm:px-4 sm:py-1 sm:text-xs"
                style={{
                  borderColor: `${choiceAccent}aa`,
                  color: choiceAccent,
                  backgroundColor: `${choiceAccent}22`,
                }}
              >
                <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                {language === "de"
                  ? `${activeChoiceRarity.name_de.toUpperCase()} AUSWAHL!`
                  : `${activeChoiceRarity.name_en.toUpperCase()} CHOICE!`}
              </span>
              <h2 className="text-lg font-black tracking-tight text-white sm:text-2xl">
                {language === "de" ? "Wähle 1 von 2 Karten!" : "Choose 1 of 2 Cards!"}
              </h2>
              <p className="text-[11px] text-slate-300 sm:text-xs">
                {language === "de"
                  ? "Die andere Karte verschwindet — wähle weise!"
                  : "The unchosen card disappears — pick wisely!"}
              </p>
              {choiceInitialTotal > 1 && (
                <p className="font-mono text-[11px] font-bold text-amber-300">
                  {choiceInitialTotal - pendingChoices.length + 1} / {choiceInitialTotal}
                </p>
              )}
            </div>

            <div className="relative z-10 grid w-full max-w-[380px] grid-cols-2 gap-3 sm:max-w-[620px] sm:gap-8">
              {activeChoice.option_card_ids.map((optCardId) => {
                const optCard = cardMap.get(optCardId);
                if (!optCard) return null;
                const isSelected = chosenCardId === optCardId;
                const isDimmed = Boolean(chosenCardId && !isSelected);
                const ownedCopies = combinedCopiesByCardId.get(optCardId) ?? [];
                const isNew = ownedCopies.length === 0;

                return (
                  <div
                    key={optCardId}
                    className={`animate-spotlight-pop flex flex-col items-center gap-2 transition-all duration-300 sm:gap-3 ${
                      isSelected
                        ? "scale-[1.04] sm:scale-[1.06]"
                        : isDimmed
                          ? "scale-95 opacity-25 grayscale"
                          : "hover:-translate-y-1.5 hover:scale-[1.02]"
                    }`}
                  >
                    <div className="flex h-6 items-center justify-center">
                      {isNew ? (
                        <span className="rounded-full border border-emerald-300/70 bg-emerald-500/25 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.4)] sm:px-3 sm:text-[10px]">
                          {t("packReveal.newCard")}
                        </span>
                      ) : (
                        <span className="rounded-full border border-white/15 bg-surface-900/90 px-2 py-0.5 font-mono text-[9px] font-bold text-slate-300 sm:px-2.5 sm:text-[10px]">
                          {language === "de" ? `Besitz ×${ownedCopies.length}` : `Owned ×${ownedCopies.length}`}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isResolvingChoice}
                      onClick={() => void handlePickChoiceCard(optCardId)}
                      className={`group relative w-full rounded-[16px] text-left transition focus:outline-none ${
                        isSelected ? "ring-4 ring-amber-300 shadow-[0_0_40px_rgba(251,191,36,0.55)]" : ""
                      }`}
                    >
                      <CardFace
                        card={optCard}
                        rarity={activeChoiceRarity}
                        finish={activeChoiceFinish}
                        compact
                        copyBadgeText={
                          ownedCopies.length > 0
                            ? formatCopyBadge(ownedCopies, catalog.finishes, language)
                            : undefined
                        }
                      />
                    </button>

                    <button
                      type="button"
                      disabled={isResolvingChoice}
                      onClick={() => void handlePickChoiceCard(optCardId)}
                      className="w-full rounded-xl px-3 py-2 text-[11px] font-black text-surface-950 shadow-lg transition hover:brightness-110 disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-xs"
                      style={{ backgroundColor: choiceAccent }}
                    >
                      {isSelected
                        ? language === "de"
                          ? "Gewählt!"
                          : "Chosen!"
                        : language === "de"
                          ? "Diese wählen"
                          : "Pick Card"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(phase === "flying" || phase === "revealing" || phase === "done") && (
          <>
            <div className="space-y-1.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <h2 className="text-xl font-black tracking-tight text-white">
                  {packCount > 1
                    ? t("packReveal.openedPacks", { count: packCount })
                    : t("packReveal.openedOnePack")}
                </h2>
                {specialBanner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider text-amber-200 ring-1 ring-amber-400/60">
                    <Sparkles className="h-3 w-3" />
                    {t("packReveal.specialReveal")}
                  </span>
                )}
              </div>

              {phase === "done" && bestCard && bestRarity && (
                <>
                  <p className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-300">
                    <span>{t("packReveal.bestPull")}</span>
                    <span
                      className="font-mono text-[11px] font-black uppercase"
                      style={{ color: rarityAccentColor(bestRarity, bestCard) }}
                    >
                      {language === "de" ? bestRarity.name_de : bestRarity.name_en}
                    </span>
                    <span className="font-bold text-white">
                      #{bestCard.rank} {bestCard.name}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Check className="h-3.5 w-3.5 text-slate-300" />
                      {t("packReveal.allSaved", { count: pulls.length })}
                    </span>
                  </p>

                  <p className="text-xs text-slate-400">
                    {newCardIds.length === 0
                      ? t("packReveal.noNewCards")
                      : newCardIds.length === 1
                        ? t("packReveal.oneNewCard")
                        : t("packReveal.newCardsCount", { count: newCardIds.length })}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-4 pt-1.5 font-mono text-xs">
                    {raritySummary.map(({ rarity, count }) => (
                      <span key={rarity.id} className="inline-flex items-center gap-1 font-bold">
                        <span className="uppercase" style={{ color: rarityAccentColor(rarity) }}>
                          {language === "de" ? rarity.name_de : rarity.name_en}
                        </span>
                        <span className="text-slate-200">×{count}</span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {mode === "single" ? (
              <div className="grid w-full max-w-[356px] grid-cols-2 gap-3 sm:max-w-[820px] sm:grid-cols-3 sm:gap-6">
                {(() => {
                  const seenInPack = new Set<string>();
                  return orderedPulls.map((pull, idx) => {
                    const card = cardMap.get(pull.card_id);
                    const rarity = rarityMap.get(pull.rarity_id);
                    const finish = finishMap.get(pull.finish_id);
                    if (!card || !rarity || !finish) return null;
                    const isFlipped = flippedIndices.includes(idx);
                    const isNextToFlip = phase === "revealing" && idx === nextUnflippedIdx;
                    const secretStage = secretStages[idx];
                    const isSecretDisguised = Boolean(rarity.is_secret && secretStage !== "revealed");
                    const isSecretCracking = Boolean(rarity.is_secret && secretStage === "cracking");
                    const displayedRarity = isSecretDisguised && disguiseRarity ? disguiseRarity : rarity;
                    const variantKey = `${pull.card_id}:${pull.finish_id}`;
                    const rawNewLabel = resolveNewBadgeText(
                      card.id,
                      finish,
                      newCardIdSet,
                      newVariantKeySet,
                      t,
                    );
                    const newLabel =
                      rawNewLabel && !seenInPack.has(finish.tier_order === 0 ? card.id : variantKey)
                        ? rawNewLabel
                        : null;
                    seenInPack.add(card.id);
                    seenInPack.add(variantKey);
                    const dupeBadge = formatCopyBadge(
                      combinedCopiesByCardId.get(card.id) ?? [],
                      catalog.finishes,
                      language,
                    );
                    const flyClass = !reducedMotion
                      ? idx === 0
                        ? "animate-card-fly-0"
                        : idx === 1
                          ? "animate-card-fly-1"
                          : "animate-card-fly-2"
                      : "";
                    const isThirdCenteredMobile =
                      orderedPulls.length + (phase === "flying" || phase === "revealing" ? pendingChoices.length : 0) === 3 &&
                      idx === 2;

                    return (
                      <div
                        key={`${pull.user_card_id ?? "auto"}-${idx}`}
                        className={`${flyClass} flex w-full flex-col select-none ${
                          isThirdCenteredMobile
                            ? "col-span-2 mx-auto max-w-[172px] sm:col-span-1 sm:max-w-none"
                            : ""
                        }`}
                      >
                        <div className="mb-1 flex h-6 items-center justify-center sm:mb-1.5 sm:h-7">
                          {isFlipped && !isSecretDisguised && pull.is_first_discovery ? (
                            <div className="w-full rounded-lg border border-fuchsia-300/80 bg-gradient-to-r from-fuchsia-600 via-purple-500 to-amber-500 px-1.5 py-0.5 text-center text-[10px] font-black uppercase tracking-wider text-white shadow-[0_0_16px_rgba(232,121,249,0.65)] sm:px-2 sm:py-1 sm:text-[11px]">
                              ✨ {language === "de" ? "ERSTENTDECKUNG!" : "FIRST DISCOVERY!"}
                            </div>
                          ) : isFlipped && pull.auto_dismantled ? (
                            <div className="w-full rounded-lg border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-center text-[10px] font-black text-amber-200 sm:px-2 sm:py-1 sm:text-[11px]">
                              +{pull.auto_dismantle_coins ?? 0} Coins · Auto
                            </div>
                          ) : isFlipped && newLabel ? (
                            <div className="w-full rounded-lg border border-emerald-300/70 bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 px-1.5 py-0.5 text-center text-[10px] font-black uppercase tracking-wider text-surface-950 shadow-[0_0_14px_rgba(16,185,129,0.5)] sm:px-2 sm:py-1 sm:text-[11px]">
                              {newLabel}
                            </div>
                          ) : null}
                        </div>
                        <div className={`w-full ${isSecretCracking ? "animate-secret-crack" : ""}`} style={{ perspective: "1100px" }}>
                          <div
                            className="relative aspect-[5/7] w-full transition-transform ease-out"
                            style={{
                              transitionDuration: `${flipTransitionMs}ms`,
                              transformStyle: "preserve-3d",
                              transform: isFlipped ? "rotateY(0deg)" : "rotateY(180deg)",
                            }}
                          >
                            <div
                              className="absolute inset-0"
                              style={{
                                backfaceVisibility: "hidden",
                                WebkitBackfaceVisibility: "hidden",
                                transform: "rotateY(0deg) translateZ(1px)",
                                opacity: isFlipped ? 1 : 0,
                                transition: "opacity 0.08s linear 0.24s",
                                pointerEvents: isFlipped ? "auto" : "none",
                              }}
                            >
                              <CardFace
                                card={card}
                                rarity={displayedRarity}
                                finish={finish}
                                mintNumber={pull.mint_number > 0 ? pull.mint_number : undefined}
                                copyBadgeText={dupeBadge}
                                isFavorite={!pull.auto_dismantled && isCopyFavorited(pull.user_card_id)}
                                alwaysShowFavorite={!pull.auto_dismantled}
                                onToggleFavorite={
                                  isFlipped && onToggleFavorite && !pull.auto_dismantled
                                    ? () => handleToggleFavorite(pull.user_card_id)
                                    : undefined
                                }
                              />
                              {isSecretCracking && (
                                <div
                                  className="pointer-events-none absolute inset-0 z-30 rounded-[14px] border-2 border-purple-300/90"
                                  style={{
                                    background:
                                      "radial-gradient(circle at 50% 50%, rgba(232,121,249,0.45), rgba(15,8,28,0.8) 70%)",
                                    boxShadow: "0 0 36px rgba(168,85,247,0.85)",
                                  }}
                                />
                              )}
                            </div>

                            <div
                              className={`absolute inset-0 flex flex-col items-center justify-center rounded-[15px] border-2 border-amber-400/45 bg-gradient-to-br from-[#232530] via-[#15171f] to-[#0b0c11] p-6 shadow-2xl ${
                                isNextToFlip ? "animate-tension-glow border-amber-300" : ""
                              }`}
                              style={{
                                ...(cardBackSkin
                                  ? {
                                      background: cardBackSkin.gradient,
                                      borderColor: cardBackSkin.border,
                                    }
                                  : {}),
                                backfaceVisibility: "hidden",
                                WebkitBackfaceVisibility: "hidden",
                                transform: "rotateY(180deg) translateZ(1px)",
                                opacity: isFlipped ? 0 : 1,
                                transition: "opacity 0.08s linear 0.24s",
                              }}
                            >
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/10 text-amber-300 shadow-inner"
                                style={
                                  cardBackSkin
                                    ? {
                                        borderColor: cardBackSkin.border,
                                        color: cardBackSkin.accent,
                                      }
                                    : undefined
                                }
                              >
                                {cardBackSkin ? (
                                  <span className="text-3xl font-black">{cardBackSkin.emblem}</span>
                                ) : (
                                  <Sparkles className="h-8 w-8" />
                                )}
                              </div>
                              <span
                                className="mt-4 text-xs font-black uppercase tracking-[0.28em] text-amber-300"
                                style={cardBackSkin ? { color: cardBackSkin.accent } : undefined}
                              >
                                BOMMEL
                              </span>
                              <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
                                GACHA
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}

                {(phase === "flying" || phase === "revealing") &&
                  pendingChoices.map((choice, cIdx) => {
                    const slotIdx = orderedPulls.length + cIdx;
                    const cRarity = rarityMap.get(choice.rarity_id);
                    const cAccent = cRarity ? rarityAccentColor(cRarity) : "#f59e0b";
                    const flyClass = !reducedMotion
                      ? slotIdx === 0
                        ? "animate-card-fly-0"
                        : slotIdx === 1
                          ? "animate-card-fly-1"
                          : "animate-card-fly-2"
                      : "";
                    const isThirdCentered = orderedPulls.length + pendingChoices.length === 3 && slotIdx === 2;
                    const isMysterySuspense = cIdx === 0 && choiceIntroStage === "suspense";
                    const isMysteryExploding = cIdx === 0 && choiceIntroStage === "exploding";
                    const isMysteryCharging = cIdx === 0 && choiceIntroStage === "charging";
                    const isFateActive = isMysteryCharging || isMysteryExploding;

                    return (
                      <div
                        key={choice.choice_id}
                        className={`${flyClass} relative flex w-full flex-col select-none ${
                          isThirdCentered
                            ? "col-span-2 mx-auto max-w-[172px] sm:col-span-1 sm:max-w-none"
                            : ""
                        }`}
                      >
                        <div className="mb-1.5 h-6" />
                        <div className="relative aspect-[5/7] w-full">
                          {isMysteryExploding && (
                            <div
                              className="animate-choice-shockwave pointer-events-none absolute inset-0 z-30 rounded-full border-4"
                              style={{
                                borderColor: cAccent,
                                boxShadow: `0 0 48px ${cAccent}, inset 0 0 36px ${cAccent}`,
                              }}
                            />
                          )}
                          {isFateActive ? (
                            <div
                              className={`relative flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 bg-gradient-to-br from-[#232530] via-[#15171f] to-[#0b0c11] p-4 shadow-2xl ${
                                isMysteryExploding ? "animate-choice-explode" : "animate-choice-charge"
                              }`}
                              style={{
                                ...(cardBackSkin
                                  ? {
                                      background: cardBackSkin.gradient,
                                      borderColor: cAccent,
                                    }
                                  : { borderColor: cAccent }),
                                boxShadow: `0 0 32px ${cAccent}77`,
                              }}
                            >
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 text-3xl font-black shadow-lg"
                                style={{
                                  borderColor: cAccent,
                                  color: cAccent,
                                  backgroundColor: `${cAccent}1f`,
                                }}
                              >
                                ?
                              </div>
                              <span
                                className="mt-3 text-center text-[11px] font-black uppercase tracking-[0.22em]"
                                style={{ color: cAccent }}
                              >
                                {language === "de" ? "SCHICKSAL" : "FATE CHOICE"}
                              </span>
                            </div>
                          ) : (
                            <div
                              className={`relative flex h-full w-full flex-col items-center justify-center rounded-[15px] border-2 border-amber-400/45 bg-gradient-to-br from-[#232530] via-[#15171f] to-[#0b0c11] p-6 shadow-2xl ${
                                isMysterySuspense ? "animate-choice-suspense border-amber-300" : ""
                              }`}
                              style={{
                                ...(cardBackSkin
                                  ? {
                                      background: cardBackSkin.gradient,
                                      borderColor: isMysterySuspense ? "#fbbf24" : cardBackSkin.border,
                                    }
                                  : {}),
                                ...(isMysterySuspense ? { boxShadow: "0 0 28px rgba(251, 191, 36, 0.55)" } : {}),
                              }}
                            >
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/10 text-amber-300 shadow-inner"
                                style={
                                  cardBackSkin
                                    ? {
                                        borderColor: cardBackSkin.border,
                                        color: cardBackSkin.accent,
                                      }
                                    : undefined
                                }
                              >
                                {cardBackSkin ? (
                                  <span className="text-3xl font-black">{cardBackSkin.emblem}</span>
                                ) : (
                                  <Sparkles className="h-8 w-8" />
                                )}
                              </div>
                              <span
                                className="mt-4 text-xs font-black uppercase tracking-[0.28em] text-amber-300"
                                style={cardBackSkin ? { color: cardBackSkin.accent } : undefined}
                              >
                                BOMMEL
                              </span>
                              <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
                                GACHA
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="bommel-scroll grid max-h-[60vh] w-full grid-cols-2 gap-4 overflow-y-auto px-1 py-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {(() => {
                  const stacked = new Map<string, { pull: (typeof orderedPulls)[number]; count: number }>();
                  for (const pull of orderedPulls) {
                    const key = `${pull.card_id}:${pull.finish_id}`;
                    const existing = stacked.get(key);
                    if (existing) {
                      existing.count += 1;
                    } else {
                      stacked.set(key, { pull, count: 1 });
                    }
                  }
                  const stackedList = Array.from(stacked.values()).map(({ pull, count }) => {
                    const card = cardMap.get(pull.card_id);
                    const rarity = rarityMap.get(pull.rarity_id);
                    const finish = finishMap.get(pull.finish_id);
                    const newLabel =
                      card && finish
                        ? resolveNewBadgeText(card.id, finish, newCardIdSet, newVariantKeySet, t)
                        : null;
                    return { pull, count, card, rarity, finish, newLabel };
                  });
                  const hasAnyNew = stackedList.some(
                    (item) =>
                      Boolean(item.newLabel) ||
                      Boolean(item.pull.is_first_discovery) ||
                      Boolean(item.pull.auto_dismantled),
                  );
                  return stackedList.map(({ pull, count, card, rarity, finish, newLabel }) => {
                    if (!card || !rarity || !finish) return null;
                    const badge =
                      count > 1
                        ? `×${count}`
                        : formatCopyBadge(combinedCopiesByCardId.get(card.id) ?? [], catalog.finishes, language);
                    return (
                      <div
                        key={`${pull.card_id}:${pull.finish_id}`}
                        className={`flex flex-col ${reducedMotion ? "" : "animate-card-reveal"}`}
                      >
                        {hasAnyNew && (
                          <div className="mb-1.5 flex h-6 items-center justify-center">
                            {pull.is_first_discovery ? (
                              <div className="w-full rounded-lg border border-fuchsia-300/80 bg-gradient-to-r from-fuchsia-600 via-purple-500 to-amber-500 px-1.5 py-0.5 text-center text-[10px] font-black uppercase tracking-wider text-white">
                                ✨ {language === "de" ? "ERSTENTDECKUNG!" : "FIRST DISCOVERY!"}
                              </div>
                            ) : pull.auto_dismantled ? (
                              <div className="w-full rounded-lg border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-center text-[10px] font-black text-amber-200">
                                +{pull.auto_dismantle_coins ?? 0} Coins · Auto
                              </div>
                            ) : newLabel ? (
                              <div className="w-full rounded-lg border border-emerald-300/70 bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 px-1.5 py-0.5 text-center text-[10px] font-black uppercase tracking-wider text-surface-950 shadow-[0_0_12px_rgba(16,185,129,0.5)]">
                                {newLabel}
                              </div>
                            ) : null}
                          </div>
                        )}
                        <CardFace
                          card={card}
                          rarity={rarity}
                          finish={finish}
                          mintNumber={pull.mint_number > 0 ? pull.mint_number : undefined}
                          copyBadgeText={badge}
                          compact
                          isFavorite={!pull.auto_dismantled && isCopyFavorited(pull.user_card_id)}
                          alwaysShowFavorite={!pull.auto_dismantled}
                          onToggleFavorite={
                            onToggleFavorite && !pull.auto_dismantled
                              ? () => handleToggleFavorite(pull.user_card_id)
                              : undefined
                          }
                        />
                      </div>
                    );
                  });
                })()}

                {(phase === "flying" || phase === "revealing") &&
                  pendingChoices.map((choice, cIdx) => {
                    const slotIdx = orderedPulls.length + cIdx;
                    const cRarity = rarityMap.get(choice.rarity_id);
                    const cAccent = cRarity ? rarityAccentColor(cRarity) : "#f59e0b";
                    const flyClass = !reducedMotion
                      ? slotIdx === 0
                        ? "animate-card-fly-0"
                        : slotIdx === 1
                          ? "animate-card-fly-1"
                          : "animate-card-fly-2"
                      : "";
                    const isThirdCentered = orderedPulls.length + pendingChoices.length === 3 && slotIdx === 2;
                    const isMysterySuspense = cIdx === 0 && choiceIntroStage === "suspense";
                    const isMysteryExploding = cIdx === 0 && choiceIntroStage === "exploding";
                    const isMysteryCharging = cIdx === 0 && choiceIntroStage === "charging";
                    const isFateActive = isMysteryCharging || isMysteryExploding;

                    return (
                      <div
                        key={choice.choice_id}
                        className={`${flyClass} relative flex w-full flex-col select-none ${
                          isThirdCentered
                            ? "col-span-2 mx-auto max-w-[172px] sm:col-span-1 sm:max-w-none"
                            : ""
                        }`}
                      >
                        <div className="mb-1.5 h-6" />
                        <div className="relative aspect-[5/7] w-full">
                          {isMysteryExploding && (
                            <div
                              className="animate-choice-shockwave pointer-events-none absolute inset-0 z-30 rounded-full border-4"
                              style={{
                                borderColor: cAccent,
                                boxShadow: `0 0 48px ${cAccent}, inset 0 0 36px ${cAccent}`,
                              }}
                            />
                          )}
                          {isFateActive ? (
                            <div
                              className={`relative flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 bg-gradient-to-br from-[#232530] via-[#15171f] to-[#0b0c11] p-4 shadow-2xl ${
                                isMysteryExploding ? "animate-choice-explode" : "animate-choice-charge"
                              }`}
                              style={{
                                ...(cardBackSkin
                                  ? {
                                      background: cardBackSkin.gradient,
                                      borderColor: cAccent,
                                    }
                                  : { borderColor: cAccent }),
                                boxShadow: `0 0 32px ${cAccent}77`,
                              }}
                            >
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 text-3xl font-black shadow-lg"
                                style={{
                                  borderColor: cAccent,
                                  color: cAccent,
                                  backgroundColor: `${cAccent}1f`,
                                }}
                              >
                                ?
                              </div>
                              <span
                                className="mt-3 text-center text-[11px] font-black uppercase tracking-[0.22em]"
                                style={{ color: cAccent }}
                              >
                                {language === "de" ? "SCHICKSAL" : "FATE CHOICE"}
                              </span>
                            </div>
                          ) : (
                            <div
                              className={`relative flex h-full w-full flex-col items-center justify-center rounded-[15px] border-2 border-amber-400/45 bg-gradient-to-br from-[#232530] via-[#15171f] to-[#0b0c11] p-6 shadow-2xl ${
                                isMysterySuspense ? "animate-choice-suspense border-amber-300" : ""
                              }`}
                              style={{
                                ...(cardBackSkin
                                  ? {
                                      background: cardBackSkin.gradient,
                                      borderColor: isMysterySuspense ? "#fbbf24" : cardBackSkin.border,
                                    }
                                  : {}),
                                ...(isMysterySuspense ? { boxShadow: "0 0 28px rgba(251, 191, 36, 0.55)" } : {}),
                              }}
                            >
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/10 text-amber-300 shadow-inner"
                                style={
                                  cardBackSkin
                                    ? {
                                        borderColor: cardBackSkin.border,
                                        color: cardBackSkin.accent,
                                      }
                                    : undefined
                                }
                              >
                                {cardBackSkin ? (
                                  <span className="text-3xl font-black">{cardBackSkin.emblem}</span>
                                ) : (
                                  <Sparkles className="h-8 w-8" />
                                )}
                              </div>
                              <span
                                className="mt-4 text-xs font-black uppercase tracking-[0.28em] text-amber-300"
                                style={cardBackSkin ? { color: cardBackSkin.accent } : undefined}
                              >
                                BOMMEL
                              </span>
                              <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
                                GACHA
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {phase === "done" && totalAutoDismantled.count > 0 && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-center text-xs font-bold text-amber-200">
                {language === "de"
                  ? `Auto-Zerlegen: ${totalAutoDismantled.count} normale Duplikate für +${totalAutoDismantled.coins.toLocaleString()} Coins zerlegt.`
                  : `Auto-Dismantle: ${totalAutoDismantled.count} Normal duplicates dismantled for +${totalAutoDismantled.coins.toLocaleString()} Coins.`}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {phase !== "done" ? (
                canSkip ? (
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface-800 px-5 py-2.5 text-xs font-bold text-slate-100 hover:bg-surface-700"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    {t("packReveal.skip")}
                  </button>
                ) : null
              ) : (
                <>
                  {packsRemaining > 0 && onOpenNextPack && (
                    <button
                      type="button"
                      disabled={!canCloseOrFinish || isOpeningNext}
                      onClick={handleOpenNextPack}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs font-black text-surface-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {language === "de"
                        ? `Nächstes Pack öffnen (${packsRemaining})`
                        : `Open Next Pack (${packsRemaining})`}
                    </button>
                  )}
                  {packsRemaining > 1 && onOpenAllRemaining && (
                    <button
                      type="button"
                      disabled={!canCloseOrFinish || isOpeningNext}
                      onClick={handleOpenAllRemaining}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-400/50 bg-gradient-to-r from-fuchsia-500/25 via-amber-500/20 to-orange-500/25 px-5 py-2.5 text-xs font-extrabold text-amber-100 shadow-lg transition hover:border-amber-300/70 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      {language === "de"
                        ? `Alle öffnen (${packsRemaining})`
                        : `Open All (${packsRemaining})`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canCloseOrFinish || isOpeningNext}
                    onClick={handleViewCollection}
                    className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {t("packReveal.viewCollection")}
                  </button>
                  <button
                    type="button"
                    disabled={!canCloseOrFinish || isOpeningNext}
                    onClick={handleClosePack}
                    className="rounded-xl bg-white px-6 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {t("packReveal.continue")}
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {mode === "single" && (phase === "sealed" || phase === "slicing") && canSkip && (
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-surface-700"
          >
            <FastForward className="h-3.5 w-3.5" />
            {t("packReveal.skip")}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}