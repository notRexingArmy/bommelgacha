import { useState } from "react";
import { Ban, LogOut, RefreshCw } from "lucide-react";
import { formatBanDuration } from "@/features/profile/banUtils";
import { authService } from "@/services/authService";
import type { ProfileRecord } from "@/types/domain";

export function BannedScreen({
  profile,
  onRecheck,
}: {
  profile: ProfileRecord;
  onRecheck: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const durationText = formatBanDuration(profile.game_banned_until, profile.is_permanently_banned);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await authService.signOut();
      onRecheck();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-950 p-6 text-slate-100">
      <section className="flex w-full max-w-md flex-col items-center rounded-3xl border border-rose-500/40 bg-surface-900 p-8 text-center shadow-2xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/45 bg-rose-500/15 text-rose-400">
          <Ban className="h-8 w-8" />
        </div>

        <h1 className="mt-5 text-2xl font-black tracking-tight text-white">Account Suspended</h1>

        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          <span className="font-bold text-slate-200">{profile.username}</span> is currently banned from accessing Bommel Gacha.
        </p>

        <div className="mt-4 w-full rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-2.5 font-mono text-xs font-bold text-rose-200">
          {durationText}
        </div>

        <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2.5">
          {!profile.is_permanently_banned && (
            <button
              type="button"
              disabled={busy}
              onClick={onRecheck}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-100 hover:bg-surface-700 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check Status
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/45 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </button>
        </div>
      </section>
    </div>
  );
}