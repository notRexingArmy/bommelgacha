import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, RefreshCw, Sparkles, WifiOff } from "lucide-react";
import { useUiStore } from "@/stores/uiStore";
import { formatAppError } from "@/utils/errorCodes";

interface PageLoadStateProps {
  label?: string;
  error?: unknown;
  onRetry?: () => void;
  timeoutMs?: number;
  context?: string;
  fullScreen?: boolean;
}

export function PageLoadState({
  label,
  error,
  onRetry,
  timeoutMs = 10_000,
  context = "PAGE_LOAD",
  fullScreen = false,
}: PageLoadStateProps) {
  const language = useUiStore((s) => s.language);
  const isDe = language === "de";
  const [timedOut, setTimedOut] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (error) {
      setTimedOut(false);
      return;
    }
    setTimedOut(false);
    const id = window.setTimeout(() => setTimedOut(true), timeoutMs);
    return () => window.clearTimeout(id);
  }, [error, timeoutMs, label, context]);

  const wrapperClass = fullScreen
    ? "flex min-h-screen w-full items-center justify-center bg-surface-950 p-6"
    : "flex min-h-[52vh] w-full items-center justify-center p-6";

  if (error || timedOut) {
    const formatted = error
      ? formatAppError(error, context)
      : {
          code: "ERR_DB_TIMEOUT",
          titleDe: "Verbindung dauert länger als erwartet",
          titleEn: "Database Connection Timed Out",
          detail: isDe
            ? "Die Datenbank antwortet aktuell sehr langsam oder ist vorübergehend nicht erreichbar."
            : "The database is taking longer than expected to respond or may be temporarily unreachable.",
        };

    const isNetwork = formatted.code === "ERR_NETWORK_OFFLINE" || formatted.code === "ERR_DB_TIMEOUT";

    const copyCode = () => {
      try {
        void navigator.clipboard.writeText(`${formatted.code}: ${formatted.detail}`);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
      }
    };

    return (
      <div className={wrapperClass}>
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/30 bg-surface-900/95 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
            {isNetwork ? <WifiOff className="h-7 w-7" /> : <AlertTriangle className="h-7 w-7" />}
          </div>

          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-0.5 font-mono text-[11px] font-extrabold text-rose-200">
              {formatted.code}
            </span>
            <h2 className="text-lg font-black text-white">
              {isDe ? formatted.titleDe : formatted.titleEn}
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">{formatted.detail}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-amber-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isDe ? "Erneut versuchen" : "Retry"}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-surface-700"
            >
              {isDe ? "App neu laden" : "Reload App"}
            </button>
            <button
              type="button"
              onClick={copyCode}
              title={isDe ? "Fehlercode kopieren" : "Copy error code"}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-surface-950 px-3 py-2 font-mono text-[11px] font-bold text-slate-300 hover:text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "OK" : "Code"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div className="w-full max-w-sm space-y-5 rounded-3xl border border-white/[0.08] bg-surface-900/90 p-7 text-center shadow-2xl">
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 animate-spin rounded-full border-2 border-amber-400/20 border-t-amber-400" />
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <Sparkles className="h-5 w-5 animate-pulse" />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-black tracking-tight text-white">
            {label ?? (isDe ? "Lade Seite..." : "Loading page...")}
          </p>
          <p className="text-[11px] text-slate-400">
            {isDe ? "Daten werden synchronisiert..." : "Syncing game data..."}
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <div className="h-2 w-full animate-pulse rounded-full bg-white/[0.06]" />
          <div className="mx-auto h-2 w-3/4 animate-pulse rounded-full bg-white/[0.04]" />
        </div>
      </div>
    </div>
  );
}
