import { createPortal } from "react-dom";
import { AlertTriangle, ArrowRight, Clock, Coins, Layers, Package, Sparkles, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRevertNoticeRecord } from "@/types/domain";

function StatCompareRow({
  icon,
  label,
  before,
  after,
  accentClass = "text-white",
}: {
  icon: React.ReactNode;
  label: string;
  before?: number;
  after: number;
  accentClass?: string;
}) {
  const delta = before !== undefined ? after - before : null;
  const changed = delta !== null && delta !== 0;

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-surface-950 px-3 py-2">
      <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
        {icon}
        {label}
      </span>

      <div className="flex items-center gap-2 font-mono text-xs">
        {before !== undefined && (
          <>
            <span className="text-slate-400">{before.toLocaleString()}</span>
            <ArrowRight className="h-3 w-3 text-slate-500" />
          </>
        )}
        <span className={`font-black ${accentClass}`}>{after.toLocaleString()}</span>
        {changed && delta !== null && (
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
              delta > 0
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-rose-500/15 text-rose-300"
            }`}
          >
            {delta > 0 ? `+${delta.toLocaleString()}` : delta.toLocaleString()}
          </span>
        )}
      </div>
    </div>
  );
}

export function ProfileRevertNoticeModal({
  notice,
  isAcknowledging,
  onAcknowledge,
}: {
  notice: ProfileRevertNoticeRecord;
  isAcknowledging: boolean;
  onAcknowledge: () => void;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const locale = language === "de" ? "de-DE" : "en-GB";

  const revertedDate = new Date(notice.reverted_to_at).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const stats = notice.restored_stats;
  const prev = stats.previous;

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/45 bg-surface-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">{t("revertNotice.title")}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {t("revertNotice.subtitle")}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-surface-950/85 p-3.5 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Clock className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="text-slate-400">{t("revertNotice.revertedToLabel")}:</span>
            <span className="font-mono font-bold text-white">{revertedDate}</span>
          </div>

          {notice.reason && (
            <div className="mt-2.5 border-t border-white/[0.07] pt-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t("revertNotice.reasonLabel")}
              </p>
              <p className="mt-1 text-slate-200">{notice.reason}</p>
            </div>
          )}
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>{t("revertNotice.currentStatsHeading")}</span>
            {prev && (
              <span className="font-mono text-[10px] text-slate-500">
                {t("revertNotice.beforeLabel")} → {t("revertNotice.afterLabel")}
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            <StatCompareRow
              icon={<Trophy className="h-3.5 w-3.5 text-amber-400" />}
              label={t("profile.points")}
              before={prev ? Math.round(prev.total_points) : undefined}
              after={Math.round(stats.total_points)}
            />
            <StatCompareRow
              icon={<Layers className="h-3.5 w-3.5 text-sky-400" />}
              label={t("profile.unique")}
              before={prev?.unique_cards}
              after={stats.unique_cards}
            />
            <StatCompareRow
              icon={<Layers className="h-3.5 w-3.5 text-slate-400" />}
              label={t("home.cardsOwned")}
              before={prev?.total_cards}
              after={stats.total_cards}
            />
            <StatCompareRow
              icon={<Package className="h-3.5 w-3.5 text-orange-400" />}
              label={t("home.packsOpened")}
              before={prev?.packs_opened}
              after={stats.packs_opened}
            />
            <StatCompareRow
              icon={<Coins className="h-3.5 w-3.5 text-amber-300" />}
              label="BommelCoin"
              before={prev?.bommel_coins}
              after={stats.bommel_coins}
              accentClass="text-amber-300"
            />
            <StatCompareRow
              icon={<Sparkles className="h-3.5 w-3.5 text-emerald-400" />}
              label={t("revertNotice.packsStored")}
              before={prev?.packs_stored}
              after={stats.packs_stored}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isAcknowledging}
          onClick={onAcknowledge}
          className="mt-5 w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-surface-950 shadow-lg transition hover:bg-amber-400 disabled:opacity-50"
        >
          {t("revertNotice.okButton")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
