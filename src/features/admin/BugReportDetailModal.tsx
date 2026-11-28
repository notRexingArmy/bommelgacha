import { useState } from "react";
import { createPortal } from "react-dom";
import { Bug, Save, X } from "lucide-react";
import type { BugReportRecord } from "@/types/domain";
import { formatGermanCet } from "./cetDateUtils";

export interface EnrichedBugReport {
  report: BugReportRecord;
  reporterName: string;
  globalNumber: number;
  userNumber: number;
}

export function BugReportDetailModal({
  item,
  isSaving,
  onSave,
  onClose,
}: {
  item: EnrichedBugReport;
  isSaving: boolean;
  onSave: (status: BugReportRecord["status"], note: string | null) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<BugReportRecord["status"]>(item.report.status);
  const [note, setNote] = useState(item.report.admin_note ?? "");

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-[#14151b] p-5 text-xs shadow-2xl"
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
            <span className="text-slate-500">Global Report Index</span>
            <p className="font-mono font-bold text-amber-300">#{item.globalNumber} ever</p>
          </div>
          <div>
            <span className="text-slate-500">User Report Count</span>
            <p className="font-mono font-bold text-sky-300">
              #{item.userNumber} by {item.reporterName}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-bold text-white">{item.report.title}</p>
          <p className="whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-surface-950/70 p-3 leading-relaxed text-slate-300">
            {item.report.description}
          </p>
        </div>

        <div className="space-y-2.5">
          <label className="block space-y-1">
            <span className="text-slate-400">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BugReportRecord["status"])}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            >
              <option value="open">open</option>
              <option value="in_progress">in_progress</option>
              <option value="resolved">resolved</option>
              <option value="closed">closed</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Admin Note (optional)</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}