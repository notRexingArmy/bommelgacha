import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { CardFace } from "@/components/card/CardFace";
import { useUiStore } from "@/stores/uiStore";
import type { StackedCollectionCard } from "./collectionUtils";

interface VirtualizedCollectionGridProps {
  items: StackedCollectionCard[];
  density: "compact" | "large";
  isOwnCollection: boolean;
  onSelect: (stack: StackedCollectionCard) => void;
  onToggleFavorite: (stack: StackedCollectionCard) => void;
}

const GAP = 14;

export function VirtualizedCollectionGrid({
  items,
  density,
  isOwnCollection,
  onSelect,
  onToggleFavorite,
}: VirtualizedCollectionGridProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const openProfile = useUiStore((s) => s.openProfile);
  const [containerWidth, setContainerWidth] = useState(1200);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const targetCardWidth = density === "compact" ? 205 : 265;
  const cols = Math.max(1, Math.floor((containerWidth + GAP) / (targetCardWidth + GAP)));
  const cardWidth = Math.max(165, (containerWidth - GAP * (cols - 1)) / cols);
  const estimatedRowHeight = Math.ceil(cardWidth * 1.4 + GAP);

  const rowCount = Math.ceil(items.length / cols);
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimatedRowHeight,
    overscan: 3,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [cols, containerWidth, density, items.length, virtualizer]);

  return (
    <div ref={parentRef} className="bommel-scroll h-[calc(100vh-220px)] min-h-[460px] overflow-y-auto p-4">
      <div ref={contentRef} className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((vRow) => {
          const start = vRow.index * cols;
          const rowItems = items.slice(start, start + cols);
          return (
            <div
              key={vRow.key}
              data-index={vRow.index}
              ref={virtualizer.measureElement}
              className="absolute left-0 top-0 grid w-full items-stretch pb-3.5"
              style={{
                gap: `${GAP}px`,
                transform: `translateY(${vRow.start}px)`,
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              }}
            >
              {rowItems.map((stack) => (
                <CardFace
                  key={stack.card.id}
                  card={stack.card}
                  rarity={stack.rarity}
                  finish={stack.bestFinish}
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
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}