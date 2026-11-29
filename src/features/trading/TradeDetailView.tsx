import { useState } from "react";
import { ArrowLeftRight, Check, Clock, Flag, RefreshCw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, TradeDetail, UserCardRecord } from "@/types/domain";
import { computeCardScoreDelta, formatScoreCompact, shortTradeId } from "./tradeUtils";

interface TradeDetailViewProps {
  currentUserId: string;
  trade: TradeDetail;
  catalog: CatalogSnapshot;
  myCards: UserCardRecord[];
  isMutating: boolean;
  bannerMsg: string | null;
  onBack: () => void;
  onAccept: (tradeId: string) => void;
  onDecline: (tradeId: string, reason: string | null) => void;
  onCancel: (tradeId: string) => void;
  onCounter: (trade: TradeDetail) => void;
}

export function TradeDetailView({
  currentUserId,
  trade,
  catalog,
  myCards,
  isMutating,
  bannerMsg,
  onBack,
  onAccept,
  onDecline,
  onCancel,
  onCounter,
}: TradeDetailViewProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const setBugReportModalOpen = useUiStore((s) => s.setBugReportModalOpen);

  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  const isSender = trade.sender_id === currentUserId;
  const partnerId = isSender ? trade.receiver_id : trade.sender_id;
  const partnerName = isSender ? trade.receiver_username : trade.sender_username;
  const isIncomingPending = trade.status === "pending" && !isSender;
  const isOutgoingPending = trade.status === "pending" && isSender;

  const giveItems = trade.items.filter((i) => i.owner_side === (isSender ? "sender" : "receiver"));
  const getItems = trade.items.filter((i) => i.owner_side === (isSender ? "receiver" : "sender"));
  const giveVal = isSender ? trade.sender_total_value : trade.receiver_total_value;
  const getVal = isSender ? trade.receiver_total_value : trade.sender_total_value;

  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const myCountByCard = new Map<string, number>();
  myCards.forEach((c) => myCountByCard.set(c.card_id, (myCountByCard.get(c.card_id) ?? 0) + 1));

  const loseDelta = giveItems.reduce(
    (sum, item) => sum + computeCardScoreDelta(item.card_id, item.finish_id, myCards, catalog, "lose"),
    0,
  );
  const gainDelta = getItems.reduce(
    (sum, item) => sum + computeCardScoreDelta(item.card_id, item.finish_id, myCards, catalog, "gain"),
    0,
  );
  const netDelta = loseDelta + gainDelta;

  const renderColumn = (items: TradeDetail["items"], side: "give" | "get", heading: string) => (
    <div className="space-y-3">
      <h2 className="text-base font-extrabold text-white">
        {heading} ({items.length})
      </h2>
      <div className="flex flex-wrap gap-3.5">
        {items.map((item) => {
          const card = cardMap.get(item.card_id);
          const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
          const finish = finishMap.get(item.finish_id);
          if (!card || !rarity || !finish) return null;
          const delta = computeCardScoreDelta(card.id, finish.id, myCards, catalog, side === "give" ? "lose" : "gain");
          const owned = myCountByCard.get(card.id) ?? 0;
          const isNewForMe = side === "get" && owned === 0;
          const pill =
            side === "give"
              ? owned > 1
                ? t("trading.spareKeep", { count: owned - 1 })
                : t("trading.lastCopy")
              : owned > 0
                ? t("trading.dupeHave", { count: owned })
                : t("trading.newCard");

          return (
            <div key={item.id} className="w-[195px] space-y-1.5">
              <CardFace
                card={card}
                rarity={rarity}
                finish={finish}
                compact
                deltaBadge={{
                  text: delta >= 0 ? `+${formatScoreCompact(delta)}` : formatScoreCompact(delta),
                  tone: side === "get" ? "positive" : "negative",
                }}
              />
              <div
                className={`rounded-md border px-2 py-1 text-center text-[11px] font-semibold ${
                  side === "give"
                    ? "border-sky-400/35 bg-sky-500/10 text-sky-200"
                    : isNewForMe
                      ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                      : "border-white/10 bg-surface-950/70 text-slate-300"
                }`}
              >
                {pill}
              </div>
            </div>
          );
        })}
      </div>

      <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
        {items.map((item) => {
          const card = cardMap.get(item.card_id);
          const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
          const finish = finishMap.get(item.finish_id);
          const rName = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "";
          const fName = finish && finish.tier_order >= 1 ? ` · ${language === "de" ? finish.name_de : finish.name_en}` : "";
          return (
            <li key={`li-${item.id}`}>
              #{card?.rank ?? "?"} {card?.name ?? item.card_id} · {rName}
              {fName}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-amber-400 underline underline-offset-2 hover:text-amber-300"
        >
          {t("trading.backToTrading")}
        </button>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-white">
          {t("trading.tradeDetailTitle", { id: shortTradeId(trade.id) })}{" "}
          <button
            type="button"
            onClick={() => openProfile(partnerId)}
            className="text-amber-400 underline decoration-2 underline-offset-4 hover:text-amber-300"
          >
            {partnerName}
          </button>
        </h1>
      </div>

      {bannerMsg && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {bannerMsg}
        </div>
      )}

      <section
        className={`flex items-center gap-3.5 rounded-2xl border px-5 py-4 ${
          trade.status === "pending"
            ? "border-amber-500/35 bg-amber-500/[0.06]"
            : trade.status === "accepted"
              ? "border-emerald-500/35 bg-emerald-500/[0.06]"
              : "border-white/10 bg-surface-900"
        }`}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
          <Clock className="h-4 w-4" />
        </div>
        <div className="text-xs">
          <p className="text-sm font-bold text-white">
            {isOutgoingPending
              ? t("trading.waitingForPartner", { name: partnerName })
              : isIncomingPending
                ? t("trading.incomingBannerTitle", { name: partnerName })
                : t("trading.completedBanner", { status: trade.status.toUpperCase() })}
          </p>
          <p className="mt-0.5 text-slate-400">
            {isOutgoingPending
              ? t("trading.waitingSub")
              : isIncomingPending
                ? t("trading.incomingBannerSub")
                : trade.decline_reason || trade.cancel_reason || new Date(trade.updated_at).toLocaleString()}
          </p>
        </div>
      </section>

      <section className="space-y-6 rounded-2xl border border-white/[0.07] bg-surface-900 p-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_auto_1fr]">
          {renderColumn(giveItems, "give", t("trading.youGive"))}
          <div className="flex items-center justify-center py-8 lg:pt-28">
            <ArrowLeftRight className="h-6 w-6 text-amber-400" />
          </div>
          {renderColumn(getItems, "get", t("trading.youGet"))}
        </div>

        <div className="space-y-1.5 border-t border-white/[0.07] pt-4 text-xs">
          <p className="text-slate-300">
            {t("trading.yourScoreLine")}{" "}
            <strong className="font-mono text-rose-400">{loseDelta}</strong> {t("trading.fromGive")} ·{" "}
            <strong className="font-mono text-emerald-400">+{gainDelta}</strong> {t("trading.fromGet")} ·{" "}
            <strong className={`font-mono ${netDelta >= 0 ? "text-emerald-300" : "text-rose-400"}`}>
              {netDelta >= 0 ? `+${netDelta}` : netDelta} pts {t("trading.overall")}
            </strong>
          </p>
          <p className="text-slate-400">
            {t("trading.cardValueLine", {
              give: giveVal.toLocaleString(),
              get: getVal.toLocaleString(),
            })}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {isOutgoingPending && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => onCancel(trade.id)}
              className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/45 disabled:opacity-45"
            >
              {t("trading.cancelTrade")}
            </button>
          )}

          {isIncomingPending && (
            <>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onAccept(trade.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" /> {t("trading.accept")}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onCounter(trade)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {t("trading.counter")}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setShowDeclineBox((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/45"
              >
                <X className="h-3.5 w-3.5" /> {t("trading.decline")}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setBugReportModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-surface-800"
        >
          <Flag className="h-3.5 w-3.5" /> {t("trading.reportBtn")}
        </button>
      </div>

      {showDeclineBox && isIncomingPending && (
        <div className="flex max-w-xl items-center gap-2">
          <input
            type="text"
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder={t("trading.declinePlaceholder")}
            className="flex-1 rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => {
              onDecline(trade.id, declineReason || null);
              setShowDeclineBox(false);
            }}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
          >
            {t("trading.confirmDecline")}
          </button>
        </div>
      )}
    </div>
  );
}