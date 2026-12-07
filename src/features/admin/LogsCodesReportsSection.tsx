import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, Lightbulb, XCircle } from "lucide-react";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import type { BugReportRecord, FeatureRequestRecord } from "@/types/domain";
import { BugReportDetailModal, type EnrichedBugReport } from "./BugReportDetailModal";
import { formatGermanCet } from "./cetDateUtils";
import { RedeemCodesCard } from "./RedeemCodesCard";

function bugBadgeClass(status: BugReportRecord["status"]): string {
  if (status === "in_progress") return "border-sky-400/45 bg-sky-500/15 text-sky-200";
  if (status === "resolved") return "border-emerald-400/45 bg-emerald-500/15 text-emerald-200";
  if (status === "declined") return "border-rose-400/45 bg-rose-500/15 text-rose-200";
  if (status === "closed") return "border-white/15 bg-slate-500/15 text-slate-300";
  return "border-amber-400/45 bg-amber-500/15 text-amber-200";
}

function featureBadgeClass(status: FeatureRequestRecord["status"]): string {
  if (status === "done") return "border-emerald-400/45 bg-emerald-500/15 text-emerald-200";
  if (status === "in_progress") return "border-sky-400/45 bg-sky-500/15 text-sky-200";
  if (status === "planned") return "border-violet-400/45 bg-violet-500/15 text-violet-200";
  if (status === "declined") return "border-rose-400/45 bg-rose-500/15 text-rose-200";
  return "border-amber-400/45 bg-amber-500/15 text-amber-200";
}

export function LogsCodesReportsSection() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const auditLogs = useQuery({ queryKey: ["admin-audit-logs"], queryFn: () => adminService.listAuditLogs() });
  const bugs = useQuery({ queryKey: ["admin-bug-reports"], queryFn: () => adminService.listAllBugReports() });
  const features = useQuery({ queryKey: ["admin-feature-requests"], queryFn: () => adminService.listAllFeatureRequests() });
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => adminService.listAllUsers() });

  const [bugTab, setBugTab] = useState<"active" | "history">("active");
  const [featureTab, setFeatureTab] = useState<"active" | "history">("active");
  const [featureDraftNotes, setFeatureDraftNotes] = useState<Record<string, string>>({});
  const [featureDraftStatus, setFeatureDraftStatus] = useState<Record<string, FeatureRequestRecord["status"]>>({});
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
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to update bug report", "error"),
  });

  const triageFeature = useMutation({
    mutationFn: (vars: { id: string; status: FeatureRequestRecord["status"]; note: string | null }) =>
      adminService.updateFeatureRequest(vars.id, vars.status, vars.note),
    onSuccess: () => {
      pushToast("Feature request updated", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-feature-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to update feature request", "error"),
  });

  const banReporterMutation = useMutation({
    mutationFn: (vars: { userId: string; hours: number | null; permanent: boolean }) =>
      adminService.moderateUser(vars.userId, "set_bans", {
        bug_report_banned_until:
          vars.permanent || !vars.hours ? null : new Date(Date.now() + vars.hours * 3600 * 1000).toISOString(),
        is_bug_report_permanently_banned: vars.permanent,
      }),
    onSuccess: () => {
      pushToast("Reporter bug-submission ban applied", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to ban user", "error"),
  });

  const userMap = useMemo(
    () => new Map((users.data ?? []).map((u) => [u.id, u])),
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
        reporterName: userMap.get(report.user_id)?.username ?? "Player",
        globalNumber: idx + 1,
        userNumber: nextUserNum,
      };
    });
    return list.reverse();
  }, [bugs.data, userMap]);

  const activeBugs = useMemo(
    () => enrichedBugs.filter((item) => item.report.status === "open" || item.report.status === "in_progress"),
    [enrichedBugs],
  );

  const nonActiveBugs = useMemo(
    () =>
      enrichedBugs
        .filter(
          (item) =>
            item.report.status === "resolved" ||
            item.report.status === "declined" ||
            item.report.status === "closed",
        )
        .sort((a, b) => b.report.updated_at.localeCompare(a.report.updated_at))
        .slice(0, 10),
    [enrichedBugs],
  );

  const visibleBugs = bugTab === "active" ? activeBugs : nonActiveBugs;

  const activeFeatures = useMemo(
    () =>
      (features.data ?? []).filter(
        (f) => f.status === "open" || f.status === "planned" || f.status === "in_progress",
      ),
    [features.data],
  );

  const pastFeatures = useMemo(
    () =>
      (features.data ?? [])
        .filter((f) => f.status === "done" || f.status === "declined")
        .slice(0, 25),
    [features.data],
  );

  const visibleFeatures = featureTab === "active" ? activeFeatures : pastFeatures;

  return (
    <div className="grid grid-cols-1 gap-5 text-xs lg:grid-cols-2">
      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-extrabold text-white">Bug Report Triage</h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setBugTab("active")}
              className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                bugTab === "active"
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
              }`}
            >
              Active ({activeBugs.length})
            </button>
            <button
              type="button"
              onClick={() => setBugTab("history")}
              className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                bugTab === "history"
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                  : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
              }`}
            >
              Resolved / Declined ({nonActiveBugs.length}/10)
            </button>
          </div>
        </div>

        {visibleBugs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 bg-surface-950/40 py-8 text-center text-slate-500">
            {bugTab === "active" ? "No active bug reports right now." : "No past bug reports logged."}
          </p>
        ) : (
          <div className="bommel-scroll grid max-h-96 grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
            {visibleBugs.map((item) => {
              const isActiveStatus = item.report.status === "open" || item.report.status === "in_progress";
              return (
                <div
                  key={item.report.id}
                  onClick={() => setActiveBug(item)}
                  className="flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5 transition hover:border-amber-400/45 hover:bg-surface-800/70"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-white">
                        <span className="mr-1.5 font-mono text-amber-300">#{item.globalNumber}</span>
                        {item.report.title}
                      </p>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${bugBadgeClass(item.report.status)}`}
                      >
                        {item.report.status}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                      {item.report.description}
                    </p>
                    {item.report.admin_note && (
                      <p className="line-clamp-1 rounded bg-white/[0.04] px-2 py-1 text-[11px] text-amber-200/85">
                        Note: {item.report.admin_note}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px] text-slate-400">
                    <span>
                      <strong className="text-slate-200">{item.reporterName}</strong> (#{item.userNumber}) ·{" "}
                      {formatGermanCet(item.report.created_at)} CET
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isActiveStatus && (
                        <button
                          type="button"
                          disabled={triageBug.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            triageBug.mutate({
                              id: item.report.id,
                              status: "declined",
                              note: item.report.admin_note ?? "Not a bug",
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 font-bold text-rose-200 hover:bg-rose-500/25"
                        >
                          <XCircle className="h-3 w-3" /> Decline
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveBug(item);
                        }}
                        className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-bold text-slate-200 hover:bg-surface-800"
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-extrabold text-white">Feature Suggestions</h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFeatureTab("active")}
              className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                featureTab === "active"
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
              }`}
            >
              Active ({activeFeatures.length})
            </button>
            <button
              type="button"
              onClick={() => setFeatureTab("history")}
              className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                featureTab === "history"
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                  : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
              }`}
            >
              Done / Declined ({pastFeatures.length})
            </button>
          </div>
        </div>

        {visibleFeatures.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 bg-surface-950/40 py-8 text-center text-slate-500">
            {featureTab === "active" ? "No active feature suggestions." : "No past feature suggestions."}
          </p>
        ) : (
          <div className="bommel-scroll grid max-h-96 grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
            {visibleFeatures.map((item) => {
              const statusVal = featureDraftStatus[item.id] ?? item.status;
              const noteVal = featureDraftNotes[item.id] ?? (item.admin_note ?? "");
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="inline-block rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] uppercase text-slate-300">
                          {item.category}
                        </span>
                        <p className="font-bold text-white">{item.title}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${featureBadgeClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      <strong className="text-slate-200">{userMap.get(item.user_id)?.username ?? "Player"}</strong> ·{" "}
                      {formatGermanCet(item.created_at)} CET
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2">
                    <select
                      value={statusVal}
                      onChange={(e) =>
                        setFeatureDraftStatus((prev) => ({
                          ...prev,
                          [item.id]: e.target.value as FeatureRequestRecord["status"],
                        }))
                      }
                      className="rounded-lg border border-white/10 bg-surface-900 px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="open">open</option>
                      <option value="planned">planned</option>
                      <option value="in_progress">in_progress</option>
                      <option value="done">done</option>
                      <option value="declined">declined</option>
                    </select>
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) =>
                        setFeatureDraftNotes((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="Admin note..."
                      className="min-w-[120px] flex-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] text-white"
                    />
                    <button
                      type="button"
                      disabled={triageFeature.isPending}
                      onClick={() =>
                        triageFeature.mutate({
                          id: item.id,
                          status: statusVal,
                          note: noteVal.trim() || null,
                        })
                      }
                      className="rounded-lg bg-amber-500 px-2.5 py-1 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <RedeemCodesCard />

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white">Admin Audit & Rollback Logs</h3>
          <span className="rounded-lg border border-white/10 bg-surface-950 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-400">
            Last 25
          </span>
        </div>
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
          reporterProfile={userMap.get(activeBug.report.user_id)}
          isSaving={triageBug.isPending}
          isBanning={banReporterMutation.isPending}
          onSave={(status, note) => triageBug.mutate({ id: activeBug.report.id, status, note })}
          onBanReporter={(userId, hours, permanent) =>
            banReporterMutation.mutate({ userId, hours, permanent })
          }
          onClose={() => setActiveBug(null)}
        />
      )}
    </div>
  );
}
