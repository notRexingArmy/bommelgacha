import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Coins, Flame, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, UserCardRecord } from "@/types/domain";
import { previewBulkDismantle } from "./collectionUtils";

interface BulkDismantleModalProps {
  catalog: CatalogSnapshot;
  userCards: UserCardRecord[];
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (opts: {
    rarityIds: string[];
    keepCount: number;
    excludeFavorites: boolean;
    excludeSpecialFinishes: boolean;
  }) => void;
}

export function BulkDismantleModal({
  catalog,
  userCards,
  isSubmitting,
  onClose,
  onConfirm,
}: BulkDismantleModalProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const sortedRarities = useMemo(
    () => [...catalog.rarities].sort((a, b) => a.sort_order - b.sort_order),
    [catalog.rarities],
  );

  const defaultLowestThree = useMemo(
    () => sortedRarities.slice(-3).map((r) => r.id),
    [sortedRarities],
  );

  const [selectedRarities, setSelectedRarities] = useState<string[]>(defaultLowestThree);
  const [keepCount, setKeepCount] = useState(1);
  const [excludeFavorites, setExcludeFavorites] = useState(true);
  const [excludeSpecial, setExcludeSpecial] = useState(true);

  const preview = useMemo(
    () => previewBulkDismantle(userCards, catalog, selectedRarities, keepCount, excludeFavorites, excludeSpecial),
    [userCards, catalog, selectedRarities, keepCount, excludeFavorites, excludeSpecial],
  );

  const toggleRarity = (id: string) => {
    setSelectedRarities((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return createPortal(
    <div onClick={onClose} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-surface-900 p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-white">{t("bulk.title")}</h2>
            <p className="text-xs text-slate-400">
              {language === "de"
                ? "Getauschte und gesperrte Kopien werden immer automatisch übersprungen."
                : "Traded and locked copies are always skipped automatically."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-surface-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <p className="mb-2 font-bold uppercase tracking-wider text-slate-400">{t("bulk.rarities")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {sortedRarities.map((r) => {
                const checked = selectedRarities.includes(r.id);
                return (
                  <label
                    key={r.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 ${
                      checked ? "border-indigo-500/60 bg-indigo-500/15 text-white" : "border-slate-800 bg-surface-950 text-slate-400"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRarity(r.id)}
                      className="accent-indigo-500"
                    />
                    <span className="truncate font-semibold">{language === "de" ? r.name_de : r.name_en}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-surface-950 px-3 py-2.5">
            <span className="font-semibold text-slate-200">{t("bulk.keepCount")}</span>
            <input
              type="number"
              min={0}
              max={99}
              value={keepCount}
              onChange={(e) => setKeepCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 rounded-lg border border-slate-700 bg-surface-900 px-2 py-1 text-center font-mono text-white"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-slate-200">{t("bulk.excludeFavorites")}</span>
            <input
              type="checkbox"
              checked={excludeFavorites}
              onChange={() => setExcludeFavorites((v) => !v)}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-slate-200">{t("bulk.excludeSpecial")}</span>
            <input
              type="checkbox"
              checked={excludeSpecial}
              onChange={() => setExcludeSpecial((v) => !v)}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <span className="font-semibold text-slate-200">
              {preview.count > 0 ? t("bulk.previewCards", { count: preview.count }) : t("bulk.nothingToScrap")}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-amber-300">
              <Coins className="h-4 w-4" />
              {t("bulk.previewCoins", { coins: preview.totalCoins.toLocaleString() })}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-surface-800 px-4 py-2 font-semibold text-slate-200 hover:bg-surface-700"
            >
              {t("bulk.cancel")}
            </button>
            <button
              type="button"
              disabled={isSubmitting || preview.count === 0}
              onClick={() =>
                onConfirm({
                  rarityIds: selectedRarities,
                  keepCount,
                  excludeFavorites,
                  excludeSpecialFinishes: excludeSpecial,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 disabled:opacity-45"
            >
              <Flame className="h-4 w-4" />
              {t("bulk.confirm")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}