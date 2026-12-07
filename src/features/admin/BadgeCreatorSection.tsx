import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ChevronDown,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  BADGE_FAMILIES,
  BADGE_ICONS,
  BADGE_ICON_LABELS,
  BADGE_METALS,
  BADGE_METAL_LABELS,
  BADGE_METAL_STOPS,
  BADGE_METRIC_DETAILS,
  BADGE_SHAPES,
  CUSTOM_BADGE_METRICS,
  familyToCustomDraft,
  getAllBadgeFamilies,
  pickBadgeText,
  type BadgeIconKind,
  type BadgeMetal,
  type BadgeShape,
} from "@/config/badges";
import { BadgeArt } from "@/features/profile/BadgeArt";
import { badgeService } from "@/services/badgeService";
import { catalogService } from "@/services/catalogService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CustomBadgeMetricType, CustomBadgeRecord, CustomBadgeTier } from "@/types/domain";

function buildDefaultDescription(
  metric: CustomBadgeMetricType,
  target: number | null | undefined,
): { de: string; en: string } {
  const details = BADGE_METRIC_DETAILS[metric];
  const val = typeof target === "number" ? target : 1;
  return {
    de: details.formatDescDe(val),
    en: details.formatDescEn(val),
  };
}

function nextUnusedTierNumber(tiers: CustomBadgeTier[], badgeId: string): number {
  let maxNum = tiers.length;
  for (const t of tiers) {
    const suffix = t.key?.startsWith(`${badgeId}:`) ? Number(t.key.slice(badgeId.length + 1)) : NaN;
    if (Number.isFinite(suffix) && suffix > maxNum) maxNum = suffix;
  }
  return maxNum + 1;
}

function makeNewTier(
  idx: number,
  metric: CustomBadgeMetricType,
  badgeId: string,
  existingTiers: CustomBadgeTier[],
  refTarget?: number | null,
): CustomBadgeTier {
  const defaultMetals: BadgeMetal[] = [
    "iron",
    "copper",
    "bronze",
    "silver",
    "steel",
    "platinum",
    "gold",
    "amber",
    "sunset",
    "ruby",
    "magenta",
    "amethyst",
    "sapphire",
    "emerald",
    "aurora",
  ];
  const target =
    metric === "manual"
      ? null
      : typeof refTarget === "number" && refTarget > 0
        ? refTarget
        : Math.max(1, idx * 10);
  const desc = buildDefaultDescription(metric, target);
  const keyNum = badgeId ? nextUnusedTierNumber(existingTiers, badgeId) : idx;
  return {
    tier: idx,
    key: badgeId ? `${badgeId}:${keyNum}` : undefined,
    name_de: `Stufe ${idx}`,
    name_en: `Tier ${idx}`,
    description_de: desc.de,
    description_en: desc.en,
    metal: defaultMetals[Math.min(idx - 1, defaultMetals.length - 1)] ?? "gold",
    pill: metric === "manual" || !target || target === -1 ? "" : String(target),
    target,
  };
}

export function BadgeCreatorSection() {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const badgesQuery = useQuery({
    queryKey: ["admin-custom-badges"],
    queryFn: () => badgeService.listAllCustomBadges(),
  });

  const [badgeId, setBadgeId] = useState("");
  const [labelDe, setLabelDe] = useState("");
  const [labelEn, setLabelEn] = useState("");
  const [shape, setShape] = useState<BadgeShape>("shield");
  const [icon, setIcon] = useState<BadgeIconKind>("sparkle");
  const [metricType, setMetricType] = useState<CustomBadgeMetricType>("packs_opened");
  const [isActive, setIsActive] = useState(true);
  const [evaluateAll, setEvaluateAll] = useState(true);
  const [tiers, setTiers] = useState<CustomBadgeTier[]>(() => [
    makeNewTier(1, "packs_opened", "", []),
  ]);
  const [previewSelectedIdx, setPreviewSelectedIdx] = useState(0);
  const [previewLocked, setPreviewLocked] = useState(false);
  const [removeEarnedOnDelete, setRemoveEarnedOnDelete] = useState(false);
  const [iconFilter, setIconFilter] = useState<"all" | "unused" | "used">("all");
  const [hoveredIcon, setHoveredIcon] = useState<BadgeIconKind | null>(null);
  const [openMetalTierIdx, setOpenMetalTierIdx] = useState<number | null>(null);
  const [metalFilter, setMetalFilter] = useState<"all" | "unused" | "used">("all");
  const [hoveredMetal, setHoveredMetal] = useState<BadgeMetal | null>(null);

  const customRecords = badgesQuery.data ?? [];
  const customMap = useMemo(
    () => new Map(customRecords.map((r) => [r.id, r])),
    [customRecords],
  );
  const builtinIds = useMemo(() => new Set(BADGE_FAMILIES.map((f) => f.id)), []);
  const allCurrentFamilies = useMemo(() => getAllBadgeFamilies(customRecords), [customRecords]);

  const iconUsageMap = useMemo(() => {
    const map = new Map<BadgeIconKind, string[]>();
    for (const ic of BADGE_ICONS) map.set(ic, []);
    for (const fam of allCurrentFamilies) {
      const list = map.get(fam.icon) ?? [];
      list.push(pickBadgeText(fam.label, language));
      map.set(fam.icon, list);
    }
    return map;
  }, [allCurrentFamilies, language]);

  const metalUsageMap = useMemo(() => {
    const map = new Map<BadgeMetal, string[]>();
    for (const m of BADGE_METALS) map.set(m, []);
    for (const fam of allCurrentFamilies) {
      const famLabel = pickBadgeText(fam.label, language);
      for (const t of fam.tiers) {
        const list = map.get(t.metal) ?? [];
        list.push(`${famLabel} (${pickBadgeText(t.name, language)})`);
        map.set(t.metal, list);
      }
    }
    return map;
  }, [allCurrentFamilies, language]);

  const iconCounts = useMemo(() => {
    let used = 0;
    for (const ic of BADGE_ICONS) {
      if ((iconUsageMap.get(ic)?.length ?? 0) > 0) used += 1;
    }
    return { total: BADGE_ICONS.length, used, unused: BADGE_ICONS.length - used };
  }, [iconUsageMap]);

  const metalCounts = useMemo(() => {
    let used = 0;
    for (const m of BADGE_METALS) {
      if ((metalUsageMap.get(m)?.length ?? 0) > 0) used += 1;
    }
    return { total: BADGE_METALS.length, used, unused: BADGE_METALS.length - used };
  }, [metalUsageMap]);

  const filteredIcons = useMemo(() => {
    return BADGE_ICONS.filter((ic) => {
      const count = iconUsageMap.get(ic)?.length ?? 0;
      if (iconFilter === "unused") return count === 0;
      if (iconFilter === "used") return count > 0;
      return true;
    });
  }, [iconFilter, iconUsageMap]);

  const filteredMetals = useMemo(() => {
    return BADGE_METALS.filter((m) => {
      const count = metalUsageMap.get(m)?.length ?? 0;
      if (metalFilter === "unused") return count === 0;
      if (metalFilter === "used") return count > 0;
      return true;
    });
  }, [metalFilter, metalUsageMap]);

  const cleanNormalizedId = badgeId.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const isEditingBuiltinOverride = builtinIds.has(cleanNormalizedId);
  const isCurrentlyOverridden = customMap.has(cleanNormalizedId) && isEditingBuiltinOverride;

  const metricDetail = BADGE_METRIC_DETAILS[metricType];

  const resetForm = () => {
    setBadgeId("");
    setLabelDe("");
    setLabelEn("");
    setShape("shield");
    setIcon("sparkle");
    setMetricType("packs_opened");
    setIsActive(true);
    setEvaluateAll(true);
    setTiers([makeNewTier(1, "packs_opened", "", [])]);
    setPreviewSelectedIdx(0);
  };

  const loadCustomForEdit = (item: CustomBadgeRecord) => {
    setBadgeId(item.id);
    setLabelDe(item.label_de);
    setLabelEn(item.label_en);
    setShape((BADGE_SHAPES.includes(item.shape as BadgeShape) ? item.shape : "shield") as BadgeShape);
    setIcon((BADGE_ICONS.includes(item.icon as BadgeIconKind) ? item.icon : "sparkle") as BadgeIconKind);
    setMetricType(item.metric_type);
    setIsActive(item.is_active);
    setTiers(
      item.tiers.length > 0
        ? item.tiers.map((t, i) => ({
            ...t,
            tier: i + 1,
            key: t.key || `${item.id}:${t.tier || i + 1}`,
          }))
        : [makeNewTier(1, item.metric_type, item.id, [])],
    );
    setPreviewSelectedIdx(0);
  };

  const loadFamilyForEdit = (familyId: string) => {
    const customExisting = customMap.get(familyId);
    if (customExisting) {
      loadCustomForEdit(customExisting);
      return;
    }
    const builtin = BADGE_FAMILIES.find((f) => f.id === familyId);
    if (!builtin) return;
    const draft = familyToCustomDraft(builtin);
    setBadgeId(draft.id);
    setLabelDe(draft.label_de);
    setLabelEn(draft.label_en);
    setShape(builtin.shape);
    setIcon(builtin.icon);
    setMetricType(draft.metric_type);
    setIsActive(true);
    setTiers(draft.tiers);
    setPreviewSelectedIdx(0);
  };

  const invalidateCatalogAndBadges = () => {
    catalogService.clearCache();
    void queryClient.invalidateQueries({ queryKey: ["admin-custom-badges"] });
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["user-badges"] });
    void queryClient.invalidateQueries({ queryKey: ["badge-percentages"] });
  };

  const upsertMutation = useMutation({
    mutationFn: () =>
      badgeService.adminUpsertCustomBadge(
        {
          id: cleanNormalizedId,
          label_de: labelDe.trim(),
          label_en: labelEn.trim(),
          shape,
          icon,
          metric_type: metricType,
          is_active: isActive,
          tiers: tiers.map((t, idx) => ({
            ...t,
            tier: idx + 1,
            key: t.key?.trim() || `${cleanNormalizedId}:${idx + 1}`,
            name_de: t.name_de.trim() || labelDe.trim(),
            name_en: t.name_en.trim() || labelEn.trim(),
            description_de:
              t.description_de.trim() || buildDefaultDescription(metricType, t.target).de,
            description_en:
              t.description_en.trim() || buildDefaultDescription(metricType, t.target).en,
            pill: t.pill?.trim() || null,
            target:
              metricType === "manual"
                ? null
                : t.target === -1
                  ? -1
                  : Math.max(1, Math.floor(Number(t.target) || 1)),
          })),
        },
        evaluateAll,
      ),
    onSuccess: () => {
      pushToast(
        language === "de"
          ? "Abzeichen gespeichert & live an alle Spieler synchronisiert!"
          : "Badge saved & synced live to all players!",
        "success",
      );
      invalidateCatalogAndBadges();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save badge", "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, removeEarned }: { id: string; removeEarned: boolean }) =>
      badgeService.adminDeleteCustomBadge(id, removeEarned),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Eintrag entfernt & Standard/Liste aktualisiert." : "Removed & synced.",
        "success",
      );
      invalidateCatalogAndBadges();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to delete badge", "error"),
  });

  const handleMetricChange = (nextMetric: CustomBadgeMetricType) => {
    setMetricType(nextMetric);
    setTiers((prev) =>
      prev.map((t) => {
        const currentAuto = buildDefaultDescription(metricType, t.target);
        const isBlankOrAuto =
          (!t.description_de.trim() && !t.description_en.trim()) ||
          (t.description_de === currentAuto.de && t.description_en === currentAuto.en);
        if (!isBlankOrAuto) return t;
        const nextAuto = buildDefaultDescription(nextMetric, t.target);
        return {
          ...t,
          description_de: nextAuto.de,
          description_en: nextAuto.en,
        };
      }),
    );
  };

  const applyMetricDescriptionsAll = () => {
    setTiers((prev) =>
      prev.map((t) => {
        const auto = buildDefaultDescription(metricType, t.target);
        return {
          ...t,
          description_de: auto.de,
          description_en: auto.en,
        };
      }),
    );
  };

  const updateTier = (idx: number, patch: Partial<CustomBadgeTier>) => {
    setTiers((prev) =>
      prev.map((t, i) => {
        if (i !== idx) return t;
        const merged = { ...t, ...patch };
        if (patch.target !== undefined) {
          const prevAuto = buildDefaultDescription(metricType, t.target);
          if (
            (!t.description_de.trim() && !t.description_en.trim()) ||
            (t.description_de === prevAuto.de && t.description_en === prevAuto.en)
          ) {
            const nextAuto = buildDefaultDescription(metricType, patch.target);
            merged.description_de = nextAuto.de;
            merged.description_en = nextAuto.en;
          }
        }
        return merged;
      }),
    );
  };

  const insertTierAt = (insertIndex: number) => {
    if (tiers.length >= 15) return;
    const prevTier = tiers[insertIndex - 1];
    const nextTier = tiers[insertIndex];
    let suggestedTarget: number | null = null;
    if (metricType !== "manual") {
      if (prevTier?.target && nextTier?.target && nextTier.target > prevTier.target) {
        suggestedTarget = Math.round((prevTier.target + nextTier.target) / 2);
      } else if (prevTier?.target && prevTier.target > 0) {
        suggestedTarget = prevTier.target * 2;
      } else if (nextTier?.target && nextTier.target > 1) {
        suggestedTarget = Math.max(1, Math.floor(nextTier.target / 2));
      } else {
        suggestedTarget = Math.max(1, (insertIndex + 1) * 10);
      }
    }
    const created = makeNewTier(
      insertIndex + 1,
      metricType,
      cleanNormalizedId,
      tiers,
      suggestedTarget,
    );
    setTiers((prev) => {
      const copy = [...prev];
      copy.splice(insertIndex, 0, created);
      return copy.map((item, j) => ({ ...item, tier: j + 1 }));
    });
    setPreviewSelectedIdx(insertIndex);
  };

  const moveTier = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= tiers.length) return;
    setTiers((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy.map((t, j) => ({ ...t, tier: j + 1 }));
    });
    setPreviewSelectedIdx(nextIdx);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanNormalizedId || !labelDe.trim() || !labelEn.trim() || tiers.length === 0) return;
    upsertMutation.mutate();
  };

  const safePreviewIdx = Math.min(previewSelectedIdx, Math.max(0, tiers.length - 1));
  const previewTier = tiers[safePreviewIdx] ?? tiers[0];
  const sampleTarget =
    metricType === "manual"
      ? null
      : previewTier?.target === -1
        ? 450
        : typeof previewTier?.target === "number"
          ? previewTier.target
          : 100;
  const sampleCurrent = sampleTarget ? Math.max(1, Math.round(sampleTarget * 0.6)) : null;

  return (
    <div className="space-y-5 text-xs">
      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <div>
              <h3 className="text-sm font-black text-white">
                {language === "de"
                  ? `Aktuelle Abzeichen im Spiel (${allCurrentFamilies.length})`
                  : `Current Badges in Game (${allCurrentFamilies.length})`}
              </h3>
              <p className="text-[11px] text-slate-400">
                {language === "de"
                  ? "Klicke auf ein beliebiges Standard- oder Custom-Abzeichen, um Stufen in der Reihe einzufügen oder zu bearbeiten."
                  : "Click any Built-in or Custom badge to edit it or insert new tiers anywhere in its row."}
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={removeEarnedOnDelete}
              onChange={(e) => setRemoveEarnedOnDelete(e.target.checked)}
              className="h-3.5 w-3.5 accent-rose-500"
            />
            <span>
              {language === "de"
                ? "Beim Löschen verdiente Badges ebenfalls widerrufen"
                : "Revoke earned badges when deleting"}
            </span>
          </label>
        </div>

        <div className="bommel-scroll grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {allCurrentFamilies.map((fam) => {
            const lastTier = fam.tiers[fam.tiers.length - 1] ?? fam.tiers[0];
            const isBuiltin = builtinIds.has(fam.id);
            const hasOverride = customMap.has(fam.id);
            const isSelected = cleanNormalizedId === fam.id;
            return (
              <div
                key={fam.id}
                onClick={() => loadFamilyForEdit(fam.id)}
                className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border p-2.5 transition ${
                  isSelected
                    ? "border-amber-400/70 bg-amber-500/15"
                    : "border-white/[0.07] bg-surface-950/75 hover:border-white/25 hover:bg-surface-900"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <BadgeArt
                    shape={fam.shape}
                    icon={fam.icon}
                    metal={lastTier.metal}
                    pill={lastTier.pill}
                    size={38}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <p className="truncate font-bold text-white">{pickBadgeText(fam.label, language)}</p>
                      {isBuiltin && !hasOverride && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                          Built-in
                        </span>
                      )}
                      {isBuiltin && hasOverride && (
                        <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                          {language === "de" ? "Angepasst" : "Edited"}
                        </span>
                      )}
                      {!isBuiltin && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[10px] text-slate-400">
                      {fam.id} · {fam.tiers.length} {language === "de" ? "Stufen" : "tiers"}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => loadFamilyForEdit(fam.id)}
                    title={language === "de" ? "Bearbeiten" : "Edit"}
                    className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {hasOverride && (
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() =>
                        deleteMutation.mutate({
                          id: fam.id,
                          removeEarned: isBuiltin ? false : removeEarnedOnDelete,
                        })
                      }
                      title={
                        isBuiltin
                          ? language === "de"
                            ? "Auf Standard zurücksetzen"
                            : "Reset to built-in default"
                          : language === "de"
                            ? "Custom-Badge löschen"
                            : "Delete custom badge"
                      }
                      className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/25"
                    >
                      {isBuiltin ? <RotateCcw className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {language === "de"
                  ? "Badge-Editor & Live-Creator (ohne App-Update)"
                  : "Badge Editor & Live Creator (Zero App Update)"}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isEditingBuiltinOverride
                  ? language === "de"
                    ? `Bearbeite Standard-Abzeichen "${cleanNormalizedId}" — neue Stufen erscheinen sofort bei allen Spielern.`
                    : `Editing built-in badge "${cleanNormalizedId}" — new tiers sync immediately to all players.`
                  : language === "de"
                    ? "Neue Badges & Tiers aktualisieren sich automatisch per Katalog-Sync für alle Spieler."
                    : "New badges & tiers auto-update live for all players via catalog sync."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isCurrentlyOverridden && (
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate({ id: cleanNormalizedId, removeEarned: false })}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {language === "de" ? "Standard wiederherstellen" : "Reset to Built-in"}
              </button>
            )}
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 font-bold text-slate-300 hover:bg-surface-700 hover:text-white"
            >
              {language === "de" ? "+ Neues Custom-Badge" : "+ New Custom Badge"}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-300">Badge ID (slug, a-z 0-9 _)</span>
              <input
                type="text"
                maxLength={40}
                value={badgeId}
                onChange={(e) => setBadgeId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
                placeholder="z.B. season2_collector"
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-300">Name (Deutsch)</span>
              <input
                type="text"
                maxLength={80}
                value={labelDe}
                onChange={(e) => setLabelDe(e.target.value)}
                placeholder="z.B. Pack-König"
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-300">Name (English)</span>
              <input
                type="text"
                maxLength={80}
                value={labelEn}
                onChange={(e) => setLabelEn(e.target.value)}
                placeholder="e.g. Pack King"
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-300">
                  {language === "de" ? "Bedingung / Auto-Auswertung" : "Unlock Metric"}
                </span>
                <button
                  type="button"
                  onClick={applyMetricDescriptionsAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Wand2 className="h-3 w-3" />
                  {language === "de" ? "Texte aus Bedingung füllen" : "Auto-fill texts"}
                </button>
              </div>
              <select
                value={metricType}
                onChange={(e) => handleMetricChange(e.target.value as CustomBadgeMetricType)}
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-white"
              >
                {CUSTOM_BADGE_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {language === "de" ? m.labelDe : m.labelEn}
                  </option>
                ))}
              </select>

              <p className="rounded-lg border border-white/[0.06] bg-surface-950/75 px-2.5 py-1.5 text-[11px] text-slate-400">
                <strong className="text-amber-300">
                  {language === "de" ? "Zielwert-Typ:" : "Target value:"}
                </strong>{" "}
                {language === "de" ? metricDetail.targetLabelDe : metricDetail.targetLabelEn}
                {metricDetail.supportsAllTarget
                  ? language === "de"
                    ? " (Wert -1 = Alle aktiven Karten)"
                    : " (use -1 for All active cards)"
                  : ""}
              </p>

              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  <span>{language === "de" ? "Aktiv (sichtbar im Profil)" : "Active (visible in profiles)"}</span>
                </label>

                {metricType !== "manual" && (
                  <label className="flex cursor-pointer items-center gap-2 text-emerald-200">
                    <input
                      type="checkbox"
                      checked={evaluateAll}
                      onChange={(e) => setEvaluateAll(e.target.checked)}
                      className="h-4 w-4 accent-emerald-400"
                    />
                    <span>
                      {language === "de"
                        ? "Rückwirkend für alle Spieler prüfen & freischalten"
                        : "Retroactively evaluate & grant to all qualifying players"}
                    </span>
                  </label>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block font-semibold text-slate-300">
                {language === "de" ? "Form" : "Shape"}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BADGE_SHAPES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShape(s)}
                    className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 transition ${
                      shape === s
                        ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    <BadgeArt shape={s} icon={icon} metal="gold" size={22} />
                    <span className="font-mono text-[10px]">{s}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-300">
                  Icon ({filteredIcons.length}/{BADGE_ICONS.length})
                </span>
                <div className="inline-flex rounded-lg border border-white/10 bg-surface-950 p-0.5 text-[10px] font-bold">
                  {(
                    [
                      ["all", `${language === "de" ? "Alle" : "All"} (${iconCounts.total})`],
                      ["unused", `${language === "de" ? "Unbenutzt" : "Unused"} (${iconCounts.unused})`],
                      ["used", `${language === "de" ? "Benutzt" : "Used"} (${iconCounts.used})`],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setIconFilter(val)}
                      className={`rounded-md px-2 py-0.5 transition ${
                        iconFilter === val
                          ? "bg-amber-500 text-surface-950"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {filteredIcons.map((ic) => {
                  const usedBy = iconUsageMap.get(ic) ?? [];
                  const isUsed = usedBy.length > 0;
                  const iconName = language === "de" ? BADGE_ICON_LABELS[ic].de : BADGE_ICON_LABELS[ic].en;
                  const usageText = isUsed
                    ? `${language === "de" ? "Benutzt in" : "Used in"}: ${usedBy.join(", ")}`
                    : language === "de"
                      ? "Noch unbenutzt"
                      : "Unused";

                  return (
                    <div key={ic} className="group relative">
                      <button
                        type="button"
                        onClick={() => setIcon(ic)}
                        onMouseEnter={() => setHoveredIcon(ic)}
                        onMouseLeave={() => setHoveredIcon((prev) => (prev === ic ? null : prev))}
                        title={`${iconName} (${ic}) — ${usageText}`}
                        className={`relative flex items-center gap-1 rounded-xl border p-1.5 transition ${
                          icon === ic
                            ? "border-amber-400/80 bg-amber-500/20 shadow-[0_0_12px_rgba(251,191,36,0.25)]"
                            : isUsed
                              ? "border-sky-400/25 bg-surface-950 hover:border-sky-400/60"
                              : "border-white/10 bg-surface-950 hover:border-emerald-400/60"
                        }`}
                      >
                        <BadgeArt
                          shape={shape}
                          icon={ic}
                          metal={previewTier?.metal ?? "gold"}
                          size={24}
                        />
                        {isUsed && (
                          <span className="absolute -right-1 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full border border-surface-950 bg-sky-500 px-0.5 text-[8px] font-black text-surface-950">
                            {usedBy.length}
                          </span>
                        )}
                      </button>

                      <div className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 hidden w-max max-w-[220px] -translate-x-1/2 rounded-lg border border-white/15 bg-[#0c0d13] px-2.5 py-1.5 text-[10px] shadow-2xl group-hover:block">
                        <p className="font-extrabold text-white">
                          {iconName} <span className="font-mono text-slate-400">({ic})</span>
                        </p>
                        <p className={`mt-0.5 ${isUsed ? "text-sky-300" : "text-emerald-300"}`}>
                          {usageText}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {filteredIcons.length === 0 && (
                  <p className="py-2 text-[11px] text-slate-500">
                    {language === "de" ? "Keine Icons in diesem Filter." : "No icons match this filter."}
                  </p>
                )}
              </div>

              {(() => {
                const activeIc = hoveredIcon ?? icon;
                const usedBy = iconUsageMap.get(activeIc) ?? [];
                const activeLabel =
                  language === "de" ? BADGE_ICON_LABELS[activeIc].de : BADGE_ICON_LABELS[activeIc].en;
                return (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-surface-950/75 px-2.5 py-1.5 text-[11px]">
                    <span className="font-bold text-amber-300">
                      {activeLabel} ({activeIc}):
                    </span>
                    {usedBy.length > 0 ? (
                      <span className="text-sky-200">
                        {language === "de" ? "Bereits genutzt in:" : "Already used in:"}{" "}
                        <strong>{usedBy.join(", ")}</strong>
                      </span>
                    ) : (
                      <span className="font-semibold text-emerald-300">
                        {language === "de" ? "Noch bei keinem Badge benutzt" : "Not used on any badge yet"}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-amber-400/20 bg-[#101118] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-amber-300" />
                <span className="font-extrabold text-white">
                  {language === "de"
                    ? "Profil-Vorschau (so sehen es Spieler im Profil-Tab)"
                    : "User Profile Tab Preview (Live Player View)"}
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={previewLocked}
                  onChange={(e) => setPreviewLocked(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span>{language === "de" ? "Als gesperrt testen" : "Preview Locked State"}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.06] bg-surface-950/75 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {language === "de" ? "Profil-Kachel (Showcase)" : "Profile Tile (Showcase)"}
                </span>
                <div
                  className={`relative flex w-[112px] flex-col items-center rounded-2xl border px-2.5 py-3 text-center ${
                    previewLocked
                      ? "border-white/[0.05] bg-surface-900/55 opacity-75"
                      : "border-amber-400/70 bg-gradient-to-b from-amber-500/10 to-surface-900 shadow-[0_0_16px_rgba(251,191,36,0.2)]"
                  }`}
                >
                  {!previewLocked && (
                    <span className="absolute right-2 top-2 text-amber-400">
                      <Sparkles className="h-3.5 w-3.5 fill-amber-400/40" />
                    </span>
                  )}
                  <BadgeArt
                    shape={shape}
                    icon={icon}
                    metal={previewTier?.metal ?? "gold"}
                    pill={previewTier?.pill || undefined}
                    locked={previewLocked}
                    size={54}
                  />
                  <span
                    className={`mt-2 line-clamp-2 min-h-[28px] text-[11px] font-bold leading-tight ${
                      previewLocked ? "text-slate-500" : "text-slate-100"
                    }`}
                  >
                    {language === "de"
                      ? previewTier?.name_de || labelDe || "Abzeichen"
                      : previewTier?.name_en || labelEn || "Badge"}
                  </span>
                  {tiers.length > 1 && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                      {tiers.map((_, i) => (
                        <span
                          key={i}
                          className={`h-1.5 w-1.5 rounded-full ${
                            !previewLocked && i <= safePreviewIdx ? "bg-amber-400" : "bg-white/15"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  {sampleTarget && sampleCurrent && (
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-rose-500 to-amber-400" />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#181920] p-4 text-center">
                <div className="relative flex w-full items-center justify-center">
                  {!previewLocked && (
                    <span className="absolute left-0 top-0 inline-flex items-center gap-1 rounded-xl border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-300">
                      <Check className="h-3 w-3" />
                      {language === "de" ? "Ausgerüstet" : "Equipped"}
                    </span>
                  )}
                  <BadgeArt
                    shape={shape}
                    icon={icon}
                    metal={previewTier?.metal ?? "gold"}
                    pill={previewTier?.pill || undefined}
                    locked={previewLocked}
                    size={84}
                  />
                </div>
                <h4 className="mt-2 text-base font-black text-white">
                  {language === "de"
                    ? previewTier?.name_de || labelDe || "Abzeichen"
                    : previewTier?.name_en || labelEn || "Badge"}
                </h4>
                <p className="mt-0.5 text-xs text-slate-400">
                  {language === "de"
                    ? previewTier?.description_de || buildDefaultDescription(metricType, previewTier?.target).de
                    : previewTier?.description_en || buildDefaultDescription(metricType, previewTier?.target).en}
                </p>

                {tiers.length > 1 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5 border-t border-white/[0.07] pt-3">
                    {tiers.map((tier, idx) => {
                      const active = idx === safePreviewIdx;
                      return (
                        <button
                          key={tier.key || idx}
                          type="button"
                          onClick={() => setPreviewSelectedIdx(idx)}
                          className={`flex w-[76px] flex-col items-center gap-1 rounded-xl border px-1.5 py-2 transition ${
                            active
                              ? "border-amber-400/70 bg-amber-500/10 text-white"
                              : "border-transparent text-slate-400 hover:border-white/10 hover:text-slate-200"
                          }`}
                        >
                          <BadgeArt
                            shape={shape}
                            icon={icon}
                            metal={tier.metal}
                            pill={tier.pill || undefined}
                            locked={previewLocked && !active}
                            size={34}
                          />
                          <span className="line-clamp-1 text-[10px] font-semibold">
                            {language === "de" ? tier.name_de || `S${idx + 1}` : tier.name_en || `T${idx + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {sampleTarget && sampleCurrent && (
                  <div className="mt-3 w-full max-w-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>{language === "de" ? "Nächste Stufe" : "Next tier"}</span>
                      <span className="font-mono font-bold text-slate-200">
                        {sampleCurrent.toLocaleString()} / {sampleTarget.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-surface-950/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-white">
                {language === "de" ? "Stufen-Reihe (Tiers)" : "Badge Tiers Row"} ({tiers.length}/15)
              </span>
              {tiers.length < 15 && (
                <button
                  type="button"
                  onClick={() => insertTierAt(tiers.length)}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {language === "de" ? "Stufe am Ende hinzufügen" : "Append Tier"}
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {tiers.map((tier, idx) => {
                const liveReq = buildDefaultDescription(metricType, tier.target);
                return (
                  <div
                    key={tier.key || idx}
                    className="space-y-2.5 rounded-xl border border-white/[0.07] bg-surface-900/85 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        Tier {idx + 1} {tier.key ? `(${tier.key})` : ""}
                      </span>

                      <button
                        type="button"
                        onClick={() => setOpenMetalTierIdx((prev) => (prev === idx ? null : idx))}
                        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-left transition ${
                          openMetalTierIdx === idx
                            ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                            : "border-white/10 bg-surface-950 text-slate-200 hover:border-white/25"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25 shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${
                              (BADGE_METAL_STOPS[tier.metal] ?? BADGE_METAL_STOPS.gold)[0]
                            }, ${(BADGE_METAL_STOPS[tier.metal] ?? BADGE_METAL_STOPS.gold)[1]}, ${
                              (BADGE_METAL_STOPS[tier.metal] ?? BADGE_METAL_STOPS.gold)[2]
                            })`,
                          }}
                        />
                        <span className="font-semibold">
                          {language === "de"
                            ? BADGE_METAL_LABELS[tier.metal]?.de ?? tier.metal
                            : BADGE_METAL_LABELS[tier.metal]?.en ?? tier.metal}
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 text-slate-400 transition-transform ${
                            openMetalTierIdx === idx ? "rotate-180 text-amber-300" : ""
                          }`}
                        />
                      </button>

                      <label className="inline-flex items-center gap-1.5 text-slate-300">
                        <span className="text-[11px] font-semibold">
                          {language === "de" ? "Plakette (unten am Badge):" : "Bottom Pill Label:"}
                        </span>
                        <input
                          type="text"
                          maxLength={6}
                          value={tier.pill ?? ""}
                          onChange={(e) => updateTier(idx, { pill: e.target.value })}
                          placeholder={language === "de" ? "z.B. 10, 1K, 7d" : "e.g. 10, 1K, 7d"}
                          className="w-28 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-mono text-white placeholder:text-slate-500"
                        />
                      </label>

                      {metricType !== "manual" && (
                        <label className="inline-flex items-center gap-1.5 text-slate-300">
                          <span className="text-[11px] font-semibold">
                            {language === "de" ? metricDetail.targetLabelDe : metricDetail.targetLabelEn}:
                          </span>
                          <input
                            type="number"
                            min={metricDetail.supportsAllTarget ? -1 : 1}
                            value={tier.target ?? 1}
                            onChange={(e) => updateTier(idx, { target: Number(e.target.value) })}
                            className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 font-mono text-amber-200"
                          />
                        </label>
                      )}

                      <div className="ml-auto flex flex-wrap items-center gap-1">
                        {tiers.length < 15 && (
                          <>
                            <button
                              type="button"
                              onClick={() => insertTierAt(idx)}
                              title={language === "de" ? "Neue Stufe davor einfügen" : "Insert tier before"}
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                            >
                              <Plus className="h-3 w-3" />
                              {language === "de" ? "Davor" : "Before"}
                            </button>
                            <button
                              type="button"
                              onClick={() => insertTierAt(idx + 1)}
                              title={language === "de" ? "Neue Stufe danach einfügen" : "Insert tier after"}
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                            >
                              <Plus className="h-3 w-3" />
                              {language === "de" ? "Danach" : "After"}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTier(idx, -1)}
                          className="rounded-lg border border-white/10 bg-surface-950 p-1 text-slate-300 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tiers.length - 1}
                          onClick={() => moveTier(idx, 1)}
                          className="rounded-lg border border-white/10 bg-surface-950 p-1 text-slate-300 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {tiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setTiers((prev) =>
                                prev.filter((_, i) => i !== idx).map((item, j) => ({ ...item, tier: j + 1 })),
                              )
                            }
                            className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {openMetalTierIdx === idx && (
                      <div className="space-y-2.5 rounded-xl border border-amber-400/30 bg-surface-950/95 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-200">
                            {language === "de" ? "Badge-Farbe / Metall wählen" : "Pick Badge Color / Metal"} (
                            {filteredMetals.length}/{BADGE_METALS.length})
                          </span>
                          <div className="inline-flex rounded-lg border border-white/10 bg-surface-900 p-0.5 text-[10px] font-bold">
                            {(
                              [
                                ["all", `${language === "de" ? "Alle" : "All"} (${metalCounts.total})`],
                                ["unused", `${language === "de" ? "Unbenutzt" : "Unused"} (${metalCounts.unused})`],
                                ["used", `${language === "de" ? "Benutzt" : "Used"} (${metalCounts.used})`],
                              ] as const
                            ).map(([val, lbl]) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => setMetalFilter(val)}
                                className={`rounded-md px-2 py-0.5 transition ${
                                  metalFilter === val
                                    ? "bg-amber-500 text-surface-950"
                                    : "text-slate-400 hover:text-white"
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
                          {filteredMetals.map((m) => {
                            const stops = BADGE_METAL_STOPS[m];
                            const usedBy = metalUsageMap.get(m) ?? [];
                            const isUsed = usedBy.length > 0;
                            const isSelected = tier.metal === m;
                            const label = language === "de" ? BADGE_METAL_LABELS[m].de : BADGE_METAL_LABELS[m].en;
                            const usageSummary = isUsed
                              ? `${language === "de" ? "Benutzt in" : "Used in"}: ${usedBy.slice(0, 6).join(", ")}${
                                  usedBy.length > 6 ? ` (+${usedBy.length - 6})` : ""
                                }`
                              : language === "de"
                                ? "Noch unbenutzt"
                                : "Unused";

                            return (
                              <div key={m} className="group relative">
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateTier(idx, { metal: m });
                                    setOpenMetalTierIdx(null);
                                  }}
                                  onMouseEnter={() => setHoveredMetal(m)}
                                  onMouseLeave={() => setHoveredMetal((prev) => (prev === m ? null : prev))}
                                  title={`${label} — ${usageSummary}`}
                                  className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition ${
                                    isSelected
                                      ? "border-amber-400 bg-amber-500/20 text-white"
                                      : isUsed
                                        ? "border-sky-400/25 bg-surface-900 text-slate-200 hover:border-sky-400/60"
                                        : "border-white/10 bg-surface-900 text-slate-200 hover:border-emerald-400/60"
                                  }`}
                                >
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                                    style={{
                                      background: `linear-gradient(135deg, ${stops[0]}, ${stops[1]}, ${stops[2]})`,
                                    }}
                                  />
                                  <span className="min-w-0 flex-1 truncate text-[10px] font-bold">{label}</span>
                                  {isUsed && (
                                    <span className="shrink-0 rounded-full bg-sky-500/25 px-1 text-[9px] font-black text-sky-300">
                                      {usedBy.length}
                                    </span>
                                  )}
                                </button>

                                <div className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 hidden w-max max-w-[250px] -translate-x-1/2 rounded-lg border border-white/15 bg-[#0c0d13] px-2.5 py-1.5 text-[10px] shadow-2xl group-hover:block">
                                  <p className="font-extrabold text-white">
                                    {label} <span className="font-mono text-slate-400">({m})</span>
                                  </p>
                                  <p className={`mt-0.5 ${isUsed ? "text-sky-300" : "text-emerald-300"}`}>
                                    {usageSummary}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {(() => {
                          const inspectMetal = hoveredMetal ?? tier.metal;
                          const usedBy = metalUsageMap.get(inspectMetal) ?? [];
                          const inspectLabel =
                            language === "de"
                              ? BADGE_METAL_LABELS[inspectMetal].de
                              : BADGE_METAL_LABELS[inspectMetal].en;
                          return (
                            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-surface-900/80 px-2.5 py-1.5 text-[10px]">
                              <span className="font-bold text-amber-300">{inspectLabel}:</span>
                              {usedBy.length > 0 ? (
                                <span className="text-sky-200">
                                  {language === "de" ? "Bereits genutzt in:" : "Already used in:"}{" "}
                                  <strong>
                                    {usedBy.slice(0, 8).join(", ")}
                                    {usedBy.length > 8 ? ` (+${usedBy.length - 8})` : ""}
                                  </strong>
                                </span>
                              ) : (
                                <span className="font-semibold text-emerald-300">
                                  {language === "de" ? "Noch bei keinem Badge benutzt" : "Not used on any badge yet"}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-400">
                      <span className="font-semibold text-emerald-300">
                        {language === "de" ? "Bedingung:" : "Requirement:"}
                      </span>{" "}
                      {language === "de" ? liveReq.de : liveReq.en}
                      {" · "}
                      <span className="text-slate-500">
                        {language === "de"
                          ? "Plakette = kurzer Text auf dem unteren Band des Badges (z.B. 50, 1K, 7d, #1, ALL — leer lassen für ohne Band)"
                          : "Bottom pill = short text on the badge bottom ribbon (e.g. 50, 1K, 7d, #1, ALL — leave empty for no ribbon)"}
                      </span>
                    </p>

                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={tier.name_de}
                        onChange={(e) => updateTier(idx, { name_de: e.target.value })}
                        placeholder="Titel DE (z.B. Stammgast)"
                        className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={tier.name_en}
                        onChange={(e) => updateTier(idx, { name_en: e.target.value })}
                        placeholder="Title EN (e.g. Regular)"
                        className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        maxLength={180}
                        value={tier.description_de}
                        onChange={(e) => updateTier(idx, { description_de: e.target.value })}
                        placeholder={`Beschreibung DE (z.B. ${liveReq.de})`}
                        className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-slate-200"
                      />
                      <input
                        type="text"
                        maxLength={180}
                        value={tier.description_en}
                        onChange={(e) => updateTier(idx, { description_en: e.target.value })}
                        placeholder={`Description EN (e.g. ${liveReq.en})`}
                        className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-slate-200"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={upsertMutation.isPending || !cleanNormalizedId || !labelDe.trim() || !labelEn.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-extrabold text-surface-950 shadow-lg hover:bg-amber-400 disabled:opacity-45"
          >
            <Save className="h-4 w-4" />
            {upsertMutation.isPending
              ? language === "de"
                ? "Speichere & synchronisiere..."
                : "Saving & Syncing..."
              : language === "de"
                ? "Badge speichern & live verteilen"
                : "Save & Deploy Badge Live"}
          </button>
        </form>
      </section>
    </div>
  );
}
