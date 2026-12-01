import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCardImage } from "@/hooks/useCardImage";
import type { CardRecord } from "@/types/domain";

const PAGE_SIZE = 15;

interface CustomizeBannerPickerProps {
  ownedCards: CardRecord[];
  bannerMode: "default" | "gradient" | "card";
  selectedCardId: string | null;
  gradientFrom: string;
  gradientTo: string;
  onChangeMode: (mode: "default" | "gradient" | "card") => void;
  onSelectCard: (cardId: string) => void;
  onChangeGradientFrom: (hex: string) => void;
  onChangeGradientTo: (hex: string) => void;
}

function BannerCardTile({
  card,
  selected,
  onSelect,
}: {
  card: CardRecord;
  selected: boolean;
  onSelect: () => void;
}) {
  const { src } = useCardImage(card, "thumb");
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group overflow-hidden rounded-xl border p-1.5 text-left transition ${
        selected
          ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50"
          : "border-white/10 bg-surface-950/70 hover:border-white/25"
      }`}
    >
      <div className="aspect-video w-full overflow-hidden rounded-lg bg-black/50">
        {src ? (
          <img src={src} alt={card.name} className="h-full w-full object-cover transition group-hover:scale-105" />
        ) : (
          <div className="h-full w-full bg-surface-800" />
        )}
      </div>
      <p className="mt-1.5 truncate font-mono text-[11px] font-semibold text-slate-200">
        #{card.rank} {card.name}
      </p>
    </button>
  );
}

export function CustomizeBannerPicker({
  ownedCards,
  bannerMode,
  selectedCardId,
  gradientFrom,
  gradientTo,
  onChangeMode,
  onSelectCard,
  onChangeGradientFrom,
  onChangeGradientTo,
}: CustomizeBannerPickerProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...ownedCards].sort((a, b) => a.rank - b.rank);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.rank).includes(q) ||
        `#${c.rank}`.includes(q),
    );
  }, [ownedCards, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-extrabold text-white">{t("customize.banner")}</h3>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "default", label: t("customize.defaultOption") },
            { id: "gradient", label: t("customize.gradient") },
            { id: "card", label: t("customize.cardThumbnail") },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeMode(tab.id)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
              bannerMode === tab.id
                ? "border-amber-400/80 bg-amber-500/15 text-amber-300"
                : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {bannerMode === "default" && (
        <p className="text-xs text-slate-400">{t("customize.defaultBannerDesc")}</p>
      )}

      {bannerMode === "gradient" && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/10 bg-surface-950/70 p-3.5 text-xs">
          <label className="flex items-center gap-2 text-slate-300">
            <span>{t("customize.startColor")}</span>
            <input
              type="color"
              value={gradientFrom}
              onChange={(e) => onChangeGradientFrom(e.target.value)}
              className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
            />
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <span>{t("customize.endColor")}</span>
            <input
              type="color"
              value={gradientTo}
              onChange={(e) => onChangeGradientTo(e.target.value)}
              className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
            />
          </label>
        </div>
      )}

      {bannerMode === "card" && (
        <div className="space-y-3">
          <p className="text-xs text-slate-400">{t("customize.cardBannerDesc")}</p>

          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("customize.searchCards")}
            className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />

          {visible.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">{t("customize.noMatchingCards")}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
              {visible.map((card) => (
                <BannerCardTile
                  key={card.id}
                  card={card}
                  selected={selectedCardId === card.id}
                  onSelect={() => onSelectCard(card.id)}
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-slate-300">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
              className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 hover:bg-surface-800 disabled:opacity-40"
            >
              {t("leaderboard.first")}
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 hover:bg-surface-800 disabled:opacity-40"
            >
              {t("leaderboard.prev")}
            </button>

            <span className="inline-flex items-center gap-1.5 px-1 text-slate-400">
              {t("leaderboard.pageLabel")}
              <input
                type="number"
                min={1}
                max={totalPages}
                value={safePage}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) setPage(Math.max(1, Math.min(totalPages, n)));
                }}
                className="w-12 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 text-center font-mono text-white"
              />
              / {totalPages} · {t("leaderboard.resultsCount", { total: filtered.length.toLocaleString() })}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 hover:bg-surface-800 disabled:opacity-40"
            >
              {t("leaderboard.next")}
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
              className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 hover:bg-surface-800 disabled:opacity-40"
            >
              {t("leaderboard.last")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
