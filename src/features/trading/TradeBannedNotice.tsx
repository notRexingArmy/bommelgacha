import { Ban } from "lucide-react";
import { formatBanDuration } from "@/features/profile/banUtils";
import type { ProfileRecord } from "@/types/domain";

export function TradeBannedNotice({ profile }: { profile: ProfileRecord }) {
  return (
    <div className="w-full px-6 py-10">
      <section className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-rose-500/40 bg-surface-900 p-8 text-center shadow-2xl">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/45 bg-rose-500/15 text-rose-400">
          <Ban className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-black tracking-tight text-white">Trading Restricted</h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Your account is currently trade-banned. You cannot send, receive, or accept trades until the restriction expires.
        </p>
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-2 font-mono text-xs font-bold text-rose-200">
          {formatBanDuration(profile.trade_banned_until, false)}
        </div>
      </section>
    </div>
  );
}