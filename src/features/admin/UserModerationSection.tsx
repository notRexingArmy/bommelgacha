import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Coins, Gift, RotateCcw, Trophy } from "lucide-react";
import { getActiveProfileBans } from "@/features/profile/banUtils";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import type { CatalogSnapshot } from "@/types/domain";

export function UserModerationSection({ catalog }: { catalog: CatalogSnapshot }) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminService.listAllUsers(),
  });

  const [selectedUserId, setSelectedUserId] = useState("");
  const [coinsDelta, setCoinsDelta] = useState(0);
  const [packsDelta, setPacksDelta] = useState(0);
  const [grantCardId, setGrantCardId] = useState(catalog.cards[0]?.id ?? "");
  const [grantFinishId, setGrantFinishId] = useState(catalog.finishes[0]?.id ?? "");
  const [banHours, setBanHours] = useState(24);
  const [permBan, setPermBan] = useState(false);

  const users = usersQuery.data ?? [];
  const selected = users.find((u) => u.id === selectedUserId) ?? null;
  const activeBans = selected ? getActiveProfileBans(selected) : [];

  const moderate = useMutation({
    mutationFn: (vars: { action: string; payload: Record<string, unknown>; successMessage: string }) =>
      adminService.moderateUser(selectedUserId, vars.action, vars.payload).then(() => vars.successMessage),
    onSuccess: (msg) => {
      pushToast(msg, "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    },
  });

  const untilIso = () => new Date(Date.now() + banHours * 3600_000).toISOString();

  const handleGrantCard = () => {
    if (!selected) return;
    const card = catalog.cards.find((c) => c.id === grantCardId);
    const finish = catalog.finishes.find((f) => f.id === grantFinishId);
    moderate.mutate({
      action: "grant_card",
      payload: { card_id: grantCardId, finish_id: grantFinishId },
      successMessage: `Granted #${card?.rank ?? "?"} ${card?.name ?? ""} (${finish?.name_en ?? "Normal"}) to ${selected.username}`,
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          className="min-w-[260px] rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
        >
          <option value="">Select user...</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.username} ({u.role}) · {u.bommel_coins} coins
            </option>
          ))}
        </select>

        {selected && activeBans.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeBans.map((b) => (
              <span
                key={b.key}
                className="rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-200"
              >
                {b.label} · {b.durationLabel}
              </span>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Economy &amp; Packs</p>
            <label className="block space-y-1">
              <span className="text-slate-400">BommelCoin Delta (+/-)</span>
              <input
                type="number"
                value={coinsDelta}
                onChange={(e) => setCoinsDelta(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Packs Delta (+/-)</span>
              <input
                type="number"
                value={packsDelta}
                onChange={(e) => setPacksDelta(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  moderate.mutate({
                    action: "adjust_economy",
                    payload: { coins_delta: coinsDelta, packs_delta: packsDelta },
                    successMessage: `Adjusted ${selected.username}: ${coinsDelta >= 0 ? "+" : ""}${coinsDelta} coins, ${packsDelta >= 0 ? "+" : ""}${packsDelta} packs`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-surface-950 hover:bg-amber-400"
              >
                <Coins className="h-3.5 w-3.5" /> Apply
              </button>
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  moderate.mutate({
                    action: "adjust_economy",
                    payload: { reset_timer: true },
                    successMessage: `Reset pack regen timer for ${selected.username}`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-slate-200 hover:bg-surface-700"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Timer
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Grant Card</p>
            <select
              value={grantCardId}
              onChange={(e) => setGrantCardId(e.target.value)}
              className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
            >
              {catalog.cards.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.rank} {c.name}
                </option>
              ))}
            </select>
            <select
              value={grantFinishId}
              onChange={(e) => setGrantFinishId(e.target.value)}
              className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
            >
              {catalog.finishes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name_de} / {f.name_en}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={moderate.isPending}
              onClick={handleGrantCard}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
            >
              <Gift className="h-3.5 w-3.5" /> Grant Copy
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <p className="font-bold text-white">Timed &amp; Permanent Bans</p>
            <label className="block space-y-1">
              <span className="text-slate-400">Duration (hours)</span>
              <input
                type="number"
                min={1}
                disabled={permBan}
                value={banHours}
                onChange={(e) => setBanHours(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white disabled:opacity-45"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-rose-300">
              <input type="checkbox" checked={permBan} onChange={() => setPermBan((v) => !v)} className="accent-rose-500" />
              <span>Permanent (applies to Leaderboard &amp; Game Ban)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: { trade_banned_until: untilIso() },
                    successMessage: `Trade-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Trade Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: { profile_edit_banned_until: untilIso() },
                    successMessage: `Profile-edit banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Profile Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      leaderboard_banned_until: permBan ? null : untilIso(),
                      is_leaderboard_permanently_banned: permBan,
                    },
                    successMessage: permBan
                      ? `Permanently leaderboard-banned ${selected.username}`
                      : `Leaderboard-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-purple-500/45 bg-purple-500/15 px-2.5 py-1 font-semibold text-purple-200 hover:bg-purple-500/25"
              >
                <Trophy className="h-3 w-3" /> Leaderboard Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      game_banned_until: permBan ? null : untilIso(),
                      is_permanently_banned: permBan,
                    },
                    successMessage: permBan
                      ? `Permanently game-banned ${selected.username}`
                      : `Game-banned ${selected.username} for ${banHours}h`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-500"
              >
                <Ban className="h-3 w-3" /> Game Ban
              </button>
              <button
                type="button"
                onClick={() =>
                  moderate.mutate({
                    action: "set_bans",
                    payload: {
                      trade_banned_until: null,
                      profile_edit_banned_until: null,
                      leaderboard_banned_until: null,
                      is_leaderboard_permanently_banned: false,
                      game_banned_until: null,
                      is_permanently_banned: false,
                    },
                    successMessage: `Cleared all bans for ${selected.username}`,
                  })
                }
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-slate-300 hover:bg-surface-700"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}