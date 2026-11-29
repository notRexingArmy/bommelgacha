import { LayoutGrid, List, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, CollectionLayout } from "@/types/domain";
import type { CollectionSort, ShowMode } from "./collectionUtils";

export interface CollectionFilterState {
  search: string;
  sortBy: CollectionSort;
  showMode: ShowMode;
  variantFilter: string;
  rankFrom: string;
  rankTo: string;
  sourceFilter: string;
  favoritesOnly: boolean;
  duplicatesOnly: boolean;
  selectedRarities: string[];
  density: CollectionLayout;
}

interface CollectionFiltersProps {
  catalog: CatalogSnapshot;
  state: CollectionFilterState;
  onChange: (patch: Partial<CollectionFilterState>) => void;
}

export function CollectionFilters({ catalog, state, onChange }: CollectionFiltersProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const sortedFinishes = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order);
  const specialFinishes = sortedFinishes.filter((f) => f.tier_order >= 1);
  const displayRarities = [...catalog.rarities].sort((a, b) => b.sort_order - a.sort_order);

  const toggleRarity = (id: string) => {
    const next = state.selectedRarities.includes(id)
      ? state.selectedRarities.filter((r) => r !== id)
      : [...state.selectedRarities, id];
    onChange({ selectedRarities: next });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-4 text-xs">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_210px_210px_170px]">
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("collection.searchLabel")}</span>
          <input
            type="text"
            value={state.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder={t("collection.search")}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("collection.sortLabel")}</span>
          <select
            value={state.sortBy}
            onChange={(e) => onChange({ sortBy: e.target.value as CollectionSort })}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            <option value="rank_asc">{t("collection.sortRankHigh")}</option>
            <option value="rank_desc">{t("collection.sortRankLow")}</option>
            <option value="name_asc">{t("collection.sortNameAsc")}</option>
            <option value="recent">{t("collection.sortRecent")}</option>
            <option value="oldest">{t("collection.sortOldest")}</option>
            <option value="duplicates">{t("collection.sortDuplicates")}</option>
            {specialFinishes.map((f) => (
              <option key={f.id} value={`finish:${f.id}`}>
                {t("collection.sortFinishFirst", { finish: language === "de" ? f.name_de : f.name_en })}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("collection.showLabel")}</span>
          <select
            value={state.showMode}
            onChange={(e) => onChange({ showMode: e.target.value as ShowMode })}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            <option value="owned">{t("collection.showOwned")}</option>
            <option value="undiscovered">{t("collection.showUndiscovered")}</option>
            <option value="all">{t("collection.showAll")}</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("collection.variantLabel")}</span>
          <select
            value={state.variantFilter}
            onChange={(e) => onChange({ variantFilter: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            <option value="all">{t("collection.variantAll")}</option>
            {sortedFinishes.map((f) => (
              <option key={f.id} value={f.id}>
                {t("collection.variantOnly", { finish: language === "de" ? f.name_de : f.name_en })}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-end gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-400">{t("collection.rankFrom")}</span>
            <input
              type="number"
              min={1}
              value={state.rankFrom}
              onChange={(e) => onChange({ rankFrom: e.target.value })}
              className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white focus:border-amber-400/60 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-400">{t("collection.rankTo")}</span>
            <input
              type="number"
              min={1}
              value={state.rankTo}
              onChange={(e) => onChange({ rankTo: e.target.value })}
              className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white focus:border-amber-400/60 focus:outline-none"
            />
          </label>
        </div>

        <label className="min-w-[180px] flex-1 space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("collection.sourceLabel")}</span>
          <input
            type="text"
            value={state.sourceFilter}
            onChange={(e) => onChange({ sourceFilter: e.target.value })}
            placeholder={t("collection.sourcePlaceholder")}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3 pb-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
            <input
              type="checkbox"
              checked={state.favoritesOnly}
              onChange={() => onChange({ favoritesOnly: !state.favoritesOnly })}
              className="h-4 w-4 rounded border-white/20 bg-surface-950 accent-amber-500"
            />
            <span>{t("collection.favoritesOnly")}</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
            <input
              type="checkbox"
              checked={state.duplicatesOnly}
              onChange={() => onChange({ duplicatesOnly: !state.duplicatesOnly })}
              className="h-4 w-4 rounded border-white/20 bg-surface-950 accent-amber-500"
            />
            <span>{t("collection.duplicatesOnly")}</span>
          </label>

          <div className="flex overflow-hidden rounded-lg border border-white/10 bg-surface-950">
            <button
              type="button"
              onClick={() => onChange({ density: "compact" })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold ${
                state.density === "compact" ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:text-white"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {t("collection.compact")}
            </button>
            <button
              type="button"
              onClick={() => onChange({ density: "large" })}
              className={`inline-flex items-center gap-1.5 border-l border-white/10 px-3 py-1.5 font-semibold ${
                state.density === "large" ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:text-white"
              }`}
            >
              <Square className="h-3.5 w-3.5" />
              {t("collection.large")}
            </button>
            <button
              type="button"
              onClick={() => onChange({ density: "list" })}
              className={`inline-flex items-center gap-1.5 border-l border-white/10 px-3 py-1.5 font-semibold ${
                state.density === "list" ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:text-white"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              {t("collection.list")}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {displayRarities.map((r) => {
          const checked = state.selectedRarities.includes(r.id);
          return (
            <label
              key={r.id}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                checked
                  ? "border-amber-400/60 bg-amber-500/15 text-white"
                  : "border-white/10 bg-surface-950/70 text-slate-300 hover:border-white/20"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleRarity(r.id)}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              <span className="font-medium">{language === "de" ? r.name_de : r.name_en}</span>
            </label>
          );
        })}
      </div>
    </section>
  );
}