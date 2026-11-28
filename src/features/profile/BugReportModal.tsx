import { useState } from "react";
import { Bug, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSocialData } from "@/hooks/useSocialData";
import { useUiStore } from "@/stores/uiStore";

export function BugReportModal({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { bugReportModalOpen, setBugReportModalOpen } = useUiStore();
  const { bugReports, submitBug } = useSocialData(userId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saved, setSaved] = useState(false);

  if (!bugReportModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSaved(false);
    submitBug.mutate(
      { title, description },
      {
        onSuccess: () => {
          setTitle("");
          setDescription("");
          setSaved(true);
        },
      },
    );
  };

  return (
    <div
      onClick={() => setBugReportModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-surface-900 p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-rose-400" />
            <h2 className="text-base font-extrabold text-white">{t("bugReport.title")}</h2>
          </div>
          <button
            type="button"
            onClick={() => setBugReportModalOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-surface-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-300">{t("bugReport.subject")}</span>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("bugReport.subjectPlaceholder")}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-300">{t("bugReport.details")}</span>
            <textarea
              rows={4}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("bugReport.detailsPlaceholder")}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>

          {saved && <p className="rounded-lg bg-emerald-500/15 p-2 text-emerald-300">{t("bugReport.submitted")}</p>}

          <button
            type="submit"
            disabled={submitBug.isPending || !title.trim() || !description.trim()}
            className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
          >
            {t("bugReport.submit")}
          </button>
        </form>

        <div className="mt-5 space-y-2 border-t border-white/[0.07] pt-4 text-xs">
          <p className="font-bold uppercase tracking-wider text-slate-400">{t("bugReport.myReports")}</p>
          {(bugReports.data ?? []).length === 0 ? (
            <p className="text-slate-500">{t("bugReport.noReports")}</p>
          ) : (
            <ul className="bommel-scroll max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {(bugReports.data ?? []).map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-lg bg-surface-800/70 px-3 py-2">
                  <span className="truncate font-semibold text-white">{r.title}</span>
                  <span className="ml-2 shrink-0 rounded bg-surface-950 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}