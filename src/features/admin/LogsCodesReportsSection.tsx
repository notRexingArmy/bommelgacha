import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import type { BugReportRecord } from "@/types/domain";
import { BugReportDetailModal, type EnrichedBugReport } from "./BugReportDetailModal";
import { formatGermanCet } from "./cetDateUtils";
import { RedeemCodesCard } from "./RedeemCodesCard";

export function LogsCodesReportsSection() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const auditLogs = useQuery({ queryKey: ["admin-audit-logs"], queryFn: () => adminService.listAuditLogs() });
  const packHistory = useQuery({ queryKey: ["admin-pack-history"], queryFn: () => adminService.listPackHistory() });
  const bugs = useQuery({ queryKey: ["admin-bug-reports"], queryFn: () => adminService.listAllBugReports() });
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => adminService.listAllUsers() });

  const [packPlayerFilter, setPackPlayerFilter] = useState("ALL");
  const [activeBug, setActiveBug] = useState<EnrichedBugReport | null>(null);

  const triageBug = useMutation({
    mutationFn: (vars: { id: string; status: BugReportRecord["status"]; note: string | null }) =>
      adminService.updateBugReport(vars.id, vars.status, vars.note),
    onSuccess: () => {
      setActiveBug(null);
      pushToast("Bug report updated", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-bug-reports"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
  });

  const userNameMap = useMemo(
    () => new Map((users.data ?? []).map((u) => [u.id, u.username])),
    [users.data],
  );

  const enrichedBugs = useMemo<EnrichedBugReport[]>(() => {
    const asc = [...(bugs.data ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const perUserCount = new Map<string, number>();
    const list: EnrichedBugReport[] = asc.map((report, idx) => {
      const nextUserNum = (perUserCount.get(report.user_id) ?? 0) + 1;
      perUserCount.set(report.user_id, nextUserNum);
      return {
        report,
        reporterName: userNameMap.get(report.user_id) ?? "Player",
        globalNumber: idx + 1,
        userNumber: nextUserNum,
      };
    });
    return list.reverse();
  }, [bugs.data, userNameMap]);

  const packPlayers = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of packHistory.data ?? []) {
      map.set(p.user_id, p.username);
    }
    return Array.from(map.entries());
  }, [packHistory.data]);

  const filteredPackHistory = useMemo(() => {
    const list = packHistory.data ?? [];
    if (packPlayerFilter === "ALL") return list;
    return list.filter((p) => p.user_id === packPlayerFilter);
  }, [packHistory.data, packPlayerFilter]);

  return (
    <div className="grid grid-cols-1 gap-5 text-xs lg:grid-cols-2">
      <RedeemCodesCard />

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h3 className="text-sm font-extrabold text-white">Bug Report Triage ({enrichedBugs.length})</h3>
        {enrichedBugs.length === 0 ? (
          <p className="text-slate-500">No bug reports submitted.</p>
        ) : (
          <div className="bommel-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
            {enrichedBugs.map((item) => (
              <button
                key={item.report.id}
                type="button"
                onClick={() => setActiveBug(item)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3.5 py-2.5 text-left transition hover:border-amber-400/40 hover:bg-surface-800/70"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">
                    <span className="mr-1.5 font-mono text-amber-300">#{item.globalNumber}</span>
                    {item.report.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {item.reporterName} (#{item.userNumber}) · {formatGermanCet(item.report.created_at)} CET
                  </p>
                </div>
                <span className="shrink-0 rounded border border-white/10 bg-surface-900 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-200">
                  {item.report.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white">Pack Opening History (Anti-Bot Log)</h3>
          <select
            value={packPlayerFilter}
            onChange={(e) => setPackPlayerFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="ALL">ALL Players</option>
            {packPlayers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="bommel-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {filteredPackHistory.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-surface-950/70 px-3 py-2">
              <span className="font-semibold text-white">
                {p.username} · {p.pack_count} pack(s) ({p.pulled_count} cards)
              </span>
              <span className="font-mono text-[11px] text-slate-500">{formatGermanCet(p.created_at)} CET</span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h3 className="text-sm font-extrabold text-white">Admin Audit & Rollback Logs</h3>
        <div className="bommel-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {(auditLogs.data ?? []).map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-950/70 px-3 py-2">
              <div className="truncate">
                <span className="font-mono font-bold text-amber-300">{log.action}</span>
                <span className="ml-2 text-slate-400">{log.target_type}</span>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                {formatGermanCet(log.created_at)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {activeBug && (
        <BugReportDetailModal
          item={activeBug}
          isSaving={triageBug.isPending}
          onSave={(status, note) => triageBug.mutate({ id: activeBug.report.id, status, note })}
          onClose={() => setActiveBug(null)}
        />
      )}
    </div>
  );
}