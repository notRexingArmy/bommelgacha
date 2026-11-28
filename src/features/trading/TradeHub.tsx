import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord, TradeDetail } from "@/types/domain";
import { formatRelativeAge, shortTradeId, tradeStatusMeta } from "./tradeUtils";

interface TradeHubProps {
  currentUserId: string;
  players: ProfileRecord[];
  trades: TradeDetail[];
  onProposeTrade: (partnerId: string) => void;
  onOpenTrade: (tradeId: string) => void;
}

export function TradeHub({ currentUserId, players, trades, onProposeTrade, onOpenTrade }: TradeHubProps) {
  const { t } = useTranslation();
  const setFriendsModalOpen = useUiStore((s) => s.setFriendsModalOpen);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return players.filter((p) => p.username.toLowerCase().includes(q)).slice(0, 6);
  }, [players, query]);

  const matchedPlayer = useMemo(() => {
    if (selectedId) return players.find((p) => p.id === selectedId) ?? null;
    const q = query.trim().toLowerCase();
    return players.find((p) => p.username.toLowerCase() === q) ?? null;
  }, [players, query, selectedId]);

  const incoming = trades.filter((tr) => tr.status === "pending" && tr.receiver_id === currentUserId);
  const outgoing = trades.filter((tr) => tr.status === "pending" && tr.sender_id === currentUserId);
  const history = trades.filter((tr) => tr.status !== "pending");

  const renderTradeRow = (tr: TradeDetail) => {
    const isSender = tr.sender_id === currentUserId;
    const otherName = isSender ? tr.receiver_username : tr.sender_username;
    const senderCount = tr.items.filter((i) => i.owner_side === "sender").length;
    const receiverCount = tr.items.filter((i) => i.owner_side === "receiver").length;
    const give = isSender ? senderCount : receiverCount;
    const get = isSender ? receiverCount : senderCount;
    const meta = tradeStatusMeta(tr.status);

    return (
      <button
        key={tr.id}
        type="button"
        onClick={() => onOpenTrade(tr.id)}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/60 px-4 py-3 text-left text-xs transition hover:border-white/15 hover:bg-surface-800/70"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-extrabold ${meta.badgeClass}`}>
            {meta.label}
          </span>
          <span className="font-mono font-bold text-white">#{shortTradeId(tr.id)}</span>
          <span className="text-slate-300">
            {isSender ? t("trading.toUser", { name: otherName }) : t("trading.fromUser", { name: otherName })}
          </span>
          <span className="text-slate-400">{t("trading.giveGetSummary", { give, get })}</span>
        </div>
        <span className="shrink-0 text-[11px] text-slate-500">{formatRelativeAge(tr.updated_at)}</span>
      </button>
    );
  };

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight text-white">{t("trading.title")}</h1>
        <button
          type="button"
          onClick={() => setFriendsModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-800"
        >
          <Users className="h-3.5 w-3.5" />
          {t("trading.friendsBtn")}
        </button>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3 text-sm font-bold text-white">{t("trading.findPlayer")}</h2>
        <div className="relative flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedId(null);
              }}
              placeholder={t("trading.findPlaceholder")}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            {suggestions.length > 0 && !selectedId && (
              <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-white/10 bg-surface-900 shadow-2xl">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!p.accepting_trades}
                    onClick={() => {
                      setQuery(p.username);
                      setSelectedId(p.id);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-surface-800 disabled:opacity-45"
                  >
                    <span className="font-bold" style={{ color: p.name_color ?? "#ffffff" }}>
                      {p.username}
                    </span>
                    {!p.accepting_trades && <span className="text-[11px] text-slate-500">{t("trading.notAccepting")}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!matchedPlayer || !matchedPlayer.accepting_trades}
            onClick={() => matchedPlayer && onProposeTrade(matchedPlayer.id)}
            className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {t("trading.proposeTrade")}
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
          <h2 className="mb-3 text-sm font-bold text-white">{t("trading.incoming")}</h2>
          {incoming.length === 0 ? (
            <p className="text-xs text-slate-500">{t("trading.noIncoming")}</p>
          ) : (
            <div className="space-y-2">{incoming.map(renderTradeRow)}</div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
          <h2 className="mb-3 text-sm font-bold text-white">{t("trading.outgoing")}</h2>
          {outgoing.length === 0 ? (
            <p className="text-xs text-slate-500">{t("trading.noOutgoing")}</p>
          ) : (
            <div className="space-y-2">{outgoing.map(renderTradeRow)}</div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3 text-sm font-bold text-white">{t("trading.history")}</h2>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">{t("trading.noHistory")}</p>
        ) : (
          <div className="space-y-2">{history.map(renderTradeRow)}</div>
        )}
      </section>
    </div>
  );
}