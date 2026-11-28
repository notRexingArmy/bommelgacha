import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { adminService } from "@/services/adminService";
import { catalogService } from "@/services/catalogService";
import type { CatalogSnapshot, FinishVariantRecord, RarityRecord } from "@/types/domain";

export function RarityFinishManager({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [editRarity, setEditRarity] = useState<RarityRecord>(catalog.rarities[0]);
  const [editFinish, setEditFinish] = useState<FinishVariantRecord>(catalog.finishes[catalog.finishes.length - 1]);

  const invalidate = () => {
    catalogService.clearCache();
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
  };

  const saveRarity = useMutation({
    mutationFn: (r: RarityRecord) => adminService.upsertRarity(r),
    onSuccess: invalidate,
  });

  const saveFinish = useMutation({
    mutationFn: (f: FinishVariantRecord) => adminService.upsertFinish(f),
    onSuccess: invalidate,
  });

  const previewCard = catalog.cards[0];

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1fr_270px]">
      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-white">Rarities ({catalog.rarities.length})</h2>
          <button
            type="button"
            onClick={() =>
              setEditRarity({
                ...catalog.rarities[catalog.rarities.length - 1],
                id: "",
                slug: `tier_${catalog.rarities.length + 1}`,
                name_de: "Neue Stufe",
                name_en: "New Tier",
                sort_order: catalog.rarities.length + 1,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-surface-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
          >
            <Plus className="h-3.5 w-3.5" /> {t("admin.addRarity")}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {catalog.rarities.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setEditRarity(r)}
              className={`rounded-lg border px-2.5 py-1 font-semibold ${
                editRarity.id === r.id ? "border-amber-400/60 bg-amber-500/15 text-amber-200" : "border-white/10 bg-surface-950 text-slate-300"
              }`}
            >
              {r.sort_order}. {r.name_de}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <label className="space-y-1">
            <span className="text-slate-400">Slug</span>
            <input
              value={editRarity.slug}
              onChange={(e) => setEditRarity({ ...editRarity, slug: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Sort Order</span>
            <input
              type="number"
              value={editRarity.sort_order}
              onChange={(e) => setEditRarity({ ...editRarity, sort_order: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Name (DE)</span>
            <input
              value={editRarity.name_de}
              onChange={(e) => setEditRarity({ ...editRarity, name_de: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Name (EN)</span>
            <input
              value={editRarity.name_en}
              onChange={(e) => setEditRarity({ ...editRarity, name_en: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Drop Rate (%)</span>
            <input
              type="number"
              step="0.001"
              value={editRarity.drop_rate}
              onChange={(e) => setEditRarity({ ...editRarity, drop_rate: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Border Effect</span>
            <select
              value={editRarity.border_effect_type}
              onChange={(e) =>
                setEditRarity({
                  ...editRarity,
                  border_effect_type: e.target.value as RarityRecord["border_effect_type"],
                })
              }
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            >
              <option value="solid">solid</option>
              <option value="gradient_vertical">gradient_vertical</option>
              <option value="metallic_shine">metallic_shine</option>
              <option value="lightning">lightning</option>
              <option value="rainbow_animated">rainbow_animated</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Base Points</span>
            <input
              type="number"
              value={editRarity.base_point_value}
              onChange={(e) => setEditRarity({ ...editRarity, base_point_value: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Base Dismantle Coins</span>
            <input
              type="number"
              value={editRarity.base_dismantle_coins}
              onChange={(e) => setEditRarity({ ...editRarity, base_dismantle_coins: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={saveRarity.isPending}
          onClick={() => saveRarity.mutate({ ...editRarity, id: editRarity.id || undefined } as RarityRecord)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400"
        >
          <Save className="h-3.5 w-3.5" /> {t("admin.save")}
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-white">Finish Variants ({catalog.finishes.length})</h2>
          <button
            type="button"
            onClick={() =>
              setEditFinish({
                ...catalog.finishes[catalog.finishes.length - 1],
                id: "",
                slug: `finish_${catalog.finishes.length}`,
                name_de: "Neues Finish",
                name_en: "New Finish",
                tier_order: catalog.finishes.length,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-surface-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
          >
            <Plus className="h-3.5 w-3.5" /> {t("admin.addFinish")}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {catalog.finishes.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setEditFinish(f)}
              className={`rounded-lg border px-2.5 py-1 font-semibold ${
                editFinish.id === f.id ? "border-amber-400/60 bg-amber-500/15 text-amber-200" : "border-white/10 bg-surface-950 text-slate-300"
              }`}
            >
              Tier {f.tier_order}: {f.name_de}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <label className="space-y-1">
            <span className="text-slate-400">Name (DE)</span>
            <input
              value={editFinish.name_de}
              onChange={(e) => setEditFinish({ ...editFinish, name_de: e.target.value, badge_label_de: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Name (EN)</span>
            <input
              value={editFinish.name_en}
              onChange={(e) => setEditFinish({ ...editFinish, name_en: e.target.value, badge_label_en: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Upgrade Chance (0–1)</span>
            <input
              type="number"
              step="0.01"
              value={editFinish.upgrade_chance}
              onChange={(e) => setEditFinish({ ...editFinish, upgrade_chance: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Effect Type</span>
            <select
              value={editFinish.effect_type}
              onChange={(e) =>
                setEditFinish({
                  ...editFinish,
                  effect_type: e.target.value as FinishVariantRecord["effect_type"],
                })
              }
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
            >
              <option value="none">none</option>
              <option value="holo_rainbow">holo_rainbow</option>
              <option value="glitch">glitch</option>
              <option value="custom_gradient">custom_gradient</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Point Multiplier</span>
            <input
              type="number"
              step="0.5"
              value={editFinish.point_multiplier}
              onChange={(e) => setEditFinish({ ...editFinish, point_multiplier: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Dismantle Multiplier</span>
            <input
              type="number"
              step="0.5"
              value={editFinish.dismantle_multiplier}
              onChange={(e) => setEditFinish({ ...editFinish, dismantle_multiplier: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={saveFinish.isPending}
          onClick={() => saveFinish.mutate({ ...editFinish, id: editFinish.id || undefined } as FinishVariantRecord)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400"
        >
          <Save className="h-3.5 w-3.5" /> {t("admin.save")}
        </button>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">{t("admin.livePreview")}</p>
        {previewCard && <CardFace card={previewCard} rarity={editRarity} finish={editFinish} />}
      </section>
    </div>
  );
}