import { useEffect, useMemo, useRef, useState } from "react";
import { FastForward, Sparkles } from "lucide-react";
import { scaledPackMs } from "@/config/packAnimationConfig";
import { storageService } from "@/services/storageService";
import { soundService } from "@/services/soundService";
import type {
  CardRecord,
  CatalogSnapshot,
  PendingPackChoice,
  PulledCardResult,
  RarityRecord,
} from "@/types/domain";

const TILE_W = 132;
const TILE_GAP = 8;
const PITCH = TILE_W + TILE_GAP;
const REEL_LENGTH = 46;
const WIN_INDEX = 36;
const REEL_DURATIONS_MS = [3400, 4250, 5100];

interface CaseTileItem {
  id: string;
  kind: "card" | "choice";
  name: string;
  rank: number | null;
  rarityName: string;
  accent: string;
  card?: CardRecord;
  finishSlug?: string;
  isRareOrHigh: boolean;
}

interface CaseReelPlan {
  slotIdx: number;
  tiles: CaseTileItem[];
  startOffsetPx: number;
  targetOffsetPx: number;
  durationMs: number;
  winTile: CaseTileItem;
  nearMissDir: -1 | 0 | 1;
}

function getRarityHex(rarity: RarityRecord): string {
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  if (rarity.border_effect_type === "rainbow_animated") return "#f472b6";
  if (rarity.border_effect_type === "lightning") return String(cfg.defaultColor ?? "#38bdf8");
  if (rarity.border_effect_type === "gradient_vertical") return "#fb923c";
  if (rarity.border_effect_type === "metallic_shine") return "#facc15";
  return String(cfg.badgeText ?? cfg.color ?? "#94a3b8");
}

function pickRandom<T>(arr: T[]): T | undefined {
  if (arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function CsgoCaseOpener({
  catalog,
  pulls,
  pendingChoices,
  language,
  canSkip,
  onComplete,
}: {
  catalog: CatalogSnapshot;
  pulls: PulledCardResult[];
  pendingChoices: PendingPackChoice[];
  language: "de" | "en";
  canSkip: boolean;
  onComplete: () => void;
}) {
  const trackRefs = useRef<Array<HTMLDivElement | null>>([]);
  const completedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [lockedSlots, setLockedSlots] = useState<boolean[]>([false, false, false]);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  const { reels, referencedCards } = useMemo(() => {
    const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
    const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
    const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

    const publicCards = catalog.cards.filter((c) => {
      if (c.status !== "active" || c.is_hidden) return false;
      const r = rarityMap.get(c.rarity_id);
      return Boolean(r && !r.is_secret);
    });

    const disguiseRarity =
      catalog.rarities.find((r) => !r.is_secret && r.sort_order === 7) ??
      catalog.rarities.find((r) => !r.is_secret && r.sort_order >= 6) ??
      catalog.rarities.find((r) => !r.is_secret) ??
      catalog.rarities[0];

    const lowerCards = publicCards.filter((c) => {
      const r = rarityMap.get(c.rarity_id);
      return Boolean(r && r.sort_order >= 5);
    });
    const rareMidCards = publicCards.filter((c) => {
      const r = rarityMap.get(c.rarity_id);
      return Boolean(r && r.sort_order >= 5 && r.sort_order <= 7);
    });
    const teaseHighCards = publicCards.filter((c) => {
      const r = rarityMap.get(c.rarity_id);
      return Boolean(r && (r.slug === "legendary" || r.slug === "mythical" || r.sort_order === 3 || r.sort_order === 4));
    });

    const decoyPool: CardRecord[] = [];
    const seenIds = new Set<string>();
    const addDecoy = (c?: CardRecord) => {
      if (c && !seenIds.has(c.id)) {
        seenIds.add(c.id);
        decoyPool.push(c);
      }
    };
    for (let k = 0; k < 14; k += 1) addDecoy(pickRandom(lowerCards));
    for (let k = 0; k < 6; k += 1) addDecoy(pickRandom(rareMidCards));
    for (let k = 0; k < 6; k += 1) addDecoy(pickRandom(teaseHighCards));
    if (decoyPool.length === 0 && publicCards.length > 0) {
      decoyPool.push(...publicCards.slice(0, 12));
    }

    const toCardTile = (card: CardRecord, id: string, finishSlug = "normal"): CaseTileItem => {
      const r = rarityMap.get(card.rarity_id) ?? disguiseRarity;
      return {
        id,
        kind: "card",
        name: card.name,
        rank: card.rank,
        rarityName: r ? (language === "de" ? r.name_de : r.name_en) : "CARD",
        accent: r ? getRarityHex(r) : "#94a3b8",
        card,
        finishSlug,
        isRareOrHigh: Boolean(r && (r.sort_order <= 4 || finishSlug === "bommel")),
      };
    };

    const pickWeightedDecoy = (): CardRecord | undefined => {
      const roll = Math.random();
      if (roll < 0.08 && teaseHighCards.length > 0) {
        return pickRandom(teaseHighCards);
      }
      if (roll < 0.34 && rareMidCards.length > 0) {
        return pickRandom(rareMidCards);
      }
      return pickRandom(decoyPool) ?? pickRandom(publicCards);
    };

    type SlotSeed =
      | { kind: "card"; pull: PulledCardResult }
      | { kind: "choice"; choice: PendingPackChoice };

    const seeds: SlotSeed[] = [];
    for (const p of pulls) {
      if (seeds.length < 3) seeds.push({ kind: "card", pull: p });
    }
    for (const c of pendingChoices) {
      if (seeds.length < 3) seeds.push({ kind: "choice", choice: c });
    }

    const neededCards = new Map<string, CardRecord>();
    for (const d of decoyPool) neededCards.set(d.id, d);

    let nearMissUsed = 0;
    const builtReels: CaseReelPlan[] = seeds.map((seed, slotIdx) => {
      let winTile: CaseTileItem;
      let allowNearMiss = false;

      if (seed.kind === "choice") {
        winTile = {
          id: `win-choice-${slotIdx}`,
          kind: "choice",
          name: language === "de" ? "Schicksals-Wahl" : "Fate Choice",
          rank: null,
          rarityName: language === "de" ? "SONDER-AUSWAHL" : "SPECIAL CHOICE",
          accent: "#fbbf24",
          isRareOrHigh: true,
        };
      } else {
        const card = cardMap.get(seed.pull.card_id) ?? decoyPool[0];
        const actualRarity = rarityMap.get(seed.pull.rarity_id);
        const finish = finishMap.get(seed.pull.finish_id);
        const isSecret = Boolean(actualRarity?.is_secret);
        const effectiveRarity = isSecret ? disguiseRarity : actualRarity;
        if (card) neededCards.set(card.id, card);
        allowNearMiss = Boolean(actualRarity && actualRarity.sort_order > 4 && !isSecret);

        winTile = {
          id: `win-card-${slotIdx}`,
          kind: "card",
          name: card?.name ?? "Card",
          rank: card?.rank ?? null,
          rarityName: effectiveRarity ? (language === "de" ? effectiveRarity.name_de : effectiveRarity.name_en) : "CARD",
          accent: effectiveRarity ? getRarityHex(effectiveRarity) : "#94a3b8",
          card,
          finishSlug: isSecret ? "normal" : finish?.slug ?? "normal",
          isRareOrHigh: Boolean(!isSecret && ((actualRarity && actualRarity.sort_order <= 4) || finish?.slug === "bommel")),
        };
      }

      const tiles: CaseTileItem[] = [];
      for (let t = 0; t < REEL_LENGTH; t += 1) {
        if (t === WIN_INDEX) {
          tiles.push(winTile);
          continue;
        }
        const decoy = pickWeightedDecoy();
        if (decoy) {
          neededCards.set(decoy.id, decoy);
          tiles.push(toCardTile(decoy, `d-${slotIdx}-${t}`, "normal"));
        } else {
          tiles.push({
            id: `d-${slotIdx}-${t}`,
            kind: "choice",
            name: "Bommel",
            rank: null,
            rarityName: "Card",
            accent: "#64748b",
            isRareOrHigh: false,
          });
        }
      }

      let nearMissDir: -1 | 0 | 1 = 0;
      if (allowNearMiss && nearMissUsed < 2 && teaseHighCards.length > 0 && Math.random() < 0.24) {
        const tease = pickRandom(teaseHighCards);
        if (tease) {
          neededCards.set(tease.id, tease);
          nearMissDir = Math.random() < 0.5 ? -1 : 1;
          const neighborIdx = WIN_INDEX + nearMissDir;
          tiles[neighborIdx] = toCardTile(tease, `tease-${slotIdx}-${neighborIdx}`, "normal");
          nearMissUsed += 1;
        }
      }

      let edgeOffset = Math.round((Math.random() - 0.5) * TILE_W * 0.62);
      if (nearMissDir === -1) {
        edgeOffset = -Math.round(TILE_W * (0.37 + Math.random() * 0.08));
      } else if (nearMissDir === 1) {
        edgeOffset = Math.round(TILE_W * (0.37 + Math.random() * 0.08));
      }

      return {
        slotIdx,
        tiles,
        startOffsetPx: 3 * PITCH,
        targetOffsetPx: WIN_INDEX * PITCH + TILE_W / 2 + edgeOffset,
        durationMs: scaledPackMs(REEL_DURATIONS_MS[slotIdx] ?? 4200),
        winTile,
        nearMissDir,
      };
    });

    return {
      reels: builtReels,
      referencedCards: Array.from(neededCards.values()),
    };
  }, [catalog.cards, catalog.finishes, catalog.rarities, pulls, pendingChoices, language]);

  useEffect(() => {
    const initial: Record<string, string> = {};
    const missing: CardRecord[] = [];
    for (const c of referencedCards) {
      const immediate = storageService.peekCardImageUrl(c, "thumb");
      if (immediate) initial[c.id] = immediate;
      else missing.push(c);
    }
    setThumbUrls(initial);
    if (missing.length === 0) return;

    let active = true;
    void Promise.all(
      missing.map(async (c) => {
        try {
          const url = await storageService.getCardImageUrl(c, "thumb");
          return [c.id, url] as const;
        } catch {
          return null;
        }
      }),
    ).then((pairs) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair && pair[1]) next[pair[0]] = pair[1];
      }
      if (Object.keys(next).length > 0) {
        setThumbUrls((prev) => ({ ...prev, ...next }));
      }
    });

    return () => {
      active = false;
    };
  }, [referencedCards]);

  useEffect(() => {
    completedRef.current = false;
    setLockedSlots(reels.map(() => false));
    if (reels.length === 0) {
      onCompleteRef.current();
      return;
    }

    const startTime = performance.now();
    const lastStepByReel = reels.map((r) => Math.floor(r.startOffsetPx / PITCH));
    const finished = reels.map(() => false);
    let lastTickSoundAt = 0;
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      let allDone = true;
      let primaryIdx = -1;

      for (let i = 0; i < reels.length; i += 1) {
        if (!finished[i]) {
          primaryIdx = i;
          break;
        }
      }

      for (let i = 0; i < reels.length; i += 1) {
        const reel = reels[i];
        const rawT = Math.min(1, Math.max(0, elapsed / reel.durationMs));
        const eased = 1 - Math.pow(1 - rawT, 4.2);
        const offsetPx = reel.startOffsetPx + (reel.targetOffsetPx - reel.startOffsetPx) * eased;

        const el = trackRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(-${offsetPx.toFixed(2)}px, 0, 0)`;
        }

        const step = Math.floor(offsetPx / PITCH);
        if (step !== lastStepByReel[i]) {
          lastStepByReel[i] = step;
          if (i === primaryIdx && now - lastTickSoundAt >= 45) {
            lastTickSoundAt = now;
            const pitchBoost = Math.round((1 - rawT) * 140);
            soundService.playCaseTick(pitchBoost);
          }
        }

        if (rawT < 1) {
          allDone = false;
        } else if (!finished[i]) {
          finished[i] = true;
          const slotWin = reel.winTile;
          if (slotWin.kind === "choice" || slotWin.isRareOrHigh) {
            soundService.playRareReveal();
          } else {
            soundService.playCardFlip();
          }
          setLockedSlots((prev) => prev.map((v, idx) => (idx === i ? true : v)));
        }
      }

      if (!allDone) {
        rafId = window.requestAnimationFrame(frame);
      } else if (!completedRef.current) {
        finishTimerRef.current = window.setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onCompleteRef.current();
          }
        }, scaledPackMs(900));
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
    };
  }, [reels]);

  const handleInstantFinish = () => {
    if (!canSkip || completedRef.current) return;
    completedRef.current = true;
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
    }
    onCompleteRef.current();
  };

  return (
    <div className="flex w-full max-w-[940px] flex-col items-center gap-4 py-2">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-0.5 font-mono text-[10px] font-black uppercase tracking-[0.22em] text-amber-200">
          <Sparkles className="h-3 w-3" />
          CASE OPENING
        </span>
        <h2 className="mt-1.5 text-xl font-black tracking-tight text-white">
          {language === "de" ? "Pack wird ausgerollt..." : "Opening Case Reels..."}
        </h2>
      </div>

      <div className="w-full space-y-3">
        {reels.map((reel, rIdx) => {
          const isLocked = Boolean(lockedSlots[rIdx]);
          const win = reel.winTile;

          return (
            <div
              key={rIdx}
              className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0c0e14]/95 px-2 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
            >
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {language === "de" ? `Karte #${rIdx + 1}` : `Slot #${rIdx + 1}`}
                </span>
                {isLocked ? (
                  <span
                    className="rounded-md px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider"
                    style={{
                      backgroundColor: `${win.accent}24`,
                      color: win.accent,
                      border: `1px solid ${win.accent}66`,
                    }}
                  >
                    {win.rarityName} · {win.rank ? `#${win.rank} ` : ""}
                    {win.name}
                    {win.finishSlug === "bommel" ? " · BOMMEL" : win.finishSlug === "holo" ? " · HOLO" : ""}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-slate-500">
                    {language === "de" ? "Dreht..." : "Spinning..."}
                  </span>
                )}
              </div>

              <div className="relative h-[126px] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#07080c]">
                <div
                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-20 -translate-x-1/2"
                  style={{ width: "3px" }}
                >
                  <div className="h-full w-full bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
                  <div className="absolute -top-0.5 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-amber-300" />
                  <div className="absolute -bottom-0.5 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[6px] border-b-[7px] border-x-transparent border-b-amber-300" />
                </div>

                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-[#07080c] via-[#07080c]/75 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-[#07080c] via-[#07080c]/75 to-transparent" />

                <div
                  ref={(el) => {
                    trackRefs.current[rIdx] = el;
                  }}
                  className="absolute top-2 bottom-2 left-1/2 flex will-change-transform"
                  style={{
                    gap: `${TILE_GAP}px`,
                    transform: `translate3d(-${reel.startOffsetPx}px, 0, 0)`,
                  }}
                >
                  {reel.tiles.map((tile, tIdx) => {
                    const isWinner = isLocked && tIdx === WIN_INDEX;
                    const imgSrc = tile.card ? thumbUrls[tile.card.id] : undefined;

                    return (
                      <div
                        key={tile.id}
                        className={`relative flex shrink-0 flex-col overflow-hidden rounded-xl border transition-all duration-200 ${
                          isWinner ? "z-10 scale-[1.03]" : isLocked ? "opacity-55" : ""
                        }`}
                        style={{
                          width: `${TILE_W}px`,
                          borderColor: isWinner ? tile.accent : "rgba(255,255,255,0.09)",
                          background:
                            tile.kind === "choice"
                              ? "linear-gradient(155deg, rgba(251,191,36,0.22), #151722 65%)"
                              : "linear-gradient(180deg, #191c27 0%, #101219 100%)",
                          boxShadow: isWinner ? `0 0 22px ${tile.accent}66` : undefined,
                        }}
                      >
                        <div className="relative flex-1 overflow-hidden bg-surface-950">
                          {tile.kind === "choice" ? (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1">
                              <span className="text-2xl font-black text-amber-300">★</span>
                              <span className="text-[9px] font-black uppercase tracking-widest text-amber-200">
                                CHOICE
                              </span>
                            </div>
                          ) : imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={tile.name}
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="h-full w-full bg-surface-900" />
                          )}

                          {tile.rank !== null && (
                            <span className="absolute left-1.5 top-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-300">
                              #{tile.rank}
                            </span>
                          )}

                          {(tile.finishSlug === "bommel" || tile.finishSlug === "holo") && (
                            <span
                              className={`absolute right-1.5 top-1 rounded px-1.5 py-0.5 font-mono text-[8px] font-black uppercase ${
                                tile.finishSlug === "bommel"
                                  ? "bg-rose-500 text-white"
                                  : "bg-cyan-400 text-surface-950"
                              }`}
                            >
                              {tile.finishSlug}
                            </span>
                          )}
                        </div>

                        <div
                          className="border-t px-2 py-1"
                          style={{
                            borderColor: `${tile.accent}55`,
                            backgroundColor: `${tile.accent}18`,
                          }}
                        >
                          <p className="truncate text-[10px] font-extrabold text-white">{tile.name}</p>
                        </div>

                        <div className="h-1.5 w-full" style={{ backgroundColor: tile.accent }} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {canSkip && (
        <button
          type="button"
          onClick={handleInstantFinish}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface-800 px-5 py-2 text-xs font-bold text-slate-100 hover:bg-surface-700"
        >
          <FastForward className="h-3.5 w-3.5" />
          {language === "de" ? "Überspringen" : "Skip"}
        </button>
      )}
    </div>
  );
}
