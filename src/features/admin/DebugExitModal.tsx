import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bug, Check, RotateCcw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return "Failed to exit debug mode";
}

export function DebugExitModal({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const open = useUiStore((s) => s.debugExitModalOpen);
  const setOpen = useUiStore((s) => s.setDebugExitModalOpen);

  const exitMutation = useMutation({
    mutationFn: (keepChanges: boolean) => adminService.exitDebugMode(keepChanges),
    onSuccess: (_data, keepChanges) => {
      setOpen(false);
      queryClient.setQueryData<ProfileRecord | null>(["auth-profile"], (prev) =>
        prev
          ? {
              ...prev,
              debug_mode_active: false,
              debug_unlimited_packs: false,
              debug_unlimited_coins: false,
              debug_unlock_all_shop: false,
              debug_local_event: null,
            }
          : prev,
      );
      pushToast(
        keepChanges ? t("admin.debugExitedKeptToast") : t("admin.debugExitedRevertedToast"),
        keepChanges ? "success" : "info",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-badges", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-badge-progress", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-cosmetics", userId] });
      void queryClient.invalidateQueries({ queryKey: ["daily-pack-shop-status", userId] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(extractErrorMessage(err), "error"),
  });

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => !exitMutation.isPending && setOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-fuchsia-500/40 bg-surface-900 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-300">
              <Bug className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">{t("admin.debugExitTitle")}</h2>
              <p className="mt-0.5 text-xs text-slate-400">{t("admin.debugExitDesc")}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={exitMutation.isPending}
            onClick={() => setOpen(false)}
            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={exitMutation.isPending}
            onClick={() => exitMutation.mutate(false)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-600/20 px-4 py-2.5 text-xs font-extrabold text-rose-200 transition hover:bg-rose-600/35 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            {t("admin.debugDiscardBtn")}
          </button>

          <button
            type="button"
            disabled={exitMutation.isPending}
            onClick={() => exitMutation.mutate(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-surface-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {t("admin.debugKeepBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
