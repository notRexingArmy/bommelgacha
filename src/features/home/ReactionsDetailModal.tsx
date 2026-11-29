import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { RarePullReactionRecord } from "@/types/domain";

export interface PullReactionGroup {
  emoji: string;
  count: number;
  mine: boolean;
  reactors: RarePullReactionRecord[];
}

export function ReactionsDetailModal({
  groups,
  initialEmoji,
  onClose,
}: {
  groups: PullReactionGroup[];
  initialEmoji: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const openProfile = useUiStore((s) => s.openProfile);
  const [activeEmoji, setActiveEmoji] = useState(initialEmoji);

  const activeGroup = groups.find((g) => g.emoji === activeEmoji) ?? groups[0];

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#15161d] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <h3 className="text-sm font-extrabold text-white">{t("home.reactionsTitle")}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="bommel-scroll flex gap-1.5 overflow-x-auto border-b border-white/[0.07] bg-surface-950/60 px-3 py-2">
          {groups.map((g) => {
            const active = g.emoji === activeGroup?.emoji;
            return (
              <button
                key={g.emoji}
                type="button"
                onClick={() => setActiveEmoji(g.emoji)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-surface-900 text-slate-300 hover:bg-surface-800"
                }`}
              >
                <span>{g.emoji}</span>
                <span className="font-mono text-[11px]">{g.count}</span>
              </button>
            );
          })}
        </div>

        <ul className="bommel-scroll max-h-72 divide-y divide-white/[0.05] overflow-y-auto p-2">
          {(activeGroup?.reactors ?? []).map((r, idx) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 hover:bg-white/[0.03]">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="w-5 font-mono text-[10px] text-slate-500">#{idx + 1}</span>
                {r.avatar_url ? (
                  <img src={r.avatar_url} alt="" className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-white/10" />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-800 text-[10px] font-bold text-white">
                    {(r.username ?? "P").slice(0, 2).toUpperCase()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openProfile(r.user_id);
                  }}
                  className="truncate text-xs font-bold text-sky-400 hover:text-sky-300 hover:underline"
                >
                  {r.username ?? "Player"}
                </button>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {new Date(r.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
