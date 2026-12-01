import { useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Bug, Save, X, XCircle } from "lucide-react";
import { isBugReportBanned } from "@/features/profile/banUtils";
import type { BugReportRecord, ProfileRecord } from "@/types/domain";
import { formatGermanCet } from "./cetDateUtils";

export interface EnrichedBugReport {
  report: BugReportRecord;
  reporterName: string;
  globalNumber: number;
  userNumber: number;
}

const STATUS_OPTIONS: Array<{ value: BugReportRecord["status"]; label: string; activeClass: string }> = [
  { value: "open", label: "Open", activeClass: "border-amber-400/70 bg-amber-500/20 text-amber-200" },
  { value: "in_progress", label: "In Progress", activeClass: "border-sky-400/70 bg-sky-500/20 text-sky-200" },
  { value: "resolved", label: "Resolved", activeClass: "border-emerald-400/70 bg-emerald-500/20 text-emerald-200" },
  { value: "declined", label: "Declined (Not a Bug)", activeClass: "border-rose-400/70 bg-rose-500/20 text-rose-200" },
  { value: "closed", label: "Closed", activeClass: "border-slate-400/60 bg-slate-500/20 text-slate-200" },
];

export function BugReportDetailModal({
  item,
  reporterProfile,
  isSaving,
  isBanning,
  onSave,
  onBanReporter,
  onClose,
}: {
  item: EnrichedBugReport;
  reporterProfile?: ProfileRecord;
  isSaving: boolean;
  isBanning: boolean;
  onSave: (status: BugReportRecord["status"], note: string | null) => void;
  onBanReporter: (userId: string, hours: number | null, permanent: boolean) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<BugReportRecord["status"]>(item.report.status);
  const [note, setNote] = useState(item.report.admin_note ?? "");
  const [banHours, setBanHours] = useState(24);
  const [banPerm, setBanPerm] = useState(false);

  const alreadyBanned = isBugReportBanned(reporterProfile);

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-[#14151b] p-5 text-xs shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-rose-400" />
            <h2 className="text-base font-extrabold text-white">
              Bug Report #{item.globalNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-surface-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-surface-950/70 p-3 text-[11px]">
          <div>
            <span className="text-slate-500">Submitted by</span>
            <p className="font-bold text-white">{item.reporterName}</p>
          </div>
          <div>
            <span className="text-slate-500">Submitted at (CET)</span>
            <p className="font-mono text-slate-200">{formatGermanCet(item.report.created_at)}</p>
          </div>
          <div>
            <span className="text-slate-500">Report ID</span>
            <p className="font-mono font-bold text-amber-300">#{item.globalNumber}</p>
          </div>
          <div>
            <span className="text-slate-500">User Reports</span>
            <p className="font-mono font-bold text-sky-300">
              #{item.userNumber} by {item.reporterName}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-bold text-white">{item.report.title}</p>
          <p className="whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-surface-950/70 p-3 leading-relaxed text-slate-200">
            {item.report.description}
          </p>
        </div>

        <div className="space-y-2">
          <span className="block font-semibold text-slate-400">Set Status</span>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                  status === opt.value
                    ? opt.activeClass
                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1 pt-1">
            <span className="text-slate-400">Admin Note / Decline Reason (optional)</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Explain why this was resolved or declined..."
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
        </div>

        <div className="space-y-2.5 rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-200">
              <Ban className="h-3.5 w-3.5 text-rose-400" />
              Bug Submission Ban ({item.reporterName})
            </span>
            {alreadyBanned && (
              <span className="rounded bg-rose-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                Currently Banned
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBanPerm(false);
                setBanHours(24);
              }}
              className={`rounded-lg border px-2.5 py-1 font-bold ${
                !banPerm && banHours === 24
                  ? "border-rose-400 bg-rose-500/25 text-white"
                  : "border-white/10 bg-surface-900 text-slate-300"
              }`}
            >
              24h
            </button>
            <button
              type="button"
              onClick={() => {
                setBanPerm(false);
                setBanHours(168);
              }}
              className={`rounded-lg border px-2.5 py-1 font-bold ${
                !banPerm && banHours === 168
                  ? "border-rose-400 bg-rose-500/25 text-white"
                  : "border-white/10 bg-surface-900 text-slate-300"
              }`}
            >
              7d
            </button>
            <button
              type="button"
              onClick={() => setBanPerm(true)}
              className={`rounded-lg border px-2.5 py-1 font-bold ${
                banPerm
                  ? "border-rose-400 bg-rose-500/25 text-white"
                  : "border-white/10 bg-surface-900 text-slate-300"
              }`}
            >
              Permanent
            </button>
            <button
              type="button"
              disabled={isBanning}
              onClick={() => onBanReporter(item.report.user_id, banPerm ? null : banHours, banPerm)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-45"
            >
              <Ban className="h-3.5 w-3.5" />
              {banPerm ? "Ban Permanently" : `Ban (${banHours}h)`}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onSave("declined", note.trim() || null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2 font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-45"
          >
            <XCircle className="h-3.5 w-3.5" /> Decline (Not a Bug)
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-semibold text-slate-200 hover:bg-surface-700"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onSave(status, note.trim() || null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" /> Save
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
