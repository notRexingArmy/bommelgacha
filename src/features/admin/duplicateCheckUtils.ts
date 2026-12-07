import type { CardRecord } from "@/types/domain";
import { hammingDistanceHex64 } from "./imagePipeline";

export const DUPLICATE_DETECTOR_ENABLED = false;
export const VISUAL_DUPLICATE_MAX_DISTANCE = 10;

const IGNORED_PAIRS_KEY = "bommel_ignored_dupe_pairs_v1";
const SCANNED_DHASHES_KEY = "bommel_scanned_dhashes_v1";
const scannedVisualHashMap = new Map<string, string>();
let persistTimer: number | null = null;

try {
  const raw = localStorage.getItem(SCANNED_DHASHES_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.length === 16) {
          scannedVisualHashMap.set(k, v);
        }
      }
    }
  }
} catch {
}

function schedulePersistScannedHashes(): void {
  if (persistTimer !== null) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    try {
      const obj: Record<string, string> = {};
      for (const [k, v] of scannedVisualHashMap.entries()) {
        obj[k] = v;
      }
      localStorage.setItem(SCANNED_DHASHES_KEY, JSON.stringify(obj));
    } catch {
    }
  }, 400);
}

export function clearScannedVisualHashes(): void {
  scannedVisualHashMap.clear();
  try {
    localStorage.removeItem(SCANNED_DHASHES_KEY);
  } catch {
  }
}

export function makeDuplicatePairKey(cardIdA: string, cardIdB: string): string {
  return cardIdA < cardIdB ? `${cardIdA}:${cardIdB}` : `${cardIdB}:${cardIdA}`;
}

export function getIgnoredDuplicatePairs(): Set<string> {
  try {
    const raw = localStorage.getItem(IGNORED_PAIRS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

export function ignoreDuplicatePair(cardIdA: string, cardIdB: string): void {
  const set = getIgnoredDuplicatePairs();
  set.add(makeDuplicatePairKey(cardIdA, cardIdB));
  localStorage.setItem(IGNORED_PAIRS_KEY, JSON.stringify(Array.from(set)));
}

export function clearIgnoredDuplicatePairs(): void {
  localStorage.removeItem(IGNORED_PAIRS_KEY);
}

export function getScannedVisualHashMap(): Map<string, string> {
  return scannedVisualHashMap;
}

export function setScannedVisualHash(cardId: string, dhash: string): void {
  if (dhash && dhash.length === 16) {
    scannedVisualHashMap.set(cardId, dhash);
    schedulePersistScannedHashes();
  }
}

export function getCardDHash(card: CardRecord): string | null {
  const fromScan = scannedVisualHashMap.get(card.id);
  if (fromScan) return fromScan;
  const meta = card.metadata as Record<string, unknown> | null;
  if (meta && typeof meta.image_dhash === "string" && meta.image_dhash.length === 16) {
    return meta.image_dhash;
  }
  return null;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export type DuplicateMatchReason = "exact_image" | "visual_image" | "same_name";

export interface UploadDuplicateMatch {
  card: CardRecord;
  reason: DuplicateMatchReason;
  similarityPct?: number;
}

export interface ExistingDuplicatePair {
  pairKey: string;
  reason: DuplicateMatchReason;
  similarityPct?: number;
  cardA: CardRecord;
  cardB: CardRecord;
}

export function findUploadDuplicates(
  candidate: {
    imageHash?: string | null;
    imageDHash?: string | null;
    name?: string | null;
    excludeCardId?: string | null;
  },
  catalogCards: CardRecord[],
  ignoredPairs?: Set<string>,
): UploadDuplicateMatch[] {
  if (!DUPLICATE_DETECTOR_ENABLED) return [];
  const ignored = ignoredPairs ?? getIgnoredDuplicatePairs();
  const matches: UploadDuplicateMatch[] = [];
  const seenIds = new Set<string>();
  const normName = candidate.name ? normalizeName(candidate.name) : "";

  for (const card of catalogCards) {
    if (card.status !== "active") continue;
    if (candidate.excludeCardId && card.id === candidate.excludeCardId) continue;
    if (candidate.excludeCardId && ignored.has(makeDuplicatePairKey(candidate.excludeCardId, card.id))) {
      continue;
    }

    if (candidate.imageHash && card.image_hash && card.image_hash === candidate.imageHash) {
      seenIds.add(card.id);
      matches.push({ card, reason: "exact_image", similarityPct: 100 });
      continue;
    }

    if (candidate.imageDHash && candidate.imageDHash.length === 16) {
      const existingDHash = getCardDHash(card);
      if (existingDHash) {
        const dist = hammingDistanceHex64(candidate.imageDHash, existingDHash);
        if (dist <= VISUAL_DUPLICATE_MAX_DISTANCE) {
          seenIds.add(card.id);
          matches.push({
            card,
            reason: "visual_image",
            similarityPct: Math.round(((64 - dist) / 64) * 100),
          });
          continue;
        }
      }
    }

    if (normName && normalizeName(card.name) === normName && !seenIds.has(card.id)) {
      seenIds.add(card.id);
      matches.push({ card, reason: "same_name" });
    }
  }

  return matches;
}

export function findExistingCatalogDuplicates(
  catalogCards: CardRecord[],
  ignoredPairs?: Set<string>,
): ExistingDuplicatePair[] {
  if (!DUPLICATE_DETECTOR_ENABLED) return [];
  const ignored = ignoredPairs ?? getIgnoredDuplicatePairs();
  const active = catalogCards
    .filter((c) => c.status === "active")
    .sort((a, b) => a.rank - b.rank);
  const pairs: ExistingDuplicatePair[] = [];
  const seenPairs = new Set<string>();

  const pushPair = (
    a: CardRecord,
    b: CardRecord,
    reason: DuplicateMatchReason,
    similarityPct?: number,
  ) => {
    const key = makeDuplicatePairKey(a.id, b.id);
    if (seenPairs.has(key) || ignored.has(key)) return;
    seenPairs.add(key);
    const [cardA, cardB] = a.rank <= b.rank ? [a, b] : [b, a];
    pairs.push({ pairKey: key, reason, similarityPct, cardA, cardB });
  };

  const byHash = new Map<string, CardRecord[]>();
  for (const c of active) {
    if (!c.image_hash || c.image_hash === "preview") continue;
    const list = byHash.get(c.image_hash) ?? [];
    list.push(c);
    byHash.set(c.image_hash, list);
  }
  for (const list of byHash.values()) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        pushPair(list[i], list[j], "exact_image", 100);
      }
    }
  }

  const withDHash = active
    .map((c) => ({ card: c, dhash: getCardDHash(c) }))
    .filter((x): x is { card: CardRecord; dhash: string } => Boolean(x.dhash));

  for (let i = 0; i < withDHash.length; i += 1) {
    for (let j = i + 1; j < withDHash.length; j += 1) {
      const dist = hammingDistanceHex64(withDHash[i].dhash, withDHash[j].dhash);
      if (dist <= VISUAL_DUPLICATE_MAX_DISTANCE) {
        pushPair(
          withDHash[i].card,
          withDHash[j].card,
          "visual_image",
          Math.round(((64 - dist) / 64) * 100),
        );
      }
    }
  }

  const byName = new Map<string, CardRecord[]>();
  for (const c of active) {
    const key = normalizeName(c.name);
    if (!key) continue;
    const list = byName.get(key) ?? [];
    list.push(c);
    byName.set(key, list);
  }
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        pushPair(list[i], list[j], "same_name");
      }
    }
  }

  return pairs;
}
