import { useState } from "react";
import { LogIn, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { authService } from "@/services/authService";

interface LoginScreenProps {
  externalError?: string | null;
  onStartLogin?: () => void;
}

export function LoginScreen({ externalError, onStartLogin }: LoginScreenProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setErr(null);
    onStartLogin?.();
    try {
      await authService.signInWithDiscord();
    } catch (e) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "[AUTH-00] Unknown OAuth error";
      setErr(msg);
    } finally {
      setLoading(false);
    }
  };

  const displayError = err ?? externalError ?? null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-950 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-surface-900 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-white">{t("app.title")}</h1>
        <p className="mt-2 text-xs text-slate-400">{t("auth.tagline")}</p>

        {displayError && (
          <p className="mt-3 break-words rounded-lg bg-rose-500/15 p-2 text-left font-mono text-xs text-rose-300 select-text">
            {displayError}
          </p>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleLogin()}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#4752C4] disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" />
          {loading ? t("auth.signingIn") : t("auth.signInDiscord")}
        </button>
      </div>
    </div>
  );
}