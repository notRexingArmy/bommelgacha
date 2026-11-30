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
const LIST_ROW_HEIGHT = 64;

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

  return (
    <div
      onClick={() => onSelect(stack)}
      className={`group flex h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-3 transition ${
        stack.isOwned
          ? "border-white/[0.08] bg-surface-900/90 hover:border-amber-400/40 hover:bg-surface-800/80"
          : "border-white/[0.04] bg-surface-950/60 opacity-55 hover:opacity-85"
      }`}
    >
      <div
        className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-surface-950"
        style={{ borderColor: stack.isOwned ? `${badgeText}66` : "rgba(255,255,255,0.08)" }}
      >
        <ListRowThumb card={stack.card} dimmed={!stack.isOwned} />
      </div>

      <span className="w-12 shrink-0 font-mono text-xs font-extrabold text-amber-300">
        #{stack.card.rank}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-xs font-bold text-white">
            {stack.card.name}
          </span>
          {stack.isOwned && stack.copies.length > 0 && (() => {
            const lowestMint = Math.min(...stack.copies.map((c) => c.mint_number));
            return lowestMint > 0 ? (
              <span
                title={`Mint #${lowestMint}`}
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-black leading-none ${getMintBadgeClass(lowestMint)}`}
              >
                #{lowestMint}
              </span>
            ) : null;
          })()}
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
              className="block max-w-full truncate text-left text-[10px] text-amber-300/90 hover:text-amber-200 hover:underline"
            >
              {stack.card.source_label}
            </button>
          ) : (
            <p className="truncate text-[10px] text-slate-400">{stack.card.source_label}</p>
          )
        )}
      </div>

      <span
        className="hidden shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider sm:inline-block"
        style={{ backgroundColor: badgeBg, color: badgeText }}
      >
        {rarityName}
      </span>

      <div className="flex shrink-0 items-center gap-1.5">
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
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${finishStyle}`}
              >
                {f.tier_order === 0 ? `×${cnt}` : `${language === "de" ? f.name_de : f.name_en} ×${cnt}`}
              </span>
            );
          })
        ) : (
          <span className="font-mono text-[10px] text-slate-500">{t("collection.showUndiscovered")}</span>
        )}
      </div>

      <span className="w-16 shrink-0 text-right font-mono text-xs font-bold text-slate-300">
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
  const gridGap = isNarrow ? 10 : GAP;
  const targetCardWidth = density === "compact" ? (isNarrow ? 148 : 205) : isNarrow ? 210 : 265;
  const cols = isList
    ? 1
    : density === "compact" && isNarrow
      ? containerWidth >= 300
        ? 2
        : 1
      : Math.max(1, Math.floor((containerWidth + gridGap) / (targetCardWidth + gridGap)));
  const cardWidth = Math.max(130, (containerWidth - gridGap * (cols - 1)) / cols);
  const estimatedRowHeight = isList ? LIST_ROW_HEIGHT : Math.ceil(cardWidth * 1.44 + gridGap);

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
    <div ref={parentRef} className="bommel-scroll h-[calc(100vh-220px)] min-h-[420px] overflow-y-auto p-2.5 sm:p-4">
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
                    compact={density === "compact"}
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
