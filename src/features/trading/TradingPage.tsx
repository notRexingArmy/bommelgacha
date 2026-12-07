import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { useCatalog } from "@/hooks/useCatalog";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useTradeData } from "@/hooks/useTradeData";
import { useToastStore } from "@/stores/toastStore";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord, TradeDetail } from "@/types/domain";
import { TradeComposer } from "./TradeComposer";
import { TradeDetailView } from "./TradeDetailView";
import { TradeHub } from "./TradeHub";

function formatTradeAbortReason(reason: string | null | undefined, isDe: boolean): string {
  switch (reason) {
    case "insufficient_coins":
      return isDe
        ? "Tausch abgebrochen: Nicht genügend BommelCoins auf einer Seite."
        : "Trade aborted: One player no longer has enough BommelCoins.";
    case "ghost_card_missing":
    case "ownership_mismatch":
      return isDe
        ? "Tausch abgebrochen: Eine der Karten befindet sich nicht mehr beim Besitzer."
        : "Trade aborted: One of the offered cards is no longer owned by its sender.";
    case "fair_value_violation":
      return isDe
        ? "Tausch abgebrochen: Der Kartenwert entspricht nicht mehr der Fair-Value-Regel."
        : "Trade aborted: Card values no longer meet the fair-value requirement.";
    case "account_trade_restricted":
      return isDe
        ? "Tausch abgebrochen: Ein Konto ist für Tausche eingeschränkt oder blockiert."
        : "Trade aborted: One account is restricted or blocked from trading.";
    case "card_reverted_or_inactive":
    case "card_state_mismatch":
      return isDe
        ? "Tausch abgebrochen: Eine Karte in diesem Tausch wurde geändert oder deaktiviert."
        : "Trade aborted: A card in this trade was modified or deactivated.";
    default:
      return reason ?? "anomaly";
  }
}

export function TradingPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const isDe = language === "de";
  const catalogQuery = useCatalog();
  const { userCards, pendingTradeSet } = useCollectionData(profile.id);
  const { trades, players, createTrade, acceptTrade, declineTrade, cancelTrade } = useTradeData(profile.id);
  const partnerId = useTradeDraftStore((s) => s.partnerId);
  const activeTradeId = useTradeDraftStore((s) => s.activeTradeId);
  const parentTradeId = useTradeDraftStore((s) => s.parentTradeId);
  const setPartner = useTradeDraftStore((s) => s.setPartner);
  const setActiveTradeId = useTradeDraftStore((s) => s.setActiveTradeId);
  const loadCounterOffer = useTradeDraftStore((s) => s.loadCounterOffer);
  const resetDraft = useTradeDraftStore((s) => s.reset);

  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  useEffect(() => {
    if (partnerId) setActiveTradeId(null);
  }, [partnerId]);

  if (catalogQuery.error || trades.error || !catalogQuery.data) {
    return (
      <PageLoadState
        context="TRADING_LOAD"
        error={catalogQuery.error ?? trades.error}
        onRetry={() => {
          void catalogQuery.refetch();
          void trades.refetch();
        }}
      />
    );
  }

  const catalog = catalogQuery.data;
  const allTrades = trades.data ?? [];
  const allPlayers = players.data ?? [];
  const activePartner = partnerId ? allPlayers.find((p) => p.id === partnerId) ?? null : null;
  const activeTrade = activeTradeId ? allTrades.find((tr) => tr.id === activeTradeId) ?? null : null;
  const effectivePendingSet = useMemo(() => {
    if (!parentTradeId) return pendingTradeSet;
    const counteredTradeExists = allTrades.some((tr) => tr.id === parentTradeId && tr.status === "pending");
    if (!counteredTradeExists) return pendingTradeSet;
    const ids = new Set<string>();
    for (const tr of allTrades) {
      if (tr.status !== "pending" || tr.id === parentTradeId) continue;
      for (const item of tr.items) {
        if (item.user_card_id) ids.add(item.user_card_id);
      }
    }
    return ids;
  }, [parentTradeId, allTrades, pendingTradeSet]);

  if (activePartner) {
    return (
      <TradeComposer
        catalog={catalog}
        myCards={userCards.data ?? []}
        myCardsLoading={userCards.isLoading}
        myCoins={profile.bommel_coins}
        pendingSet={effectivePendingSet}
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
                  const reasonText = formatTradeAbortReason(res.reason, isDe);
                  const msg = t("trading.abortedAlert", { reason: reasonText });
                  setBannerMsg(msg);
                  pushToast(msg, "error");
                } else {
                  pushToast(isDe ? "Tausch angenommen!" : "Trade accepted!", "success");
                }
              },
              onError: (err) => {
                const msg = err instanceof Error ? err.message : String(err);
                setBannerMsg(msg);
                pushToast(msg, "error");
                void queryClient.invalidateQueries({ queryKey: ["my-trades", profile.id] });
                void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
              },
            },
          );
        }}
        onDecline={(tradeId, reason) =>
          declineTrade.mutate(
            { tradeId, reason },
            {
              onError: (err) => {
                const msg = err instanceof Error ? err.message : String(err);
                setBannerMsg(msg);
                pushToast(msg, "error");
                void queryClient.invalidateQueries({ queryKey: ["my-trades", profile.id] });
              },
            },
          )
        }
        onCancel={(tradeId) =>
          cancelTrade.mutate(tradeId, {
            onError: (err) => {
              const msg = err instanceof Error ? err.message : String(err);
              setBannerMsg(msg);
              pushToast(msg, "error");
              void queryClient.invalidateQueries({ queryKey: ["my-trades", profile.id] });
            },
          })
        }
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