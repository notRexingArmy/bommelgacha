import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowLeftRight, Heart, HelpCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, CollectionLayout, FinishVariantRecord } from "@/types/domain";
import { computeDiminishingPoints, type StackedCollectionCard } from "./collectionUtils";

interface VirtualizedCollectionGridProps {
  items: StackedCollectionCard[];
  catalog: CatalogSnapshot;
  density: CollectionLayout;
  isOwnCollection: boolean;
  onSelect: (stack: StackedCollectionCard) => void;
  onToggleFavorite: (stack: StackedCollectionCard) => void;
}

const GAP = 14;
const LIST_ROW_HEIGHT_DESKTOP = 64;
const LIST_ROW_HEIGHT_MOBILE = 84;

function ListRowThumb({ card, dimmed }: { card: CardRecord; dimmed: boolean }) {
  const { src } = useCardImage(card, "thumb");
  return src ? (
    <img
      src={src}
      alt={card.name}
      className={`h-full w-full object-cover ${dimmed ? "grayscale" : ""}`}
    />
  ) : (
    <HelpCircle className="h-4 w-4 text-slate-600" />
  );
}

function CollectionListRow({
  stack,
  finishMap,
  sortedFinishes,
  isOwnCollection,
  onSelect,
  onToggleFavorite,
}: {
  stack: StackedCollectionCard;
  finishMap: Map<string, FinishVariantRecord>;
  sortedFinishes: FinishVariantRecord[];
  isOwnCollection: boolean;
  onSelect: (stack: StackedCollectionCard) => void;
  onToggleFavorite: (stack: StackedCollectionCard) => void;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const styleCfg = (stack.rarity.style_config ?? {}) as Record<string, string | undefined>;
  const badgeBg = styleCfg.badgeBg ?? "#1e2530";
  const badgeText = styleCfg.badgeText ?? "#cbd5e1";
  const rarityName = language === "de" ? stack.rarity.name_de : stack.rarity.name_en;

  const points = Math.round(computeDiminishingPoints(stack.card, stack.rarity, stack.copies, finishMap));
  const countsByFinish = new Map<string, number>();
  for (const uc of stack.copies) {
    countsByFinish.set(uc.finish_id, (countsByFinish.get(uc.finish_id) ?? 0) + 1);
  }

  const lowestMint =
    stack.isOwned && stack.copies.length > 0
      ? Math.min(...stack.copies.map((c) => c.mint_number))
      : 0;

  return (
    <div
      onClick={() => onSelect(stack)}
      className={`group flex min-h-[60px] cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 transition sm:min-h-[56px] sm:gap-3 sm:px-3 ${
        stack.isOwned
          ? "border-white/[0.08] bg-surface-900/90 hover:border-amber-400/40 hover:bg-surface-800/80"
          : "border-white/[0.04] bg-surface-950/60 opacity-55 hover:opacity-85"
      }`}
    >
      <div
        className="flex h-11 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-surface-950 sm:h-10"
        style={{ borderColor: stack.isOwned ? `${badgeText}66` : "rgba(255,255,255,0.08)" }}
      >
        <ListRowThumb card={stack.card} dimmed={!stack.isOwned} />
      </div>

      <div className="min-w-0 flex-1 space-y-1 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="shrink-0 font-mono text-[11px] font-extrabold text-amber-300 sm:w-12 sm:text-xs">
              #{stack.card.rank}
            </span>
            <span className="min-w-0 truncate text-xs font-bold text-white">
              {stack.card.name}
            </span>
            {stack.hasPendingTrade && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                <ArrowLeftRight className="h-2.5 w-2.5" />
              </span>
            )}
          </div>
          {stack.card.source_label && (
            stack.card.source_user_id ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openProfile(stack.card.source_user_id!);
                }}
                className="block max-w-full truncate text-left text-[10px] text-amber-300/90 hover:text-amber-200 hover:underline sm:pl-14"
              >
                {stack.card.source_label}
              </button>
            ) : (
              <p className="truncate text-[10px] text-slate-400 sm:pl-14">{stack.card.source_label}</p>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:shrink-0 sm:gap-1.5">
          <span
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider sm:px-2 sm:text-[10px]"
            style={{ backgroundColor: badgeBg, color: badgeText }}
          >
            {rarityName}
          </span>

          {lowestMint > 0 && (
            <span
              title={`Mint #${lowestMint}`}
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-black leading-none sm:text-[10px] ${getMintBadgeClass(lowestMint)}`}
            >
              Mint #{lowestMint}
            </span>
          )}

          {stack.isOwned ? (
            sortedFinishes.map((f) => {
              const cnt = countsByFinish.get(f.id) ?? 0;
              if (cnt <= 0) return null;
              const finishStyle =
                f.slug === "bommel"
                  ? "border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-200"
                  : f.slug === "holo"
                    ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-200"
                    : "border-white/10 bg-surface-950 text-slate-200";
              return (
                <span
                  key={f.id}
                  className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold sm:px-2 sm:text-[10px] ${finishStyle}`}
                >
                  {f.tier_order === 0 ? `×${cnt}` : `${language === "de" ? f.name_de : f.name_en} ×${cnt}`}
                </span>
              );
            })
          ) : (
            <span className="font-mono text-[10px] text-slate-500">{t("collection.showUndiscovered")}</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span className="min-w-[48px] text-right font-mono text-[11px] font-bold text-slate-300 sm:w-16 sm:text-xs">
          {stack.isOwned ? `${points.toLocaleString()} pts` : "—"}
        </span>

        {isOwnCollection && stack.isOwned ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(stack);
            }}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
              stack.hasFavorite
                ? "border-rose-500/45 bg-rose-500/15 text-rose-400"
                : "border-white/10 bg-surface-950 text-slate-500 hover:text-rose-300"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${stack.hasFavorite ? "fill-rose-400" : ""}`} />
          </button>
        ) : (
          <span className="w-7 shrink-0" />
        )}
      </div>
    </div>
  );
}

export function VirtualizedCollectionGrid({
  items,
  catalog,
  density,
  isOwnCollection,
  onSelect,
  onToggleFavorite,
}: VirtualizedCollectionGridProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const openProfile = useUiStore((s) => s.openProfile);
  const [containerWidth, setContainerWidth] = useState(1200);

  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const sortedFinishes = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isList = density === "list";
  const isNarrow = containerWidth < 540;
  const gridGap = isNarrow ? 6 : GAP;
  const targetCardWidth = density === "compact" ? 205 : 265;
  const cols = isList
    ? 1
    : isNarrow
      ? containerWidth >= 260
        ? 3
        : 2
      : Math.max(1, Math.floor((containerWidth + gridGap) / (targetCardWidth + gridGap)));
  const cardWidth = Math.max(84, (containerWidth - gridGap * (cols - 1)) / cols);
  const estimatedRowHeight = isList
    ? isNarrow
      ? LIST_ROW_HEIGHT_MOBILE
      : LIST_ROW_HEIGHT_DESKTOP
    : Math.ceil(cardWidth * 1.44 + gridGap);

  const rowCount = isList ? items.length : Math.ceil(items.length / cols);
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimatedRowHeight,
    overscan: isList ? 8 : 3,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [cols, containerWidth, density, items.length, virtualizer]);

  return (
    <div ref={parentRef} className="bommel-scroll h-[calc(100vh-220px)] min-h-[420px] overflow-y-auto p-1.5 sm:p-4">
      <div ref={contentRef} className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((vRow) => {
          if (isList) {
            const stack = items[vRow.index];
            if (!stack) return null;
            return (
              <div
                key={vRow.key}
                data-index={vRow.index}
                ref={virtualizer.measureElement}
                className="absolute left-0 top-0 w-full pb-2"
                style={{ transform: `translateY(${vRow.start}px)` }}
              >
                <CollectionListRow
                  stack={stack}
                  finishMap={finishMap}
                  sortedFinishes={sortedFinishes}
                  isOwnCollection={isOwnCollection}
                  onSelect={onSelect}
                  onToggleFavorite={onToggleFavorite}
                />
              </div>
            );
          }

          const start = vRow.index * cols;
          const rowItems = items.slice(start, start + cols);
          return (
            <div
              key={vRow.key}
              data-index={vRow.index}
              ref={virtualizer.measureElement}
              className="absolute left-0 top-0 grid w-full items-stretch pb-2.5 sm:pb-3.5"
              style={{
                gap: `${gridGap}px`,
                transform: `translateY(${vRow.start}px)`,
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              }}
            >
              {rowItems.map((stack) => {
                const displayMint =
                  stack.isOwned && stack.copies.length > 0
                    ? Math.min(...stack.copies.map((c) => c.mint_number))
                    : null;
                return (
                  <CardFace
                    key={stack.card.id}
                    card={stack.card}
                    rarity={stack.rarity}
                    finish={stack.bestFinish}
                    mintNumber={displayMint}
                    copyCount={stack.copies.length}
                    copyBadgeText={stack.copyBadgeText}
                    isTraded={stack.copies.some((c) => c.is_traded)}
                    isFavorite={stack.hasFavorite}
                    inPendingTrade={stack.hasPendingTrade}
                    isUndiscovered={!stack.isOwned}
                    compact={density === "compact" || isNarrow}
                    mini={isNarrow}
                    onClick={() => onSelect(stack)}
                    onSourceClick={
                      stack.card.source_user_id ? () => openProfile(stack.card.source_user_id!) : undefined
                    }
                    onToggleFavorite={
                      isOwnCollection && stack.isOwned ? () => onToggleFavorite(stack) : undefined
                    }
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
