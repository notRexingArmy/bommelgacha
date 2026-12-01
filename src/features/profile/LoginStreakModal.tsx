import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, Clock, Coins, Flame, Gift, Sparkles, Trophy, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  getBerlinDateKey,
  getBerlinTimeZoneLabel,
  getMsUntilNextBerlinMidnight,
  STREAK_CYCLE_REWARDS,
  streakService,
} from "@/services/streakService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LoginStreakModal({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const language = useUiStore((s) => s.language);
  const isDe = language === "de";
  const open = useUiStore((s) => s.loginStreakModalOpen);
  const setOpen = useUiStore((s) => s.setLoginStreakModalOpen);
  const [msLeft, setMsLeft] = useState(() => getMsUntilNextBerlinMidnight());

  useEffect(() => {
    if (!open) return;
    let active = true;
    void streakService
      .claimDailyStreak()
      .then((res) => {
        if (!active) return;
        setMsLeft(getMsUntilNextBerlinMidnight());
        if (res.claimed_now) {
          void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
          void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
          void queryClient.invalidateQueries({ queryKey: ["user-badges", profile.id] });
          void queryClient.invalidateQueries({ queryKey: ["user-badge-progress", profile.id] });
        }
      })
      .catch(() => {});

    setMsLeft(getMsUntilNextBerlinMidnight());
    const id = window.setInterval(() => setMsLeft(getMsUntilNextBerlinMidnight()), 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [open, profile.id, queryClient]);

  if (!open) return null;

  const currentStreak = profile.login_streak ?? 0;
  const longestStreak = profile.longest_login_streak ?? currentStreak;
  const cycleDay = currentStreak > 0 ? ((currentStreak - 1) % 7) + 1 : 0;
  const todayBerlin = getBerlinDateKey();
  const claimedToday = profile.last_login_claim_date === todayBerlin;
  const tzLabel = getBerlinTimeZoneLabel();

  const nextDayIndex = cycleDay >= 7 ? 0 : cycleDay;
  const nextReward = STREAK_CYCLE_REWARDS[nextDayIndex];
  const daysToBonus = cycleDay === 7 ? 7 : 7 - cycleDay;
  const progressPct = Math.min(100, Math.round((cycleDay / 7) * 100));

  return createPortal(
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[105] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-[#15161d] p-4 shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/15 text-amber-400">
              <Flame className="h-6 w-6" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-black text-white">{t("streak.title")}</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    claimedToday
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                      : "border-amber-400/40 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {claimedToday ? (
                    <>
                      <Check className="h-3 w-3 stroke-[3]" />
                      {isDe ? "Heute abgeholt" : "Claimed today"}
                    </>
                  ) : (
                    <span>{isDe ? "Bereit" : "Ready"}</span>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">{t("streak.subtitle")}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 to-amber-500/5 p-3.5">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              {t("streak.current")}
            </p>
            <div className="mt-1 flex items-baseline justify-between">
              <p className="font-mono text-2xl font-black text-amber-300">
                {currentStreak}
                <span className="ml-1 text-xs font-bold">{t("streak.daysUnit")}</span>
              </p>
              <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                {cycleDay} / 7
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-surface-900 p-3.5">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              {t("streak.longest")}
            </p>
            <div className="mt-1 flex items-baseline justify-between">
              <p className="font-mono text-2xl font-black text-white">
                {longestStreak}
                <span className="ml-1 text-xs font-bold text-slate-400">{t("streak.daysUnit")}</span>
              </p>
              <span className="text-[10px] font-semibold text-slate-500">
                {isDe ? `Bonus in ${daysToBonus}T` : `Bonus in ${daysToBonus}d`}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-sky-400/20 bg-sky-500/[0.06] p-3.5">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              {isDe ? `Reset (00:00 ${tzLabel})` : `Reset (00:00 ${tzLabel})`}
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-sky-300">{formatCountdown(msLeft)}</p>
          </div>
        </div>

        <div className="mt-5 space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900/75 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
              <CalendarDays className="h-4 w-4 text-amber-400" />
              {isDe ? "7-Tage-Belohnungszyklus" : "7-Day Reward Cycle"}
            </span>
            <span className="font-mono text-[11px] font-bold text-slate-400">{progressPct}%</span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-950">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
            {STREAK_CYCLE_REWARDS.map((item) => {
              const completed = cycleDay >= item.day;
              const isToday = cycleDay === item.day && claimedToday;
              const isNextUp = item.day === nextReward.day;
              const isGrand = item.day === 7;
              return (
                <div
                  key={item.day}
                  className={`relative flex flex-col items-center justify-between rounded-2xl border px-2 py-3 text-center transition ${
                    isToday
                      ? "border-amber-400/80 bg-amber-500/15 shadow-[0_0_16px_rgba(245,158,11,0.2)]"
                      : isNextUp
                        ? "border-sky-400/55 bg-sky-500/10"
                        : completed
                          ? "border-emerald-500/35 bg-emerald-500/10"
                          : isGrand
                            ? "border-orange-400/35 bg-gradient-to-b from-orange-500/10 to-surface-950"
                            : "border-white/[0.07] bg-surface-950/70"
                  }`}
                >
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${
                      isToday
                        ? "text-amber-300"
                        : isNextUp
                          ? "text-sky-300"
                          : isGrand
                            ? "text-orange-300"
                            : "text-slate-400"
                    }`}
                  >
                    {t("streak.dayLabel", { day: item.day })}
                  </span>

                  <div className="my-2.5 flex flex-col items-center gap-1">
                    <div className="inline-flex items-center gap-1 font-mono text-xs font-black text-amber-300">
                      <Coins className="h-3.5 w-3.5" />
                      {item.coins}
                    </div>
                    {item.packs > 0 && (
                      <div className="inline-flex items-center gap-0.5 rounded-md border border-orange-400/35 bg-orange-500/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-orange-200">
                        <Sparkles className="h-2.5 w-2.5" />+{item.packs}
                      </div>
                    )}
                  </div>

                  {completed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-extrabold text-emerald-300">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                      {isToday ? (isDe ? "Heute" : "Today") : isDe ? "Erhalten" : "Done"}
                    </span>
                  ) : isNextUp ? (
                    <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[9px] font-extrabold text-sky-300">
                      {isDe ? "Morgen" : "Next"}
                    </span>
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-white/15" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-surface-900/60 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Gift className="h-4 w-4 text-amber-400" />
            <span>
              {isDe ? "Nächste Belohnung" : "Next reward"} (
              <strong className="text-white">{t("streak.dayLabel", { day: nextReward.day })}</strong>):
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-black text-amber-300">
              +{nextReward.coins} <Coins className="h-3.5 w-3.5" />
            </span>
            {nextReward.packs > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-orange-300">
                <Sparkles className="h-3 w-3" />+{nextReward.packs} Packs
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            {isDe ? `Reset täglich um 00:00 ${tzLabel}` : `Resets daily at 00:00 ${tzLabel}`}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
