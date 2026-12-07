import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SmilePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RARE_PULL_EMOJIS, reactionService } from "@/services/reactionService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, RarePullEntry, RarityRecord, RecentTradeEntry } from "@/types/domain";
import { ReactionsDetailModal, type PullReactionGroup } from "./ReactionsDetailModal";

interface CommunitySplitPanelProps {
  catalog: CatalogSnapshot;
  rarePulls: RarePullEntry[];
  recentTrades: RecentTradeEntry[];
  currentUserId: string;
  onInspectPull?: (entry: RarePullEntry) => void;
}

function tradeBadgeStyle(status: RecentTradeEntry["status"]): string {
  if (status === "accepted") return "border-emerald-500/50 bg-emerald-500/10 text-emerald-300";
  if (status === "declined") return "border-rose-500/50 bg-rose-500/10 text-rose-300";
  if (status === "reverted") return "border-amber-500/50 bg-amber-500/10 text-amber-300";
  return "border-slate-500/40 bg-slate-500/10 text-slate-300";
}

function rareRowAccent(rarity?: RarityRecord): { border: string; bg: string; label: string } {
  if (!rarity) return { border: "border-white/10", bg: "bg-surface-800/70", label: "text-slate-300" };
  if (rarity.border_effect_type === "rainbow_animated") {
    return {
      border: "border-emerald-400/50",
      bg: "bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-fuchsia-500/15",
      label: "text-emerald-300",
    };
  }
  if (rarity.border_effect_type === "lightning") {
    return {
      border: "border-sky-400/45",
      bg: "bg-sky-500/10",
      label: "text-sky-300",
    };
  }
  if (rarity.border_effect_type === "gradient_vertical") {
    return {
      border: "border-rose-500/45",
      bg: "bg-rose-500/10",
      label: "text-rose-300",
    };
  }
  if (rarity.border_effect_type === "metallic_shine") {
    return {
      border: "border-amber-500/45",
      bg: "bg-amber-500/10",
      label: "text-amber-300",
    };
  }
  return { border: "border-white/10", bg: "bg-surface-800/70", label: "text-slate-300" };
}

export function CommunitySplitPanel({
  catalog,
  rarePulls,
  recentTrades,
  currentUserId,
  onInspectPull,
}: CommunitySplitPanelProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const homeSections = useUiStore((s) => s.homeSections);
  const [openPickerPullId, setOpenPickerPullId] = useState<string | null>(null);
  const [hoveredReaction, setHoveredReaction] = useState<{ pullId: string; emoji: string } | null>(null);
  const [modalState, setModalState] = useState<{ groups: PullReactionGroup[]; emoji: string } | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const openHover = (pullId: string, emoji: string) => {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setHoveredReaction({ pullId, emoji });
  };

  const scheduleCloseHover = () => {
    if (hoverCloseTimer.current !== null) window.clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = window.setTimeout(() => {
      setHoveredReaction(null);
      hoverCloseTimer.current = null;
    }, 180);
  };

  const pullIds = useMemo(() => rarePulls.map((p) => p.id), [rarePulls]);
  const reactionsQuery = useQuery({
    queryKey: ["rare-pull-reactions", pullIds.join(",")],
    queryFn: () => reactionService.fetchReactionsForPulls(pullIds),
    enabled: pullIds.length > 0,
  });

  const reactMutation = useMutation({
    mutationFn: (vars: { pullId: string; emoji: string }) =>
      reactionService.toggleReaction(vars.pullId, vars.emoji),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["rare-pull-reactions"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const reactionsByPull = useMemo(() => {
    const map = new Map<string, Map<string, PullReactionGroup>>();
    for (const r of reactionsQuery.data ?? []) {
      let emojiMap = map.get(r.pull_id);
      if (!emojiMap) {
        emojiMap = new Map();
        map.set(r.pull_id, emojiMap);
      }
      const existing = emojiMap.get(r.emoji) ?? {
        emoji: r.emoji,
        count: 0,
        mine: false,
        reactors: [],
      };
      existing.count += 1;
      if (r.user_id === currentUserId) existing.mine = true;
      existing.reactors.push(r);
      emojiMap.set(r.emoji, existing);
    }
    return map;
  }, [reactionsQuery.data, currentUserId]);

  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  const formatAgo = (iso: string) => {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return t("home.justNow");
    if (mins < 60) return t("home.minutesAgo", { count: mins });
    return t("home.hoursAgo", { count: Math.floor(mins / 60) });
  };

  const tradeStatusLabel = (status: RecentTradeEntry["status"]) => {
    if (status === "accepted") return t("home.statusAccepted");
    if (status === "declined") return t("home.statusDeclined");
    if (status === "reverted") return t("home.statusReverted");
    return t("home.statusCancelled");
  };

  const showTrades = homeSections.recentTrades;
  const showPulls = homeSections.rarePulls;

  if (!showTrades && !showPulls) return null;

  return (
    <section className={`grid grid-cols-1 gap-6 ${showTrades && showPulls ? "lg:grid-cols-2" : ""}`}>
      {showTrades && (
      <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3.5 text-base font-bold text-white">{t("home.recentTrades")}</h2>

        {recentTrades.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">{t("home.noTrades")}</p>
        ) : (
          <ul className="space-y-2">
            {recentTrades.map((trade) => (
              <li
                key={trade.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-surface-800/75 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider ${tradeBadgeStyle(trade.status)}`}
                  >
                    {tradeStatusLabel(trade.status)}
                  </span>
                  <span className="truncate text-slate-200">
                    <strong className="text-white">{trade.sender_username}</strong> ↔{" "}
                    <strong className="text-white">{trade.receiver_username}</strong>:{" "}
                    <span className="font-mono text-slate-300">
                      {trade.sender_card_count} ⇄ {trade.receiver_card_count}
                    </span>
                  </span>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">{formatAgo(trade.completed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      )}

      {showPulls && (
      <div className="flex flex-col rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h2 className="mb-3.5 text-base font-bold text-white">{t("home.communityRarePulls")}</h2>

        {rarePulls.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">{t("home.noRarePulls")}</p>
        ) : (
          <div className={showTrades ? "relative min-h-[20rem] flex-1" : "min-h-[20rem]"}>
          <ul
            className={
              showTrades
                ? "bommel-scroll max-h-[34rem] space-y-2 overflow-y-auto pr-1 lg:absolute lg:inset-0 lg:max-h-none"
                : "bommel-scroll max-h-[34rem] space-y-2 overflow-y-auto pr-1"
            }
          >
            {rarePulls.map((entry) => {
              const card = cardMap.get(entry.card_id);
              const rarity = rarityMap.get(entry.rarity_id);
              const finish = finishMap.get(entry.finish_id);
              const rarityName = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "";
              const finishName =
                finish && finish.tier_order >= 1 ? (language === "de" ? finish.name_de : finish.name_en) : null;
              const accent = rareRowAccent(rarity);
              const pullReactions = reactionsByPull.get(entry.id);
              const reactionGroups = pullReactions ? Array.from(pullReactions.values()) : [];
              const pickerOpen = openPickerPullId === entry.id;
              const isFirstDiscovery = Boolean(entry.is_first_discovery);
              const isBommelFinish = Boolean(
                finish && (finish.slug === "bommel" || finish.effect_type === "glitch" || finish.tier_order >= 2),
              );
              const isHoloFinish = Boolean(
                !isBommelFinish &&
                  finish &&
                  (finish.slug === "holo" || finish.effect_type === "holo_rainbow" || finish.tier_order === 1),
              );
              const finishBorderClass = isFirstDiscovery
                ? "border-fuchsia-400/65 bg-gradient-to-r from-fuchsia-600/20 via-purple-500/15 to-amber-500/20 shadow-[0_0_20px_rgba(232,121,249,0.2)]"
                : isBommelFinish
                  ? "border-rose-400/65 bg-surface-900/90 shadow-[0_0_18px_rgba(255,0,85,0.22)]"
                  : isHoloFinish
                    ? "border-cyan-300/60 bg-surface-900/90 shadow-[0_0_16px_rgba(34,211,238,0.18)]"
                    : `${accent.border} ${accent.bg}`;

              return (
                <li
                  key={entry.id}
                  onClick={() => onInspectPull?.(entry)}
                  title={language === "de" ? "Klicken, um Karte anzuzeigen" : "Click to inspect card"}
                  className={`relative cursor-pointer space-y-2 rounded-xl border px-3.5 py-2.5 text-xs transition hover:brightness-110 ${finishBorderClass}`}
                >
                  {(isBommelFinish || isHoloFinish) && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                      <div
                        className={`h-full w-full ${
                          isBommelFinish ? "rare-pull-bommel-layer" : "rare-pull-holo-layer"
                        }`}
                      />
                    </div>
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {isFirstDiscovery && (
                        <span className="shrink-0 rounded-full border border-fuchsia-300/60 bg-fuchsia-500/25 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-fuchsia-100">
                          ✨ {language === "de" ? "Erstentdeckung!" : "First Discovery!"}
                        </span>
                      )}
                      <span className={`shrink-0 font-mono text-[11px] font-black uppercase tracking-wider ${accent.label}`}>
                        {rarityName}
                      </span>
                      <span className="truncate text-slate-300">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProfile(entry.user_id);
                          }}
                          style={{ color: entry.name_color ?? "#ffffff" }}
                          className="font-bold hover:underline"
                        >
                          {entry.username}
                        </button>{" "}
                        {t("home.pulled")}{" "}
                        <strong className="text-white">
                          #{card?.rank ?? "?"} {card?.name ?? entry.card_id}
                        </strong>
                        {finishName && isBommelFinish ? (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded border border-cyan-300/65 bg-gradient-to-r from-[#ff0055]/85 via-fuchsia-600/80 to-[#00f0ff]/75 px-1.5 py-0.5 align-middle font-mono text-[10px] font-black uppercase tracking-wider text-white shadow-[0_0_10px_rgba(255,0,85,0.45)]">
                            <img
                              src={finish?.badge_icon_url || "/bommel-finish-icon.png"}
                              alt=""
                              className="h-3 w-3 rounded-sm object-contain"
                            />
                            {finishName}
                          </span>
                        ) : finishName && isHoloFinish ? (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-gradient-to-r from-cyan-200 via-fuchsia-200 to-amber-200 px-1.5 py-0.5 align-middle font-mono text-[10px] font-black uppercase tracking-wider text-surface-950 shadow-sm">
                            ✦ {finishName}
                          </span>
                        ) : finishName ? (
                          <span className="ml-1.5 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {finishName}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">{formatAgo(entry.created_at)}</span>
                  </div>

                  <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                    {reactionGroups.map((group) => {
                      const isHovered =
                        hoveredReaction?.pullId === entry.id && hoveredReaction?.emoji === group.emoji;
                      const previewReactors = group.reactors.slice(0, 3);
                      const hasMore = group.reactors.length > 3;
                      return (
                        <div
                          key={group.emoji}
                          className="relative"
                          onMouseEnter={() => openHover(entry.id, group.emoji)}
                          onMouseLeave={scheduleCloseHover}
                        >
                          <button
                            type="button"
                            disabled={reactMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              reactMutation.mutate({ pullId: entry.id, emoji: group.emoji });
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                              group.mine
                                ? "border-amber-400/65 bg-amber-500/20 text-amber-200"
                                : "border-white/10 bg-black/35 text-slate-200 hover:bg-black/55"
                            }`}
                          >
                            <span>{group.emoji}</span>
                            <span className="font-mono text-[10px]">{group.count}</span>
                          </button>

                          {isHovered && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              onMouseEnter={() => openHover(entry.id, group.emoji)}
                              onMouseLeave={scheduleCloseHover}
                              className="absolute bottom-full left-0 z-50 mb-1.5 w-max max-w-[260px] rounded-xl border border-white/15 bg-[#12131a] px-3 py-2 text-[11px] leading-snug text-slate-300 shadow-2xl"
                            >
                              <span className="mr-1.5">{group.emoji}</span>
                              {previewReactors.map((r, rIdx) => (
                                <span key={r.id}>
                                  {rIdx > 0 && ", "}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredReaction(null);
                                      openProfile(r.user_id);
                                    }}
                                    className="font-bold text-sky-400 hover:text-sky-300 hover:underline"
                                  >
                                    {r.username ?? "Player"}
                                  </button>
                                </span>
                              ))}
                              {hasMore ? (
                                <>
                                  {" "}
                                  {t("home.and")}{" "}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredReaction(null);
                                      setModalState({ groups: reactionGroups, emoji: group.emoji });
                                    }}
                                    className="font-bold text-sky-400 hover:text-sky-300 hover:underline"
                                  >
                                    {t("home.moreReactors", { count: group.reactors.length - 3 })}
                                  </button>
                                </>
                              ) : (
                                <>
                                  {" · "}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredReaction(null);
                                      setModalState({ groups: reactionGroups, emoji: group.emoji });
                                    }}
                                    className="font-semibold text-sky-400/90 hover:text-sky-300 hover:underline"
                                  >
                                    {t("home.viewAllReactions")}
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenPickerPullId(pickerOpen ? null : entry.id);
                      }}
                      title={t("home.addReaction")}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-slate-300 transition ${
                        pickerOpen
                          ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                          : "border-white/10 bg-black/30 hover:bg-black/55 hover:text-white"
                      }`}
                    >
                      <SmilePlus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {pickerOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#12131a]/95 p-2"
                    >
                      {RARE_PULL_EMOJIS.map((emoji) => {
                        const mine = pullReactions?.get(emoji)?.mine ?? false;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            disabled={reactMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              reactMutation.mutate({ pullId: entry.id, emoji });
                              setOpenPickerPullId(null);
                            }}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm transition ${
                              mine
                                ? "bg-amber-500/25 ring-1 ring-amber-400/70"
                                : "hover:bg-white/10"
                            }`}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          </div>
        )}
      </div>
      )}
      {modalState && (
        <ReactionsDetailModal
          groups={modalState.groups}
          initialEmoji={modalState.emoji}
          onClose={() => setModalState(null)}
        />
      )}
    </section>
  );
}