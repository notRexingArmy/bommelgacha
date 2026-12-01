import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Heart, Sparkles, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { tradeService } from "@/services/tradeService";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, ProfileRecord, TradeDetail } from "@/types/domain";
import { TradeRaritySummary } from "./TradeRaritySummary";
import { formatRelativeAge, shortTradeId, tradeStatusMeta } from "./tradeUtils";

interface TradeHubProps {
  currentUserId: string;
  catalog: CatalogSnapshot;
  players: ProfileRecord[];
  trades: TradeDetail[];
  onProposeTrade: (partnerId: string) => void;
  onOpenTrade: (tradeId: string) => void;
}

export function TradeHub({
  currentUserId,
  catalog,
  players,
  trades,
  onProposeTrade,
  onOpenTrade,
}: TradeHubProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const setFriendsModalOpen = useUiStore((s) => s.setFriendsModalOpen);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [matchFilter, setMatchFilter] = useState<"all" | "mutual" | "friends">("all");

  const wishlistMatchesQuery = useQuery({
    queryKey: ["wishlist-trade-matches", currentUserId],
    queryFn: () => tradeService.getWishlistMatches(),
    staleTime: 1000 * 60,
  });

  const matches = wishlistMatchesQuery.data ?? [];
  const matchByUserId = useMemo(
    () => new Map(matches.map((m) => [m.user_id, m])),
    [matches],
  );
  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (matchFilter === "mutual") return m.is_mutual;
      if (matchFilter === "friends") return m.is_friend;
      return true;
    });
  }, [matches, matchFilter]);

  const mutualCount = useMemo(() => matches.filter((m) => m.is_mutual).length, [matches]);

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
  const history = trades.filter((tr) => tr.status !== "pending").slice(0, 10);

  const renderTradeRow = (tr: TradeDetail) => {
    const isSender = tr.sender_id === currentUserId;
    const otherName = isSender ? tr.receiver_username : tr.sender_username;
    const senderItems = tr.items.filter((i) => i.owner_side === "sender");
    const receiverItems = tr.items.filter((i) => i.owner_side === "receiver");
    const giveItems = isSender ? senderItems : receiverItems;
    const getItems = isSender ? receiverItems : senderItems;
    const giveCoins = isSender ? (tr.sender_coins ?? 0) : (tr.receiver_coins ?? 0);
    const getCoins = isSender ? (tr.receiver_coins ?? 0) : (tr.sender_coins ?? 0);
    const give = giveItems.length;
    const get = getItems.length;
    const meta = tradeStatusMeta(tr.status);

    return (
      <button
        key={tr.id}
        type="button"
        onClick={() => onOpenTrade(tr.id)}
        className="flex w-full flex-col gap-2 rounded-xl border border-white/[0.06] bg-surface-950/60 px-4 py-3 text-left text-xs transition hover:border-white/15 hover:bg-surface-800/70"
      >
        <div className="flex w-full items-center justify-between gap-3">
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
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-rose-300/90">{t("trading.youGive")}:</span>
            <TradeRaritySummary items={giveItems} coins={giveCoins} catalog={catalog} language={language} compact />
          </div>
          <span className="text-slate-600">⇄</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-emerald-300/90">{t("trading.youGet")}:</span>
            <TradeRaritySummary items={getItems} coins={getCoins} catalog={catalog} language={language} compact />
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="w-full space-y-5 px-3 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">{t("trading.title")}</h1>
        <button
          type="button"
          onClick={() => setFriendsModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-800"
        >
          <Users className="h-3.5 w-3.5" />
          {t("trading.friendsBtn")}
        </button>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-white">{t("trading.findPlayer")}</h2>
        <div className="relative flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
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
                {suggestions.map((p) => {
                  const match = matchByUserId.get(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!p.accepting_trades}
                      onClick={() => {
                        setQuery(p.username);
                        setSelectedId(p.id);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs hover:bg-surface-800 disabled:opacity-45"
                    >
                      <span className="font-bold" style={{ color: p.name_color ?? "#ffffff" }}>
                        {p.username}
                      </span>
                      <span className="flex items-center gap-1.5">
                        {match?.is_mutual && (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            {language === "de" ? "Beidseitiger Match" : "Mutual Match"}
                          </span>
                        )}
                        {!match?.is_mutual && match && (
                          <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            {language === "de" ? "Wunschlisten-Match" : "Wishlist Match"}
                          </span>
                        )}
                        {!p.accepting_trades && (
                          <span className="text-[11px] text-slate-500">{t("trading.notAccepting")}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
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

      <section className="space-y-3 rounded-2xl border border-emerald-400/20 bg-surface-900 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-extrabold text-white">
              {language === "de" ? "Wunschlisten Auto-Match" : "Wishlist Auto-Match"}
            </h2>
            {mutualCount > 0 && (
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300">
                {mutualCount} {language === "de" ? "Perfekte Matches" : "Mutual"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-surface-950 p-1 text-[11px]">
            {(
              [
                { id: "all", label: language === "de" ? "Alle" : "All" },
                { id: "mutual", label: language === "de" ? "Beidseitig" : "Mutual" },
                { id: "friends", label: language === "de" ? "Freunde" : "Friends" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMatchFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 font-bold transition ${
                  matchFilter === opt.id
                    ? "bg-emerald-500/20 text-emerald-200"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {wishlistMatchesQuery.isLoading ? (
          <p className="text-xs text-slate-400">
            {language === "de" ? "Suche nach Tausch-Matches..." : "Scanning wishlists for trade matches..."}
          </p>
        ) : filteredMatches.length === 0 ? (
          <p className="text-xs text-slate-500">
            {language === "de"
              ? "Aktuell keine passenden Wunschlisten-Matches. Füge Karten zu deiner Wunschliste hinzu, um automatisch passende Tauschpartner zu sehen."
              : "No wishlist matches right now. Add cards to your wishlist to automatically highlight players who have them and want your duplicates."}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredMatches.map((m) => (
              <div
                key={m.user_id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                  m.is_mutual
                    ? "border-emerald-400/35 bg-gradient-to-br from-emerald-500/10 via-surface-950/80 to-amber-500/5"
                    : "border-white/[0.07] bg-surface-950/70"
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProfile(m.user_id)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-800 text-[11px] font-bold text-white">
                          {m.username.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span
                        className="truncate font-extrabold hover:underline"
                        style={{ color: m.name_color ?? "#ffffff" }}
                      >
                        {m.username}
                      </span>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                      {m.is_mutual && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                          <Sparkles className="h-2.5 w-2.5" />
                          {language === "de" ? "Beidseitig" : "Mutual"}
                        </span>
                      )}
                      {m.is_friend && (
                        <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                          {language === "de" ? "Freund" : "Friend"}
                        </span>
                      )}
                    </div>
                  </div>

                  {m.they_have_for_me.length > 0 && (
                    <div className="space-y-1">
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        <Heart className="h-3 w-3" />
                        {language === "de"
                          ? `Hat ${m.they_have_count} von deiner Wunschliste:`
                          : `Owns ${m.they_have_count} from your wishlist:`}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {m.they_have_for_me.slice(0, 5).map((item, idx) => {
                          const card = cardMap.get(item.card_id);
                          const fin = item.finish_id ? finishMap.get(item.finish_id) : null;
                          return (
                            <span
                              key={`${item.card_id}-${idx}`}
                              className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-100"
                            >
                              {card ? `#${card.rank} ${card.name}` : item.card_id.slice(0, 6)}
                              {fin && fin.tier_order > 0 ? ` (${language === "de" ? fin.name_de : fin.name_en})` : ""}
                              {item.has_duplicate ? ` ×${item.count}` : ""}
                            </span>
                          );
                        })}
                        {m.they_have_for_me.length > 5 && (
                          <span className="px-1 text-[10px] text-slate-400">
                            +{m.they_have_for_me.length - 5}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {m.i_have_dupes_for_them.length > 0 && (
                    <div className="space-y-1">
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <ArrowLeftRight className="h-3 w-3" />
                        {language === "de"
                          ? `Sucht ${m.i_have_count} deiner Duplikate:`
                          : `Wants ${m.i_have_count} of your duplicates:`}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {m.i_have_dupes_for_them.slice(0, 5).map((item, idx) => {
                          const card = cardMap.get(item.card_id);
                          const fin = item.finish_id ? finishMap.get(item.finish_id) : null;
                          return (
                            <span
                              key={`${item.card_id}-${idx}`}
                              className="rounded-md border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-100"
                            >
                              {card ? `#${card.rank} ${card.name}` : item.card_id.slice(0, 6)}
                              {fin && fin.tier_order > 0 ? ` (${language === "de" ? fin.name_de : fin.name_en})` : ""}
                            </span>
                          );
                        })}
                        {m.i_have_dupes_for_them.length > 5 && (
                          <span className="px-1 text-[10px] text-slate-400">
                            +{m.i_have_dupes_for_them.length - 5}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onProposeTrade(m.user_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-3.5 py-1.5 text-[11px] font-extrabold text-surface-950 shadow transition hover:brightness-110"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    {t("trading.proposeTrade")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-white">{t("trading.incoming")}</h2>
          {incoming.length === 0 ? (
            <p className="text-xs text-slate-500">{t("trading.noIncoming")}</p>
          ) : (
            <div className="space-y-2">{incoming.map(renderTradeRow)}</div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-white">{t("trading.outgoing")}</h2>
          {outgoing.length === 0 ? (
            <p className="text-xs text-slate-500">{t("trading.noOutgoing")}</p>
          ) : (
            <div className="space-y-2">{outgoing.map(renderTradeRow)}</div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-white">
          {t("trading.history")}{" "}
          <span className="font-mono text-xs font-normal text-slate-400">({history.length}/10)</span>
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">{t("trading.noHistory")}</p>
        ) : (
          <div className="space-y-2">{history.map(renderTradeRow)}</div>
        )}
      </section>
    </div>
  );
}
