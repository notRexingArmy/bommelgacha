import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RarityFilterPill } from "@/components/common/RarityFilterPills";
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
  isAdmin?: boolean;
  state: IndexFilterState;
  onChange: (patch: Partial<IndexFilterState>) => void;
}

export function IndexFilters({ catalog, isAdmin = false, state, onChange }: IndexFiltersProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const debugSimulateUndiscoveredSecret = useUiStore((s) => s.debugSimulateUndiscoveredSecret);

  const effectiveAdminView = isAdmin && !debugSimulateUndiscoveredSecret;
  const sortedFinishes = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order);
  const discoveredSecretRarityIds = new Set(
    catalog.cards
      .filter((c) => !c.is_hidden && c.first_discovered_at !== null)
      .map((c) => c.rarity_id),
  );
  const displayRarities = [...catalog.rarities]
    .filter((r) => effectiveAdminView || (!r.is_secret || (!debugSimulateUndiscoveredSecret && discoveredSecretRarityIds.has(r.id))))
    .sort((a, b) => b.sort_order - a.sort_order);

  const hasHiddenSecretRarity = catalog.rarities.some(
    (r) => r.is_secret && !displayRarities.some((d) => d.id === r.id),
  );
  const showUndiscoveredTeaser =
    (isAdmin && debugSimulateUndiscoveredSecret && catalog.rarities.some((r) => r.is_secret)) ||
    (!effectiveAdminView && Boolean(catalog.hasUndiscoveredSecret) && hasHiddenSecretRarity);

  const prevTeaserRef = useRef<boolean>(showUndiscoveredTeaser);
  const [justUnlockedSecret, setJustUnlockedSecret] = useState(false);

  useEffect(() => {
    const hasSecretBadgeNow = displayRarities.some((r) => r.is_secret);
    if (prevTeaserRef.current && !showUndiscoveredTeaser && hasSecretBadgeNow) {
      setJustUnlockedSecret(true);
      const timer = window.setTimeout(() => setJustUnlockedSecret(false), 4500);
      prevTeaserRef.current = showUndiscoveredTeaser;
      return () => window.clearTimeout(timer);
    }
    prevTeaserRef.current = showUndiscoveredTeaser;
  }, [showUndiscoveredTeaser, displayRarities]);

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
        {displayRarities.map((r) => (
          <RarityFilterPill
            key={r.id}
            rarity={r}
            checked={state.selectedRarities.includes(r.id)}
            language={language}
            highlight={Boolean(r.is_secret && justUnlockedSecret)}
            onToggle={() => toggleRarity(r.id)}
          />
        ))}

        {showUndiscoveredTeaser && (
          <div
            title={
              language === "de"
                ? "Unentdeckte Seltenheit — wird global freigeschaltet, sobald jemand sie zuerst zieht"
                : "Undiscovered Rarity — unlocks globally the moment anyone pulls it"
            }
            className="relative inline-flex cursor-not-allowed items-center gap-1.5 overflow-hidden rounded-lg border border-purple-500/45 bg-[#09060e] px-3 py-1.5 font-mono text-xs font-black tracking-[0.2em] text-purple-200/80 shadow-[0_0_14px_rgba(168,85,247,0.28)]"
          >
            <span
              className="pointer-events-none absolute inset-0 animate-pulse opacity-30"
              style={{
                background:
                  "repeating-linear-gradient(0deg, rgba(192,132,252,0.16) 0px, rgba(192,132,252,0.16) 1px, transparent 1px, transparent 3px)",
              }}
            />
            <Lock className="relative z-10 h-3 w-3 animate-pulse text-purple-300" />
            <span className="relative z-10">???</span>
          </div>
        )}
      </div>
    </section>
  );
}