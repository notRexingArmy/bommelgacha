import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { collectionService } from "@/services/collectionService";
import { wishlistService } from "@/services/wishlistService";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import type { CatalogSnapshot, ProfileRecord, UserCardRecord } from "@/types/domain";
import { evaluateFairValue } from "./FairValueBar";
import { TradePanelGrid } from "./TradePanelGrid";
import { computeTradeCardValue } from "./tradeUtils";

interface TradeComposerProps {
  catalog: CatalogSnapshot;
  myCards: UserCardRecord[];
  pendingSet: Set<string>;
  partner: ProfileRecord;
  isSubmitting: boolean;
  errorMsg: string | null;
  onBack: () => void;
  onSubmit: (vars: {
    receiverId: string;
    senderCardIds: string[];
    receiverCardIds: string[];
    parentTradeId: string | null;
  }) => void;
}

export function TradeComposer({
  catalog,
  myCards,
  pendingSet,
  partner,
  isSubmitting,
  errorMsg,
  onBack,
  onSubmit,
}: TradeComposerProps) {
  const { t } = useTranslation();
  const { parentTradeId, senderCardIds, receiverCardIds, toggleSenderCard, toggleReceiverCard } =
    useTradeDraftStore();

  const partnerCardsQuery = useQuery({
    queryKey: ["user-cards", partner.id],
    queryFn: () => collectionService.fetchUserCards(partner.id),
  });
  const partnerWishlistQuery = useQuery({
    queryKey: ["user-wishlist", partner.id],
    queryFn: () => wishlistService.fetchUserWishlist(partner.id),
  });
  const myUserId = myCards[0]?.user_id;
  const myWishlistQuery = useQuery({
    queryKey: ["user-wishlist", myUserId],
    queryFn: () => wishlistService.fetchUserWishlist(myUserId!),
    enabled: Boolean(myUserId),
  });

  const partnerCards = partnerCardsQuery.data ?? [];
  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);

  const senderValue = useMemo(
    () =>
      Math.round(
        senderCardIds.reduce((sum, id) => {
          const uc = myCards.find((c) => c.id === id);
          return sum + (uc ? computeTradeCardValue(uc.card_id, uc.finish_id, partnerCards, catalog).value : 0);
        }, 0) * 100,
      ) / 100,
    [senderCardIds, myCards, partnerCards, catalog],
  );

  const receiverValue = useMemo(
    () =>
      Math.round(
        receiverCardIds.reduce((sum, id) => {
          const uc = partnerCards.find((c) => c.id === id);
          return sum + (uc ? computeTradeCardValue(uc.card_id, uc.finish_id, myCards, catalog).value : 0);
        }, 0) * 100,
      ) / 100,
    [receiverCardIds, partnerCards, myCards, catalog],
  );

  const fair = evaluateFairValue(senderValue, receiverValue, senderCardIds.length, receiverCardIds.length);
  const canSend = partner.accepting_trades && fair.valid && !isSubmitting;

  const summaryNames = (ids: string[], source: UserCardRecord[]) =>
    ids
      .map((id) => {
        const uc = source.find((c) => c.id === id);
        const c = uc ? cardMap.get(uc.card_id) : undefined;
        return c ? `#${c.rank} ${c.name}` : null;
      })
      .filter((x): x is string => Boolean(x));

  return (
    <div className="flex h-[calc(100vh-58px)] w-full flex-col gap-4 px-6 pb-24 pt-4">
      <div className="shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-amber-400 underline-offset-4 hover:underline"
        >
          {t("trading.backToTrading")}
        </button>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">
          {t("trading.tradeWith", { name: partner.username })}
        </h1>
        <p className="mt-1 text-xs text-slate-400">{t("trading.composerHint")}</p>
      </div>

      {errorMsg && (
        <div className="shrink-0 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-2">
        <TradePanelGrid
          title={t("trading.youGive")}
          side="give"
          partnerName={partner.username}
          catalog={catalog}
          panelCards={myCards}
          myCards={myCards}
          partnerCards={partnerCards}
          recipientWishlist={partnerWishlistQuery.data ?? []}
          selectedIds={senderCardIds}
          pendingSet={pendingSet}
          onToggle={toggleSenderCard}
        />

        <TradePanelGrid
          title={t("trading.youGetFrom", { name: partner.username })}
          side="get"
          partnerName={partner.username}
          catalog={catalog}
          panelCards={partnerCards}
          myCards={myCards}
          partnerCards={partnerCards}
          recipientWishlist={myWishlistQuery.data ?? []}
          selectedIds={receiverCardIds}
          pendingSet={new Set()}
          onToggle={toggleReceiverCard}
        />
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#101116]/95 px-6 py-3.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-1 flex-wrap items-center gap-4 text-xs">
            <div className="min-w-[160px] max-w-sm">
              <p className="font-bold text-white">
                {t("trading.youGive")} ({senderCardIds.length}) ·{" "}
                <span className="font-mono text-amber-300">{senderValue.toLocaleString()}</span>
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {senderCardIds.length > 0 ? summaryNames(senderCardIds, myCards).join(", ") : t("trading.nothingYet")}
              </p>
            </div>

            <ArrowLeftRight className="h-4 w-4 shrink-0 text-amber-400" />

            <div className="min-w-[160px] max-w-sm">
              <p className="font-bold text-white">
                {t("trading.youGet")} ({receiverCardIds.length}) ·{" "}
                <span className="font-mono text-sky-300">{receiverValue.toLocaleString()}</span>
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {receiverCardIds.length > 0
                  ? summaryNames(receiverCardIds, partnerCards).join(", ")
                  : t("trading.nothingYet")}
              </p>
            </div>

            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                fair.valid
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : fair.reason === "need_both"
                    ? "border-white/10 bg-surface-800 text-slate-400"
                    : "border-rose-500/40 bg-rose-500/15 text-rose-300"
              }`}
            >
              {fair.reason === "ok"
                ? t("trading.fairValueValid", { ratio: fair.minRatioPct })
                : fair.reason === "need_both"
                  ? t("trading.fairValueNeedBoth")
                  : t("trading.fairValueInvalid")}
            </span>
          </div>

          <button
            type="button"
            disabled={!canSend}
            onClick={() =>
              onSubmit({
                receiverId: partner.id,
                senderCardIds,
                receiverCardIds,
                parentTradeId,
              })
            }
            className="rounded-xl bg-gradient-to-r from-[#d9534f] via-[#df7a3a] to-[#d99b38] px-6 py-2.5 text-sm font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {parentTradeId ? t("trading.sendCounter") : t("trading.reviewAndSend")}
          </button>
        </div>
      </div>
    </div>
  );
}