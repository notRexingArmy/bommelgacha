import { useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Bug, CheckCircle2, ClipboardList, Lightbulb, Send, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSocialData } from "@/hooks/useSocialData";
import { socialService } from "@/services/socialService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { formatBanDuration, isBugReportBanned } from "./banUtils";

type FeedbackMode = "bug" | "feature";
type BugCategoryId = "ui" | "packs" | "trading" | "mobile" | "other";
type FeatureCategoryId = "gameplay" | "packs" | "trading" | "social" | "ui" | "other";

const BUG_CATEGORIES: Array<{ id: BugCategoryId; labelEn: string; labelDe: string }> = [
  { id: "ui", labelEn: "UI / Visual", labelDe: "UI / Darstellung" },
  { id: "packs", labelEn: "Packs & Cards", labelDe: "Packs & Karten" },
  { id: "trading", labelEn: "Trading", labelDe: "Handel" },
  { id: "mobile", labelEn: "Mobile", labelDe: "Mobil-App" },
  { id: "other", labelEn: "Other", labelDe: "Sonstiges" },
];

const FEATURE_CATEGORIES: Array<{ id: FeatureCategoryId; labelEn: string; labelDe: string }> = [
  { id: "gameplay", labelEn: "Gameplay", labelDe: "Gameplay" },
  { id: "packs", labelEn: "Packs & Cards", labelDe: "Packs & Karten" },
  { id: "trading", labelEn: "Trading", labelDe: "Handel" },
  { id: "social", labelEn: "Social & Profile", labelDe: "Soziales & Profil" },
  { id: "ui", labelEn: "UI / QoL", labelDe: "UI / Komfort" },
  { id: "other", labelEn: "Other", labelDe: "Sonstiges" },
];

function feedbackStatusStyle(status: string): string {
  if (status === "resolved" || status === "done") return "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35";
  if (status === "in_progress") return "bg-sky-500/15 text-sky-300 border border-sky-500/35";
  if (status === "planned") return "bg-violet-500/15 text-violet-300 border border-violet-500/35";
  if (status === "declined") return "bg-rose-500/15 text-rose-300 border border-rose-500/35";
  if (status === "closed") return "bg-slate-500/15 text-slate-300 border border-white/10";
  return "bg-amber-500/15 text-amber-300 border border-amber-500/35";
}

export function BugReportModal({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { bugReportModalOpen, setBugReportModalOpen, language } = useUiStore();
  const { bugReports, submitBug } = useSocialData(profile.id);
  const [mode, setMode] = useState<FeedbackMode>("bug");
  const [tab, setTab] = useState<"submit" | "mine">("submit");
  const [bugCategory, setBugCategory] = useState<BugCategoryId>(isMobilePlatform() ? "mobile" : "ui");
  const [featureCategory, setFeatureCategory] = useState<FeatureCategoryId>("gameplay");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saved, setSaved] = useState(false);

  const featureRequestsQuery = useQuery({
    queryKey: ["my-feature-requests", profile.id],
    queryFn: () => socialService.listMyFeatureRequests(profile.id),
    enabled: bugReportModalOpen && mode === "feature",
  });

  const submitFeature = useMutation({
    mutationFn: () =>
      socialService.submitFeatureRequest(profile.id, featureCategory, title, description),
    onSuccess: () => {
      setTitle("");
      setDescription("");
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ["my-feature-requests", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to submit", "error"),
  });

  if (!bugReportModalOpen) return null;

  const isDe = language === "de";
  const isBugMode = mode === "bug";
  const banned = isBugReportBanned(profile);
  const banDuration = formatBanDuration(
    profile.bug_report_banned_until ?? null,
    Boolean(profile.is_bug_report_permanently_banned),
  );
  const reportsList = bugReports.data ?? [];
  const featuresList = featureRequestsQuery.data ?? [];

  const handleClose = () => {
    setMode("bug");
    setTab("submit");
    setSaved(false);
    setBugReportModalOpen(false);
  };

  const handleSwitchMode = (nextMode: FeedbackMode) => {
    setMode(nextMode);
    setSaved(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (banned || !title.trim() || !description.trim()) return;
    setSaved(false);

    if (isBugMode) {
      const catMeta = BUG_CATEGORIES.find((c) => c.id === bugCategory);
      const catLabel = isDe ? catMeta?.labelDe : catMeta?.labelEn;
      const platformTag = isMobilePlatform() ? "Mobile" : "Desktop";
      const formattedDesc = `[${catLabel ?? bugCategory} · ${platformTag}]\n${description.trim()}`;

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
      return;
    }

    submitFeature.mutate();
  };

  const isPending = isBugMode ? submitBug.isPending : submitFeature.isPending;

  return createPortal(
    <div
      onClick={handleClose}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#15161d] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                isBugMode
                  ? "border-rose-500/35 bg-rose-500/15 text-rose-400"
                  : "border-amber-400/35 bg-amber-500/15 text-amber-300"
              }`}
            >
              {isBugMode ? <Bug className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />}
            </span>
            <div>
              <h2 className="text-sm font-black text-white sm:text-base">
                {isBugMode ? t("bugReport.title") : isDe ? "Feature vorschlagen" : "Suggest a Feature"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBugMode
                  ? isDe
                    ? "Melde Fehler oder prüfe deine Meldungen"
                    : "Submit issues or track your reports"
                  : isDe
                    ? "Teile Ideen & Wünsche für kommende Updates"
                    : "Share ideas and improvements for upcoming updates"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-surface-950/60 px-4 py-2 text-xs sm:px-5">
          <div className="inline-flex rounded-lg border border-white/10 bg-surface-900 p-0.5">
            <button
              type="button"
              onClick={() => handleSwitchMode("bug")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold transition ${
                isBugMode
                  ? "bg-rose-500 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Bug className="h-3.5 w-3.5" />
              {isDe ? "Bug melden" : "Report Bug"}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("feature")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold transition ${
                !isBugMode
                  ? "bg-amber-500 text-surface-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {isDe ? "Feature vorschlagen" : "Suggest Feature"}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab("submit")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold transition ${
                tab === "submit" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Send className="h-3 w-3" />
              {isDe ? "Neu" : "Submit"}
            </button>
            <button
              type="button"
              onClick={() => setTab("mine")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold transition ${
                tab === "mine" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <ClipboardList className="h-3 w-3" />
              {isDe ? "Meine" : "Mine"}
              {(isBugMode ? reportsList.length : featuresList.length) > 0 && (
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-200">
                  {isBugMode ? reportsList.length : featuresList.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="bommel-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === "submit" ? (
            banned ? (
              <div className="flex items-start gap-3 rounded-xl border border-rose-500/45 bg-rose-950/35 p-4 text-xs">
                <Ban className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p className="font-extrabold text-rose-200">
                    {isDe
                      ? "Bug-/Feedback-Meldungen sind für dich gesperrt"
                      : "Bug and feature submissions are disabled for your account"}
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
                    {isBugMode
                      ? BUG_CATEGORIES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setBugCategory(c.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              bugCategory === c.id
                                ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                                : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {isDe ? c.labelDe : c.labelEn}
                          </button>
                        ))
                      : FEATURE_CATEGORIES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setFeatureCategory(c.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              featureCategory === c.id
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
                    <span className="font-semibold">
                      {isBugMode ? t("bugReport.subject") : isDe ? "Titel der Idee" : "Feature Title"}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{title.length} / 120</span>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      isBugMode
                        ? t("bugReport.subjectPlaceholder")
                        : isDe
                          ? "z.B. Tausch-Angebote nach Wunschliste filtern"
                          : "e.g. Filter trade offers by wishlist"
                    }
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="font-semibold">
                      {isBugMode ? t("bugReport.details") : isDe ? "Beschreibung" : "Description"}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {description.length} / {isBugMode ? 950 : 1200}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={isBugMode ? 950 : 1200}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      isBugMode
                        ? t("bugReport.detailsPlaceholder")
                        : isDe
                          ? "Wie soll das Feature funktionieren und warum wäre es cool?"
                          : "How should it work and why would it improve the game?"
                    }
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                {saved && (
                  <p className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {isBugMode
                      ? t("bugReport.submitted")
                      : isDe
                        ? "Danke! Dein Feature-Vorschlag wurde eingereicht."
                        : "Thanks! Your feature suggestion was submitted."}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending || !title.trim() || !description.trim()}
                  className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-amber-400 disabled:opacity-45"
                >
                  {isBugMode
                    ? t("bugReport.submit")
                    : isDe
                      ? "Vorschlag senden"
                      : "Submit Suggestion"}
                </button>
              </form>
            )
          ) : isBugMode ? (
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
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${feedbackStatusStyle(r.status)}`}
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
          ) : (
            <div className="space-y-2 text-xs">
              {featuresList.length === 0 ? (
                <p className="py-6 text-center text-slate-500">
                  {isDe ? "Noch keine Vorschläge eingereicht." : "No feature suggestions submitted yet."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {featuresList.map((r) => (
                    <li
                      key={r.id}
                      className="space-y-1.5 rounded-xl border border-white/[0.06] bg-surface-900/90 px-3.5 py-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <span className="inline-block rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] uppercase text-slate-300">
                            {r.category}
                          </span>
                          <p className="font-bold text-white">{r.title}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${feedbackStatusStyle(r.status)}`}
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
