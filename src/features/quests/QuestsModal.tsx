import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Coins, Gift, ScrollText, Sparkles, X } from "lucide-react";
import { questService } from "@/services/questService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord, QuestItem } from "@/types/domain";

function formatTimeUntil(iso: string, lang: "de" | "en"): string {
  const diffMs = Math.max(0, new Date(iso).getTime() - Date.now());
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return lang === "de" ? `${days}T ${hours}Std` : `${days}d ${hours}h`;
  if (hours > 0) return lang === "de" ? `${hours}Std ${mins}Min` : `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function QuestsModal({ profile }: { profile: ProfileRecord }) {
  const open = useUiStore((s) => s.questsModalOpen);
  const setOpen = useUiStore((s) => s.setQuestsModalOpen);
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const backdropDownRef = useRef(false);
  const [tab, setTab] = useState<"daily" | "weekly">("daily");

  const questsQuery = useQuery({
    queryKey: ["my-quests", profile.id],
    queryFn: () => questService.fetchMyQuests(),
    enabled: open,
    staleTime: 1000 * 30,
  });

  const claimMutation = useMutation({
    mutationFn: (q: QuestItem) => questService.claimReward(q.period_type, q.key),
    onSuccess: (res) => {
      const parts: string[] = [];
      if (res.reward_coins > 0) parts.push(`+${res.reward_coins} Coins`);
      if (res.reward_packs > 0) parts.push(`+${res.reward_packs} ${res.reward_packs === 1 ? "Pack" : "Packs"}`);
      pushToast(
        language === "de"
          ? `Quest-Belohnung erhalten: ${parts.join(" & ")}!`
          : `Quest reward claimed: ${parts.join(" & ")}!`,
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["my-quests", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to claim quest", "error"),
  });

  const claimAllMutation = useMutation({
    mutationFn: () => questService.claimAllRewards("all"),
    onSuccess: (res) => {
      if (res.claimed_count > 0) {
        const parts: string[] = [];
        if (res.reward_coins > 0) parts.push(`+${res.reward_coins} Coins`);
        if (res.reward_packs > 0) parts.push(`+${res.reward_packs} ${res.reward_packs === 1 ? "Pack" : "Packs"}`);
        pushToast(
          language === "de"
            ? `${res.claimed_count} Quest-Belohnungen abgeholt: ${parts.join(" & ")}!`
            : `Collected ${res.claimed_count} quest rewards: ${parts.join(" & ")}!`,
          "success",
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["my-quests", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to claim quests", "error"),
  });

  if (!open) return null;

  const data = questsQuery.data;
  const items = tab === "daily" ? data?.daily ?? [] : data?.weekly ?? [];
  const resetIso = tab === "daily" ? data?.daily_resets_at : data?.weekly_resets_at;

  const dailyClaimable = (data?.daily ?? []).filter((q) => !q.claimed && q.progress >= q.target).length;
  const weeklyClaimable = (data?.weekly ?? []).filter((q) => !q.claimed && q.progress >= q.target).length;
  const totalClaimable = dailyClaimable + weeklyClaimable;

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          setOpen(false);
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#12131a] p-4 shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 pr-10">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <ScrollText className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-xl font-black tracking-tight text-white">
              {language === "de" ? "Tägliche & Wöchentliche Quests" : "Daily & Weekly Quests"}
            </h2>
            <p className="text-xs text-slate-400">
              {language === "de"
                ? "Schließe Aufgaben ab und hole dir Bonus-Coins & Packs."
                : "Complete objectives to claim bonus BommelCoins & free packs."}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-surface-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("daily")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition ${
                tab === "daily" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              <span>{language === "de" ? "Täglich" : "Daily"}</span>
              {dailyClaimable > 0 && (
                <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
                  {dailyClaimable}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("weekly")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition ${
                tab === "weekly" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              <span>{language === "de" ? "Wöchentlich" : "Weekly"}</span>
              {weeklyClaimable > 0 && (
                <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
                  {weeklyClaimable}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {totalClaimable > 0 && (
              <button
                type="button"
                disabled={claimAllMutation.isPending || claimMutation.isPending}
                onClick={() => claimAllMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-3.5 py-1.5 text-xs font-black text-surface-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                <Gift className="h-3.5 w-3.5" />
                {language === "de" ? `Alle abholen (${totalClaimable})` : `Collect All (${totalClaimable})`}
              </button>
            )}
            {resetIso && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                {language === "de" ? "Reset in" : "Resets in"} {formatTimeUntil(resetIso, language)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {questsQuery.isLoading ? (
            <p className="py-10 text-center text-xs text-slate-400">
              {language === "de" ? "Lade Quests..." : "Loading quests..."}
            </p>
          ) : questsQuery.isError ? (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-center">
              <p className="text-xs font-bold text-rose-200">
                {language === "de" ? "Quests konnten nicht geladen werden" : "Could not load quests"}
              </p>
              <p className="mt-1 font-mono text-[11px] text-rose-300/90">
                {questsQuery.error instanceof Error ? questsQuery.error.message : "Unknown error"}
              </p>
              <button
                type="button"
                onClick={() => void questsQuery.refetch()}
                className="mt-3 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/30"
              >
                {language === "de" ? "Erneut versuchen" : "Retry"}
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              {language === "de" ? "Aktuell keine Quests verfügbar." : "No quests available right now."}
            </p>
          ) : (
            items.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              const canClaim = !q.claimed && q.progress >= q.target;
              return (
                <div
                  key={q.key}
                  className={`rounded-2xl border p-4 transition ${
                    canClaim
                      ? "border-emerald-400/45 bg-gradient-to-r from-emerald-500/10 via-surface-900 to-amber-500/10"
                      : q.claimed
                        ? "border-white/[0.05] bg-surface-950/60 opacity-70"
                        : "border-white/[0.08] bg-surface-900"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-white">
                          {language === "de" ? q.title_de : q.title_en}
                        </h3>
                        <span className="font-mono text-xs font-bold text-slate-300">
                          {q.progress} / {q.target}
                        </span>
                      </div>

                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-950">
                        <div
                          className={`h-full rounded-full transition-all ${
                            q.claimed || canClaim
                              ? "bg-gradient-to-r from-emerald-400 to-amber-400"
                              : "bg-amber-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {q.reward_coins > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                            <Coins className="h-3 w-3" />+{q.reward_coins} Coins
                          </span>
                        )}
                        {q.reward_packs > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 px-2 py-0.5 text-fuchsia-200">
                            <Sparkles className="h-3 w-3" />+{q.reward_packs}{" "}
                            {q.reward_packs === 1 ? "Pack" : "Packs"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {q.claimed ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                          {language === "de" ? "Abgeholt" : "Claimed"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canClaim || claimMutation.isPending || claimAllMutation.isPending}
                          onClick={() => claimMutation.mutate(q)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                            canClaim
                              ? "bg-gradient-to-r from-emerald-400 to-amber-400 text-surface-950 shadow-lg hover:brightness-110"
                              : "border border-white/10 bg-surface-800 text-slate-500"
                          }`}
                        >
                          <Gift className="h-3.5 w-3.5" />
                          {language === "de" ? "Abholen" : "Claim"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
