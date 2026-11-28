import { useMemo, useState } from "react";
import { Calendar, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  CHANGELOG_ENTRIES,
  pickLocalizedText,
  type ChangelogTag,
} from "@/config/changelog";
import { useUiStore } from "@/stores/uiStore";

type FilterTag = "all" | ChangelogTag;

const TAG_BADGE_STYLES: Record<ChangelogTag, string> = {
  feature: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  improvement: "border-sky-500/35 bg-sky-500/15 text-sky-300",
  fix: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  balance: "border-amber-500/35 bg-amber-500/15 text-amber-300",
};

const TAG_LABEL_KEYS: Record<ChangelogTag, string> = {
  feature: "updates.tagFeature",
  improvement: "updates.tagImprovement",
  fix: "updates.tagFix",
  balance: "updates.tagBalance",
};

const FILTER_OPTIONS: FilterTag[] = ["all", "feature", "improvement", "fix", "balance"];

export function GameUpdatesPage() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const [filter, setFilter] = useState<FilterTag>("all");

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [language],
  );

  const visibleEntries = useMemo(() => {
    if (filter === "all") return CHANGELOG_ENTRIES;
    return CHANGELOG_ENTRIES.map((entry) => ({
      ...entry,
      changes: entry.changes.filter((change) => change.tag === filter),
    })).filter((entry) => entry.changes.length > 0);
  }, [filter]);

  const formatDate = (isoDate: string) => {
    const parsed = new Date(`${isoDate}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? isoDate : dateFormatter.format(parsed);
  };

  return (
    <div className="w-full space-y-6 px-6 py-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <h1 className="text-3xl font-black tracking-tight text-white">{t("updates.title")}</h1>
          </div>
          <p className="text-sm text-slate-400">{t("updates.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt;
            const label = opt === "all" ? t("updates.filterAll") : t(TAG_LABEL_KEYS[opt]);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setFilter(opt)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-900 text-slate-400 hover:bg-surface-800 hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-10 text-center text-sm text-slate-400">
          {t("updates.empty")}
        </div>
      ) : (
        <div className="space-y-5">
          {visibleEntries.map((entry, idx) => {
            const isLatest = idx === 0 && entry.version === CHANGELOG_ENTRIES[0]?.version;
            return (
              <article
                key={entry.version}
                className="rounded-2xl border border-white/[0.07] bg-surface-900 p-6 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-extrabold text-amber-300">
                      v{entry.version}
                    </span>
                    {isLatest && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-500/30">
                        {t("updates.latest")}
                      </span>
                    )}
                    <h2 className="text-lg font-extrabold text-white">
                      {pickLocalizedText(entry.title, language)}
                    </h2>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    {formatDate(entry.date)}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  {pickLocalizedText(entry.summary, language)}
                </p>

                <ul className="mt-4 space-y-2.5">
                  {entry.changes.map((change, changeIdx) => (
                    <li
                      key={`${entry.version}-${changeIdx}`}
                      className="flex items-start gap-3 rounded-xl border border-white/[0.05] bg-surface-950/60 px-3.5 py-2.5"
                    >
                      <span
                        className={`mt-0.5 shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${TAG_BADGE_STYLES[change.tag]}`}
                      >
                        {t(TAG_LABEL_KEYS[change.tag])}
                      </span>
                      <span className="text-sm leading-snug text-slate-200">
                        {pickLocalizedText(change.text, language)}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
