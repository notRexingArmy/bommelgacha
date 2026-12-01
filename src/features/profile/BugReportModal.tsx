import { useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Bug, CheckCircle2, ClipboardList, Send, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSocialData } from "@/hooks/useSocialData";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { formatBanDuration, isBugReportBanned } from "./banUtils";

type BugCategoryId = "ui" | "packs" | "trading" | "mobile" | "other";

const BUG_CATEGORIES: Array<{ id: BugCategoryId; labelEn: string; labelDe: string }> = [
  { id: "ui", labelEn: "UI / Visual", labelDe: "UI / Darstellung" },
  { id: "packs", labelEn: "Packs & Cards", labelDe: "Packs & Karten" },
  { id: "trading", labelEn: "Trading", labelDe: "Handel" },
  { id: "mobile", labelEn: "Mobile", labelDe: "Mobil-App" },
  { id: "other", labelEn: "Other", labelDe: "Sonstiges" },
];

function bugStatusStyle(status: string): string {
  if (status === "resolved") return "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35";
  if (status === "in_progress") return "bg-sky-500/15 text-sky-300 border border-sky-500/35";
  if (status === "declined") return "bg-rose-500/15 text-rose-300 border border-rose-500/35";
  if (status === "closed") return "bg-slate-500/15 text-slate-300 border border-white/10";
  return "bg-amber-500/15 text-amber-300 border border-amber-500/35";
}

export function BugReportModal({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const { bugReportModalOpen, setBugReportModalOpen, language } = useUiStore();
  const { bugReports, submitBug } = useSocialData(profile.id);
  const [tab, setTab] = useState<"submit" | "mine">("submit");
  const [category, setCategory] = useState<BugCategoryId>(isMobilePlatform() ? "mobile" : "ui");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saved, setSaved] = useState(false);

  if (!bugReportModalOpen) return null;

  const isDe = language === "de";
  const banned = isBugReportBanned(profile);
  const banDuration = formatBanDuration(
    profile.bug_report_banned_until ?? null,
    Boolean(profile.is_bug_report_permanently_banned),
  );
  const reportsList = bugReports.data ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (banned || !title.trim() || !description.trim()) return;
    setSaved(false);
    const catMeta = BUG_CATEGORIES.find((c) => c.id === category);
    const catLabel = isDe ? catMeta?.labelDe : catMeta?.labelEn;
    const platformTag = isMobilePlatform() ? "Mobile" : "Desktop";
    const formattedDesc = `[${catLabel ?? category} · ${platformTag}]\n${description.trim()}`;

    submitBug.mutate(
      { title: title.trim(), description: formattedDesc },
      {
        onSuccess: () => {
          setTitle("");
          setDescription("");
          setSaved(true);
        },
      },
    );
  };

  return createPortal(
    <div
      onClick={() => setBugReportModalOpen(false)}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#15161d] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
              <Bug className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-black text-white sm:text-base">{t("bugReport.title")}</h2>
              <p className="text-[11px] text-slate-400">
                {isDe ? "Melde Fehler oder prüfe deine Meldungen" : "Submit issues or track your reports"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBugReportModalOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border-b border-white/[0.06] bg-surface-950/60 px-4 py-2 text-xs sm:px-5">
          <button
            type="button"
            onClick={() => setTab("submit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
              tab === "submit" ? "bg-amber-500 text-surface-950" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            {isDe ? "Bug melden" : "Report Issue"}
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
              tab === "mine" ? "bg-amber-500 text-surface-950" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            {t("bugReport.myReports")}
            {reportsList.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                  tab === "mine" ? "bg-surface-950/20 text-surface-950" : "bg-white/10 text-slate-200"
                }`}
              >
                {reportsList.length}
              </span>
            )}
          </button>
        </div>

        <div className="bommel-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === "submit" ? (
            banned ? (
              <div className="flex items-start gap-3 rounded-xl border border-rose-500/45 bg-rose-950/35 p-4 text-xs">
                <Ban className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p className="font-extrabold text-rose-200">
                    {isDe ? "Bug-Meldungen sind für dich gesperrt" : "Bug reporting is disabled for your account"}
                  </p>
                  {banDuration && <p className="font-mono text-[11px] text-rose-300/90">{banDuration}</p>}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <span className="block font-semibold text-slate-300">
                    {isDe ? "Bereich / Kategorie" : "Category"}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BUG_CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          category === c.id
                            ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                            : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25 hover:text-white"
                        }`}
                      >
                        {isDe ? c.labelDe : c.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="font-semibold">{t("bugReport.subject")}</span>
                    <span className="font-mono text-[10px] text-slate-500">{title.length} / 120</span>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("bugReport.subjectPlaceholder")}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="font-semibold">{t("bugReport.details")}</span>
                    <span className="font-mono text-[10px] text-slate-500">{description.length} / 950</span>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={950}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("bugReport.detailsPlaceholder")}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                {saved && (
                  <p className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {t("bugReport.submitted")}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitBug.isPending || !title.trim() || !description.trim()}
                  className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-amber-400 disabled:opacity-45"
                >
                  {t("bugReport.submit")}
                </button>
              </form>
            )
          ) : (
            <div className="space-y-2 text-xs">
              {reportsList.length === 0 ? (
                <p className="py-6 text-center text-slate-500">{t("bugReport.noReports")}</p>
              ) : (
                <ul className="space-y-2">
                  {reportsList.map((r) => (
                    <li
                      key={r.id}
                      className="space-y-1.5 rounded-xl border border-white/[0.06] bg-surface-900/90 px-3.5 py-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-white">{r.title}</span>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${bugStatusStyle(r.status)}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-[11px] text-slate-400">{r.description}</p>
                      {r.admin_note && (
                        <p className="rounded-lg border border-amber-400/20 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          {isDe ? "Admin-Notiz:" : "Admin note:"} {r.admin_note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
