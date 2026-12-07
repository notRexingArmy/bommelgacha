import { BarChart3 } from "lucide-react";
import { PageLoadState } from "@/components/common/PageLoadState";
import { EconomyDashboardSection } from "@/features/admin/EconomyDashboardSection";
import { useCatalog } from "@/hooks/useCatalog";
import { useUiStore } from "@/stores/uiStore";

export function EconomyPage() {
  const language = useUiStore((s) => s.language);
  const catalogQuery = useCatalog();

  if (catalogQuery.error || catalogQuery.isLoading || !catalogQuery.data) {
    return (
      <PageLoadState
        context="ECONOMY_CATALOG"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  return (
    <div className="w-full space-y-5 px-3 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
          <BarChart3 className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            {language === "de" ? "Wirtschaft & Markt-Statistiken" : "Economy & Market Stats"}
          </h1>
          <p className="text-xs text-slate-400">
            {language === "de"
              ? "Live-Übersicht zu BommelCoins, den Top 10 seltensten ungezogenen Karten & den Top 10 meistgehandelten Karten."
              : "Live snapshot of circulating coins, Top 10 rarest unpulled cards, and Top 10 most traded cards."}
          </p>
        </div>
      </div>

      <EconomyDashboardSection catalog={catalogQuery.data} isAdmin={false} />
    </div>
  );
}
