import { AlertTriangle, Download, RefreshCw, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { UpdaterPhase } from "@/hooks/useAppUpdater";

interface UpdateSplashScreenProps {
  phase: Exclude<UpdaterPhase, "ready">;
  version: string | null;
  currentVersion: string | null;
  progress: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  error: string | null;
  onRetry: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateSplashScreen({
  phase,
  version,
  currentVersion,
  progress,
  downloadedBytes,
  totalBytes,
  error,
  onRetry,
}: UpdateSplashScreenProps) {
  const { t } = useTranslation();

  const isError = phase === "error";
  const isInstalling = phase === "installing";
  const isDownloading = phase === "downloading";
  const determinate = isInstalling || (isDownloading && progress !== null);
  const clampedProgress = isInstalling ? 100 : Math.min(100, Math.max(0, progress ?? 0));

  const statusText = isError
    ? t("updater.failedTitle")
    : isInstalling
      ? t("updater.installing")
      : isDownloading && version
        ? t("updater.downloading", { version })
        : t("updater.checking");

  const metaLeft = isInstalling
    ? t("updater.restarting")
    : isDownloading
      ? totalBytes && totalBytes > 0
        ? `${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`
        : downloadedBytes > 0
          ? formatBytes(downloadedBytes)
          : t("updater.preparing")
      : t("updater.pleaseWait");

  const metaRight = determinate ? `${clampedProgress}%` : "";

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-surface-950 p-6">
      <section className="flex w-full max-w-md flex-col items-center rounded-3xl border border-slate-800/90 bg-surface-900 p-8 text-center shadow-2xl">
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ${
            isError
              ? "border border-rose-500/40 bg-rose-500/15 text-rose-300"
              : "bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-amber-400 text-white"
          }`}
        >
          {isError ? (
            <AlertTriangle className="h-7 w-7" />
          ) : isDownloading || isInstalling ? (
            <Download className="h-7 w-7" />
          ) : (
            <Sparkles className="h-7 w-7" />
          )}
        </div>

        <h1 className="mt-4 text-xl font-black tracking-tight text-white">{t("app.title")}</h1>

        {version && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-0.5 font-mono text-[11px] font-bold text-amber-300">
            {currentVersion ? `v${currentVersion} → v${version}` : `v${version}`}
          </div>
        )}

        <p className="mt-4 text-sm font-semibold text-slate-200">{statusText}</p>

        {!isError ? (
          <div className="mt-5 w-full">
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-950 ring-1 ring-slate-800">
              {determinate ? (
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                    isInstalling
                      ? "animate-pulse bg-gradient-to-r from-emerald-400 to-amber-400"
                      : "bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-400"
                  }`}
                  style={{ width: `${clampedProgress}%` }}
                />
              ) : (
                <div className="animate-bommel-indeterminate h-full w-1/3 rounded-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-400" />
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>{metaLeft}</span>
              {metaRight && <span className="font-mono font-bold tabular-nums text-amber-300">{metaRight}</span>}
            </div>
          </div>
        ) : (
          <div className="mt-4 flex w-full flex-col items-center">
            <p className="text-xs leading-relaxed text-slate-400">
              {t("updater.failedDesc", { version: version ?? "" })}
            </p>
            {error && (
              <p className="mt-3 w-full break-words rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-left font-mono text-[11px] text-rose-300 select-text">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={onRetry}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-surface-950 hover:bg-amber-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t("updater.retry")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
