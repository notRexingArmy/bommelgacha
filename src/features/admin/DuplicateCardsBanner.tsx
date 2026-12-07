import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Edit3, EyeOff, RotateCcw, ScanSearch } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCardImage } from "@/hooks/useCardImage";
import { storageService } from "@/services/storageService";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, RarityRecord } from "@/types/domain";
import {
  DUPLICATE_DETECTOR_ENABLED,
  clearIgnoredDuplicatePairs,
  findExistingCatalogDuplicates,
  getCardDHash,
  getIgnoredDuplicatePairs,
  ignoreDuplicatePair,
  setScannedVisualHash,
} from "./duplicateCheckUtils";
import { computeDHashFromImageUrl } from "./imagePipeline";

function DupeCardThumbTile({
  card,
  rarity,
  language,
  onEdit,
}: {
  card: CardRecord;
  rarity?: RarityRecord;
  language: "de" | "en";
  onEdit?: (card: CardRecord) => void;
}) {
  const { src } = useCardImage(card, "thumb");
  const cfg = (rarity?.style_config ?? {}) as Record<string, string | undefined>;

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-surface-900">
      <div className="relative aspect-video w-full bg-surface-950">
        {src ? (
          <img src={src} alt={card.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full animate-pulse bg-surface-800" />
        )}
        <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300 backdrop-blur-sm">
          #{card.rank}
        </span>
        {rarity && (
          <span
            className="absolute right-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase shadow"
            style={{
              backgroundColor: cfg.badgeBg ?? "#1e2530",
              color: cfg.badgeText ?? "#e2e8f0",
            }}
          >
            {language === "de" ? rarity.name_de : rarity.name_en}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate font-bold text-white">{card.name}</p>
          {card.source_label && (
            <p className="truncate text-[10px] text-slate-400">{card.source_label}</p>
          )}
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(card)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-surface-800 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-surface-700"
          >
            <Edit3 className="h-3 w-3" /> Edit
          </button>
        )}
      </div>
    </div>
  );
}

export function DuplicateCardsBanner({
  catalog,
  onEditCard,
  onHashesUpdated,
}: {
  catalog: CatalogSnapshot;
  onEditCard?: (card: CardRecord) => void;
  onHashesUpdated?: (version: number) => void;
}) {
  if (!DUPLICATE_DETECTOR_ENABLED) return null;
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const [expanded, setExpanded] = useState(false);
  const [version, setVersion] = useState(0);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);

  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const ignoredPairs = useMemo(() => getIgnoredDuplicatePairs(), [version]);
  const duplicatePairs = useMemo(
    () => findExistingCatalogDuplicates(catalog.cards, ignoredPairs),
    [catalog.cards, ignoredPairs, version],
  );

  const missingVisualCount = useMemo(
    () => catalog.cards.filter((c) => c.status === "active" && !getCardDHash(c)).length,
    [catalog.cards, version],
  );

  const bumpVersion = () => {
    const nextVer = version + 1;
    setVersion(nextVer);
    onHashesUpdated?.(nextVer);
  };

  const handleIgnorePair = (cardIdA: string, cardIdB: string) => {
    ignoreDuplicatePair(cardIdA, cardIdB);
    bumpVersion();
  };

  const handleResetIgnored = () => {
    clearIgnoredDuplicatePairs();
    bumpVersion();
  };

  const handleVisualScan = async () => {
    if (scanProgress) return;
    const targets = catalog.cards.filter((c) => c.status === "active" && !getCardDHash(c));
    if (targets.length === 0) return;

    setScanProgress({ done: 0, total: targets.length });
    const batchSize = 8;
    let done = 0;

    for (let i = 0; i < targets.length; i += batchSize) {
      const chunk = targets.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async (card) => {
          try {
            const url = await storageService.getCardImageUrl(card, "thumb");
            const dhash = await computeDHashFromImageUrl(url);
            if (dhash) setScannedVisualHash(card.id, dhash);
          } catch {
          } finally {
            done += 1;
          }
        }),
      );
      setScanProgress({ done, total: targets.length });
    }

    bumpVersion();
    setScanProgress(null);
    setExpanded(true);
  };

  if (duplicatePairs.length === 0 && missingVisualCount === 0 && ignoredPairs.size === 0) {
    return null;
  }

  return (
    <div
      className={`rounded-2xl border p-4 text-xs ${
        duplicatePairs.length > 0
          ? "border-amber-500/45 bg-amber-950/25"
          : "border-white/[0.08] bg-surface-900"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle
            className={`h-4 w-4 shrink-0 ${
              duplicatePairs.length > 0 ? "text-amber-400" : "text-slate-400"
            }`}
          />
          <span className="font-bold text-white">
            {duplicatePairs.length > 0
              ? t("admin.existingDupesFound", { count: duplicatePairs.length })
              : t("admin.noExactDupesYet")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ignoredPairs.size > 0 && (
            <button
              type="button"
              onClick={handleResetIgnored}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-surface-700"
            >
              <RotateCcw className="h-3 w-3" />
              {t("admin.resetIgnoredDupesBtn", { count: ignoredPairs.size })}
            </button>
          )}

          {missingVisualCount > 0 && (
            <button
              type="button"
              disabled={Boolean(scanProgress)}
              onClick={() => void handleVisualScan()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              {scanProgress
                ? t("admin.scanningVisualDupes", {
                    done: scanProgress.done,
                    total: scanProgress.total,
                  })
                : t("admin.scanVisualDupesBtn")}
            </button>
          )}

          {duplicatePairs.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-500/25"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" /> {t("admin.hideDupesBtn")}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" /> {t("admin.showDupesBtn")}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {expanded && duplicatePairs.length > 0 && (
        <div className="bommel-scroll mt-3 max-h-[520px] space-y-3 overflow-y-auto pr-1">
          {duplicatePairs.map((pair) => (
            <div
              key={pair.pairKey}
              className="space-y-2.5 rounded-xl border border-amber-400/25 bg-surface-950/90 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                  {pair.reason === "exact_image"
                    ? t("admin.dupeReasonExactImage")
                    : pair.reason === "visual_image"
                      ? t("admin.dupeReasonVisualMatch", { pct: pair.similarityPct ?? 95 })
                      : t("admin.dupeReasonSameName")}
                </span>
                <button
                  type="button"
                  onClick={() => handleIgnorePair(pair.cardA.id, pair.cardB.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-surface-800 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-amber-400/40 hover:text-white"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  {t("admin.ignoreDupePairBtn")}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DupeCardThumbTile
                  card={pair.cardA}
                  rarity={rarityMap.get(pair.cardA.rarity_id)}
                  language={language}
                  onEdit={onEditCard}
                />
                <DupeCardThumbTile
                  card={pair.cardB}
                  rarity={rarityMap.get(pair.cardB.rarity_id)}
                  language={language}
                  onEdit={onEditCard}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
