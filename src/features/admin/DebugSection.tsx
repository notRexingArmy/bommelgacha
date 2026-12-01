import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Bug,
  EyeOff,
  Infinity as InfinityIcon,
  Layers,
  Megaphone,
  Power,
  Sparkles,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { CHANGELOG_ENTRIES } from "@/config/changelog";
import { adminService } from "@/services/adminService";
import { usePackSessionStore } from "@/stores/packSessionStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, ProfileRecord, PulledCardResult } from "@/types/domain";

export function DebugSection({
  profile,
  catalog,
}: {
  profile: ProfileRecord;
  catalog: CatalogSnapshot;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const setDebugExitModalOpen = useUiStore((s) => s.setDebugExitModalOpen);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const debugSimulateUndiscoveredSecret = useUiStore((s) => s.debugSimulateUndiscoveredSecret);
  const setDebugSimulateUndiscoveredSecret = useUiStore((s) => s.setDebugSimulateUndiscoveredSecret);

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

  const buildLocalSecretPackPulls = (packCount: number): PulledCardResult[] => {
    const activeCards = catalog.cards.filter((c) => !c.is_hidden);
    const secretRarity =
      catalog.rarities.find((r) => r.is_secret) ?? catalog.rarities[0];
    const commonRarity =
      catalog.rarities.find((r) => r.slug === "common") ??
      catalog.rarities.find((r) => !r.is_secret) ??
      catalog.rarities[catalog.rarities.length - 1];
    const rareRarity =
      catalog.rarities.find((r) => !r.is_secret && r.sort_order <= 3) ??
      commonRarity;
    const normalFinish =
      catalog.finishes.find((f) => f.tier_order === 0) ?? catalog.finishes[0];
    const holoFinish =
      catalog.finishes.find((f) => f.tier_order >= 1) ?? normalFinish;

    const secretCard =
      activeCards.find((c) => c.rarity_id === secretRarity?.id) ??
      activeCards[0];
    const fallbackPool = activeCards.filter((c) => c.id !== secretCard?.id);
    const now = new Date().toISOString();

    const result: PulledCardResult[] = [];
    const totalCards = packCount * 3;
    for (let i = 0; i < totalCards; i++) {
      if (i === 0 && secretCard && secretRarity && normalFinish) {
        result.push({
          user_card_id: `preview-secret-${Date.now()}-${i}`,
          card_id: secretCard.id,
          rarity_id: secretRarity.id,
          finish_id: normalFinish.id,
          mint_number: 1,
          rank_when_obtained: secretCard.rank,
          obtained_at: now,
          is_first_discovery: true,
        });
      } else {
        const card = fallbackPool[i % Math.max(1, fallbackPool.length)] ?? secretCard;
        const useRare = packCount > 1 && i === 1 && rareRarity;
        const rarity = useRare ? rareRarity : commonRarity;
        const finish = useRare && holoFinish ? holoFinish : normalFinish;
        if (!card || !rarity || !finish) continue;
        result.push({
          user_card_id: `preview-card-${Date.now()}-${i}`,
          card_id: card.id,
          rarity_id: rarity.id,
          finish_id: finish.id,
          mint_number: 7 + i,
          rank_when_obtained: card.rank,
          obtained_at: now,
        });
      }
    }
    return result;
  };

  const handleSimulateSecretPack = (mode: "single" | "all", count: number) => {
    const pulls = buildLocalSecretPackPulls(count);
    if (pulls.length === 0) {
      pushToast("No active cards available in catalog to preview.", "error");
      return;
    }
    const secretPull = pulls[0];
    usePackSessionStore.getState().startSession(
      mode,
      count,
      pulls,
      secretPull ? [secretPull.card_id] : [],
      secretPull ? [`${secretPull.card_id}:${secretPull.finish_id}`] : [],
      null,
    );
  };

  const handlePreviewRarePullNotification = () => {
    const activeCards = catalog.cards.filter((c) => !c.is_hidden);
    const secretRarity = catalog.rarities.find((r) => r.is_secret);
    const sample =
      activeCards.find((c) => c.rarity_id === secretRarity?.id) ?? activeCards[0];
    const label = sample ? `#${sample.rank} ${sample.name}` : "Secret Card";
    pushToast(
      language === "de"
        ? `✨ [Lokal-Vorschau] ERSTENTDECKUNG! ${profile.username} hat ${label} gezogen!`
        : `✨ [Local Preview] FIRST DISCOVERY! ${profile.username} pulled ${label}!`,
      "success",
    );
  };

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
          <p className="mt-0.5 text-[11px] text-fuchsia-200/80">
            {t("admin.debugSnapshotHint")}{" "}
            {language === "de"
              ? "Zusätzlich sind globale Erstentdeckungen, Rare-Pull-Feed & Discord-Webhooks im Debug-Modus komplett stummgeschaltet (keine Spoiler)."
              : "Global first discoveries, rare-pull feed entries, and Discord webhooks are also suppressed while Debug Mode is active (zero spoilers)."}
          </p>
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

      <div className="space-y-3 rounded-xl border border-purple-500/30 bg-surface-950 p-4">
        <div className="flex items-start gap-2.5">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-purple-300" />
          <div>
            <p className="font-bold text-white">
              {language === "de"
                ? "Lokale Feature-Testbank (Spoiler-frei · keine DB-Schreibvorgänge)"
                : "Local Feature Test Bench (Zero Spoilers · Zero DB Writes)"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {language === "de"
                ? "Teste Secret-Fake-Out-Animationen, Rare-Pull-Meldungen und die „???“-Index-Vorschau komplett lokal, ohne andere Spieler zu spoilern."
                : "Test Secret Fake-Out pack animations, rare pull alerts, and the Pre-Discovery '???' Index teaser purely locally without spoiling anyone."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSimulateSecretPack("single", 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/45 bg-purple-500/15 px-3.5 py-2 font-bold text-purple-100 hover:bg-purple-500/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {language === "de" ? "Secret-Pull simulieren (1 Pack)" : "Simulate Secret Pull (1 Pack)"}
          </button>
          <button
            type="button"
            onClick={() => handleSimulateSecretPack("all", 5)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/45 bg-purple-500/15 px-3.5 py-2 font-bold text-purple-100 hover:bg-purple-500/25"
          >
            <Layers className="h-3.5 w-3.5" />
            {language === "de" ? "Secret-Pull simulieren (5 Packs)" : "Simulate Secret Pull (5 Packs)"}
          </button>
          <button
            type="button"
            onClick={handlePreviewRarePullNotification}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Bell className="h-3.5 w-3.5" />
            {language === "de" ? "Lokale Rare-Pull-Meldung testen" : "Preview Rare Pull Notification"}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-900/75 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-purple-300" />
            <div>
              <p className="font-bold text-slate-100">
                {language === "de"
                  ? "Unentdeckte „???“-Index-Vorschau simulieren"
                  : "Simulate Undiscovered '???' Index Teaser"}
              </p>
              <p className="text-[11px] text-slate-400">
                {language === "de"
                  ? "Versteckt Secret-Karten im Index und zeigt den pulsierenden „???“-Slot am Ende der Filterleiste."
                  : "Hides Secret cards in Index and displays the pulsing '???' lock slot at the end of the filter bar."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDebugSimulateUndiscoveredSecret(!debugSimulateUndiscoveredSecret)}
              className={`rounded-lg border px-3 py-1.5 font-extrabold transition ${
                debugSimulateUndiscoveredSecret
                  ? "border-purple-400/60 bg-purple-500/20 text-purple-200"
                  : "border-white/15 bg-surface-800 text-slate-300 hover:bg-surface-700"
              }`}
            >
              {debugSimulateUndiscoveredSecret ? t("admin.debugEnabled") : t("admin.debugDisabled")}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("index")}
              className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 font-bold text-slate-200 hover:bg-surface-700"
            >
              {language === "de" ? "Index öffnen" : "Open Index"}
            </button>
          </div>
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
