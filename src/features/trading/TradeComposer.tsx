import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, ChevronDown, ChevronUp, Coins, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { SetLossWarningBox, getBrokenSetsIfRemoved, useActiveCardSets } from "@/features/sets/cardSetLossUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { collectionService } from "@/services/collectionService";
import { wishlistService } from "@/services/wishlistService";
import { useTradeDraftStore } from "@/stores/tradeDraftStore";
import { LAYOUT_WIDTH_CLASS, useUiStore } from "@/stores/uiStore";
import type {
  CardRecord,
  CatalogSnapshot,
  FinishVariantRecord,
  ProfileRecord,
  RarityRecord,
  UserCardRecord,
} from "@/types/domain";
import { GAME_CONFIG } from "@/config/gameConfig";
import { evaluateFairValue } from "./FairValueBar";
import { TradePanelGrid } from "./TradePanelGrid";
import { TradeRaritySummary } from "./TradeRaritySummary";
import { computeTradeCardValue } from "./tradeUtils";

function SelectedTradeCardChip({
  card,
  rarity,
  finish,
  mintNumber,
  language,
  accent,
  onRemove,
}: {
  card: CardRecord;
  rarity: RarityRecord | undefined;
  finish: FinishVariantRecord | undefined;
  mintNumber: number;
  language: "en" | "de";
  accent: "give" | "get";
  onRemove: () => void;
}) {
  const { src } = useCardImage(card, "thumb");
  const styleCfg = (rarity?.style_config ?? {}) as Record<string, string | undefined>;
  const borderAccent = styleCfg.color ?? styleCfg.badgeText ?? (accent === "give" ? "#f59e0b" : "#38bdf8");
  const finishLabel = finish && finish.tier_order >= 1 ? (language === "de" ? finish.name_de : finish.name_en) : null;

  return (
    <div
      className="group relative flex w-[210px] shrink-0 items-center gap-2.5 rounded-xl border bg-surface-900/95 p-1.5 pr-8 shadow-md transition hover:bg-surface-800/90"
      style={{ borderColor: `${borderAccent}66` }}
    >
      <div className="h-12 w-[72px] shrink-0 overflow-hidden rounded-lg bg-surface-950 ring-1 ring-white/10">
        {src ? (
          <img src={src} alt={card.name} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-surface-800" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-xs font-extrabold leading-tight text-white">{card.name}</p>
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-mono text-[10px] font-bold text-slate-400">#{card.rank}</span>
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black leading-none ${getMintBadgeClass(mintNumber)}`}
          >
            #{mintNumber}
          </span>
          {finishLabel && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase leading-none ${
                finish?.effect_type === "glitch"
                  ? "bg-cyan-500/20 text-cyan-200"
                  : "bg-fuchsia-500/20 text-fuchsia-200"
              }`}
            >
              {finishLabel}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onRemove}
        title={language === "de" ? "Aus Handel entfernen" : "Remove from trade"}
        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-surface-950/90 text-slate-400 transition hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-rose-200"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface TradeComposerProps {
  catalog: CatalogSnapshot;
  myCards: UserCardRecord[];
  myCardsLoading?: boolean;
  myCoins: number;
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
    senderCoins: number;
    receiverCoins: number;
  }) => void;
}

export function TradeComposer({
  catalog,
  myCards,
  myCardsLoading = false,
  myCoins,
  pendingSet,
  partner,
  isSubmitting,
  errorMsg,
  onBack,
  onSubmit,
}: TradeComposerProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const layoutWidth = useUiStore((s) => s.layoutWidth);
  const tradeDockHoverExpand = useUiStore((s) => s.tradeDockHoverExpand);
  const [mobileSide, setMobileSide] = useState<"give" | "get">("give");
  const [mobileDockExpanded, setMobileDockExpanded] = useState(false);
  const [dockHovered, setDockHovered] = useState(false);
  const {
    parentTradeId,
    senderCardIds,
    receiverCardIds,
    senderCoins,
    receiverCoins,
    toggleSenderCard,
    toggleReceiverCard,
    setSenderCoins,
    setReceiverCoins,
    pruneInvalidIds,
  } = useTradeDraftStore();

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

  useEffect(() => {
    const validSenderIds = myCardsLoading
      ? null
      : new Set(myCards.filter((c) => !pendingSet.has(c.id)).map((c) => c.id));
    const validReceiverIds = partnerCardsQuery.isLoading
      ? null
      : new Set(partnerCards.map((c) => c.id));
    pruneInvalidIds(validSenderIds, validReceiverIds);
  }, [myCards, myCardsLoading, pendingSet, partnerCards, partnerCardsQuery.isLoading, pruneInvalidIds]);
  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);

  const clampedSenderCoins = Math.max(0, Math.min(myCoins, Math.floor(senderCoins || 0)));
  const clampedReceiverCoins = Math.max(0, Math.min(partner.bommel_coins ?? 0, Math.floor(receiverCoins || 0)));

  const senderValue = useMemo(
    () =>
      Math.round(
        (senderCardIds.reduce((sum, id) => {
          const uc = myCards.find((c) => c.id === id);
          return sum + (uc ? computeTradeCardValue(uc.card_id, uc.finish_id, partnerCards, catalog).value : 0);
        }, 0) +
          clampedSenderCoins) *
          100,
      ) / 100,
    [senderCardIds, myCards, partnerCards, catalog, clampedSenderCoins],
  );

  const receiverValue = useMemo(
    () =>
      Math.round(
        (receiverCardIds.reduce((sum, id) => {
          const uc = partnerCards.find((c) => c.id === id);
          return sum + (uc ? computeTradeCardValue(uc.card_id, uc.finish_id, myCards, catalog).value : 0);
        }, 0) +
          clampedReceiverCoins) *
          100,
      ) / 100,
    [receiverCardIds, partnerCards, myCards, catalog, clampedReceiverCoins],
  );

  const selectedSenderItems = useMemo(
    () =>
      senderCardIds
        .map((id) => {
          const uc = myCards.find((c) => c.id === id);
          const card = uc ? cardMap.get(uc.card_id) : undefined;
          if (!uc || !card) return null;
          return {
            uc,
            card,
            rarity: rarityMap.get(card.rarity_id),
            finish: finishMap.get(uc.finish_id),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [senderCardIds, myCards, cardMap, rarityMap, finishMap],
  );

  const selectedReceiverItems = useMemo(
    () =>
      receiverCardIds
        .map((id) => {
          const uc = partnerCards.find((c) => c.id === id);
          const card = uc ? cardMap.get(uc.card_id) : undefined;
          if (!uc || !card) return null;
          return {
            uc,
            card,
            rarity: rarityMap.get(card.rarity_id),
            finish: finishMap.get(uc.finish_id),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [receiverCardIds, partnerCards, cardMap, rarityMap, finishMap],
  );

  const validSenderIdsList = selectedSenderItems.map((i) => i.uc.id);
  const validReceiverIdsList = selectedReceiverItems.map((i) => i.uc.id);
  const [confirmSetLossOpen, setConfirmSetLossOpen] = useState(false);

  const activeSetsQuery = useActiveCardSets();
  const brokenSets = useMemo(
    () => getBrokenSetsIfRemoved(validSenderIdsList, myCards, activeSetsQuery.data ?? []),
    [validSenderIdsList, myCards, activeSetsQuery.data],
  );

  const minTradeRatio = catalog.tradeMinValueRatio ?? GAME_CONFIG.FAIR_VALUE_MIN_RATIO;
  const fair = evaluateFairValue(
    senderValue,
    receiverValue,
    validSenderIdsList.length + (clampedSenderCoins > 0 ? 1 : 0),
    validReceiverIdsList.length + (clampedReceiverCoins > 0 ? 1 : 0),
    minTradeRatio,
  );
  const canSend =
    partner.accepting_trades &&
    fair.valid &&
    !isSubmitting &&
    clampedSenderCoins <= myCoins &&
    clampedReceiverCoins <= (partner.bommel_coins ?? 0);

  const isHoverExpanded =
    tradeDockHoverExpand && dockHovered && (selectedSenderItems.length > 0 || selectedReceiverItems.length > 0);

  return (
    <div className="flex min-h-[calc(100vh-116px)] w-full flex-col gap-3 px-3 pb-44 pt-3 sm:px-6 lg:h-[calc(100vh-58px)] lg:gap-4 lg:pb-52 lg:pt-4">
      <div className="shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-amber-400 underline-offset-4 hover:underline"
        >
          {t("trading.backToTrading")}
        </button>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
          {t("trading.tradeWith", { name: partner.username })}
        </h1>
        <p className="mt-1 text-xs text-slate-400">{t("trading.composerHint")}</p>
      </div>

      {errorMsg && (
        <div className="shrink-0 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid shrink-0 grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-surface-900 p-1 text-xs lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSide("give")}
          className={`rounded-lg py-2 font-extrabold transition ${
            mobileSide === "give"
              ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50"
              : "text-slate-400"
          }`}
        >
          {t("trading.youGive")} ({validSenderIdsList.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileSide("get")}
          className={`rounded-lg py-2 font-extrabold transition ${
            mobileSide === "get"
              ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/50"
              : "text-slate-400"
          }`}
        >
          {t("trading.youGet")} ({validReceiverIdsList.length})
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-2">
        <div className={mobileSide === "give" ? "flex min-h-0 flex-1 flex-col" : "hidden min-h-0 flex-1 flex-col lg:flex"}>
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
        </div>

        <div className={mobileSide === "get" ? "flex min-h-0 flex-1 flex-col" : "hidden min-h-0 flex-1 flex-col lg:flex"}>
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
      </div>

      <div
        onMouseEnter={() => setDockHovered(true)}
        onMouseLeave={() => setDockHovered(false)}
        className={`mobile-trade-dock fixed bottom-[calc(60px+env(safe-area-inset-bottom))] left-0 right-0 z-30 border-t bg-[#101116]/95 px-3 py-2.5 backdrop-blur-md transition-all duration-200 md:bottom-0 sm:px-6 sm:py-3.5 ${
          isHoverExpanded
            ? "border-amber-400/35 shadow-[0_-18px_48px_rgba(0,0,0,0.75)]"
            : "border-white/10 shadow-[0_-10px_30px_rgba(0,0,0,0.5)]"
        }`}
      >
        <div className={`mx-auto ${LAYOUT_WIDTH_CLASS[layoutWidth]} space-y-2.5`}>
          <button
            type="button"
            onClick={() => setMobileDockExpanded((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-surface-900/90 px-3 py-1.5 text-xs font-bold text-slate-200 lg:hidden"
          >
            <span>
              {t("trading.youGive")} ({validSenderIdsList.length}
              {clampedSenderCoins > 0 ? ` + ${clampedSenderCoins}c` : ""}) ⇄ {t("trading.youGet")} (
              {validReceiverIdsList.length}
              {clampedReceiverCoins > 0 ? ` + ${clampedReceiverCoins}c` : ""})
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
              {mobileDockExpanded
                ? language === "de"
                  ? "Ausblenden"
                  : "Hide"
                : language === "de"
                  ? "Karten zeigen"
                  : "Show cards"}
              {mobileDockExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </span>
          </button>

          <div
            className={`${
              mobileDockExpanded ? "grid" : "hidden"
            } grid-cols-1 items-stretch gap-3 text-xs lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]`}
          >
            <div className="flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border border-amber-400/20 bg-surface-950/85 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-white">
                  {t("trading.youGive")}{" "}
                  <span className="font-mono text-slate-400">({validSenderIdsList.length})</span>
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-surface-900 px-2 py-0.5 text-[11px]">
                    <Coins className="h-3.5 w-3.5 text-amber-300" />
                    <input
                      type="number"
                      min={0}
                      max={myCoins}
                      value={clampedSenderCoins}
                      onChange={(e) => setSenderCoins(Math.min(myCoins, Number(e.target.value) || 0))}
                      className="w-16 bg-transparent font-mono font-bold text-amber-200 focus:outline-none"
                    />
                    <span className="text-[10px] text-slate-500">/ {myCoins.toLocaleString()}</span>
                  </label>
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300">
                    {Math.round(senderValue).toLocaleString()} pts
                  </span>
                </div>
              </div>
              <TradeRaritySummary
                items={selectedSenderItems.map((i) => ({ card_id: i.card.id, finish_id: i.uc.finish_id }))}
                coins={clampedSenderCoins}
                catalog={catalog}
                language={language}
                compact
              />
              {selectedSenderItems.length === 0 ? (
                <div className="flex h-[52px] items-center justify-center rounded-lg border border-dashed border-white/[0.07] text-[11px] text-slate-500">
                  {t("trading.nothingYet")}
                </div>
              ) : (
                <div
                  className={
                    isHoverExpanded
                      ? "bommel-scroll flex max-h-[38vh] flex-wrap content-start gap-2 overflow-y-auto pb-1"
                      : "bommel-scroll flex items-center gap-2 overflow-x-auto pb-1"
                  }
                >
                  {selectedSenderItems.map((item) => (
                    <SelectedTradeCardChip
                      key={item.uc.id}
                      card={item.card}
                      rarity={item.rarity}
                      finish={item.finish}
                      mintNumber={item.uc.mint_number}
                      language={language}
                      accent="give"
                      onRemove={() => toggleSenderCard(item.uc.id)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="hidden items-center justify-center lg:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-surface-900 text-amber-400 shadow">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border border-sky-400/20 bg-surface-950/85 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-white">
                  {t("trading.youGet")}{" "}
                  <span className="font-mono text-slate-400">({validReceiverIdsList.length})</span>
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-surface-900 px-2 py-0.5 text-[11px]">
                    <Coins className="h-3.5 w-3.5 text-amber-300" />
                    <input
                      type="number"
                      min={0}
                      max={partner.bommel_coins ?? 0}
                      value={clampedReceiverCoins}
                      onChange={(e) =>
                        setReceiverCoins(Math.min(partner.bommel_coins ?? 0, Number(e.target.value) || 0))
                      }
                      className="w-16 bg-transparent font-mono font-bold text-amber-200 focus:outline-none"
                    />
                    <span className="text-[10px] text-slate-500">
                      / {(partner.bommel_coins ?? 0).toLocaleString()}
                    </span>
                  </label>
                  <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] font-black text-sky-300">
                    {Math.round(receiverValue).toLocaleString()} pts
                  </span>
                </div>
              </div>
              <TradeRaritySummary
                items={selectedReceiverItems.map((i) => ({ card_id: i.card.id, finish_id: i.uc.finish_id }))}
                coins={clampedReceiverCoins}
                catalog={catalog}
                language={language}
                compact
              />
              {selectedReceiverItems.length === 0 ? (
                <div className="flex h-[52px] items-center justify-center rounded-lg border border-dashed border-white/[0.07] text-[11px] text-slate-500">
                  {t("trading.nothingYet")}
                </div>
              ) : (
                <div
                  className={
                    isHoverExpanded
                      ? "bommel-scroll flex max-h-[38vh] flex-wrap content-start gap-2 overflow-y-auto pb-1"
                      : "bommel-scroll flex items-center gap-2 overflow-x-auto pb-1"
                  }
                >
                  {selectedReceiverItems.map((item) => (
                    <SelectedTradeCardChip
                      key={item.uc.id}
                      card={item.card}
                      rarity={item.rarity}
                      finish={item.finish}
                      mintNumber={item.uc.mint_number}
                      language={language}
                      accent="get"
                      onRemove={() => toggleReceiverCard(item.uc.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <SetLossWarningBox brokenSets={brokenSets} language={language} />

            <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`rounded-full border px-3.5 py-1 text-[11px] font-bold ${
                fair.valid
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : fair.reason === "need_both"
                    ? "border-white/10 bg-surface-800 text-slate-400"
                    : "border-rose-500/40 bg-rose-500/15 text-rose-300"
              }`}
            >
              {fair.reason === "disabled"
                ? language === "de"
                  ? "Fair-Value-Regel deaktiviert"
                  : "Fair value check disabled"
                : fair.reason === "ok"
                  ? t("trading.fairValueValid", { ratio: fair.minRatioPct })
                  : fair.reason === "need_both"
                    ? t("trading.fairValueNeedBoth")
                    : language === "de"
                      ? `Wertverhältnis unter ${Math.round(minTradeRatio * 100)}% (${fair.minRatioPct}%)`
                      : `Fair value below ${Math.round(minTradeRatio * 100)}% minimum (${fair.minRatioPct}%)`}
            </span>

            <button
              type="button"
              disabled={!canSend}
              onClick={() => {
                if (brokenSets.length > 0) {
                  setConfirmSetLossOpen(true);
                  return;
                }
                onSubmit({
                  receiverId: partner.id,
                  senderCardIds: validSenderIdsList,
                  receiverCardIds: validReceiverIdsList,
                  parentTradeId,
                  senderCoins: clampedSenderCoins,
                  receiverCoins: clampedReceiverCoins,
                });
              }}
              className="rounded-xl bg-gradient-to-r from-[#d9534f] via-[#df7a3a] to-[#d99b38] px-7 py-2 text-sm font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {parentTradeId ? t("trading.sendCounter") : t("trading.reviewAndSend")}
            </button>
          </div>
          </div>
        </div>
      </div>

      {confirmSetLossOpen &&
        createPortal(
          <div
            onClick={() => setConfirmSetLossOpen(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/40 bg-[#15161d] p-5 shadow-2xl"
            >
              <h3 className="text-sm font-black text-white">
                {language === "de" ? "Tausch senden & Set-Bonus verlieren?" : "Send trade & risk Card Sets?"}
              </h3>
              <SetLossWarningBox brokenSets={brokenSets} language={language} />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSetLossOpen(false)}
                  className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
                >
                  {language === "de" ? "Abbrechen" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={() => {
                    setConfirmSetLossOpen(false);
                    onSubmit({
                      receiverId: partner.id,
                      senderCardIds: validSenderIdsList,
                      receiverCardIds: validReceiverIdsList,
                      parentTradeId,
                      senderCoins: clampedSenderCoins,
                      receiverCoins: clampedReceiverCoins,
                    });
                  }}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-45"
                >
                  {language === "de" ? "Trotzdem senden" : "Send anyway"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
