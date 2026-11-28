import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GAME_CONFIG } from "@/config/gameConfig";

interface FairValueBarProps {
  senderValue: number;
  receiverValue: number;
  senderCount: number;
  receiverCount: number;
}

export function evaluateFairValue(senderValue: number, receiverValue: number, senderCount: number, receiverCount: number) {
  if (senderCount < 1 || receiverCount < 1) {
    return { valid: false, reason: "need_both" as const, minRatioPct: 0 };
  }
  const minVal = Math.min(senderValue, receiverValue);
  const maxVal = Math.max(senderValue, receiverValue);
  if (maxVal <= 0) return { valid: false, reason: "invalid" as const, minRatioPct: 0 };
  const ratio = minVal / maxVal;
  return {
    valid: ratio >= GAME_CONFIG.FAIR_VALUE_MIN_RATIO,
    reason: ratio >= GAME_CONFIG.FAIR_VALUE_MIN_RATIO ? ("ok" as const) : ("invalid" as const),
    minRatioPct: Math.round(ratio * 100),
  };
}

export function FairValueBar({ senderValue, receiverValue, senderCount, receiverCount }: FairValueBarProps) {
  const { t } = useTranslation();
  const status = evaluateFairValue(senderValue, receiverValue, senderCount, receiverCount);
  const total = senderValue + receiverValue;
  const senderShare = total > 0 ? Math.round((senderValue / total) * 100) : 50;
  const receiverShare = 100 - senderShare;

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold uppercase tracking-wider text-slate-400">{t("trading.fairValueTitle")}</span>
        <span
          className={`inline-flex items-center gap-1.5 font-semibold ${
            status.valid ? "text-emerald-300" : status.reason === "need_both" ? "text-slate-400" : "text-rose-300"
          }`}
        >
          {status.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
          {status.reason === "ok"
            ? t("trading.fairValueValid", { ratio: status.minRatioPct })
            : status.reason === "need_both"
              ? t("trading.fairValueNeedBoth")
              : t("trading.fairValueInvalid")}
        </span>
      </div>

      <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-surface-800">
        <div
          className={`transition-all duration-300 ${status.valid ? "bg-amber-400" : "bg-rose-500"}`}
          style={{ width: `${senderShare}%` }}
        />
        <div
          className={`transition-all duration-300 ${status.valid ? "bg-sky-400" : "bg-rose-900"}`}
          style={{ width: `${receiverShare}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-xs">
        <span className="font-bold text-amber-300">
          {senderValue.toLocaleString()} pts ({senderShare}%)
        </span>
        <span className="text-slate-400">{t("trading.cardsSelected", { count: senderCount + receiverCount })}</span>
        <span className="font-bold text-sky-300">
          {receiverValue.toLocaleString()} pts ({receiverShare}%)
        </span>
      </div>
    </div>
  );
}