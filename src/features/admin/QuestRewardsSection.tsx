import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Package, Plus, RotateCcw, Save, ScrollText, Trash2, Undo2 } from "lucide-react";
import { questService } from "@/services/questService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { AdminQuestRewardItem, QuestMetricKey, UpsertCustomQuestInput } from "@/types/domain";

const QUEST_METRICS: Array<{ id: QuestMetricKey; labelDe: string; labelEn: string }> = [
  { id: "packs_opened", labelDe: "Packs geöffnet", labelEn: "Packs Opened" },
  { id: "cards_pulled", labelDe: "Karten gezogen", labelEn: "Cards Pulled" },
  { id: "rare_plus", labelDe: "Selten+ Karten gezogen", labelEn: "Rare+ Cards Pulled" },
  { id: "epic_plus", labelDe: "Episch+ Karten gezogen", labelEn: "Epic+ Cards Pulled" },
  { id: "leg_plus", labelDe: "Legendär+ Karten gezogen", labelEn: "Legendary+ Cards Pulled" },
  { id: "myth_plus", labelDe: "Mythisch+ Karten gezogen", labelEn: "Mythical+ Cards Pulled" },
  { id: "holo_cards", labelDe: "Holo-Karten gezogen", labelEn: "Holo Cards Pulled" },
  { id: "special_cards", labelDe: "Holo/Bommel-Karten gezogen", labelEn: "Holo/Bommel Cards Pulled" },
  { id: "trades_completed", labelDe: "Tausche abgeschlossen", labelEn: "Trades Completed" },
  { id: "coins_earned", labelDe: "BommelCoins verdient", labelEn: "BommelCoins Earned" },
  { id: "fusions_done", labelDe: "Fusionen durchgeführt", labelEn: "Fusions Done" },
  { id: "fuse_rare_plus", labelDe: "Selten+ Karten fusioniert", labelEn: "Rare+ Cards Fused" },
  { id: "fuse_thumb_plus", labelDe: "Thumbnail+ Karten fusioniert", labelEn: "Thumbnail+ Cards Fused" },
];

export function QuestRewardsSection() {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const rewardsQuery = useQuery({
    queryKey: ["admin-quest-rewards"],
    queryFn: () => questService.adminGetQuestRewards(),
  });

  const [drafts, setDrafts] = useState<Record<string, { coins: number; packs: number }>>({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPeriod, setNewPeriod] = useState<"daily" | "weekly">("daily");
  const [newMetric, setNewMetric] = useState<QuestMetricKey>("packs_opened");
  const [newTarget, setNewTarget] = useState(5);
  const [newTitleDe, setNewTitleDe] = useState("");
  const [newTitleEn, setNewTitleEn] = useState("");
  const [newCoins, setNewCoins] = useState(25);
  const [newPacks, setNewPacks] = useState(0);
  const [newAlwaysActive, setNewAlwaysActive] = useState(false);

  useEffect(() => {
    if (!rewardsQuery.data) return;
    const next: Record<string, { coins: number; packs: number }> = {};
    for (const item of rewardsQuery.data) {
      next[item.key] = { coins: item.reward_coins, packs: item.reward_packs };
    }
    setDrafts(next);
  }, [rewardsQuery.data]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-quest-rewards"] });
    void queryClient.invalidateQueries({ queryKey: ["my-quests"] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, { coins: number; packs: number }>) =>
      questService.adminSaveQuestRewards(payload),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Quest-Belohnungen gespeichert!" : "Quest rewards saved!",
        "success",
      );
      invalidateAll();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save quest rewards", "error"),
  });

  const addMutation = useMutation({
    mutationFn: (input: UpsertCustomQuestInput) => questService.adminUpsertCustomQuest(input),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Neue Quest hinzugefügt!" : "New quest added!",
        "success",
      );
      setNewTitleDe("");
      setNewTitleEn("");
      setShowAddForm(false);
      invalidateAll();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to add quest", "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (vars: { key: string; restore: boolean }) =>
      questService.adminDeleteQuest(vars.key, vars.restore),
    onSuccess: (_data, vars) => {
      pushToast(
        vars.restore
          ? language === "de"
            ? "Quest wieder aktiviert!"
            : "Quest restored!"
          : language === "de"
            ? "Quest entfernt/deaktiviert."
            : "Quest deleted/disabled.",
        "success",
      );
      invalidateAll();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to update quest", "error"),
  });

  const items = rewardsQuery.data ?? [];
  const dailyItems = items.filter((i) => i.period_type === "daily");
  const weeklyItems = items.filter((i) => i.period_type === "weekly");

  const handleFieldChange = (key: string, field: "coins" | "packs", value: number) => {
    const maxVal = field === "coins" ? 100000 : 100;
    const clean = Number.isFinite(value) ? Math.max(0, Math.min(maxVal, Math.floor(value))) : 0;
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        coins: field === "coins" ? clean : (prev[key]?.coins ?? 0),
        packs: field === "packs" ? clean : (prev[key]?.packs ?? 0),
      },
    }));
  };

  const handleResetDefaults = () => {
    const resetMap: Record<string, { coins: number; packs: number }> = {};
    for (const item of items) {
      resetMap[item.key] = { coins: item.default_coins, packs: item.default_packs };
    }
    setDrafts(resetMap);
  };

  const handleSave = () => {
    const overrides: Record<string, { coins: number; packs: number }> = {};
    for (const item of items) {
      const current = drafts[item.key] ?? { coins: item.reward_coins, packs: item.reward_packs };
      if (current.coins !== item.default_coins || current.packs !== item.default_packs) {
        overrides[item.key] = current;
      }
    }
    saveMutation.mutate(overrides);
  };

  const handleCreateQuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleDe.trim() || !newTitleEn.trim()) return;
    addMutation.mutate({
      period_type: newPeriod,
      metric: newMetric,
      target: Math.max(1, Math.min(100000, Math.floor(newTarget || 1))),
      title_de: newTitleDe.trim(),
      title_en: newTitleEn.trim(),
      reward_coins: Math.max(0, Math.min(100000, Math.floor(newCoins || 0))),
      reward_packs: Math.max(0, Math.min(100, Math.floor(newPacks || 0))),
      always_active: newAlwaysActive,
    });
  };

  const renderGroup = (title: string, rows: AdminQuestRewardItem[]) => (
    <div className="space-y-2">
      <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">{title}</h4>
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-surface-950/65">
        <div className="grid grid-cols-[1fr_92px_82px_40px] gap-2 border-b border-white/[0.06] bg-surface-950 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>Quest</span>
          <span className="flex items-center gap-1">
            <Coins className="h-3 w-3 text-amber-300" /> Coins
          </span>
          <span className="flex items-center gap-1">
            <Package className="h-3 w-3 text-sky-300" /> Packs
          </span>
          <span className="text-right" />
        </div>
        <div className="divide-y divide-white/[0.05]">
          {rows.map((item) => {
            const val = drafts[item.key] ?? { coins: item.reward_coins, packs: item.reward_packs };
            const isModified = val.coins !== item.default_coins || val.packs !== item.default_packs;
            return (
              <div
                key={item.key}
                className={`grid grid-cols-[1fr_92px_82px_40px] items-center gap-2 px-3 py-2 ${
                  item.is_disabled ? "opacity-45" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className={`truncate font-semibold ${item.is_disabled ? "line-through text-slate-400" : "text-white"}`}>
                      {language === "de" ? item.title_de : item.title_en}
                    </p>
                    {item.is_custom && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-cyan-200">
                        {item.always_active
                          ? language === "de"
                            ? "Custom · Fix"
                            : "Custom · Fixed"
                          : "Custom"}
                      </span>
                    )}
                    {item.is_disabled && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-rose-200">
                        {language === "de" ? "Deaktiviert" : "Disabled"}
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-slate-500">
                    {item.key} · {language === "de" ? "Standard" : "Default"}: {item.default_coins}c / {item.default_packs}p
                    {isModified && (
                      <span className="ml-1.5 text-amber-300">
                        ({language === "de" ? "angepasst" : "edited"})
                      </span>
                    )}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={val.coins}
                  disabled={item.is_disabled}
                  onChange={(e) => handleFieldChange(item.key, "coins", Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-xs text-amber-200 focus:border-amber-400/60 focus:outline-none disabled:opacity-50"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={val.packs}
                  disabled={item.is_disabled}
                  onChange={(e) => handleFieldChange(item.key, "packs", Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-xs text-sky-200 focus:border-sky-400/60 focus:outline-none disabled:opacity-50"
                />
                <div className="flex justify-end">
                  {item.is_disabled ? (
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate({ key: item.key, restore: true })}
                      title={language === "de" ? "Wieder aktivieren" : "Restore quest"}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate({ key: item.key, restore: false })}
                      title={
                        item.is_custom
                          ? language === "de"
                            ? "Custom-Quest löschen"
                            : "Delete custom quest"
                          : language === "de"
                            ? "Quest deaktivieren"
                            : "Disable quest"
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <ScrollText className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-white">
              {language === "de" ? "Quest-Verwaltung & Belohnungen" : "Quest Manager & Rewards"}
            </h3>
            <p className="text-[11px] text-slate-400">
              {language === "de"
                ? "Belohnungen anpassen, eigene Quests hinzufügen oder bestehende Quests entfernen."
                : "Edit coin/pack rewards, add custom quests, or disable/delete quests."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            {language === "de" ? "Neue Quest" : "Add Quest"}
          </button>
          <button
            type="button"
            disabled={rewardsQuery.isLoading || saveMutation.isPending}
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3 py-2 font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {language === "de" ? "Standardwerte laden" : "Reset to Defaults"}
          </button>
          <button
            type="button"
            disabled={rewardsQuery.isLoading || saveMutation.isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            {saveMutation.isPending
              ? language === "de"
                ? "Speichere..."
                : "Saving..."
              : language === "de"
                ? "Belohnungen speichern"
                : "Save Quest Rewards"}
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateQuest}
          className="grid grid-cols-1 gap-3 rounded-xl border border-cyan-400/30 bg-surface-950/90 p-4 md:grid-cols-2 lg:grid-cols-4"
        >
          <label className="space-y-1">
            <span className="font-semibold text-slate-300">{language === "de" ? "Zeitraum" : "Period"}</span>
            <select
              value={newPeriod}
              onChange={(e) => setNewPeriod(e.target.value as "daily" | "weekly")}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 text-white"
            >
              <option value="daily">{language === "de" ? "Täglich (Daily)" : "Daily"}</option>
              <option value="weekly">{language === "de" ? "Wöchentlich (Weekly)" : "Weekly"}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-slate-300">{language === "de" ? "Aufgabe / Metrik" : "Metric"}</span>
            <select
              value={newMetric}
              onChange={(e) => setNewMetric(e.target.value as QuestMetricKey)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 text-white"
            >
              {QUEST_METRICS.map((m) => (
                <option key={m.id} value={m.id}>
                  {language === "de" ? m.labelDe : m.labelEn}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-slate-300">{language === "de" ? "Zielwert" : "Target Count"}</span>
            <input
              type="number"
              min={1}
              max={100000}
              value={newTarget}
              onChange={(e) => setNewTarget(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 font-mono text-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="font-semibold text-amber-300">Coins</span>
              <input
                type="number"
                min={0}
                max={100000}
                value={newCoins}
                onChange={(e) => setNewCoins(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-sky-300">Packs</span>
              <input
                type="number"
                min={0}
                max={100}
                value={newPacks}
                onChange={(e) => setNewPacks(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 font-mono text-white"
              />
            </label>
          </div>

          <label className="space-y-1 lg:col-span-2">
            <span className="font-semibold text-slate-300">Titel (Deutsch)</span>
            <input
              type="text"
              maxLength={100}
              value={newTitleDe}
              onChange={(e) => setNewTitleDe(e.target.value)}
              placeholder="z.B. Öffne 5 Packs"
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
            />
          </label>

          <label className="space-y-1 lg:col-span-2">
            <span className="font-semibold text-slate-300">Title (English)</span>
            <input
              type="text"
              maxLength={100}
              value={newTitleEn}
              onChange={(e) => setNewTitleEn(e.target.value)}
              placeholder="e.g. Open 5 Packs"
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 text-white"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2 lg:col-span-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={newAlwaysActive}
                onChange={(e) => setNewAlwaysActive(e.target.checked)}
                className="h-4 w-4 accent-cyan-400"
              />
              <span>
                {language === "de"
                  ? "Immer aktiv (rotiert nicht heraus, wird zusätzlich angezeigt)"
                  : "Always active (does not rotate out, always shown)"}
              </span>
            </label>

            <button
              type="submit"
              disabled={addMutation.isPending || !newTitleDe.trim() || !newTitleEn.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-extrabold text-surface-950 hover:bg-cyan-300 disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              {addMutation.isPending
                ? language === "de"
                  ? "Erstelle..."
                  : "Creating..."
                : language === "de"
                  ? "Quest erstellen"
                  : "Create Quest"}
            </button>
          </div>
        </form>
      )}

      {rewardsQuery.isLoading ? (
        <p className="text-slate-400">Loading quests...</p>
      ) : rewardsQuery.error ? (
        <p className="text-rose-300">
          {rewardsQuery.error instanceof Error ? rewardsQuery.error.message : "Failed to load quests"}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {renderGroup(language === "de" ? "Tägliche Quests" : "Daily Quests", dailyItems)}
          {renderGroup(language === "de" ? "Wöchentliche Quests" : "Weekly Quests", weeklyItems)}
        </div>
      )}
    </section>
  );
}
