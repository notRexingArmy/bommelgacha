import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminService } from "@/services/adminService";

export function ApprovalsSection() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const pending = useQuery({
    queryKey: ["admin-pending-approvals"],
    queryFn: () => adminService.listPendingApprovals(),
  });

  const decide = useMutation({
    mutationFn: (vars: { userId: string; status: "approved" | "rejected" }) =>
      adminService.setUserApproval(vars.userId, vars.status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-pending-approvals"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
  });

  const list = pending.data ?? [];

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
      <h2 className="mb-4 text-base font-extrabold text-white">{t("admin.tabApprovals")}</h2>
      {list.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">{t("admin.noPending")}</p>
      ) : (
        <div className="space-y-2.5">
          {list.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/70 px-4 py-3 text-xs"
            >
              <div>
                <p className="font-bold text-white">{u.username}</p>
                <p className="font-mono text-[11px] text-slate-400">
                  Discord ID: {u.discord_id ?? "—"} · {new Date(u.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ userId: u.id, status: "approved" })}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                >
                  <Check className="h-3.5 w-3.5" /> {t("admin.approve")}
                </button>
                <button
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ userId: u.id, status: "rejected" })}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-900/45"
                >
                  <X className="h-3.5 w-3.5" /> {t("admin.reject")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}