import { useState } from "react";
import { Gift, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEconomyData } from "@/hooks/useEconomyData";
import { useUiStore } from "@/stores/uiStore";

export function RedeemCodeModal({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { redeemModalOpen, setRedeemModalOpen } = useUiStore();
  const { redeemCode } = useEconomyData(userId);
  const [code, setCode] = useState("");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!redeemModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSuccessMsg(null);
    redeemCode.mutate(code.trim(), {
      onSuccess: (res) => {
        setCode("");
        setSuccessMsg(t("redeem.success", { coins: res.reward_coins, packs: res.reward_packs }));
      },
    });
  };

  return (
    <div
      onClick={() => setRedeemModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-surface-900 p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-fuchsia-400" />
            <h2 className="text-base font-extrabold text-white">{t("redeem.title")}</h2>
          </div>
          <button
            type="button"
            onClick={() => setRedeemModalOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-surface-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("redeem.placeholder")}
            className="w-full rounded-xl border border-slate-700 bg-surface-950 px-3 py-2.5 font-mono text-sm uppercase tracking-wider text-white focus:border-indigo-500 focus:outline-none"
          />

          {successMsg && <p className="rounded-lg bg-emerald-500/15 p-2 text-xs text-emerald-300">{successMsg}</p>}
          {redeemCode.error && (
            <p className="rounded-lg bg-rose-500/15 p-2 text-xs text-rose-300">{redeemCode.error.message}</p>
          )}

          <button
            type="submit"
            disabled={redeemCode.isPending || !code.trim()}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {t("redeem.submit")}
          </button>
        </form>
      </div>
    </div>
  );
}