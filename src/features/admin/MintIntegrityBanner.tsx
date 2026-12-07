import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, ChevronUp, Hash, RefreshCw, ShieldAlert } from "lucide-react";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { AdminMintCheckResult } from "@/types/domain";

export function MintIntegrityBanner() {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const [result, setResult] = useState<AdminMintCheckResult | null>(null);
  const [expanded, setExpanded] = useState(false);

  const checkMutation = useMutation({
    mutationFn: (apply: boolean) => adminService.checkAndRecompactMints(apply),
    onSuccess: (data, apply) => {
      setResult(data);
      if (data.cards_with_issues > 0 && !apply) {
        setExpanded(true);
      }
      if (apply) {
        setExpanded(false);
        void queryClient.invalidateQueries({ queryKey: ["catalog"] });
        void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
        void queryClient.invalidateQueries({ queryKey: ["card-owners"] });
        pushToast(
          language === "de"
            ? `${data.cards_fixed} Karten neu nummeriert & Mints synchronisiert.`
            : `Recompacted ${data.cards_fixed} cards & synced mint numbers.`,
          "success",
        );
      }
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : "Mint check failed", "error");
    },
  });

  const hasIssues = Boolean(result && !result.applied && result.cards_with_issues > 0);

  return (
    <div
      className={`rounded-2xl border p-4 text-xs ${
        hasIssues
          ? "border-amber-500/45 bg-amber-950/25"
          : result
            ? "border-emerald-500/35 bg-emerald-950/15"
            : "border-white/[0.08] bg-surface-900"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {hasIssues ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          ) : result ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <Hash className="h-4 w-4 shrink-0 text-slate-400" />
          )}
          <span className="font-bold text-white">
            {!result
              ? language === "de"
                ? "Mint-Nummern Integrität (Auto-Nachrücken bei Fusion / Zerlegen)"
                : "Mint Number Integrity (Auto-recompacts on Fusion / Dismantle)"
              : hasIssues
                ? language === "de"
                  ? `${result.cards_with_issues} Karten mit Mint-Lücken (${result.copies_needing_shift} Kopien betroffen)`
                  : `${result.cards_with_issues} cards have mint gaps (${result.copies_needing_shift} copies need shift)`
                : language === "de"
                  ? `Alle Mint-Nummern sind synchron (${result.total_cards_checked} Karten geprüft)`
                  : `All mint numbers are in sync (${result.total_cards_checked} cards checked)`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkMutation.isPending}
            onClick={() => checkMutation.mutate(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkMutation.isPending && !checkMutation.variables ? "animate-spin" : ""}`} />
            {language === "de" ? "Alle Mints prüfen" : "Check All Mints"}
          </button>

          {hasIssues && (
            <>
              <button
                type="button"
                disabled={checkMutation.isPending}
                onClick={() => checkMutation.mutate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black text-surface-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {language === "de" ? "Alle Mints neu sortieren" : "Resync & Fix All"}
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-surface-950 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {expanded
                  ? language === "de"
                    ? "Ausblenden"
                    : "Hide"
                  : language === "de"
                    ? "Details"
                    : "Details"}
              </button>
            </>
          )}
        </div>
      </div>

      {hasIssues && expanded && result && result.sample_issues.length > 0 && (
        <div className="mt-3 max-h-60 overflow-y-auto rounded-xl border border-white/10 bg-surface-950/80">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">{language === "de" ? "Karte" : "Card"}</th>
                <th className="px-3 py-2">Counter → Copies</th>
                <th className="px-3 py-2">{language === "de" ? "Verschiebungen" : "Shifts"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {result.sample_issues.map((issue) => (
                <tr key={issue.card_id} className="text-slate-200">
                  <td className="px-3 py-1.5 font-mono text-amber-300">#{issue.card_rank}</td>
                  <td className="px-3 py-1.5 font-semibold">{issue.card_name}</td>
                  <td className="px-3 py-1.5 font-mono">
                    {issue.current_counter} → {issue.actual_copies}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-amber-300">{issue.copies_to_shift}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
