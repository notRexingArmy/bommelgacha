import { Clock, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { authService } from "@/services/authService";
import type { ProfileRecord } from "@/types/domain";

export function PendingApprovalScreen({
  profile,
  onRecheck,
}: {
  profile: ProfileRecord;
  onRecheck: () => void;
}) {
  const { t } = useTranslation();
  const rejected = profile.status === "rejected";

  const handleSignOut = async () => {
    await authService.signOut();
    onRecheck();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-950 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-surface-900 p-6 text-center shadow-2xl">
        <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-xl ${rejected ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/20 text-amber-300"}`}>
          {rejected ? <ShieldAlert className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
        </div>
        <h1 className="mt-4 text-lg font-bold text-white">
          {rejected ? t("auth.rejectedTitle") : t("auth.pendingTitle")}
        </h1>
        <p className="mt-2 text-xs text-slate-400">
          {rejected ? t("auth.rejectedDesc") : t("auth.pendingDesc")}
        </p>

        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onRecheck}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("auth.checkStatus")}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-surface-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-surface-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("menu.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}