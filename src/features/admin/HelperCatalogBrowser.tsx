import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { resolveRarityBorder } from "@/config/effectRegistries";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, RarityRecord } from "@/types/domain";

function CatalogLookupTile({
  card,
  rarity,
  language,
  onSelect,
}: {
  card: CardRecord;
  rarity: RarityRecord | undefined;
  language: "en" | "de";
  onSelect: () => void;
}) {
  const { ref, hasEnteredView } = useInView<HTMLButtonElement>("240px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  const border = rarity ? resolveRarityBorder(rarity, card) : null;
  const rarityLabel = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "?";

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-surface-950/90 text-left transition hover:-translate-y-0.5 hover:border-cyan-400/50"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-surface-900">
        {src ? (
          <img
            src={src}
            alt={card.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full animate-pulse bg-surface-800" />
        )}
        <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
          #{card.rank}
        </span>
        {card.status !== "active" && (
          <span className="absolute right-1.5 top-1.5 rounded bg-rose-500/85 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
            {card.status}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
        <p className="line-clamp-2 text-xs font-extrabold leading-tight text-white">{card.name}</p>
        <div className="flex items-center justify-between gap-1.5">
          <span
            className="truncate rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider"
            style={border?.badgeStyle}
          >
            {rarityLabel}
          </span>
          <span className="truncate text-[10px] text-slate-400">{card.source_label ?? "—"}</span>
        </div>
      </div>
    </button>
  );
}

function CatalogCompareModal({
  card,
  rarity,
  language,
  onClose,
}: {
  card: CardRecord;
  rarity: RarityRecord | undefined;
  language: "en" | "de";
  onClose: () => void;
}) {
  const { src } = useCardImage(card, "full");
  const border = rarity ? resolveRarityBorder(rarity, card) : null;
  const rarityLabel = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "?";

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#14151b] p-5 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-wrap items-center gap-2 pr-10">
          <span className="font-mono text-base font-black text-amber-300">#{card.rank}</span>
          <h3 className="text-lg font-black text-white">{card.name}</h3>
          <span
            className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
            style={border?.badgeStyle}
          >
            {rarityLabel}
          </span>
        </div>

        <div className="aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black/70">
          {src ? (
            <img src={src} alt={card.name} className="h-full w-full object-contain" />
          ) : (
            <div className="h-full w-full animate-pulse bg-surface-800" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span>
            {language === "de" ? "Quelle" : "Source"}:{" "}
            <strong className="text-white">{card.source_label ?? "—"}</strong>
          </span>
          <span>
            Status: <strong className="uppercase text-white">{card.status}</strong>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function HelperCatalogBrowser({ catalog, compact = false }: { catalog: CatalogSnapshot; compact?: boolean }) {
  const language = useUiStore((s) => s.language);
  const [search, setSearch] = useState("");
  const [rarityFilter, setRarityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"rank_asc" | "rank_desc" | "name_asc" | "newest">("rank_asc");
  const [inspectCard, setInspectCard] = useState<CardRecord | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [search, rarityFilter, sortBy]);

  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const secretRarityIds = useMemo(
    () => new Set(catalog.rarities.filter((r) => Boolean(r.is_secret)).map((r) => r.id)),
    [catalog.rarities],
  );
  const visibleCatalogCards = useMemo(
    () => catalog.cards.filter((c) => !secretRarityIds.has(c.rarity_id)),
    [catalog.cards, secretRarityIds],
  );
  const sortedRarities = useMemo(
    () =>
      [...catalog.rarities]
        .filter((r) => !r.is_secret)
        .sort((a, b) => a.sort_order - b.sort_order),
    [catalog.rarities],
  );

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visibleCatalogCards.filter((c) => {
      if (rarityFilter !== "all" && c.rarity_id !== rarityFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        String(c.rank).includes(q) ||
        `#${c.rank}`.includes(q) ||
        (c.source_label ?? "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "rank_desc") return b.rank - a.rank;
      if (sortBy === "name_asc") return a.name.localeCompare(b.name);
      if (sortBy === "newest") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return a.rank - b.rank;
    });
  }, [visibleCatalogCards, search, rarityFilter, sortBy]);

  const pageSize = 50;
  const totalPages = Math.max(1, Math.ceil(filteredCards.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedCards = filteredCards.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <section
      className={
        compact
          ? "space-y-3 rounded-xl border border-cyan-500/25 bg-surface-950/80 p-3.5 text-xs"
          : "space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={compact ? "text-sm font-extrabold text-white" : "text-base font-extrabold text-white"}>
            {language === "de" ? "Alle Karten durchsuchen" : "Search All Existing Cards"}
          </h2>
          {!compact && (
            <p className="mt-0.5 text-slate-400">
              {language === "de"
                ? "Vergleiche Kartenvorschläge nach Name, Nummer, Quelle oder Vorschaubild."
                : "Compare card requests against every existing card by name, rank, source, or artwork."}
            </p>
          )}
        </div>
        <span className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-300">
          {filteredCards.length} / {visibleCatalogCards.length}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_200px_180px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              language === "de"
                ? "Nach Name, #Rang oder Quelle suchen..."
                : "Search by name, #rank, or source..."
            }
            className="w-full rounded-xl border border-white/10 bg-surface-950 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <select
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}
          className="rounded-xl border border-white/10 bg-surface-950 px-3 py-2.5 text-xs text-white"
        >
          <option value="all">{language === "de" ? "Alle Seltenheiten" : "All Rarities"}</option>
          {sortedRarities.map((r) => (
            <option key={r.id} value={r.id}>
              {language === "de" ? r.name_de : r.name_en}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-xl border border-white/10 bg-surface-950 px-3 py-2.5 text-xs text-white"
        >
          <option value="rank_asc">{language === "de" ? "Rang ↑" : "Rank ↑"}</option>
          <option value="rank_desc">{language === "de" ? "Rang ↓" : "Rank ↓"}</option>
          <option value="name_asc">{language === "de" ? "Name A–Z" : "Name A–Z"}</option>
          <option value="newest">{language === "de" ? "Neueste zuerst" : "Newest first"}</option>
        </select>
      </div>

      {filteredCards.length === 0 ? (
        <p className="py-12 text-center text-slate-500">
          {language === "de" ? "Keine passenden Karten gefunden." : "No matching cards found."}
        </p>
      ) : (
        <div
          className={
            compact
              ? "grid max-h-[380px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
              : "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          }
        >
          {pagedCards.map((card) => (
            <CatalogLookupTile
              key={card.id}
              card={card}
              rarity={rarityMap.get(card.rarity_id)}
              language={language}
              onSelect={() => setInspectCard(card)}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-950/70 px-3 py-2 text-[11px]">
          <span className="text-slate-400">
            {language === "de"
              ? `Zeige ${safePage * pageSize + 1}–${Math.min(filteredCards.length, (safePage + 1) * pageSize)} von ${filteredCards.length}`
              : `Showing ${safePage * pageSize + 1}–${Math.min(filteredCards.length, (safePage + 1) * pageSize)} of ${filteredCards.length}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {language === "de" ? "Zurück" : "Prev"}
            </button>
            <span className="px-2 font-mono font-bold text-slate-300">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
            >
              {language === "de" ? "Weiter" : "Next"}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {inspectCard && (
        <CatalogCompareModal
          card={inspectCard}
          rarity={rarityMap.get(inspectCard.rarity_id)}
          language={language}
          onClose={() => setInspectCard(null)}
        />
      )}
    </section>
  );
}
