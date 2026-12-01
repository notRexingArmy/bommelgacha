import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useTradeData } from "@/hooks/useTradeData";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import type { ProfileRecord, TradeDetail } from "@/types/domain";
import { TradeComposer } from "./TradeComposer";
import { TradeDetailView } from "./TradeDetailView";
import { TradeHub } from "./TradeHub";

export function TradingPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const catalogQuery = useCatalog();
  const { userCards, pendingTradeSet } = useCollectionData(profile.id);
  const { trades, players, createTrade, acceptTrade, declineTrade, cancelTrade } = useTradeData(profile.id);
  const partnerId = useTradeDraftStore((s) => s.partnerId);
  const activeTradeId = useTradeDraftStore((s) => s.activeTradeId);
  const setPartner = useTradeDraftStore((s) => s.setPartner);
  const setActiveTradeId = useTradeDraftStore((s) => s.setActiveTradeId);
  const loadCounterOffer = useTradeDraftStore((s) => s.loadCounterOffer);
  const resetDraft = useTradeDraftStore((s) => s.reset);

  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  useEffect(() => {
    if (partnerId) setActiveTradeId(null);
  }, [partnerId]);

  if (!catalogQuery.data) return <p className="p-6 text-sm text-slate-400">Loading...</p>;

  const catalog = catalogQuery.data;
  const allTrades = trades.data ?? [];
  const allPlayers = players.data ?? [];
  const activePartner = partnerId ? allPlayers.find((p) => p.id === partnerId) ?? null : null;
  const activeTrade = activeTradeId ? allTrades.find((tr) => tr.id === activeTradeId) ?? null : null;

  if (activePartner) {
    return (
      <TradeComposer
        catalog={catalog}
        myCards={userCards.data ?? []}
        myCoins={profile.bommel_coins}
        pendingSet={pendingTradeSet}
        partner={activePartner}
        isSubmitting={createTrade.isPending}
        errorMsg={createTrade.error?.message ?? null}
        onBack={() => resetDraft()}
        onSubmit={(vars) =>
          createTrade.mutate(vars, {
            onSuccess: () => {
              resetDraft();
            },
          })
        }
      />
    );
  }

  if (activeTrade) {
    return (
      <TradeDetailView
        currentUserId={profile.id}
        trade={activeTrade}
        catalog={catalog}
        myCards={userCards.data ?? []}
        isMutating={acceptTrade.isPending || declineTrade.isPending || cancelTrade.isPending}
        bannerMsg={bannerMsg}
        onBack={() => {
          setBannerMsg(null);
          setActiveTradeId(null);
        }}
        onAccept={(tradeId) => {
          setBannerMsg(null);
          acceptTrade.mutate(
            { tradeId },
            {
              onSuccess: (res) => {
                if (res.aborted) {
                  setBannerMsg(t("trading.abortedAlert", { reason: res.reason ?? "anomaly" }));
                }
              },
            },
          );
        }}
        onDecline={(tradeId, reason) => declineTrade.mutate({ tradeId, reason })}
        onCancel={(tradeId) => cancelTrade.mutate(tradeId)}
        onCounter={(trade: TradeDetail) => {
          const isTradeSender = trade.sender_id === profile.id;
          const myOfferedIds = trade.items
            .filter((i) => i.owner_side === (isTradeSender ? "sender" : "receiver") && i.user_card_id)
            .map((i) => i.user_card_id!);
          const theirOfferedIds = trade.items
            .filter((i) => i.owner_side === (isTradeSender ? "receiver" : "sender") && i.user_card_id)
            .map((i) => i.user_card_id!);
          const partnerTargetId = isTradeSender ? trade.receiver_id : trade.sender_id;
          const myCoinsOffer = isTradeSender ? (trade.sender_coins ?? 0) : (trade.receiver_coins ?? 0);
          const theirCoinsOffer = isTradeSender ? (trade.receiver_coins ?? 0) : (trade.sender_coins ?? 0);
          setActiveTradeId(null);
          loadCounterOffer(partnerTargetId, trade.id, myOfferedIds, theirOfferedIds, myCoinsOffer, theirCoinsOffer);
        }}
      />
    );
  }

  return (
    <TradeHub
      currentUserId={profile.id}
      catalog={catalog}
      players={allPlayers}
      trades={allTrades}
      onProposeTrade={(id) => setPartner(id)}
      onOpenTrade={(id) => {
        setBannerMsg(null);
        setActiveTradeId(id);
      }}
    />
  );
}