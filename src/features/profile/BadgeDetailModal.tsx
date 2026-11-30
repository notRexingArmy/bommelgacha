import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Sparkles, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { pickBadgeText, type BadgeFamilyDef } from "@/config/badges";
import { useUiStore } from "@/stores/uiStore";
import type { UserBadgeProgress, UserBadgeRecord } from "@/types/domain";
import { BadgeArt } from "./BadgeArt";

interface BadgeDetailModalProps {
  family: BadgeFamilyDef;
  earnedMap: Map<string, UserBadgeRecord>;
  pctMap: Map<string, number>;
  progress: UserBadgeProgress | null;
  isOwn: boolean;
  equippedBadgeKey: string | null;
  equipPending: boolean;
  onEquipBadge: (badgeKey: string | null) => void;
  onClose: () => void;
}

export function BadgeDetailModal({
  family,
  earnedMap,
  pctMap,
  progress,
  isOwn,
  equippedBadgeKey,
  equipPending,
  onEquipBadge,
  onClose,
}: BadgeDetailModalProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const equippedTierIdx = family.tiers.findIndex((tier) => tier.key === equippedBadgeKey);
  const highestEarnedIndex = family.tiers.reduce(
    (best, tier, idx) => (earnedMap.has(tier.key) ? idx : best),
    -1,
  );
  const [selectedIdx, setSelectedIdx] = useState(
    equippedTierIdx >= 0 ? equippedTierIdx : highestEarnedIndex >= 0 ? highestEarnedIndex : 0,
  );

  const selectedTier = family.tiers[selectedIdx] ?? family.tiers[0];
  const earnedRecord = earnedMap.get(selectedTier.key);
  const isSelectedEquipped =
    equippedBadgeKey === selectedTier.key ||
    (equippedBadgeKey === family.id && selectedIdx === Math.max(0, highestEarnedIndex));
  const playerPct = pctMap.get(selectedTier.key) ?? 0;
  const allEarned = family.tiers.every((tier) => earnedMap.has(tier.key));
  const nextLockedTier = family.tiers.find((tier) => !earnedMap.has(tier.key)) ?? null;
  const nextProgress =
    !allEarned && nextLockedTier && progress && family.getProgress
      ? family.getProgress(progress, nextLockedTier)
      : null;

  const formattedEarnedAt = earnedRecord
    ? new Date(earnedRecord.earned_at).toLocaleString(language === "de" ? "de-DE" : "en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl border border-white/10 bg-[#181920] p-6 text-center shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {isOwn && earnedRecord && (
          <button
            type="button"
            disabled={equipPending}
            onClick={() => onEquipBadge(isSelectedEquipped ? null : selectedTier.key)}
            className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              isSelectedEquipped
                ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                : "border-white/10 bg-surface-800 text-slate-200 hover:border-amber-400/40 hover:bg-surface-700"
            }`}
          >
            {isSelectedEquipped ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5 text-amber-300" />}
            {isSelectedEquipped
              ? language === "de"
                ? "Ablegen"
                : "Unequip"
              : language === "de"
                ? "Ausrüsten"
                : "Equip Badge"}
          </button>
        )}

        <div className="mt-3 flex justify-center">
          <BadgeArt
            shape={family.shape}
            icon={family.icon}
            metal={selectedTier.metal}
            pill={selectedTier.pill}
            locked={!earnedRecord}
            size={112}
          />
        </div>

        <h2 className="mt-3 text-xl font-black text-white">
          {pickBadgeText(selectedTier.name, language)}
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          {pickBadgeText(selectedTier.description, language)}
        </p>

        <p className={`mt-4 text-xs font-medium ${earnedRecord ? "text-slate-200" : "text-slate-500"}`}>
          {earnedRecord
            ? t("badges.firstEarned", { date: formattedEarnedAt })
            : t("badges.notEarnedYet")}
        </p>

        <p className="mt-2 text-xs text-slate-400">
          {t("badges.percentPlayers", { pct: playerPct })}
        </p>

        {family.tiers.length > 1 && (
          <>
            <div className="my-5 border-t border-white/[0.08]" />

            <div className="flex flex-wrap justify-center gap-2">
              {family.tiers.map((tier, idx) => {
                const isSelected = idx === selectedIdx;
                const isUnlocked = earnedMap.has(tier.key);
                return (
                  <button
                    key={tier.key}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`flex w-[92px] flex-col items-center gap-1 rounded-2xl border px-2 py-2.5 transition ${
                      isSelected
                        ? "border-amber-400/70 bg-amber-500/10"
                        : "border-transparent bg-transparent hover:border-white/10 hover:bg-white/[0.04]"
                    }`}
                  >
                    <BadgeArt
                      shape={family.shape}
                      icon={family.icon}
                      metal={tier.metal}
                      pill={tier.pill}
                      locked={!isUnlocked}
                      size={44}
                    />
                    <span
                      className={`line-clamp-2 text-[11px] font-semibold leading-tight ${
                        isSelected ? "text-white" : isUnlocked ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {pickBadgeText(tier.name, language)}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-5">
          {allEarned ? (
            <p className="text-xs font-bold text-slate-200">{t("badges.maxedOut")}</p>
          ) : nextProgress ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>{t("badges.nextTier")}</span>
                <span className="font-mono font-bold text-slate-200">
                  {Math.min(nextProgress.current, nextProgress.target).toLocaleString()} /{" "}
                  {nextProgress.target.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300"
                  style={{
                    width: `${Math.min(100, Math.round((nextProgress.current / Math.max(1, nextProgress.target)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
