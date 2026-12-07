import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Plus, RotateCcw, Save, Scale, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { adminService } from "@/services/adminService";
import { catalogService } from "@/services/catalogService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, FinishVariantRecord, RarityRecord } from "@/types/domain";

function rarityBarColor(r: RarityRecord): string {
  const cfg = (r.style_config ?? {}) as Record<string, string | undefined>;
  if (r.border_effect_type === "solar_eclipse") return "#a855f7";
  if (r.border_effect_type === "rainbow_animated") return "#f472b6";
  if (r.border_effect_type === "lightning") return cfg.defaultColor ?? "#38bdf8";
  if (r.border_effect_type === "gradient_vertical") return cfg.topColor ?? "#fb923c";
  if (r.border_effect_type === "metallic_shine") return cfg.baseColor ?? "#eab308";
  return cfg.color ?? cfg.badgeText ?? "#94a3b8";
}

function formatOneIn(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return "—";
  const denom = 100 / pct;
  if (denom >= 100) return `1 : ${Math.round(denom).toLocaleString()}`;
  if (denom >= 10) return `1 : ${denom.toFixed(1)}`;
  return `1 : ${denom.toFixed(2)}`;
}

async function autoSizeFinishImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 360;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL("image/webp", 0.86);
  } finally {
    bitmap.close();
  }
}

export function RarityFinishManager({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const finishFileRef = useRef<HTMLInputElement | null>(null);

  const sortedRarities = useMemo(
    () => [...catalog.rarities].sort((a, b) => a.sort_order - b.sort_order),
    [catalog.rarities],
  );

  const [editRarity, setEditRarity] = useState<RarityRecord>(sortedRarities[0]);
  const [editFinish, setEditFinish] = useState<FinishVariantRecord>(
    catalog.finishes[catalog.finishes.length - 1],
  );
  const [draftRates, setDraftRates] = useState<Record<string, number>>(() =>
    Object.fromEntries(sortedRarities.map((r) => [r.id, Number(r.drop_rate)])),
  );

  useEffect(() => {
    setDraftRates(Object.fromEntries(sortedRarities.map((r) => [r.id, Number(r.drop_rate)])));
  }, [sortedRarities]);

  const cardCountByRarity = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of catalog.cards) {
      if (c.status !== "active") continue;
      map.set(c.rarity_id, (map.get(c.rarity_id) ?? 0) + 1);
    }
    return map;
  }, [catalog.cards]);

  const invalidate = () => {
    catalogService.clearCache();
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
  };

  const saveRarity = useMutation({
    mutationFn: (r: RarityRecord) => adminService.upsertRarity(r),
    onSuccess: () => {
      invalidate();
      pushToast(t("admin.savedToast"), "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save rarity", "error"),
  });

  const saveAllRates = useMutation({
    mutationFn: async () => {
      const changed = sortedRarities.filter((r) => {
        const next = draftRates[r.id];
        return Number.isFinite(next) && Math.abs(next - Number(r.drop_rate)) > 1e-6;
      });
      for (const r of changed) {
        await adminService.upsertRarity({ ...r, drop_rate: Number(draftRates[r.id].toFixed(5)) });
      }
      return changed.length;
    },
    onSuccess: (count) => {
      invalidate();
      pushToast(t("admin.dropRatesSavedToast", { count }), "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save drop rates", "error"),
  });

  const saveFinish = useMutation({
    mutationFn: (f: FinishVariantRecord) => adminService.upsertFinish(f),
    onSuccess: () => {
      invalidate();
      pushToast(t("admin.savedToast"), "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save finish", "error"),
  });

  const totalRate = sortedRarities.reduce((sum, r) => sum + Math.max(0, draftRates[r.id] ?? 0), 0);
  const maxRate = Math.max(0.001, ...sortedRarities.map((r) => Math.max(0, draftRates[r.id] ?? 0)));
  const hasRateChanges = sortedRarities.some(
    (r) => Math.abs((draftRates[r.id] ?? 0) - Number(r.drop_rate)) > 1e-6,
  );
  const isSumExact = Math.abs(totalRate - 100) <= 0.01;

  const setRateValue = (rarityId: string, pct: number) => {
    const clean = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
    setDraftRates((prev) => ({ ...prev, [rarityId]: clean }));
    if (editRarity.id === rarityId) {
      setEditRarity((prev) => ({ ...prev, drop_rate: clean }));
    }
  };

  const normalizeRates = () => {
    if (totalRate <= 0) return;
    const next: Record<string, number> = {};
    let running = 0;
    sortedRarities.forEach((r, idx) => {
      if (idx === sortedRarities.length - 1) {
        next[r.id] = Math.max(0, Number((100 - running).toFixed(5)));
      } else {
        const val = Number((((draftRates[r.id] ?? 0) / totalRate) * 100).toFixed(5));
        next[r.id] = val;
        running += val;
      }
    });
    setDraftRates(next);
    if (editRarity.id && next[editRarity.id] !== undefined) {
      setEditRarity((prev) => ({ ...prev, drop_rate: next[editRarity.id] }));
    }
  };

  const resetRates = () => {
    setDraftRates(Object.fromEntries(sortedRarities.map((r) => [r.id, Number(r.drop_rate)])));
  };

  const finishStyle = (editFinish.style_config ?? {}) as Record<string, string | number | boolean | undefined>;
  const updateFinishStyle = (patch: Record<string, string | number | boolean | undefined>) => {
    const nextStyle = { ...finishStyle, ...patch };
    for (const key of Object.keys(nextStyle)) {
      if (nextStyle[key] === undefined || nextStyle[key] === "") {
        delete nextStyle[key];
      }
    }
    setEditFinish({ ...editFinish, style_config: nextStyle });
  };

  const handleFinishImagePick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await autoSizeFinishImage(file);
      updateFinishStyle({ overlayImage: dataUrl });
      pushToast(t("admin.finishImageLoadedToast"), "info");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to load image", "error");
    }
  };

  const previewCard = catalog.cards[0];

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-white">{t("admin.rarityRatesTitle")}</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">{t("admin.rarityRatesSubtitle")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-extrabold ${
                isSumExact
                  ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-400/50 bg-amber-500/15 text-amber-200"
              }`}
            >
              {t("admin.rarityRatesTotal")}: {totalRate.toFixed(3)}%
            </span>

            {!isSumExact && (
              <button
                type="button"
                onClick={normalizeRates}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <Scale className="h-3.5 w-3.5" />
                {t("admin.normalizeRatesBtn")}
              </button>
            )}

            {hasRateChanges && (
              <button
                type="button"
                onClick={resetRates}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1.5 font-semibold text-slate-300 hover:bg-surface-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t("card.reset")}
              </button>
            )}

            <button
              type="button"
              disabled={!hasRateChanges || saveAllRates.isPending}
              onClick={() => saveAllRates.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 font-extrabold text-surface-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              {t("admin.saveAllRatesBtn")}
            </button>
          </div>
        </div>

        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface-950 ring-1 ring-white/10">
          {sortedRarities.map((r) => {
            const pct = totalRate > 0 ? ((draftRates[r.id] ?? 0) / totalRate) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={r.id}
                title={`${language === "de" ? r.name_de : r.name_en}: ${pct.toFixed(3)}%`}
                style={{ width: `${pct}%`, backgroundColor: rarityBarColor(r) }}
                className="h-full transition-all duration-300"
              />
            );
          })}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.08] text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">{t("index.rarity")}</th>
                <th className="py-2 pr-3">{t("admin.rarityDropPctCol")}</th>
                <th className="py-2 pr-3">{t("admin.rarityOneInCol")}</th>
                <th className="py-2 pr-3">{t("admin.rarityEffectiveCol")}</th>
                <th className="py-2 pr-3">{t("admin.rarityPerPackCol")}</th>
                <th className="py-2 pr-3">{t("admin.rarityAvgCardCol")}</th>
                <th className="w-40 py-2">{t("admin.rarityCompareCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {sortedRarities.map((r) => {
                const rawRate = draftRates[r.id] ?? 0;
                const effPct = totalRate > 0 ? (rawRate / totalRate) * 100 : 0;
                const effProb = Math.min(1, Math.max(0, effPct / 100));
                const perPackPct = (1 - Math.pow(1 - effProb, 3)) * 100;
                const cardCount = cardCountByRarity.get(r.id) ?? 0;
                const perCardPct = cardCount > 0 ? effPct / cardCount : 0;
                const oneInVal = rawRate > 0 ? Number((100 / rawRate).toFixed(2)) : "";
                const color = rarityBarColor(r);
                const cfg = (r.style_config ?? {}) as Record<string, string | undefined>;
                const isChanged = Math.abs(rawRate - Number(r.drop_rate)) > 1e-6;

                return (
                  <tr
                    key={r.id}
                    className={`transition hover:bg-white/[0.02] ${isChanged ? "bg-amber-500/[0.04]" : ""}`}
                  >
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        onClick={() => setEditRarity(r)}
                        className="flex items-center gap-2 text-left"
                      >
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase"
                          style={{
                            backgroundColor: cfg.badgeBg ?? "#1e2530",
                            color: cfg.badgeText ?? "#e2e8f0",
                          }}
                        >
                          {language === "de" ? r.name_de : r.name_en}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({cardCount})
                        </span>
                        {r.choice_enabled && Number(r.choice_chance ?? 0) > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                            1/2 · {Number(r.choice_chance)}%
                          </span>
                        )}
                      </button>
                    </td>

                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.001"
                          value={rawRate}
                          onChange={(e) => setRateValue(r.id, Number(e.target.value))}
                          className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-mono text-white focus:border-amber-400/60 focus:outline-none"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
                    </td>

                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <span className="text-slate-500">1 :</span>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={oneInVal}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (Number.isFinite(n) && n > 0) {
                              setRateValue(r.id, Number((100 / n).toFixed(5)));
                            }
                          }}
                          className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-mono text-white focus:border-amber-400/60 focus:outline-none"
                        />
                      </div>
                    </td>

                    <td className="py-2 pr-3 font-mono font-bold text-slate-200">
                      {effPct.toFixed(3)}%
                    </td>

                    <td className="py-2 pr-3 font-mono text-slate-300">
                      {perPackPct.toFixed(2)}%
                    </td>

                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-400">
                      {cardCount > 0 ? (
                        <span>
                          {perCardPct.toFixed(4)}% · {formatOneIn(perCardPct)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="py-2">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-950">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${Math.min(100, (rawRate / maxRate) * 100)}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1fr_270px]">
        <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">Rarities ({sortedRarities.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditRarity({
                  ...sortedRarities[sortedRarities.length - 1],
                  id: "",
                  slug: `tier_${sortedRarities.length + 1}`,
                  name_de: "Neue Stufe",
                  name_en: "New Tier",
                  sort_order: sortedRarities.length + 1,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-surface-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-surface-700"
            >
              <Plus className="h-3.5 w-3.5" /> {t("admin.addRarity")}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {sortedRarities.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setEditRarity(r)}
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  editRarity.id === r.id
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-950 text-slate-300"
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
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setEditRarity({ ...editRarity, drop_rate: val });
                  if (editRarity.id) setRateValue(editRarity.id, val);
                }}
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
                <option value="solar_eclipse">solar_eclipse</option>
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
                onChange={(e) =>
                  setEditRarity({ ...editRarity, base_dismantle_coins: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/10 px-3 py-2 text-fuchsia-200">
            <input
              type="checkbox"
              checked={Boolean(editRarity.is_secret)}
              onChange={(e) => setEditRarity({ ...editRarity, is_secret: e.target.checked })}
              className="h-4 w-4 accent-fuchsia-500"
            />
            <span className="font-semibold">
              Secret / Easter Egg Rarity (Admin-only, hidden from Index until First Discovery)
            </span>
          </label>

          <div className="space-y-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-amber-100">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(editRarity.choice_enabled)}
                onChange={(e) =>
                  setEditRarity({
                    ...editRarity,
                    choice_enabled: e.target.checked,
                    choice_chance:
                      e.target.checked && (!editRarity.choice_chance || Number(editRarity.choice_chance) <= 0)
                        ? 25
                        : editRarity.choice_chance,
                  })
                }
                className="h-4 w-4 accent-amber-500"
              />
              <span className="font-bold">
                {language === "de"
                  ? "2-Karten-Auswahl beim Ziehen aktivieren"
                  : "Enable Pick-1-of-2 Choice Trigger on Pull"}
              </span>
            </label>
            {Boolean(editRarity.choice_enabled) && (
              <label className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-amber-200/90">
                  {language === "de" ? "Auslöse-Wahrscheinlichkeit (%)" : "Trigger Chance (%)"}
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="1"
                    value={Number(editRarity.choice_chance ?? 0)}
                    onChange={(e) =>
                      setEditRarity({
                        ...editRarity,
                        choice_chance: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-20 rounded-lg border border-amber-400/35 bg-surface-950 px-2 py-1 font-mono text-white"
                  />
                  <span className="font-mono text-amber-300">%</span>
                </div>
              </label>
            )}
          </div>

          <button
            type="button"
            disabled={saveRarity.isPending}
            onClick={() =>
              saveRarity.mutate({ ...editRarity, id: editRarity.id || undefined } as RarityRecord)
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400"
          >
            <Save className="h-3.5 w-3.5" /> {t("admin.save")}
          </button>
        </section>

        <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">
              Finish Variants ({catalog.finishes.length})
            </h2>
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
                  editFinish.id === f.id
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-950 text-slate-300"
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
                onChange={(e) =>
                  setEditFinish({
                    ...editFinish,
                    name_de: e.target.value,
                    badge_label_de: e.target.value.toUpperCase(),
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Name (EN)</span>
              <input
                value={editFinish.name_en}
                onChange={(e) =>
                  setEditFinish({
                    ...editFinish,
                    name_en: e.target.value,
                    badge_label_en: e.target.value.toUpperCase(),
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Upgrade Chance (0–1)</span>
              <input
                type="number"
                step="0.01"
                value={editFinish.upgrade_chance}
                onChange={(e) =>
                  setEditFinish({ ...editFinish, upgrade_chance: Number(e.target.value) })
                }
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
                onChange={(e) =>
                  setEditFinish({ ...editFinish, point_multiplier: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Dismantle Multiplier</span>
              <input
                type="number"
                step="0.5"
                value={editFinish.dismantle_multiplier}
                onChange={(e) =>
                  setEditFinish({ ...editFinish, dismantle_multiplier: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
          </div>

          <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-surface-950/75 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                {t("admin.finishOverlayImageTitle")}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={finishFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    void handleFinishImagePick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => finishFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {t("admin.uploadFinishImageBtn")}
                </button>
                {Boolean(finishStyle.overlayImage) && (
                  <button
                    type="button"
                    onClick={() => updateFinishStyle({ overlayImage: undefined })}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-1 font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <input
              value={String(finishStyle.overlayImage ?? "")}
              onChange={(e) => updateFinishStyle({ overlayImage: e.target.value })}
              placeholder={t("admin.finishOverlayUrlPlaceholder")}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-[11px] text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">{t("admin.finishOverlayFit")}</span>
                <select
                  value={String(finishStyle.overlayFit ?? "cover")}
                  onChange={(e) => updateFinishStyle({ overlayFit: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2 py-1.5 text-white"
                >
                  <option value="cover">{t("admin.fitCover")}</option>
                  <option value="contain">{t("admin.fitContain")}</option>
                  <option value="tile">{t("admin.fitTile")}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">{t("admin.finishOverlayBlend")}</span>
                <select
                  value={String(finishStyle.overlayBlendMode ?? "normal")}
                  onChange={(e) => updateFinishStyle({ overlayBlendMode: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2 py-1.5 text-white"
                >
                  <option value="normal">Normal</option>
                  <option value="screen">Screen</option>
                  <option value="overlay">Overlay</option>
                  <option value="soft-light">Soft Light</option>
                  <option value="multiply">Multiply</option>
                </select>
              </label>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{t("admin.finishOverlayOpacity")}</span>
                <span className="font-mono font-bold text-white">
                  {Math.round(Number(finishStyle.overlayOpacity ?? 0.65) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(Number(finishStyle.overlayOpacity ?? 0.65) * 100)}
                onChange={(e) =>
                  updateFinishStyle({ overlayOpacity: Number(e.target.value) / 100 })
                }
                className="w-full accent-amber-400"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={String(finishStyle.keepBaseEffect ?? "true") !== "false"}
                onChange={(e) => updateFinishStyle({ keepBaseEffect: e.target.checked ? "true" : "false" })}
                className="h-3.5 w-3.5 accent-amber-400"
              />
              <span>{t("admin.finishKeepBaseEffect")}</span>
            </label>
          </div>

          <button
            type="button"
            disabled={saveFinish.isPending}
            onClick={() =>
              saveFinish.mutate({ ...editFinish, id: editFinish.id || undefined } as FinishVariantRecord)
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400"
          >
            <Save className="h-3.5 w-3.5" /> {t("admin.save")}
          </button>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            {t("admin.livePreview")}
          </p>
          {previewCard && <CardFace card={previewCard} rarity={editRarity} finish={editFinish} />}
        </section>
      </div>
    </div>
  );
}
