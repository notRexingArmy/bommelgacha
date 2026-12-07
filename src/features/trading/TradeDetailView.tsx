import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Check, Clock, Coins, Flag, Lock, RefreshCw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { SetLossWarningBox, getBrokenSetsIfRemoved, useActiveCardSets } from "@/features/sets/cardSetLossUtils";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, TradeDetail, UserCardRecord } from "@/types/domain";
import { TradeRaritySummary } from "./TradeRaritySummary";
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
  const confirmTradeAccept = useUiStore((s) => s.confirmTradeAccept);
  const openProfile = useUiStore((s) => s.openProfile);
  const setBugReportModalOpen = useUiStore((s) => s.setBugReportModalOpen);

  const [declineReason, setDeclineReason] = useState("");
  const [confirmAcceptOpen, setConfirmAcceptOpen] = useState(false);
  const backdropDownRef = useRef(false);

  const isSender = trade.sender_id === currentUserId;
  const partnerId = isSender ? trade.receiver_id : trade.sender_id;
  const partnerName = isSender ? trade.receiver_username : trade.sender_username;
  const isIncomingPending = trade.status === "pending" && !isSender;
  const isOutgoingPending = trade.status === "pending" && isSender;

  const giveItems = trade.items.filter((i) => i.owner_side === (isSender ? "sender" : "receiver"));
  const getItems = trade.items.filter((i) => i.owner_side === (isSender ? "receiver" : "sender"));
  const giveCoins = isSender ? (trade.sender_coins ?? 0) : (trade.receiver_coins ?? 0);
  const getCoins = isSender ? (trade.receiver_coins ?? 0) : (trade.sender_coins ?? 0);
  const giveVal = isSender ? trade.sender_total_value : trade.receiver_total_value;
  const getVal = isSender ? trade.receiver_total_value : trade.sender_total_value;

  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const myCountByCard = new Map<string, number>();
  const myCardById = new Map<string, UserCardRecord>();
  myCards.forEach((c) => {
    myCountByCard.set(c.card_id, (myCountByCard.get(c.card_id) ?? 0) + 1);
    myCardById.set(c.id, c);
  });

  const lockedGiveCopies = giveItems
    .map((item) => (item.user_card_id ? myCardById.get(item.user_card_id) : undefined))
    .filter((uc): uc is UserCardRecord => Boolean(uc && uc.is_locked));

  const activeSetsQuery = useActiveCardSets(isIncomingPending);
  const giveUserCardIds = useMemo(
    () => giveItems.map((i) => i.user_card_id).filter((id): id is string => Boolean(id)),
    [giveItems],
  );
  const brokenSets = useMemo(
    () => (isIncomingPending ? getBrokenSetsIfRemoved(giveUserCardIds, myCards, activeSetsQuery.data ?? []) : []),
    [isIncomingPending, giveUserCardIds, myCards, activeSetsQuery.data],
  );

  const loseDelta = giveItems.reduce(
    (sum, item) => sum + computeCardScoreDelta(item.card_id, item.finish_id, myCards, catalog, "lose"),
    0,
  );
  const gainDelta = getItems.reduce(
    (sum, item) => sum + computeCardScoreDelta(item.card_id, item.finish_id, myCards, catalog, "gain"),
    0,
  );
  const netDelta = loseDelta + gainDelta;
  const roundedLose = Math.round(loseDelta);
  const roundedGain = Math.round(gainDelta);
  const roundedNet = Math.round(netDelta);

  const renderColumn = (items: TradeDetail["items"], coins: number, side: "give" | "get", heading: string) => (
    <div className="space-y-3">
      <div className="space-y-2">
        <h2 className="text-base font-extrabold text-white">
          {heading} ({items.length})
        </h2>
        <TradeRaritySummary items={items} coins={coins} catalog={catalog} language={language} />
      </div>
      {coins > 0 && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs font-extrabold text-amber-200">
          <Coins className="h-4 w-4 text-amber-300" />
          <span>+{coins.toLocaleString()} BommelCoins</span>
        </div>
      )}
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

          const ownedCopy = side === "give" && item.user_card_id ? myCardById.get(item.user_card_id) : undefined;
          const isLockedGive = Boolean(ownedCopy?.is_locked);
          const displayMint = ownedCopy?.mint_number ?? item.mint_number ?? null;

          return (
            <div key={item.id} className="w-[195px] space-y-1.5">
              <CardFace
                card={card}
                rarity={rarity}
                finish={finish}
                mintNumber={displayMint}
                compact
                deltaBadge={{
                  text: delta >= 0 ? `+${formatScoreCompact(delta)}` : formatScoreCompact(delta),
                  tone: side === "get" ? "positive" : "negative",
                }}
              />
              {isLockedGive && (
                <div className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 text-[10px] font-extrabold text-sky-200">
                  <Lock className="h-3 w-3" />
                  {language === "de" ? "Gesperrte Karte" : "Locked Card"}
                </div>
              )}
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
          const liMint = (side === "give" && item.user_card_id ? myCardById.get(item.user_card_id)?.mint_number : undefined) ?? item.mint_number;
          return (
            <li key={`li-${item.id}`}>
              #{card?.rank ?? "?"} {card?.name ?? item.card_id} · {rName}
              {fName}
              {liMint ? ` · Mint #${liMint}` : ""}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="w-full space-y-5 px-3 py-4 sm:px-6 sm:py-5">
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
          {renderColumn(giveItems, giveCoins, "give", t("trading.youGive"))}
          <div className="flex items-center justify-center py-8 lg:pt-28">
            <ArrowLeftRight className="h-6 w-6 text-amber-400" />
          </div>
          {renderColumn(getItems, getCoins, "get", t("trading.youGet"))}
        </div>

        <div className="space-y-1.5 border-t border-white/[0.07] pt-4 text-xs">
          <p className="text-slate-300">
            {t("trading.yourScoreLine")}{" "}
            <strong className="font-mono text-rose-400">{roundedLose}</strong> {t("trading.fromGive")} ·{" "}
            <strong className="font-mono text-emerald-400">+{roundedGain}</strong> {t("trading.fromGet")} ·{" "}
            <strong className={`font-mono ${roundedNet >= 0 ? "text-emerald-300" : "text-rose-400"}`}>
              {roundedNet >= 0 ? `+${roundedNet}` : roundedNet} pts {t("trading.overall")}
            </strong>
          </p>
          <p className="text-slate-400">
            {t("trading.cardValueLine", {
              give: Math.round(giveVal).toLocaleString(),
              get: Math.round(getVal).toLocaleString(),
            })}
          </p>
        </div>
        {brokenSets.length > 0 && <SetLossWarningBox brokenSets={brokenSets} language={language} />}
      </section>

      {bannerMsg && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {bannerMsg}
        </div>
      )}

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
                onClick={() => {
                  if (lockedGiveCopies.length > 0 || brokenSets.length > 0 || confirmTradeAccept) {
                    setConfirmAcceptOpen(true);
                  } else {
                    onAccept(trade.id);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" />{" "}
                {isMutating
                  ? language === "de"
                    ? "Wird angenommen..."
                    : "Accepting..."
                  : t("trading.accept")}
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
                onClick={() => onDecline(trade.id, declineReason.trim() || null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/45 disabled:opacity-45"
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

      {isIncomingPending && (
        <div className="max-w-xl">
          <input
            type="text"
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder={t("trading.declinePlaceholder")}
            className="w-full rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2 text-xs text-white placeholder:text-slate-500"
          />
        </div>
      )}

      {confirmAcceptOpen &&
        createPortal(
          <div
            onPointerDown={(e) => {
              backdropDownRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget && backdropDownRef.current) {
                setConfirmAcceptOpen(false);
              }
              backdropDownRef.current = false;
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`bommel-scroll max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border bg-[#15161d] p-4 shadow-2xl sm:p-5 ${
                lockedGiveCopies.length > 0 ? "border-sky-400/40" : "border-emerald-400/40"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    lockedGiveCopies.length > 0
                      ? "border-sky-400/35 bg-sky-500/15 text-sky-300"
                      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {lockedGiveCopies.length > 0 ? <Lock className="h-5 w-5" /> : <Check className="h-5 w-5" />}
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-white">
                    {lockedGiveCopies.length > 0
                      ? language === "de"
                        ? "Gesperrte Karten wegtauschen?"
                        : "Trade away locked cards?"
                      : language === "de"
                        ? "Tausch wirklich annehmen?"
                        : "Confirm Accept Trade?"}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {lockedGiveCopies.length > 0
                      ? language === "de"
                        ? "Du bist dabei, folgende gesperrte Karte(n) abzugeben. Bist du sicher, dass du diesen Handel akzeptieren möchtest?"
                        : "You are about to give away the following locked card(s). Are you sure you want to accept this trade?"
                      : language === "de"
                        ? `Bist du sicher, dass du diesen Tausch mit ${partnerName} annehmen möchtest?`
                        : `Are you sure you want to accept this trade with ${partnerName}?`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/[0.06] bg-surface-950/75 p-3 text-xs sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">
                    {t("trading.youGive")}
                  </span>
                  <p className="font-bold text-rose-300">
                    {giveItems.length} {language === "de" ? "Karte(n)" : "card(s)"}
                    {giveCoins > 0 ? ` + ${giveCoins.toLocaleString()} Coins` : ""} · {Math.round(giveVal).toLocaleString()} pts
                  </p>
                  <TradeRaritySummary items={giveItems} coins={giveCoins} catalog={catalog} language={language} compact />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">
                    {t("trading.youGet")}
                  </span>
                  <p className="font-bold text-emerald-300">
                    {getItems.length} {language === "de" ? "Karte(n)" : "card(s)"}
                    {getCoins > 0 ? ` + ${getCoins.toLocaleString()} Coins` : ""} · {Math.round(getVal).toLocaleString()} pts
                  </p>
                  <TradeRaritySummary items={getItems} coins={getCoins} catalog={catalog} language={language} compact />
                </div>
              </div>

              <SetLossWarningBox brokenSets={brokenSets} language={language} />

              {lockedGiveCopies.length > 0 && (
                <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-sky-400/25 bg-surface-950/75 p-2.5 text-xs">
                  {lockedGiveCopies.map((uc) => {
                    const card = cardMap.get(uc.card_id);
                    const fin = finishMap.get(uc.finish_id);
                    return (
                      <li key={uc.id} className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold text-white">
                          #{card?.rank ?? "?"} {card?.name ?? uc.card_id}
                          {fin && fin.tier_order > 0 ? ` (${language === "de" ? fin.name_de : fin.name_en})` : ""}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(uc.mint_number)}`}
                        >
                          Mint #{uc.mint_number}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAcceptOpen(false)}
                  className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
                >
                  {language === "de" ? "Abbrechen" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => {
                    setConfirmAcceptOpen(false);
                    onAccept(trade.id);
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
                >
                  {lockedGiveCopies.length > 0
                    ? language === "de"
                      ? "Trotzdem akzeptieren"
                      : "Accept anyway"
                    : language === "de"
                      ? "Tausch annehmen"
                      : "Confirm & Accept"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}