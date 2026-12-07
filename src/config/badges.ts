import type { AppLanguage, BadgeMetal, CustomBadgeMetricType, CustomBadgeRecord, UserBadgeProgress } from "@/types/domain";
export type { BadgeMetal };

export type BadgeShape = "circle" | "shield" | "octagon" | "hexagon" | "diamond" | "burst" | "rounded" | "pentagon";
export type BadgeIconKind =
  | "cards"
  | "crown"
  | "trophy"
  | "copy"
  | "sparkle"
  | "diamond"
  | "glitch"
  | "holo_star"
  | "bommel_star"
  | "pack"
  | "trade"
  | "cloud"
  | "flame"
  | "recycle"
  | "bug"
  | "bolt"
  | "heart"
  | "shield"
  | "sword"
  | "gem"
  | "dice"
  | "gift"
  | "coin"
  | "clock"
  | "eye"
  | "ghost"
  | "skull"
  | "rocket"
  | "moon"
  | "sun"
  | "snowflake"
  | "clover"
  | "music"
  | "wand"
  | "key"
  | "target"
  | "medal"
  | "infinity"
  | "paw"
  | "magnet";

export const BADGE_SHAPES: BadgeShape[] = [
  "shield",
  "circle",
  "octagon",
  "hexagon",
  "diamond",
  "burst",
  "rounded",
  "pentagon",
];

export const BADGE_ICONS: BadgeIconKind[] = [
  "sparkle",
  "trophy",
  "crown",
  "cards",
  "diamond",
  "holo_star",
  "bommel_star",
  "pack",
  "trade",
  "flame",
  "copy",
  "glitch",
  "cloud",
  "recycle",
  "bug",
  "bolt",
  "heart",
  "shield",
  "sword",
  "gem",
  "dice",
  "gift",
  "coin",
  "clock",
  "eye",
  "ghost",
  "skull",
  "rocket",
  "moon",
  "sun",
  "snowflake",
  "clover",
  "music",
  "wand",
  "key",
  "target",
  "medal",
  "infinity",
  "paw",
  "magnet",
];

export const BADGE_ICON_LABELS: Record<BadgeIconKind, { de: string; en: string }> = {
  sparkle: { de: "Funkeln", en: "Sparkle" },
  trophy: { de: "Pokal", en: "Trophy" },
  crown: { de: "Krone", en: "Crown" },
  cards: { de: "Karten", en: "Cards" },
  diamond: { de: "Diamant", en: "Diamond" },
  holo_star: { de: "Holo-Stern", en: "Holo Star" },
  bommel_star: { de: "Bommel-Stern", en: "Bommel Star" },
  pack: { de: "Booster-Pack", en: "Pack" },
  trade: { de: "Tausch-Pfeile", en: "Trade Arrows" },
  flame: { de: "Flamme", en: "Flame" },
  copy: { de: "Duplikat", en: "Duplicate" },
  glitch: { de: "Glitch-Kristall", en: "Glitch Gem" },
  cloud: { de: "Regenwolke", en: "Rain Cloud" },
  recycle: { de: "Recycling", en: "Recycle" },
  bug: { de: "Käfer", en: "Bug" },
  bolt: { de: "Blitz", en: "Bolt" },
  heart: { de: "Herz", en: "Heart" },
  shield: { de: "Schild", en: "Shield" },
  sword: { de: "Schwert", en: "Sword" },
  gem: { de: "Edelstein", en: "Faceted Gem" },
  dice: { de: "Würfel", en: "Dice" },
  gift: { de: "Geschenk", en: "Gift" },
  coin: { de: "Münze", en: "Coin" },
  clock: { de: "Uhr / Zeit", en: "Clock" },
  eye: { de: "Auge", en: "Eye" },
  ghost: { de: "Geist", en: "Ghost" },
  skull: { de: "Totenkopf", en: "Skull" },
  rocket: { de: "Rakete", en: "Rocket" },
  moon: { de: "Mondsichel", en: "Moon" },
  sun: { de: "Sonne", en: "Sun" },
  snowflake: { de: "Schneeflocke", en: "Snowflake" },
  clover: { de: "Kleeblatt", en: "Clover" },
  music: { de: "Musiknote", en: "Music" },
  wand: { de: "Zauberstab", en: "Magic Wand" },
  key: { de: "Schlüssel", en: "Key" },
  target: { de: "Zielscheibe", en: "Target" },
  medal: { de: "Medaille", en: "Medal" },
  infinity: { de: "Unendlich", en: "Infinity" },
  paw: { de: "Pfote", en: "Paw" },
  magnet: { de: "Magnet", en: "Magnet" },
};

export const BADGE_METALS: BadgeMetal[] = [
  "iron",
  "copper",
  "bronze",
  "brass",
  "silver",
  "steel",
  "platinum",
  "pearl",
  "amber",
  "gold",
  "sunset",
  "rose",
  "crimson",
  "ruby",
  "magenta",
  "amethyst",
  "indigo",
  "sapphire",
  "cobalt",
  "cyan",
  "teal",
  "jade",
  "emerald",
  "lime",
  "obsidian",
  "prismatic",
  "aurora",
];

export const BADGE_METAL_STOPS: Record<BadgeMetal, [string, string, string]> = {
  iron: ["#94a3b8", "#64748b", "#334155"],
  copper: ["#fdba74", "#c2410c", "#7c2d12"],
  bronze: ["#f5b98b", "#c67642", "#693518"],
  brass: ["#fde047", "#ca8a04", "#713f12"],
  silver: ["#f1f5f9", "#94a3b8", "#334155"],
  steel: ["#cbd5e1", "#475569", "#1e293b"],
  platinum: ["#e0f2fe", "#cbd5e1", "#475569"],
  pearl: ["#fff7ed", "#e2e8f0", "#94a3b8"],
  amber: ["#fde68a", "#f59e0b", "#b45309"],
  gold: ["#fef08a", "#eab308", "#854d0e"],
  sunset: ["#fed7aa", "#f97316", "#be185d"],
  rose: ["#fecdd3", "#fb7185", "#be123c"],
  crimson: ["#fca5a5", "#dc2626", "#7f1d1d"],
  ruby: ["#fda4af", "#e11d48", "#881337"],
  magenta: ["#f5d0fe", "#d946ef", "#86198f"],
  amethyst: ["#e9d5ff", "#a855f7", "#581c87"],
  indigo: ["#c7d2fe", "#6366f1", "#312e81"],
  sapphire: ["#93c5fd", "#2563eb", "#1e3a8a"],
  cobalt: ["#bae6fd", "#0284c7", "#0c4a6e"],
  cyan: ["#a5f3fc", "#06b6d4", "#155e75"],
  teal: ["#99f6e4", "#14b8a6", "#115e59"],
  jade: ["#bbf7d0", "#22c55e", "#14532d"],
  emerald: ["#a7f3d0", "#10b981", "#064e3b"],
  lime: ["#ecfccb", "#84cc16", "#3f6212"],
  obsidian: ["#64748b", "#1e293b", "#090d16"],
  prismatic: ["#fde047", "#ec4899", "#38bdf8"],
  aurora: ["#86efac", "#38bdf8", "#e879f9"],
};

export const BADGE_METAL_LABELS: Record<BadgeMetal, { de: string; en: string }> = {
  iron: { de: "Eisen", en: "Iron" },
  copper: { de: "Kupfer", en: "Copper" },
  bronze: { de: "Bronze", en: "Bronze" },
  brass: { de: "Messing", en: "Brass" },
  silver: { de: "Silber", en: "Silver" },
  steel: { de: "Stahl", en: "Steel" },
  platinum: { de: "Platin", en: "Platinum" },
  pearl: { de: "Perle", en: "Pearl" },
  amber: { de: "Bernstein", en: "Amber" },
  gold: { de: "Gold", en: "Gold" },
  sunset: { de: "Sonnenuntergang", en: "Sunset" },
  rose: { de: "Rosé", en: "Rose" },
  crimson: { de: "Karminrot", en: "Crimson" },
  ruby: { de: "Rubin", en: "Ruby" },
  magenta: { de: "Magenta", en: "Magenta" },
  amethyst: { de: "Amethyst", en: "Amethyst" },
  indigo: { de: "Indigo", en: "Indigo" },
  sapphire: { de: "Saphir", en: "Sapphire" },
  cobalt: { de: "Kobalt", en: "Cobalt" },
  cyan: { de: "Cyan", en: "Cyan" },
  teal: { de: "Türkis", en: "Teal" },
  jade: { de: "Jade", en: "Jade" },
  emerald: { de: "Smaragd", en: "Emerald" },
  lime: { de: "Limette", en: "Lime" },
  obsidian: { de: "Obsidian", en: "Obsidian" },
  prismatic: { de: "Prisma", en: "Prismatic" },
  aurora: { de: "Aurora", en: "Aurora" },
};

export const CUSTOM_BADGE_METRICS: Array<{
  id: CustomBadgeMetricType;
  labelDe: string;
  labelEn: string;
  lowerIsBetter?: boolean;
}> = [
  { id: "manual", labelDe: "Manuell (nur durch Admin vergeben)", labelEn: "Manual (Admin-granted only)" },
  { id: "unique_cards", labelDe: "Verschiedene Karten", labelEn: "Unique Cards Owned" },
  { id: "packs_opened", labelDe: "Packs geöffnet", labelEn: "Packs Opened" },
  { id: "trades_done", labelDe: "Tausche abgeschlossen", labelEn: "Trades Completed" },
  { id: "holo_unique", labelDe: "Einzigartige Holo-Karten", labelEn: "Unique Holo Cards" },
  { id: "bommel_unique", labelDe: "Einzigartige Bommel-Karten", labelEn: "Unique Bommel Cards" },
  { id: "login_streak", labelDe: "Beste Login-Serie (Tage)", labelEn: "Best Login Streak (Days)" },
  { id: "dismantled_total", labelDe: "Karten zerlegt", labelEn: "Cards Dismantled" },
  { id: "max_dupes", labelDe: "Meiste Duplikate einer Karte", labelEn: "Max Duplicates of One Card" },
  { id: "top50_unique", labelDe: "Top-50-Karten im Besitz", labelEn: "Unique Top-50 Cards Owned" },
  { id: "dry_streak_no_epic", labelDe: "Packs ohne Episch+ in Folge", labelEn: "Dry Streak (No Epic+)" },
  { id: "dry_streak_no_rare", labelDe: "Packs ohne Selten+ in Folge", labelEn: "Dry Streak (No Rare+)" },
  { id: "best_rank", labelDe: "Bester Karten-Rang (<= Ziel)", labelEn: "Best Card Rank (<= target)", lowerIsBetter: true },
  { id: "best_self_pull_sort", labelDe: "Seltenster Eigen-Pull SortOrder (<= Ziel)", labelEn: "Best Self Pull Rarity Order (<= target)", lowerIsBetter: true },
  { id: "best_holo_sort", labelDe: "Seltenster Holo SortOrder (<= Ziel)", labelEn: "Best Holo Rarity Order (<= target)", lowerIsBetter: true },
  { id: "best_bommel_sort", labelDe: "Seltenster Bommel SortOrder (<= Ziel)", labelEn: "Best Bommel Rarity Order (<= target)", lowerIsBetter: true },
];

export interface LocalizedBadgeText {
  en: string;
  de: string;
}

export interface BadgeTierDef {
  tier: number;
  key: string;
  name: LocalizedBadgeText;
  description: LocalizedBadgeText;
  pill?: string;
  target?: number;
  metal: BadgeMetal;
}

export interface BadgeFamilyDef {
  id: string;
  label: LocalizedBadgeText;
  shape: BadgeShape;
  icon: BadgeIconKind;
  metricType?: CustomBadgeMetricType;
  manualOnly?: boolean;
  tiers: BadgeTierDef[];
  getProgress?: (progress: UserBadgeProgress, tier: BadgeTierDef) => { current: number; target: number } | null;
}

export interface BadgeMetricDetail {
  targetLabelDe: string;
  targetLabelEn: string;
  supportsAllTarget?: boolean;
  formatDescDe: (target: number) => string;
  formatDescEn: (target: number) => string;
}

export const BADGE_METRIC_DETAILS: Record<CustomBadgeMetricType, BadgeMetricDetail> = {
  manual: {
    targetLabelDe: "Manuelle Vergabe",
    targetLabelEn: "Manual Grant",
    formatDescDe: () => "Wird manuell von einem Admin verliehen",
    formatDescEn: () => "Manually granted by an admin",
  },
  unique_cards: {
    targetLabelDe: "Verschiedene Karten",
    targetLabelEn: "Unique Cards Required",
    supportsAllTarget: true,
    formatDescDe: (n) => (n === -1 ? "Besitze jede Karte im Index" : `Besitze ${n} verschiedene Karten`),
    formatDescEn: (n) => (n === -1 ? "Own every card in the index" : `Own ${n} different cards`),
  },
  packs_opened: {
    targetLabelDe: "Benötigte Packs",
    targetLabelEn: "Packs Opened Required",
    formatDescDe: (n) => `Öffne ${n.toLocaleString("de-DE")} Packs`,
    formatDescEn: (n) => `Open ${n.toLocaleString("en-US")} packs`,
  },
  trades_done: {
    targetLabelDe: "Abgeschlossene Tausche",
    targetLabelEn: "Trades Completed Required",
    formatDescDe: (n) => `Schließe ${n} ${n === 1 ? "Handel" : "Handelsgeschäfte"} ab`,
    formatDescEn: (n) => `Complete ${n} ${n === 1 ? "trade" : "trades"}`,
  },
  holo_unique: {
    targetLabelDe: "Einzigartige Holo-Karten",
    targetLabelEn: "Unique Holo Cards Required",
    supportsAllTarget: true,
    formatDescDe: (n) =>
      n === -1 ? "Besitze jede Karte als Holo" : `Besitze ${n} verschiedene Holo-Karten`,
    formatDescEn: (n) => (n === -1 ? "Own every card in Holo" : `Own ${n} unique holo cards`),
  },
  bommel_unique: {
    targetLabelDe: "Einzigartige Bommel-Karten",
    targetLabelEn: "Unique Bommel Cards Required",
    supportsAllTarget: true,
    formatDescDe: (n) =>
      n === -1 ? "Besitze jede Karte als Bommel" : `Besitze ${n} verschiedene Bommel-Karten`,
    formatDescEn: (n) => (n === -1 ? "Own every card in Bommel" : `Own ${n} unique Bommel cards`),
  },
  login_streak: {
    targetLabelDe: "Login-Serie (Tage)",
    targetLabelEn: "Login Streak Days",
    formatDescDe: (n) => `Erreiche eine ${n}-Tage-Login-Serie`,
    formatDescEn: (n) => `Reach a ${n}-day login streak`,
  },
  dismantled_total: {
    targetLabelDe: "Zerlegte Karten",
    targetLabelEn: "Cards Dismantled Required",
    formatDescDe: (n) => `Zerlege ${n.toLocaleString("de-DE")} ${n === 1 ? "Karte" : "Karten"}`,
    formatDescEn: (n) => `Dismantle ${n.toLocaleString("en-US")} ${n === 1 ? "card" : "cards"}`,
  },
  max_dupes: {
    targetLabelDe: "Kopien derselben Karte",
    targetLabelEn: "Same Card Copies Required",
    formatDescDe: (n) => `Besitze ${n} Kopien derselben Karte`,
    formatDescEn: (n) => `Own ${n} copies of the same card`,
  },
  top50_unique: {
    targetLabelDe: "Verschiedene Top-50-Karten",
    targetLabelEn: "Unique Top-50 Cards",
    formatDescDe: (n) => `Besitze ${n} verschiedene Top-50-Karten`,
    formatDescEn: (n) => `Own ${n} different Top 50 cards`,
  },
  dry_streak_no_epic: {
    targetLabelDe: "Packs ohne Episch+ in Folge",
    targetLabelEn: "Packs Without Epic+",
    formatDescDe: (n) => `Öffne ${n} Packs in Folge ohne Episch oder besser`,
    formatDescEn: (n) => `Open ${n} packs in a row without an Epic or better`,
  },
  dry_streak_no_rare: {
    targetLabelDe: "Packs ohne Selten+ in Folge",
    targetLabelEn: "Packs Without Rare+",
    formatDescDe: (n) => `Öffne ${n} Packs in Folge ohne Selten oder besser`,
    formatDescEn: (n) => `Open ${n} packs in a row without a Rare or better`,
  },
  best_rank: {
    targetLabelDe: "Max. Karten-Rang (<=)",
    targetLabelEn: "Card Rank Threshold (<=)",
    formatDescDe: (n) => (n === 1 ? "Besitze die #1-Karte" : `Besitze eine Karte aus den Top ${n}`),
    formatDescEn: (n) => (n === 1 ? "Own the #1 ranked card" : `Own a card ranked #${n} or higher`),
  },
  best_self_pull_sort: {
    targetLabelDe: "Max. Seltenheits-Stufe (<=)",
    targetLabelEn: "Rarity SortOrder (<=)",
    formatDescDe: (n) => `Ziehe selbst eine Karte bis Seltenheits-Rang ${n}`,
    formatDescEn: (n) => `Pull a card with rarity order #${n} or rarer`,
  },
  best_holo_sort: {
    targetLabelDe: "Max. Holo-Seltenheits-Stufe (<=)",
    targetLabelEn: "Holo Rarity Order (<=)",
    formatDescDe: (n) => `Besitze eine Holo-Karte bis Seltenheits-Rang ${n}`,
    formatDescEn: (n) => `Own a Holo card with rarity order #${n} or rarer`,
  },
  best_bommel_sort: {
    targetLabelDe: "Max. Bommel-Seltenheits-Stufe (<=)",
    targetLabelEn: "Bommel Rarity Order (<=)",
    formatDescDe: (n) => `Besitze eine Bommel-Karte bis Seltenheits-Rang ${n}`,
    formatDescEn: (n) => `Own a Bommel card with rarity order #${n} or rarer`,
  },
};

export function pickBadgeText(text: LocalizedBadgeText, lang: AppLanguage): string {
  return lang === "de" ? text.de : text.en;
}

export const BADGE_FAMILIES: BadgeFamilyDef[] = [
  {
    id: "collection",
    label: { en: "Collection", de: "Sammlung" },
    shape: "circle",
    icon: "cards",
    metricType: "unique_cards",
    tiers: [
      { tier: 1, key: "collection:1", name: { en: "Getting Started", de: "Erste Schritte" }, description: { en: "Own 10 different cards", de: "Besitze 10 verschiedene Karten" }, pill: "10", target: 10, metal: "bronze" },
      { tier: 2, key: "collection:2", name: { en: "Collector", de: "Sammler" }, description: { en: "Own 50 different cards", de: "Besitze 50 verschiedene Karten" }, pill: "50", target: 50, metal: "silver" },
      { tier: 3, key: "collection:3", name: { en: "Archivist", de: "Archivar" }, description: { en: "Own 100 different cards", de: "Besitze 100 verschiedene Karten" }, pill: "100", target: 100, metal: "platinum" },
      { tier: 4, key: "collection:4", name: { en: "Curator", de: "Kurator" }, description: { en: "Own 250 different cards", de: "Besitze 250 verschiedene Karten" }, pill: "250", target: 250, metal: "gold" },
      { tier: 5, key: "collection:5", name: { en: "Hoarder", de: "Horter" }, description: { en: "Own 400 different cards", de: "Besitze 400 verschiedene Karten" }, pill: "400", target: 400, metal: "ruby" },
      { tier: 6, key: "collection:6", name: { en: "Completionist", de: "Vollständig" }, description: { en: "Own every card in the index", de: "Besitze jede Karte im Index" }, pill: "ALL", target: -1, metal: "aurora" },
    ],
    getProgress: (p, t) => ({
      current: p.unique_cards,
      target: t.target === -1 || t.tier === 6 ? Math.max(1, p.total_active_cards) : (t.target ?? 1),
    }),
  },
  {
    id: "top_owner",
    label: { en: "Top Rank Owner", de: "Top-Rang-Besitzer" },
    shape: "shield",
    icon: "trophy",
    metricType: "best_rank",
    tiers: [
      { tier: 1, key: "top_owner:1", name: { en: "Top 50 Owner", de: "Top-50-Besitzer" }, description: { en: "Own a card ranked #50 or higher", de: "Besitze eine Karte aus den Top 50" }, pill: "50", target: 50, metal: "bronze" },
      { tier: 2, key: "top_owner:2", name: { en: "Top 25 Owner", de: "Top-25-Besitzer" }, description: { en: "Own a card ranked #25 or higher", de: "Besitze eine Karte aus den Top 25" }, pill: "25", target: 25, metal: "silver" },
      { tier: 3, key: "top_owner:3", name: { en: "Top 10 Owner", de: "Top-10-Besitzer" }, description: { en: "Own a card ranked #10 or higher", de: "Besitze eine Karte aus den Top 10" }, pill: "10", target: 10, metal: "platinum" },
      { tier: 4, key: "top_owner:4", name: { en: "Top 5 Owner", de: "Top-5-Besitzer" }, description: { en: "Own a card ranked #5 or higher", de: "Besitze eine Karte aus den Top 5" }, pill: "5", target: 5, metal: "gold" },
      { tier: 5, key: "top_owner:5", name: { en: "Top 1 Owner", de: "Top-1-Besitzer" }, description: { en: "Own the #1 ranked card", de: "Besitze die #1-Karte" }, pill: "#1", target: 1, metal: "aurora" },
    ],
  },
  {
    id: "top50_set",
    label: { en: "Top 50 Collector", de: "Top-50-Sammler" },
    shape: "shield",
    icon: "crown",
    metricType: "top50_unique",
    tiers: [
      { tier: 1, key: "top50_set:1", name: { en: "Elite Five", de: "Elite Fünf" }, description: { en: "Own 5 different Top 50 cards", de: "Besitze 5 verschiedene Top-50-Karten" }, pill: "5", target: 5, metal: "bronze" },
      { tier: 2, key: "top50_set:2", name: { en: "Elite Ten", de: "Elite Zehn" }, description: { en: "Own 10 different Top 50 cards", de: "Besitze 10 verschiedene Top-50-Karten" }, pill: "10", target: 10, metal: "silver" },
      { tier: 3, key: "top50_set:3", name: { en: "Top 50 Halfway", de: "Top 50 Halbzeit" }, description: { en: "Own 25 different Top 50 cards", de: "Besitze 25 verschiedene Top-50-Karten" }, pill: "½", target: 25, metal: "gold" },
      { tier: 4, key: "top50_set:4", name: { en: "Top 50 Complete", de: "Top 50 Komplett" }, description: { en: "Own all 50 Top 50 cards", de: "Besitze alle 50 Top-50-Karten" }, pill: "50", target: 50, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.top50_unique, target: t.target ?? 50 }),
  },
  {
    id: "dupes",
    label: { en: "Duplicate Stacker", de: "Duplikat-Sammler" },
    shape: "octagon",
    icon: "copy",
    metricType: "max_dupes",
    tiers: [
      { tier: 1, key: "dupes:1", name: { en: "Stockpile", de: "Vorrat" }, description: { en: "Own 5 copies of the same card", de: "Besitze 5 Kopien derselben Karte" }, pill: "×5", target: 5, metal: "bronze" },
      { tier: 2, key: "dupes:2", name: { en: "Copycat", de: "Nachahmer" }, description: { en: "Own 10 copies of the same card", de: "Besitze 10 Kopien derselben Karte" }, pill: "×10", target: 10, metal: "silver" },
      { tier: 3, key: "dupes:3", name: { en: "Absorbed", de: "Vertieft" }, description: { en: "Own 25 copies of the same card", de: "Besitze 25 Kopien derselben Karte" }, pill: "×25", target: 25, metal: "gold" },
      { tier: 4, key: "dupes:4", name: { en: "Obsessed", de: "Besessen" }, description: { en: "Own 50 copies of the same card", de: "Besitze 50 Kopien derselben Karte" }, pill: "×50", target: 50, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.max_dupes, target: t.target ?? 50 }),
  },
  {
    id: "self_pull",
    label: { en: "Rare Puller", de: "Seltener Zieher" },
    shape: "hexagon",
    icon: "sparkle",
    metricType: "best_self_pull_sort",
    tiers: [
      { tier: 1, key: "self_pull:1", name: { en: "Epic Pull", de: "Epischer Zug" }, description: { en: "Pull an Epic or rarer card from a pack", de: "Ziehe selbst eine Epische oder seltenere Karte" }, target: 6, metal: "bronze" },
      { tier: 2, key: "self_pull:2", name: { en: "Thumbnail Pull", de: "Thumbnail-Zug" }, description: { en: "Pull a Thumbnail or rarer card from a pack", de: "Ziehe selbst eine Thumbnail- oder seltenere Karte" }, target: 5, metal: "silver" },
      { tier: 3, key: "self_pull:3", name: { en: "Legendary Pull", de: "Legendärer Zug" }, description: { en: "Pull a Legendary or rarer card from a pack", de: "Ziehe selbst eine Legendäre oder seltenere Karte" }, target: 4, metal: "gold" },
      { tier: 4, key: "self_pull:4", name: { en: "Mythical Pull", de: "Mythischer Zug" }, description: { en: "Pull a Mythical or rarer card from a pack", de: "Ziehe selbst eine Mythische oder seltenere Karte" }, target: 3, metal: "ruby" },
      { tier: 5, key: "self_pull:5", name: { en: "Special Edition Pull", de: "Sonderausgabe-Zug" }, description: { en: "Pull a Special Edition or rarer card from a pack", de: "Ziehe selbst eine Sonderausgabe oder seltenere Karte" }, target: 2, metal: "emerald" },
      { tier: 6, key: "self_pull:6", name: { en: "Divine Pull", de: "Göttlicher Zug" }, description: { en: "Pull a Divine card from a pack", de: "Ziehe selbst eine Göttliche Karte" }, target: 1, metal: "aurora" },
    ],
  },
  {
    id: "holo_unique",
    label: { en: "Holo Collector", de: "Holo-Sammler" },
    shape: "diamond",
    icon: "diamond",
    metricType: "holo_unique",
    tiers: [
      { tier: 1, key: "holo_unique:1", name: { en: "Shiny", de: "Glänzend" }, description: { en: "Own a holo card", de: "Besitze eine Holo-Karte" }, metal: "bronze", target: 1 },
      { tier: 2, key: "holo_unique:2", name: { en: "Prism", de: "Prisma" }, description: { en: "Own 10 unique holo cards", de: "Besitze 10 verschiedene Holo-Karten" }, pill: "10", target: 10, metal: "silver" },
      { tier: 3, key: "holo_unique:3", name: { en: "Spectrum", de: "Spektrum" }, description: { en: "Own 50 unique holo cards", de: "Besitze 50 verschiedene Holo-Karten" }, pill: "50", target: 50, metal: "platinum" },
      { tier: 4, key: "holo_unique:4", name: { en: "Kaleidoscope", de: "Kaleidoskop" }, description: { en: "Own 100 unique holo cards", de: "Besitze 100 verschiedene Holo-Karten" }, pill: "100", target: 100, metal: "gold" },
      { tier: 5, key: "holo_unique:5", name: { en: "Aurora", de: "Aurora" }, description: { en: "Own 250 unique holo cards", de: "Besitze 250 verschiedene Holo-Karten" }, pill: "250", target: 250, metal: "emerald" },
      { tier: 6, key: "holo_unique:6", name: { en: "Supernova", de: "Supernova" }, description: { en: "Own every card in Holo", de: "Besitze jede Karte als Holo" }, pill: "ALL", target: -1, metal: "aurora" },
    ],
    getProgress: (p, t) => ({
      current: p.holo_unique,
      target: t.target === -1 || t.tier === 6 ? Math.max(1, p.total_active_cards) : (t.target ?? 1),
    }),
  },
  {
    id: "bommel_unique",
    label: { en: "Bommel Collector", de: "Bommel-Sammler" },
    shape: "diamond",
    icon: "glitch",
    metricType: "bommel_unique",
    tiers: [
      { tier: 1, key: "bommel_unique:1", name: { en: "Bro", de: "Bro" }, description: { en: "Own a Bommel card", de: "Besitze eine Bommel-Karte" }, target: 1, metal: "bronze" },
      { tier: 2, key: "bommel_unique:2", name: { en: "Cousin Lover", de: "Cousinen Liebhaber" }, description: { en: "Own 10 unique Bommel cards", de: "Besitze 10 verschiedene Bommel-Karten" }, pill: "10", target: 10, metal: "silver" },
      { tier: 3, key: "bommel_unique:3", name: { en: "You Learn to Sail on Old Ships", de: "Auf Alten Schiffen lernt man Segeln" }, description: { en: "Own 50 unique Bommel cards", de: "Besitze 50 verschiedene Bommel-Karten" }, pill: "50", target: 50, metal: "platinum" },
      { tier: 4, key: "bommel_unique:4", name: { en: "€10,000 Project", de: "10.000€ Projekt" }, description: { en: "Own 100 unique Bommel cards", de: "Besitze 100 verschiedene Bommel-Karten" }, pill: "100", target: 100, metal: "gold" },
      { tier: 5, key: "bommel_unique:5", name: { en: "Green Pixel", de: "Grüner Pixel" }, description: { en: "Own 250 unique Bommel cards", de: "Besitze 250 verschiedene Bommel-Karten" }, pill: "250", target: 250, metal: "ruby" },
      { tier: 6, key: "bommel_unique:6", name: { en: "Beckeradsdellen 42 Resident", de: "Beckeradsdellen 42 Anwohner" }, description: { en: "Own every card in Bommel", de: "Besitze jede Karte als Bommel" }, pill: "ALL", target: -1, metal: "aurora" },
    ],
    getProgress: (p, t) => ({
      current: p.bommel_unique,
      target: t.target === -1 || t.tier === 6 ? Math.max(1, p.total_active_cards) : (t.target ?? 1),
    }),
  },
  {
    id: "holo_rarity",
    label: { en: "Holo Rarity", de: "Holo-Seltenheit" },
    shape: "diamond",
    icon: "holo_star",
    metricType: "best_holo_sort",
    tiers: [
      { tier: 1, key: "holo_rarity:1", name: { en: "Common Holo", de: "Gewöhnlicher Holo" }, description: { en: "Own a Common (or rarer) Holo card", de: "Besitze eine Gewöhnliche (oder seltenere) Holo-Karte" }, target: 9, metal: "bronze" },
      { tier: 2, key: "holo_rarity:2", name: { en: "Uncommon Holo", de: "Ungewöhnlicher Holo" }, description: { en: "Own an Uncommon (or rarer) Holo card", de: "Besitze eine Ungewöhnliche (oder seltenere) Holo-Karte" }, target: 8, metal: "bronze" },
      { tier: 3, key: "holo_rarity:3", name: { en: "Rare Holo", de: "Seltener Holo" }, description: { en: "Own a Rare (or rarer) Holo card", de: "Besitze eine Seltene (oder seltenere) Holo-Karte" }, target: 7, metal: "silver" },
      { tier: 4, key: "holo_rarity:4", name: { en: "Epic Holo", de: "Epischer Holo" }, description: { en: "Own an Epic (or rarer) Holo card", de: "Besitze eine Epische (oder seltenere) Holo-Karte" }, target: 6, metal: "platinum" },
      { tier: 5, key: "holo_rarity:5", name: { en: "Thumbnail Holo", de: "Thumbnail-Holo" }, description: { en: "Own a Thumbnail (or rarer) Holo card", de: "Besitze eine Thumbnail- (oder seltenere) Holo-Karte" }, target: 5, metal: "ruby" },
      { tier: 6, key: "holo_rarity:6", name: { en: "Legendary Holo", de: "Legendärer Holo" }, description: { en: "Own a Legendary (or rarer) Holo card", de: "Besitze eine Legendäre (oder seltenere) Holo-Karte" }, target: 4, metal: "gold" },
      { tier: 7, key: "holo_rarity:7", name: { en: "Mythical Holo", de: "Mythischer Holo" }, description: { en: "Own a Mythical (or rarer) Holo card", de: "Besitze eine Mythische (oder seltenere) Holo-Karte" }, target: 3, metal: "ruby" },
      { tier: 8, key: "holo_rarity:8", name: { en: "Special Edition Holo", de: "Sonderausgabe-Holo" }, description: { en: "Own a Special Edition (or rarer) Holo card", de: "Besitze eine Sonderausgabe- (oder seltenere) Holo-Karte" }, target: 2, metal: "emerald" },
      { tier: 9, key: "holo_rarity:9", name: { en: "Divine Holo", de: "Göttlicher Holo" }, description: { en: "Own a Divine Holo card", de: "Besitze eine Göttliche Holo-Karte" }, target: 1, metal: "aurora" },
    ],
  },
  {
    id: "bommel_rarity",
    label: { en: "Bommel Rarity", de: "Bommel-Seltenheit" },
    shape: "diamond",
    icon: "bommel_star",
    metricType: "best_bommel_sort",
    tiers: [
      { tier: 1, key: "bommel_rarity:1", name: { en: "Common Bommel", de: "Gewöhnlicher Bommel" }, description: { en: "Own a Common (or rarer) Bommel card", de: "Besitze eine Gewöhnliche (oder seltenere) Bommel-Karte" }, target: 9, metal: "bronze" },
      { tier: 2, key: "bommel_rarity:2", name: { en: "Uncommon Bommel", de: "Ungewöhnlicher Bommel" }, description: { en: "Own an Uncommon (or rarer) Bommel card", de: "Besitze eine Ungewöhnliche (oder seltenere) Bommel-Karte" }, target: 8, metal: "bronze" },
      { tier: 3, key: "bommel_rarity:3", name: { en: "Rare Bommel", de: "Seltener Bommel" }, description: { en: "Own a Rare (or rarer) Bommel card", de: "Besitze eine Seltene (oder seltenere) Bommel-Karte" }, target: 7, metal: "silver" },
      { tier: 4, key: "bommel_rarity:4", name: { en: "Epic Bommel", de: "Epischer Bommel" }, description: { en: "Own an Epic (or rarer) Bommel card", de: "Besitze eine Epische (oder seltenere) Bommel-Karte" }, target: 6, metal: "platinum" },
      { tier: 5, key: "bommel_rarity:5", name: { en: "Thumbnail Bommel", de: "Thumbnail-Bommel" }, description: { en: "Own a Thumbnail (or rarer) Bommel card", de: "Besitze eine Thumbnail- (oder seltenere) Bommel-Karte" }, target: 5, metal: "ruby" },
      { tier: 6, key: "bommel_rarity:6", name: { en: "Legendary Bommel", de: "Legendärer Bommel" }, description: { en: "Own a Legendary (or rarer) Bommel card", de: "Besitze eine Legendäre (oder seltenere) Bommel-Karte" }, target: 4, metal: "gold" },
      { tier: 7, key: "bommel_rarity:7", name: { en: "Mythical Bommel", de: "Mythischer Bommel" }, description: { en: "Own a Mythical (or rarer) Bommel card", de: "Besitze eine Mythische (oder seltenere) Bommel-Karte" }, target: 3, metal: "ruby" },
      { tier: 8, key: "bommel_rarity:8", name: { en: "Special Edition Bommel", de: "Sonderausgabe-Bommel" }, description: { en: "Own a Special Edition (or rarer) Bommel card", de: "Besitze eine Sonderausgabe- (oder seltenere) Bommel-Karte" }, target: 2, metal: "emerald" },
      { tier: 9, key: "bommel_rarity:9", name: { en: "Divine Bommel", de: "Göttlicher Bommel" }, description: { en: "Own a Divine Bommel card", de: "Besitze eine Göttliche Bommel-Karte" }, target: 1, metal: "aurora" },
    ],
  },
  {
    id: "packs",
    label: { en: "Pack Opener", de: "Pack-Öffner" },
    shape: "burst",
    icon: "pack",
    metricType: "packs_opened",
    tiers: [
      { tier: 1, key: "packs:1", name: { en: "Pack Opener", de: "Pack-Öffner" }, description: { en: "Open 10 packs", de: "Öffne 10 Packs" }, pill: "10", target: 10, metal: "bronze" },
      { tier: 2, key: "packs:2", name: { en: "Regular", de: "Stammgast" }, description: { en: "Open 100 packs", de: "Öffne 100 Packs" }, pill: "100", target: 100, metal: "silver" },
      { tier: 3, key: "packs:3", name: { en: "Dedicated", de: "Engagiert" }, description: { en: "Open 500 packs", de: "Öffne 500 Packs" }, pill: "500", target: 500, metal: "gold" },
      { tier: 4, key: "packs:4", name: { en: "Unstoppable", de: "Unaufhaltsam" }, description: { en: "Open 1,000 packs", de: "Öffne 1.000 Packs" }, pill: "1K", target: 1000, metal: "ruby" },
      { tier: 5, key: "packs:5", name: { en: "Please Stop", de: "Bitte hör auf" }, description: { en: "Open 2,500 packs", de: "Öffne 2.500 Packs" }, pill: "2.5K", target: 2500, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.packs_opened, target: t.target ?? 2500 }),
  },
  {
    id: "trades",
    label: { en: "Trading", de: "Handel" },
    shape: "rounded",
    icon: "trade",
    metricType: "trades_done",
    tiers: [
      { tier: 1, key: "trades:1", name: { en: "First Deal", de: "Erster Deal" }, description: { en: "Complete 1 trade", de: "Schließe 1 Handel ab" }, pill: "1", target: 1, metal: "bronze" },
      { tier: 2, key: "trades:2", name: { en: "Trader", de: "Händler" }, description: { en: "Complete 10 trades", de: "Schließe 10 Handelsgeschäfte ab" }, pill: "10", target: 10, metal: "silver" },
      { tier: 3, key: "trades:3", name: { en: "Merchant", de: "Kaufmann" }, description: { en: "Complete 50 trades", de: "Schließe 50 Handelsgeschäfte ab" }, pill: "50", target: 50, metal: "gold" },
      { tier: 4, key: "trades:4", name: { en: "Businessman", de: "Geschäftsmann" }, description: { en: "Complete 100 trades", de: "Schließe 100 Handelsgeschäfte ab" }, pill: "100", target: 100, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.trades_done, target: t.target ?? 100 }),
  },
  {
    id: "bad_luck",
    label: { en: "Bad Luck", de: "Pech" },
    shape: "octagon",
    icon: "cloud",
    metricType: "dry_streak_no_epic",
    tiers: [
      { tier: 1, key: "bad_luck:1", name: { en: "Bad Luck", de: "Pech" }, description: { en: "Open 10 packs in a row without an Epic or better", de: "Öffne 10 Packs in Folge ohne Episch oder besser" }, pill: "10", target: 10, metal: "silver" },
      { tier: 2, key: "bad_luck:2", name: { en: "Bad Luck?", de: "Pech?" }, description: { en: "Open 10 packs in a row without a Rare or better", de: "Öffne 10 Packs in Folge ohne Selten oder besser" }, pill: "10", target: 10, metal: "aurora" },
    ],
    getProgress: (p, t) => ({
      current: t.tier === 1 ? p.dry_streak_no_epic : p.dry_streak_no_rare,
      target: 10,
    }),
  },
  {
    id: "login_streak",
    label: { en: "Login Streak", de: "Login-Serie" },
    shape: "hexagon",
    icon: "flame",
    metricType: "login_streak",
    tiers: [
      { tier: 1, key: "login_streak:1", name: { en: "Warming Up", de: "Aufwärmen" }, description: { en: "Reach a 3-day login streak", de: "Erreiche eine 3-Tage-Login-Serie" }, pill: "3d", target: 3, metal: "bronze" },
      { tier: 2, key: "login_streak:2", name: { en: "Weekly Regular", de: "Wöchentlich dabei" }, description: { en: "Reach a 7-day login streak", de: "Erreiche eine 7-Tage-Login-Serie" }, pill: "7d", target: 7, metal: "silver" },
      { tier: 3, key: "login_streak:3", name: { en: "Devoted", de: "Treu" }, description: { en: "Reach a 14-day login streak", de: "Erreiche eine 14-Tage-Login-Serie" }, pill: "14d", target: 14, metal: "gold" },
      { tier: 4, key: "login_streak:4", name: { en: "Monthly Grinder", de: "Monats-Grinder" }, description: { en: "Reach a 31-day login streak", de: "Erreiche eine 31-Tage-Login-Serie" }, pill: "31d", target: 31, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.login_streak, target: t.target ?? 31 }),
  },
  {
    id: "scrapper",
    label: { en: "Scrapper", de: "Verwerter" },
    shape: "octagon",
    icon: "recycle",
    metricType: "dismantled_total",
    tiers: [
      { tier: 1, key: "scrapper:1", name: { en: "First Scrap", de: "Erster Schrott" }, description: { en: "Dismantle 1 card", de: "Zerlege 1 Karte" }, pill: "1", target: 1, metal: "bronze" },
      { tier: 2, key: "scrapper:2", name: { en: "Recycler", de: "Recycler" }, description: { en: "Dismantle 25 cards", de: "Zerlege 25 Karten" }, pill: "25", target: 25, metal: "bronze" },
      { tier: 3, key: "scrapper:3", name: { en: "Shredder", de: "Schredder" }, description: { en: "Dismantle 100 cards", de: "Zerlege 100 Karten" }, pill: "100", target: 100, metal: "silver" },
      { tier: 4, key: "scrapper:4", name: { en: "Junkyard", de: "Schrottplatz" }, description: { en: "Dismantle 250 cards", de: "Zerlege 250 Karten" }, pill: "250", target: 250, metal: "silver" },
      { tier: 5, key: "scrapper:5", name: { en: "Compactor", de: "Schrottpresse" }, description: { en: "Dismantle 500 cards", de: "Zerlege 500 Karten" }, pill: "500", target: 500, metal: "platinum" },
      { tier: 6, key: "scrapper:6", name: { en: "Demolisher", de: "Abrissbirne" }, description: { en: "Dismantle 1,000 cards", de: "Zerlege 1.000 Karten" }, pill: "1K", target: 1000, metal: "gold" },
      { tier: 7, key: "scrapper:7", name: { en: "Incinerator", de: "Brennkammer" }, description: { en: "Dismantle 2,500 cards", de: "Zerlege 2.500 Karten" }, pill: "2.5K", target: 2500, metal: "ruby" },
      { tier: 8, key: "scrapper:8", name: { en: "Obliterator", de: "Vernichter" }, description: { en: "Dismantle 5,000 cards", de: "Zerlege 5.000 Karten" }, pill: "5K", target: 5000, metal: "emerald" },
      { tier: 9, key: "scrapper:9", name: { en: "Sucker", de: "Sauger" }, description: { en: "Dismantle 10,000 cards", de: "Zerlege 10.000 Karten" }, pill: "10K", target: 10000, metal: "aurora" },
    ],
    getProgress: (p, t) => ({ current: p.dismantled_total, target: t.target ?? 10000 }),
  },
];

export const ALL_BADGE_TIERS = BADGE_FAMILIES.flatMap((family) =>
  family.tiers.map((tier) => ({ family, tier })),
);

function isValidShape(s: string): s is BadgeShape {
  return (BADGE_SHAPES as string[]).includes(s);
}

function isValidIcon(i: string): i is BadgeIconKind {
  return (BADGE_ICONS as string[]).includes(i);
}

function isValidMetal(m: string): m is BadgeMetal {
  return (BADGE_METALS as string[]).includes(m);
}

function getMetricValue(progress: UserBadgeProgress, metric: CustomBadgeMetricType): number | null {
  switch (metric) {
    case "unique_cards":
      return progress.unique_cards;
    case "packs_opened":
      return progress.packs_opened;
    case "trades_done":
      return progress.trades_done;
    case "holo_unique":
      return progress.holo_unique;
    case "bommel_unique":
      return progress.bommel_unique;
    case "login_streak":
      return progress.login_streak;
    case "dismantled_total":
      return progress.dismantled_total;
    case "max_dupes":
      return progress.max_dupes;
    case "top50_unique":
      return progress.top50_unique;
    case "dry_streak_no_epic":
      return progress.dry_streak_no_epic;
    case "dry_streak_no_rare":
      return progress.dry_streak_no_rare;
    case "best_rank":
      return progress.min_rank;
    case "best_self_pull_sort":
      return progress.best_self_pull_sort;
    case "best_holo_sort":
      return progress.best_holo_sort;
    case "best_bommel_sort":
      return progress.best_bommel_sort;
    default:
      return null;
  }
}

export function customBadgeToFamily(record: CustomBadgeRecord): BadgeFamilyDef {
  const shape: BadgeShape = isValidShape(record.shape) ? record.shape : "shield";
  const icon: BadgeIconKind = isValidIcon(record.icon) ? record.icon : "sparkle";
  const metric = record.metric_type;
  const isLowerBetter = CUSTOM_BADGE_METRICS.find((m) => m.id === metric)?.lowerIsBetter ?? false;
  const rawTiers = Array.isArray(record.tiers) ? record.tiers : [];
  const tiers: BadgeTierDef[] = rawTiers.map((t, idx) => {
    const tierNum = typeof t.tier === "number" ? t.tier : idx + 1;
    return {
      tier: tierNum,
      key: t.key && t.key.trim() ? t.key.trim() : `${record.id}:${tierNum}`,
      name: { en: t.name_en || record.label_en, de: t.name_de || record.label_de },
      description: {
        en: t.description_en || record.label_en,
        de: t.description_de || record.label_de,
      },
      pill: t.pill ? String(t.pill) : undefined,
      target: typeof t.target === "number" ? t.target : undefined,
      metal: isValidMetal(String(t.metal)) ? (t.metal as BadgeMetal) : "gold",
    };
  });

  return {
    id: record.id,
    label: { en: record.label_en, de: record.label_de },
    shape,
    icon,
    metricType: metric,
    manualOnly: metric === "manual",
    tiers,
    getProgress:
      metric === "manual" || isLowerBetter
        ? undefined
        : (progress, tier) => {
            if (!tier.target) return null;
            const current = getMetricValue(progress, metric) ?? 0;
            const target = tier.target === -1 ? Math.max(1, progress.total_active_cards) : tier.target;
            return { current, target };
          },
  };
}

export function familyToCustomDraft(family: BadgeFamilyDef): Omit<CustomBadgeRecord, "created_at" | "updated_at"> {
  const metricType: CustomBadgeMetricType = family.manualOnly
    ? "manual"
    : family.metricType ?? "unique_cards";
  return {
    id: family.id,
    label_de: family.label.de,
    label_en: family.label.en,
    shape: family.shape,
    icon: family.icon,
    metric_type: metricType,
    is_active: true,
    tiers: family.tiers.map((t, idx) => ({
      tier: idx + 1,
      key: t.key,
      name_de: t.name.de,
      name_en: t.name.en,
      description_de: t.description.de,
      description_en: t.description.en,
      metal: t.metal,
      pill: t.pill ?? "",
      target: typeof t.target === "number" ? t.target : 1,
    })),
  };
}

let runtimeCustomFamilies: BadgeFamilyDef[] = [];

function mergeWithCustomRecords(records?: CustomBadgeRecord[] | null): BadgeFamilyDef[] {
  const overrideMap = new Map<string, BadgeFamilyDef>();
  for (const r of records ?? []) {
    if (!r || !r.id || r.is_active === false) continue;
    const fam = customBadgeToFamily(r);
    if (fam.tiers.length > 0) {
      overrideMap.set(r.id, fam);
    }
  }
  const builtinIds = new Set(BADGE_FAMILIES.map((f) => f.id));
  const mergedBuiltins = BADGE_FAMILIES.map((f) => overrideMap.get(f.id) ?? f);
  const extras: BadgeFamilyDef[] = [];
  for (const [id, fam] of overrideMap.entries()) {
    if (!builtinIds.has(id)) extras.push(fam);
  }
  return [...mergedBuiltins, ...extras];
}

export function setCustomBadgeFamilies(records: CustomBadgeRecord[] | undefined | null): void {
  runtimeCustomFamilies = mergeWithCustomRecords(records);
}

export function getAllBadgeFamilies(customBadges?: CustomBadgeRecord[]): BadgeFamilyDef[] {
  if (customBadges) {
    return mergeWithCustomRecords(customBadges);
  }
  return runtimeCustomFamilies.length > 0 ? runtimeCustomFamilies : BADGE_FAMILIES;
}
