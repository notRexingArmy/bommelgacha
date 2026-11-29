import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Clock, Coins, Flame, Sparkles, Trophy, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { STREAK_CYCLE_REWARDS } from "@/services/streakService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

function getMsUntilNextBerlinMidnight(): number {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const s = Number(parts.find((p) => p.type === "second")?.value ?? 0);
  const elapsedSec = h * 3600 + m * 60 + s;
  return Math.max(1000, (86400 - elapsedSec) * 1000);
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LoginStreakModal({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const open = useUiStore((s) => s.loginStreakModalOpen);
  const setOpen = useUiStore((s) => s.setLoginStreakModalOpen);
  const [msLeft, setMsLeft] = useState(getMsUntilNextBerlinMidnight);

  useEffect(() => {
    if (!open) return;
    setMsLeft(getMsUntilNextBerlinMidnight());
    const id = window.setInterval(() => setMsLeft(getMsUntilNextBerlinMidnight()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const currentStreak = profile.login_streak ?? 0;
  const longestStreak = profile.longest_login_streak ?? currentStreak;
  const cycleDay = currentStreak > 0 ? ((currentStreak - 1) % 7) + 1 : 0;

  return createPortal(
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-3xl border border-white/10 bg-[#15161d] p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/15 text-amber-400">
            <Flame className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-black text-white">{t("streak.title")}</h2>
            <p className="text-xs text-slate-400">{t("streak.subtitle")}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
              {t("streak.current")}
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-amber-300">
              {currentStreak}
              <span className="ml-1 text-xs font-bold">{t("streak.daysUnit")}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-surface-900 p-3">
            <p className="inline-flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Trophy className="h-3 w-3 text-amber-400" />
              {t("streak.longest")}
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-white">
              {longestStreak}
              <span className="ml-1 text-xs font-bold text-slate-400">{t("streak.daysUnit")}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-surface-900 p-3">
            <p className="inline-flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Clock className="h-3 w-3 text-sky-400" />
              {t("streak.nextReset")}
            </p>
            <p className="mt-1.5 font-mono text-lg font-black text-sky-300">{formatCountdown(msLeft)}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {STREAK_CYCLE_REWARDS.map((item) => {
            const completed = cycleDay >= item.day;
            const isToday = cycleDay === item.day;
            return (
              <div
                key={item.day}
                className={`relative flex flex-col items-center justify-between rounded-2xl border px-2 py-3 text-center ${
                  isToday
                    ? "border-amber-400/75 bg-amber-500/15 shadow-[0_0_14px_rgba(245,158,11,0.2)]"
                    : completed
                      ? "border-emerald-500/35 bg-emerald-500/10"
                      : "border-white/[0.07] bg-surface-900/70"
                }`}
              >
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {t("streak.dayLabel", { day: item.day })}
                </span>
                <div className="my-2 space-y-1">
                  <div className="inline-flex items-center gap-0.5 font-mono text-xs font-black text-amber-300">
                    <Coins className="h-3 w-3" />
                    {item.coins}
                  </div>
                  {item.packs > 0 && (
                    <div className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-orange-300">
                      <Sparkles className="h-2.5 w-2.5" />+{item.packs}
                    </div>
                  )}
                </div>
                {completed ? (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-surface-950">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                ) : (
                  <span className="h-4 w-4 rounded-full border border-white/15" />
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">{t("streak.autoClaimHint")}</p>
      </div>
    </div>,
    document.body,
  );
}
