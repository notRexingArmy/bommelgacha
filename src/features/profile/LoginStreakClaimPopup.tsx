import { createPortal } from "react-dom";
import { Calendar, Coins, Flame, Gift, Sparkles, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { STREAK_CYCLE_REWARDS } from "@/services/streakService";
import type { LoginStreakClaimResult } from "@/types/domain";

export function LoginStreakClaimPopup({
  claim,
  onOpenCalendar,
  onClose,
}: {
  claim: LoginStreakClaimResult;
  onOpenCalendar: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const nextCycleDay = (claim.cycle_day % 7) + 1;
  const nextDayReward = STREAK_CYCLE_REWARDS[nextCycleDay - 1];
  const majorReward = STREAK_CYCLE_REWARDS[6];
  const daysUntilMajor = claim.cycle_day === 7 ? 7 : 7 - claim.cycle_day;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl border border-amber-400/35 bg-[#15161d] p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.18)]"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/20 text-amber-300 shadow-lg">
          <Flame className="h-7 w-7" />
        </div>

        <p className="mt-3 font-mono text-xs font-extrabold uppercase tracking-[0.2em] text-amber-400">
          {t("streak.popupDayBadge", { streak: claim.streak, cycle: claim.cycle_day })}
        </p>
        <h2 className="mt-1 text-2xl font-black text-white">{t("streak.popupTitle")}</h2>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-lg font-black text-amber-300">
            <Coins className="h-5 w-5" />+{claim.reward_coins} BommelCoin
          </span>
          {claim.reward_packs > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500/25 px-3 py-1 font-mono text-sm font-black text-orange-200 ring-1 ring-orange-400/50">
              <Sparkles className="h-4 w-4" />+{claim.reward_packs} Packs
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 text-left text-xs">
          <div className="rounded-xl border border-white/10 bg-surface-900 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {t("streak.tomorrowLabel", { day: nextCycleDay })}
            </p>
            <p className="mt-1 font-mono font-extrabold text-amber-300">
              +{nextDayReward.coins} Coins
              {nextDayReward.packs > 0 ? ` · +${nextDayReward.packs} Packs` : ""}
            </p>
          </div>

          <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-3">
            <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-300">
              <Gift className="h-3 w-3" />
              {t("streak.nextMajorLabel", { days: daysUntilMajor })}
            </p>
            <p className="mt-1 font-mono font-extrabold text-white">
              +{majorReward.coins} Coins · +{majorReward.packs} Packs
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCalendar();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-surface-700"
          >
            <Calendar className="h-3.5 w-3.5" />
            {t("streak.viewSchedule")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-surface-950 hover:bg-amber-400"
          >
            {t("streak.awesomeBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
