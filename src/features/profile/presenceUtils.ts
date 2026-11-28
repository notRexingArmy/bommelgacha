import type { AppLanguage } from "@/types/domain";

export function formatLastOnline(
  iso: string | null | undefined,
  language: AppLanguage,
  nowMs: number,
): string {
  if (!iso) {
    return language === "de" ? "Zuletzt online: Unbekannt" : "Last online: Unknown";
  }
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) {
    return language === "de" ? "Zuletzt online: Unbekannt" : "Last online: Unknown";
  }

  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));

  if (diffSec < 60) {
    return language === "de" ? "Zuletzt online: Gerade eben" : "Last online: Just now";
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === "de"
      ? `Zuletzt online: vor ${diffMin} Min.`
      : `Last online: ${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return language === "de"
      ? `Zuletzt online: vor ${diffHours} Std.`
      : `Last online: ${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return language === "de"
      ? `Zuletzt online: vor ${diffDays} ${diffDays === 1 ? "Tag" : "Tagen"}`
      : `Last online: ${diffDays}d ago`;
  }

  const dateStr = new Date(ts).toLocaleDateString(language === "de" ? "de-DE" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  return language === "de" ? `Zuletzt online: ${dateStr}` : `Last online: ${dateStr}`;
}