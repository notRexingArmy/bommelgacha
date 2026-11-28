import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Plus, Trash2 } from "lucide-react";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import { formatGermanCet, parseGermanCetToIso } from "./cetDateUtils";

export function RedeemCodesCard() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const codes = useQuery({ queryKey: ["admin-redeem-codes"], queryFn: () => adminService.listRedeemCodes() });

  const [newCode, setNewCode] = useState("");
  const [rewardCoins, setRewardCoins] = useState(100);
  const [rewardPacks, setRewardPacks] = useState(1);
  const [maxUses, setMaxUses] = useState("50");
  const [expireDate, setExpireDate] = useState("");
  const [expireTime, setExpireTime] = useState("23:59");

  const createCode = useMutation({
    mutationFn: async () => {
      const expiresAt = parseGermanCetToIso(expireDate, expireTime);
      await adminService.upsertRedeemCode({
        code: newCode,
        reward_coins: rewardCoins,
        reward_packs: rewardPacks,
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        expires_at: expiresAt,
        is_active: true,
      });
    },
    onSuccess: () => {
      pushToast(`Created code ${newCode.trim().toUpperCase()}`, "success");
      setNewCode("");
      setExpireDate("");
      void queryClient.invalidateQueries({ queryKey: ["admin-redeem-codes"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save code", "error"),
  });

  const deleteCode = useMutation({
    mutationFn: (vars: { id: string; code: string }) =>
      adminService.deleteRedeemCode(vars.id).then(() => vars.code),
    onSuccess: (code) => {
      pushToast(`Deleted code ${code}`, "info");
      void queryClient.invalidateQueries({ queryKey: ["admin-redeem-codes"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to delete code", "error"),
  });

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <h3 className="text-sm font-extrabold text-white">Redeem Codes</h3>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Code Name</span>
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="BOMMEL2026"
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono uppercase text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Reward Coins</span>
          <input
            type="number"
            min={0}
            value={rewardCoins}
            onChange={(e) => setRewardCoins(Number(e.target.value))}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Reward Packs</span>
          <input
            type="number"
            min={0}
            value={rewardPacks}
            onChange={(e) => setRewardPacks(Number(e.target.value))}
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Max Uses (blank = ∞)</span>
          <input
            type="number"
            min={1}
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            placeholder="Unlimited"
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Expires Date (DD/MM/YYYY)</span>
          <input
            value={expireDate}
            onChange={(e) => setExpireDate(e.target.value)}
            placeholder="31/12/2026"
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Time (HH:mm CET)</span>
          <input
            value={expireTime}
            onChange={(e) => setExpireTime(e.target.value)}
            placeholder="23:59"
            className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-white"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!newCode.trim() || createCode.isPending}
        onClick={() => createCode.mutate()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
      >
        <Plus className="h-3.5 w-3.5" /> Add Redeem Code
      </button>

      <div className="space-y-2 pt-1">
        {(codes.data ?? []).map((c) => {
          const isExpired = Boolean(c.expires_at && new Date(c.expires_at).getTime() <= Date.now());
          return (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-surface-950/70 px-3.5 py-2.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{c.code}</span>
                  {isExpired && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                      EXPIRED
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  +{c.reward_coins} coins · +{c.reward_packs} packs · uses {c.current_uses}/{c.max_uses ?? "∞"}
                  {c.expires_at && (
                    <span className="ml-2 inline-flex items-center gap-1 text-amber-300">
                      <Clock className="h-3 w-3" /> until {formatGermanCet(c.expires_at)} CET
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => deleteCode.mutate({ id: c.id, code: c.code })}
                className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-1.5 text-rose-300 hover:bg-rose-900/45"
                title="Delete code"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}