import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot } from "@/types/domain";

export interface IndexFilterState {
  search: string;
  sortBy: "rank_asc" | "rank_desc" | "name_asc" | "rarest_collected";
  ownership: "all" | "owned" | "missing";
  variantFilter: string;
  selectedRarities: string[];
}

interface IndexFiltersProps {
  catalog: CatalogSnapshot;
  state: IndexFilterState;
  onChange: (patch: Partial<IndexFilterState>) => void;
}

export function IndexFilters({ catalog, state, onChange }: IndexFiltersProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const sortedFinishes = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order);
  const displayRarities = [...catalog.rarities].sort((a, b) => b.sort_order - a.sort_order);

  const toggleRarity = (id: string) => {
    const next = state.selectedRarities.includes(id)
      ? state.selectedRarities.filter((r) => r !== id)
      : [...state.selectedRarities, id];
    onChange({ selectedRarities: next });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-4 text-xs">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px_140px_160px]">
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("index.searchLabel")}</span>
          <input
            type="text"
            value={state.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder={t("index.search")}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("index.sortLabel")}</span>
          <select
            value={state.sortBy}
            onChange={(e) => onChange({ sortBy: e.target.value as IndexFilterState["sortBy"] })}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            <option value="rank_asc">{t("index.sortRankAsc")}</option>
            <option value="rank_desc">{t("index.sortRankDesc")}</option>
            <option value="name_asc">{t("index.sortNameAsc")}</option>
            <option value="rarest_collected">{t("index.sortRarestCollected")}</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("index.ownershipLabel")}</span>
          <select
            value={state.ownership}
            onChange={(e) => onChange({ ownership: e.target.value as IndexFilterState["ownership"] })}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-slate-100 focus:border-amber-400/60 focus:outline-none"
          >
            <option value="all">{t("index.all")}</option>
            <option value="owned">{t("index.ownedOnly")}</option>
            <option value="missing">{t("index.missingOnly")}</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-400">{t("index.variantLabel")}</span>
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