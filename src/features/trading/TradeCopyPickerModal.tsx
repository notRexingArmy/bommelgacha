import { useMemo } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import type { CardRecord, CatalogSnapshot, RarityRecord, UserCardRecord } from "@/types/domain";
import { computeCardScoreDelta, computeTradeCardValue, formatSignedDelta } from "./tradeUtils";

interface TradeCopyPickerModalProps {
  card: CardRecord;
  rarity: RarityRecord;
  copies: UserCardRecord[];
  side: "give" | "get";
  catalog: CatalogSnapshot;
  myCards: UserCardRecord[];
  recipientCards: UserCardRecord[];
  selectedIds: string[];
  pendingSet: Set<string>;
  onToggle: (userCardId: string) => void;
  onClose: () => void;
}

export function TradeCopyPickerModal({
  card,
  rarity,
  copies,
  side,
  catalog,
  myCards,
  recipientCards,
  selectedIds,
  pendingSet,
  onToggle,
  onClose,
}: TradeCopyPickerModalProps) {
  const { t } = useTranslation();
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const selectedSet = new Set(selectedIds);

  const sortedCopies = useMemo(
    () =>
      [...copies].sort((a, b) => {
        if (a.mint_number !== b.mint_number) return a.mint_number - b.mint_number;
        const ta = finishMap.get(a.finish_id)?.tier_order ?? 0;
        const tb = finishMap.get(b.finish_id)?.tier_order ?? 0;
        if (tb !== ta) return tb - ta;
        return a.obtained_at.localeCompare(b.obtained_at);
      }),
    [copies, finishMap],
  );

  const pickedCount = sortedCopies.filter((c) => selectedSet.has(c.id)).length;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#131419] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-baseline gap-3">
            <h2 className="text-base font-extrabold text-white">
              #{card.rank} {card.name}
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {t("trading.pickedSummary", { picked: pickedCount, total: sortedCopies.length })}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bommel-scroll grid grid-cols-2 gap-3.5 overflow-y-auto p-5 sm:grid-cols-3 lg:grid-cols-4">
          {sortedCopies.map((uc) => {
            const finish = finishMap.get(uc.finish_id);
            if (!finish) return null;
            const picked = selectedSet.has(uc.id);
            const delta = computeCardScoreDelta(card.id, finish.id, myCards, catalog, side === "give" ? "lose" : "gain");
            const valInfo = computeTradeCardValue(card.id, finish.id, recipientCards, catalog);

            return (
              <div key={uc.id} className="flex flex-col gap-1.5">
                <div
                  className={`relative rounded-[16px] ${
                    picked ? "ring-2 ring-amber-400 ring-offset-2 ring-offset-[#131419]" : ""
                  }`}
                >
                  <CardFace
                    card={card}
                    rarity={rarity}
                    finish={finish}
                    mintNumber={uc.mint_number}
                    compact
                    isTraded={uc.is_traded}
                    inPendingTrade={pendingSet.has(uc.id)}
                    deltaBadge={{
                      text: formatSignedDelta(delta, side),
                      tone: side === "get" ? "positive" : "negative",
                    }}
                    onClick={() => onToggle(uc.id)}
                  />
                  {picked && (
                    <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-surface-950 shadow-lg">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                {valInfo.bonusType !== "none" && (
                  <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-center text-[10px] font-bold text-emerald-300">
                    {valInfo.bonusType === "new_card" ? t("trading.newCardBonus") : t("trading.newVariantBonus")}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}