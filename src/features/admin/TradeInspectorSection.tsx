import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronRight, Eye, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import type { CatalogSnapshot, TradeDetail, TradeRevertResult } from "@/types/domain";
import { formatGermanCet } from "./cetDateUtils";
import { TradeInspectModal } from "./TradeInspectModal";

export function TradeInspectorSection({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const tradesQuery = useQuery({
    queryKey: ["admin-global-trades"],
    queryFn: () => adminService.listGlobalTrades(),
  });

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [inspectTrade, setInspectTrade] = useState<TradeDetail | null>(null);
  const [revertTargetId, setRevertTargetId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pendingWarning, setPendingWarning] = useState<TradeRevertResult | null>(null);

  const revertMutation = useMutation({
    mutationFn: (vars: { tradeId: string; reason: string; forcePartial: boolean }) =>
      adminService.revertTrade(vars.tradeId, vars.reason, vars.forcePartial),
    onSuccess: (res) => {
      if (res.requires_confirmation) {
        setPendingWarning(res);
        return;
      }
      setPendingWarning(null);
      setRevertTargetId(null);
      setReason("");
      pushToast(`Trade reverted (${res.cards_returned ?? 0} cards returned)`, "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-global-trades"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["my-trades"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Revert failed", "error"),
  });

  const cardMap = new Map(catalog.cards.map((c) => [c.id, c]));
  const finishMap = new Map(catalog.finishes.map((f) => [f.id, f]));

  return (
    <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-white">{t("admin.tabTrades")}</h2>
        <span className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-400">
          latest 25
        </span>
      </div>

      {(tradesQuery.data ?? []).map((tr) => {
        const expanded = expandedId === tr.id;
        return (
          <div key={tr.id} className="rounded-xl border border-white/[0.07] bg-surface-950/70">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? null : tr.id)}
                className="flex flex-1 items-center gap-2.5 text-left"
              >
                {expanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                <span className="rounded border border-white/10 bg-surface-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-200">
                  {tr.status}
                </span>
                <span className="font-bold text-white">{tr.sender_username}</span>
                <span className="text-slate-500">↔</span>
                <span className="font-bold text-white">{tr.receiver_username}</span>
                <span className="font-mono text-slate-400">
                  ({tr.sender_total_value} vs {tr.receiver_total_value} pts)
                </span>
              </button>

              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-slate-500">{formatGermanCet(tr.updated_at)}</span>
                <button
                  type="button"
                  onClick={() => setInspectTrade(tr)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Eye className="h-3.5 w-3.5" /> Inspect Further
                </button>
              </div>
            </div>

            {expanded && (
              <div className="space-y-3 border-t border-white/[0.06] px-4 py-3">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(["sender", "receiver"] as const).map((side) => (
                    <div key={side} className="rounded-lg bg-surface-900 p-3">
                      <p className="mb-1.5 font-bold text-slate-300">
                        {side === "sender" ? tr.sender_username : tr.receiver_username}
                      </p>
                      <ul className="space-y-1 text-slate-400">
                        {tr.items
                          .filter((i) => i.owner_side === side)
                          .map((item) => {
                            const c = cardMap.get(item.card_id);
                            const f = finishMap.get(item.finish_id);
                            return (
                              <li key={item.id}>
                                #{c?.rank ?? "?"} {c?.name ?? item.card_id} ({f?.name_en ?? "Normal"}) · {item.snapshot_point_value} pts
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  ))}
                </div>

                {tr.status === "accepted" && (
                  <div className="space-y-2 pt-1">
                    {revertTargetId !== tr.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRevertTargetId(tr.id);
                          setPendingWarning(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-900/45"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> {t("admin.revertTrade")}
                      </button>
                    ) : (
                      <div className="space-y-2 rounded-lg border border-rose-500/35 bg-rose-950/20 p-3">
                        <div className="flex items-center gap-2">
                          <input
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Reason for trade reversion..."
                            className="flex-1 rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-white"
                          />
                          <button
                            type="button"
                            disabled={revertMutation.isPending}
                            onClick={() =>
                              revertMutation.mutate({
                                tradeId: tr.id,
                                reason: reason || "Admin trade reversion",
                                forcePartial: Boolean(pendingWarning),
                              })
                            }
                            className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-bold text-white hover:bg-rose-500"
                          >
                            {t("admin.revertConfirm")}
                          </button>
                        </div>

                        {pendingWarning && (
                          <div className="flex items-start gap-2 rounded bg-amber-500/15 p-2 text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <div>
                              <p className="font-bold">{t("admin.revertWarning")}</p>
                              <p className="font-mono text-[11px]">
                                {pendingWarning.warnings.map((w) => `${w.card_id}: ${w.issue}`).join(", ")}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {inspectTrade && (
        <TradeInspectModal trade={inspectTrade} catalog={catalog} onClose={() => setInspectTrade(null)} />
      )}
    </section>
  );
}