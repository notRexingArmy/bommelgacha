import { useMemo } from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, Trophy, X } from "lucide-react";
import { getRarityTierTheme } from "@/features/sets/cardSetTierStyles";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, UserCompletedSetRecord } from "@/types/domain";

function SetMiniCardThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("120px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  return (
    <div
      ref={ref}
      title={`#${card.rank} ${card.name}`}
      className="h-9 w-16 shrink-0 overflow-hidden rounded-md bg-surface-900 ring-1 ring-white/15"
    >
      {src && <img src={src} alt={card.name} decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

export function UserCompletedSetsModal({
  username,
  completedSets,
  catalog,
  isLoading,
  onClose,
}: {
  username: string;
  completedSets: UserCompletedSetRecord[];
  catalog: CatalogSnapshot;
  isLoading: boolean;
  onClose: () => void;
}) {
  const language = useUiStore((s) => s.language);
  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const totalBonus = useMemo(
    () => completedSets.reduce((sum, cs) => sum + Number(cs.bonus_points || 0), 0),
    [completedSets],
  );

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#14151c] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Trophy className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-black text-white">
                {language === "de"
                  ? `${username} · Abgeschlossene Karten-Sets (${completedSets.length})`
                  : `${username} · Completed Card Sets (${completedSets.length})`}
              </h2>
              <p className="font-mono text-[11px] text-emerald-300">
                +{Math.round(totalBonus * 100) / 100} {language === "de" ? "Bonus-Punkte aktiv" : "active bonus points"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bommel-scroll flex-1 space-y-3 overflow-y-auto p-5">
          {isLoading ? (
            <p className="py-10 text-center text-xs text-slate-500">Loading…</p>
          ) : completedSets.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 py-10 text-center">
              <LayoutGrid className="h-6 w-6 text-slate-500" />
              <p className="text-xs text-slate-400">
                {language === "de"
                  ? "Dieser Spieler hat aktuell keine abgeschlossenen Karten-Sets."
                  : "This player currently has no completed Card Sets."}
              </p>
            </div>
          ) : (
            completedSets.map((cs) => {
              const rarity = cs.rarity_id ? rarityMap.get(cs.rarity_id) : undefined;
              const theme = getRarityTierTheme(rarity);
              const cards = cs.card_ids
                .map((id) => cardMap.get(id))
                .filter((c): c is CardRecord => Boolean(c))
                .sort((a, b) => a.rank - b.rank);
              return (
                <div
                  key={cs.set_id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-surface-950/85"
                >
                  <div
                    className="flex items-center justify-between gap-2 px-3.5 py-1.5"
                    style={{ background: theme.headerBg, textShadow: "0 1px 3px rgba(0,0,0,0.65)" }}
                  >
                    <span className="text-xs font-black text-white">
                      {language === "de" ? cs.name_de : cs.name_en}
                    </span>
                    <span className="rounded bg-black/40 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-200">
                      +{cs.bonus_points} pts
                    </span>
                  </div>

                  <div className="space-y-2 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {rarity ? `${language === "de" ? rarity.name_de : rarity.name_en} Tier` : "Special Tier"} ·{" "}
                        {cards.length} {language === "de" ? "Karten" : "cards"}
                      </span>
                      <span className="font-mono text-[10px]">
                        {new Date(cs.completed_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="bommel-scroll flex gap-2 overflow-x-auto pb-1">
                      {cards.map((card) => (
                        <SetMiniCardThumb key={card.id} card={card} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
