import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Package, RotateCcw, Save, ScrollText } from "lucide-react";
import { questService } from "@/services/questService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { AdminQuestRewardItem } from "@/types/domain";

export function QuestRewardsSection() {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const rewardsQuery = useQuery({
    queryKey: ["admin-quest-rewards"],
    queryFn: () => questService.adminGetQuestRewards(),
  });

  const [drafts, setDrafts] = useState<Record<string, { coins: number; packs: number }>>({});

  useEffect(() => {
    if (!rewardsQuery.data) return;
    const next: Record<string, { coins: number; packs: number }> = {};
    for (const item of rewardsQuery.data) {
      next[item.key] = { coins: item.reward_coins, packs: item.reward_packs };
    }
    setDrafts(next);
  }, [rewardsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, { coins: number; packs: number }>) =>
      questService.adminSaveQuestRewards(payload),
    onSuccess: () => {
      pushToast(
        language === "de" ? "Quest-Belohnungen gespeichert!" : "Quest rewards saved!",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-quest-rewards"] });
      void queryClient.invalidateQueries({ queryKey: ["my-quests"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save quest rewards", "error"),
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

  const renderGroup = (title: string, rows: AdminQuestRewardItem[]) => (
    <div className="space-y-2">
      <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">{title}</h4>
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-surface-950/65">
        <div className="grid grid-cols-[1fr_110px_100px] gap-2 border-b border-white/[0.06] bg-surface-950 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>Quest</span>
          <span className="flex items-center gap-1">
            <Coins className="h-3 w-3 text-amber-300" /> Coins
          </span>
          <span className="flex items-center gap-1">
            <Package className="h-3 w-3 text-sky-300" /> Packs
          </span>
        </div>
        <div className="divide-y divide-white/[0.05]">
          {rows.map((item) => {
            const val = drafts[item.key] ?? { coins: item.reward_coins, packs: item.reward_packs };
            const isModified = val.coins !== item.default_coins || val.packs !== item.default_packs;
            return (
              <div
                key={item.key}
                className="grid grid-cols-[1fr_110px_100px] items-center gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {language === "de" ? item.title_de : item.title_en}
                  </p>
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
                  onChange={(e) => handleFieldChange(item.key, "coins", Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-xs text-amber-200 focus:border-amber-400/60 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={val.packs}
                  onChange={(e) => handleFieldChange(item.key, "packs", Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-xs text-sky-200 focus:border-sky-400/60 focus:outline-none"
                />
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
              {language === "de" ? "Quest-Belohnungen anpassen" : "Quest Rewards Editor"}
            </h3>
            <p className="text-[11px] text-slate-400">
              {language === "de"
                ? "Ändert direkt Coins & Packs für tägliche und wöchentliche Quests (inkl. Auszahlung)."
                : "Adjusts Coin & Pack payouts immediately for Daily & Weekly quests."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
