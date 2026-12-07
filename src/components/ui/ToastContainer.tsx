import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useToastStore } from "@/stores/toastStore";

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div className="mobile-toast-container pointer-events-none fixed bottom-5 right-5 z-[120] flex w-auto max-w-sm flex-col gap-2 md:w-full">
      {toasts.map((toast) => {
        const toneStyle =
          toast.tone === "error"
            ? "border-rose-500/50 bg-[#231217]/95 text-rose-100"
            : toast.tone === "info"
              ? "border-sky-500/50 bg-[#111c26]/95 text-sky-100"
              : "border-emerald-500/50 bg-[#10221a]/95 text-emerald-100";

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs shadow-2xl backdrop-blur-md ${toneStyle}`}
          >
            {toast.tone === "error" ? (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : toast.tone === "info" ? (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="block leading-snug font-medium">{toast.message}</span>
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismiss(toast.id);
                  }}
                  className="inline-flex items-center rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/20"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
