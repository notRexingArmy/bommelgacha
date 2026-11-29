import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, Infinity as InfinityIcon, Megaphone, Power } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CHANGELOG_ENTRIES } from "@/config/changelog";
import { adminService } from "@/services/adminService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

export function DebugSection({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const setDebugExitModalOpen = useUiStore((s) => s.setDebugExitModalOpen);

  const isActive = Boolean(profile.debug_mode_active);
  const unlimitedPacks = Boolean(profile.debug_unlimited_packs);
  const [announceVersion, setAnnounceVersion] = useState(CHANGELOG_ENTRIES[0]?.version ?? "");

  const announceUpdateMutation = useMutation({
    mutationFn: (version: string) => adminService.announceAppUpdate(version),
    onSuccess: (count, version) => {
      pushToast(
        language === "de"
          ? `Update v${version} an ${count} Spieler gesendet!`
          : `Broadcasted update v${version} to ${count} players!`,
        "success",
      );
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const debugStartedQuery = useQuery({
    queryKey: ["admin-debug-started", profile.id, isActive],
    queryFn: () => adminService.getDebugStartedAt(profile.id),
    enabled: isActive,
  });

  const enterOrUpdateMutation = useMutation({
    mutationFn: (nextUnlimited: boolean) => adminService.enterDebugMode(nextUnlimited),
    onSuccess: (_data, nextUnlimited) => {
      pushToast(
        !isActive
          ? t("admin.debugEnteredToast")
          : nextUnlimited
            ? t("admin.debugUnlimitedEnabledToast")
            : t("admin.debugUnlimitedDisabledToast"),
        "info",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-debug-started", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const startedLabel = debugStartedQuery.data
    ? new Date(debugStartedQuery.data).toLocaleString(language === "de" ? "de-DE" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  return (
    <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/15 text-fuchsia-300">
            <Bug className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">{t("admin.debugTitle")}</h2>
            <p className="text-slate-400">{t("admin.debugSubtitle")}</p>
          </div>
        </div>

        {isActive ? (
          <button
            type="button"
            onClick={() => setDebugExitModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-500 px-4 py-2 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-fuchsia-400"
          >
            <Power className="h-3.5 w-3.5" />
            {t("admin.debugExitBtn")}
          </button>
        ) : (
          <button
            type="button"
            disabled={enterOrUpdateMutation.isPending}
            onClick={() => enterOrUpdateMutation.mutate(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-surface-950 shadow-lg hover:bg-amber-400 disabled:opacity-50"
          >
            <Power className="h-3.5 w-3.5" />
            {t("admin.debugEnterBtn")}
          </button>
        )}
      </div>

      {isActive && startedLabel && (
        <div className="rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-4 py-3 text-fuchsia-200">
          <p className="font-bold">{t("admin.debugActiveNotice", { time: startedLabel })}</p>
          <p className="mt-0.5 text-[11px] text-fuchsia-200/80">{t("admin.debugSnapshotHint")}</p>
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <InfinityIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold text-white">{t("admin.debugUnlimitedPacksTitle")}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{t("admin.debugUnlimitedPacksDesc")}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={enterOrUpdateMutation.isPending}
            onClick={() => enterOrUpdateMutation.mutate(!unlimitedPacks)}
            className={`rounded-xl border px-4 py-2 font-extrabold transition disabled:opacity-50 ${
              isActive && unlimitedPacks
                ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
            }`}
          >
            {isActive && unlimitedPacks ? t("admin.debugEnabled") : t("admin.debugDisabled")}
          </button>
        </div>
      </div>
      <div className="rounded-xl border border-amber-500/25 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold text-white">
                {language === "de" ? "App-Update sofort an Spieler melden" : "Broadcast App Update to Players"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Löst bei allen Online-Spielern sofort einen Update-Check + Banner aus und sendet eine Benachrichtigung."
                  : "Immediately triggers an update check + banner for all online players and sends a notification."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              value={announceVersion}
              onChange={(e) => setAnnounceVersion(e.target.value)}
              placeholder="1.1.3"
              className="w-24 rounded-lg border border-white/15 bg-surface-900 px-2.5 py-2 font-mono text-xs text-white"
            />
            <button
              type="button"
              disabled={announceUpdateMutation.isPending || !announceVersion.trim()}
              onClick={() => announceUpdateMutation.mutate(announceVersion.trim())}
              className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
            >
              {announceUpdateMutation.isPending
                ? language === "de"
                  ? "Sende..."
                  : "Sending..."
                : language === "de"
                  ? "Spieler benachrichtigen"
                  : "Notify Players"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
