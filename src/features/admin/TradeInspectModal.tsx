import { createPortal } from "react-dom";
import { ArrowLeftRight, X } from "lucide-react";
import { CardFace } from "@/components/card/CardFace";
import { shortTradeId, tradeStatusMeta } from "@/features/trading/tradeUtils";
import type { CatalogSnapshot, TradeDetail } from "@/types/domain";
import { formatGermanCet } from "./cetDateUtils";

export function TradeInspectModal({
  trade,
  catalog,
  onClose,
}: {
  trade: TradeDetail;
  catalog: CatalogSnapshot;
  onClose: () => void;
}) {
  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));
  const meta = tradeStatusMeta(trade.status);

  const senderItems = trade.items.filter((i) => i.owner_side === "sender");
  const receiverItems = trade.items.filter((i) => i.owner_side === "receiver");

  const renderSide = (title: string, color: string | null, totalVal: number, items: TradeDetail["items"]) => (
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-surface-950/60 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-extrabold" style={{ color: color ?? "#ffffff" }}>
          {title} ({items.length})
        </span>
        <span className="font-mono text-xs font-bold text-amber-300">{totalVal.toLocaleString()} pts</span>
      </div>
      <div className="flex flex-wrap gap-3">
        {items.map((item) => {
          const card = cardMap.get(item.card_id);
          const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
          const finish = finishMap.get(item.finish_id);
          if (!card || !rarity || !finish) return null;
          return (
            <div key={item.id} className="w-[175px]">
              <CardFace card={card} rarity={rarity} finish={finish} compact isTraded={item.was_traded_before} />
            </div>
          );
        })}
      </div>
    </div>
  );

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll max-h-[88vh] w-full max-w-6xl space-y-5 overflow-y-auto rounded-2xl border border-white/10 bg-[#14151b] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-extrabold ${meta.badgeClass}`}>
                {meta.label}
              </span>
              <h2 className="text-xl font-black text-white">
                Trade #{shortTradeId(trade.id)} · {trade.sender_username} ↔ {trade.receiver_username}
              </h2>
            </div>
            <p className="mt-1 font-mono text-xs text-slate-400">
              Created: {formatGermanCet(trade.created_at)} CET · Updated: {formatGermanCet(trade.updated_at)} CET
            </p>
            {(trade.decline_reason || trade.cancel_reason) && (
              <p className="mt-1 text-xs text-amber-300">
                Reason: {trade.decline_reason ?? trade.cancel_reason}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_auto_1fr]">
          {renderSide(trade.sender_username, trade.sender_name_color, trade.sender_total_value, senderItems)}
          <div className="flex items-center justify-center py-4 lg:pt-24">
            <ArrowLeftRight className="h-6 w-6 text-amber-400" />
          </div>
          {renderSide(trade.receiver_username, trade.receiver_name_color, trade.receiver_total_value, receiverItems)}
        </div>
      </div>
    </div>,
    document.body,
  );
}