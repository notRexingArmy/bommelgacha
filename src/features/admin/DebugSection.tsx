import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Bug,
  Coins,
  EyeOff,
  Flame,
  Infinity as InfinityIcon,
  Layers,
  Megaphone,
  Play,
  Power,
  ShoppingBag,
  Sparkles,
  Square,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { CHANGELOG_ENTRIES } from "@/config/changelog";
import { PackOpenerModal } from "@/features/home/PackOpenerModal";
import { adminService } from "@/services/adminService";
import { usePackSessionStore } from "@/stores/packSessionStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, DebugLocalEventConfig, ProfileRecord, PulledCardResult } from "@/types/domain";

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
  const debugDinoInvincible = useUiStore((s) => s.debugDinoInvincible);
  const setDebugDinoInvincible = useUiStore((s) => s.setDebugDinoInvincible);

  const isActive = Boolean(profile.debug_mode_active);
  const unlimitedPacks = Boolean(profile.debug_unlimited_packs);
  const unlimitedCoins = Boolean(profile.debug_unlimited_coins);
  const unlockAllShop = Boolean(profile.debug_unlock_all_shop);
  const [announceVersion, setAnnounceVersion] = useState(CHANGELOG_ENTRIES[0]?.version ?? "");
  const choiceCandidateRarities = catalog.rarities
    .filter((r) => catalog.cards.filter((c) => c.rarity_id === r.id && !c.is_hidden).length >= 2)
    .sort((a, b) => a.sort_order - b.sort_order);
  const defaultChoiceRarityId =
    choiceCandidateRarities.find((r) => r.slug === "legendary")?.id ??
    choiceCandidateRarities.find((r) => r.choice_enabled)?.id ??
    choiceCandidateRarities[0]?.id ??
    "";
  const [choicePreviewRarityId, setChoicePreviewRarityId] = useState(defaultChoiceRarityId);

  const activeLocalEventRaw = (profile.debug_local_event ?? null) as DebugLocalEventConfig | null;
  const isLocalEventActive = Boolean(
    isActive &&
      activeLocalEventRaw?.ends_at &&
      new Date(activeLocalEventRaw.ends_at).getTime() > Date.now(),
  );

  const [localHoloMult, setLocalHoloMult] = useState(() =>
    String(activeLocalEventRaw?.holo_multiplier ?? 10),
  );
  const [localBommelMult, setLocalBommelMult] = useState(() =>
    String(activeLocalEventRaw?.bommel_multiplier ?? 50),
  );
  const [localDismantleMult, setLocalDismantleMult] = useState(() =>
    String(activeLocalEventRaw?.dismantle_multiplier ?? 1),
  );
  const [localPackSpeedMult, setLocalPackSpeedMult] = useState(() =>
    String(activeLocalEventRaw?.pack_regen_multiplier ?? 1),
  );
  const [localBoostRarityId, setLocalBoostRarityId] = useState(() =>
    String(activeLocalEventRaw?.boost_rarity_id ?? ""),
  );
  const [localBoostRarityMult, setLocalBoostRarityMult] = useState(() =>
    String(activeLocalEventRaw?.boost_rarity_multiplier ?? 2),
  );
  const [localDurationMins, setLocalDurationMins] = useState(() =>
    String(activeLocalEventRaw?.duration_minutes ?? 60),
  );

  const localEventMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown> | null) => {
      if (payload !== null && !isActive) {
        await adminService.enterDebugMode(unlimitedPacks, unlimitedCoins, unlockAllShop);
      }
      await adminService.setDebugLocalEvent(payload);
    },
    onSuccess: (_data, payload) => {
      pushToast(
        payload
          ? language === "de"
            ? "Lokales Test-Event gestartet! Gilt nur für dich."
            : "Local debug event started! Active only for you."
          : language === "de"
            ? "Lokales Test-Event gestoppt."
            : "Local debug event stopped.",
        payload ? "success" : "info",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-debug-started", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const buildLocalEventPayload = (overrides?: {
    holo?: number;
    bommel?: number;
    dismantle?: number;
    packSpeed?: number;
    rarityId?: string;
    rarityMult?: number;
    durationMins?: number;
  }) => {
    const holo = Math.max(1, Math.min(100, Number(overrides?.holo ?? localHoloMult) || 1));
    const bommel = Math.max(1, Math.min(100, Number(overrides?.bommel ?? localBommelMult) || 1));
    const dismantle = Math.max(1, Math.min(20, Number(overrides?.dismantle ?? localDismantleMult) || 1));
    const packSpeed = Math.max(1, Math.min(20, Number(overrides?.packSpeed ?? localPackSpeedMult) || 1));
    const rarityId = overrides?.rarityId !== undefined ? overrides.rarityId : localBoostRarityId;
    const rarityMult = Math.max(1, Math.min(50, Number(overrides?.rarityMult ?? localBoostRarityMult) || 1));
    const duration = Math.max(1, Math.min(1440, Math.round(Number(overrides?.durationMins ?? localDurationMins) || 60)));

    return {
      title_de: "Lokales Debug-Test-Event",
      title_en: "Local Debug Test Event",
      description_de: "Nur für deine Debug-Session aktiv — reale Pack-Chancen testen.",
      description_en: "Active only for your Debug session — test real server pack odds.",
      accent_color: "fuchsia",
      holo_multiplier: holo,
      bommel_multiplier: bommel,
      dismantle_multiplier: dismantle,
      pack_regen_multiplier: packSpeed,
      boost_rarity_id: rarityId || null,
      boost_rarity_multiplier: rarityId ? rarityMult : 1,
      duration_minutes: duration,
    };
  };

  const baseHoloRate =
    catalog.finishes.find((f) => f.slug === "holo")?.upgrade_chance ?? 0.1;
  const baseBommelRate =
    catalog.finishes.find((f) => f.slug === "bommel")?.upgrade_chance ?? 0.1;
  const previewHoloMult = Math.max(1, Math.min(100, Number(localHoloMult) || 1));
  const previewBommelMult = Math.max(1, Math.min(100, Number(localBommelMult) || 1));
  const effBommel = Math.min(0.95, baseHoloRate * baseBommelRate * previewHoloMult * previewBommelMult);
  const effHolo = Math.min(
    Math.max(0, 0.95 - effBommel),
    Math.max(0, baseHoloRate * previewHoloMult * (1 - baseBommelRate)),
  );
  const effNormal = Math.max(0, 1 - effBommel - effHolo);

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
    mutationFn: (vars: { unlimitedPacks: boolean; unlimitedCoins: boolean; unlockAllShop: boolean }) =>
      adminService.enterDebugMode(vars.unlimitedPacks, vars.unlimitedCoins, vars.unlockAllShop),
    onSuccess: (_data, vars) => {
      pushToast(
        !isActive
          ? t("admin.debugEnteredToast")
          : vars.unlimitedPacks || vars.unlimitedCoins || vars.unlockAllShop
            ? t("admin.debugUnlimitedEnabledToast")
            : t("admin.debugUnlimitedDisabledToast"),
        "info",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cosmetics", profile.id] });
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

  const handleSimulateChoicePack = () => {
    const activeCards = catalog.cards.filter((c) => !c.is_hidden);
    const targetRarity =
      catalog.rarities.find((r) => r.id === choicePreviewRarityId) ??
      choiceCandidateRarities[0];
    const normalFinish =
      catalog.finishes.find((f) => f.tier_order === 0) ?? catalog.finishes[0];
    const commonRarity =
      catalog.rarities.find((r) => r.slug === "common") ??
      catalog.rarities.find((r) => !r.is_secret) ??
      catalog.rarities[catalog.rarities.length - 1];
    if (!targetRarity || !normalFinish || !commonRarity) {
      pushToast("Catalog not ready for choice preview.", "error");
      return;
    }
    const rarityPool = activeCards.filter((c) => c.rarity_id === targetRarity.id);
    if (rarityPool.length < 2) {
      pushToast("Selected rarity needs at least 2 active cards.", "error");
      return;
    }
    const shuffled = [...rarityPool].sort(() => Math.random() - 0.5);
    const optA = shuffled[0];
    const optB = shuffled[1];
    const fillerPool = activeCards.filter((c) => c.rarity_id !== targetRarity.id);
    const now = new Date().toISOString();
    const fillerPulls: PulledCardResult[] = [0, 1]
      .map((i) => {
        const c = fillerPool[i % Math.max(1, fillerPool.length)] ?? optA;
        return {
          user_card_id: `preview-filler-${Date.now()}-${i}`,
          card_id: c.id,
          rarity_id: commonRarity.id,
          finish_id: normalFinish.id,
          mint_number: 12 + i,
          rank_when_obtained: c.rank,
          obtained_at: now,
        };
      });

    usePackSessionStore.getState().startSession(
      "single",
      1,
      fillerPulls,
      [],
      [],
      null,
      [
        {
          choice_id: `preview-choice-${Date.now()}`,
          rarity_id: targetRarity.id,
          finish_id: normalFinish.id,
          option_card_ids: [optA.id, optB.id],
          is_local_preview: true,
        },
      ],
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
            onClick={() =>
              enterOrUpdateMutation.mutate({
                unlimitedPacks: false,
                unlimitedCoins: false,
                unlockAllShop: false,
              })
            }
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
            onClick={() =>
              enterOrUpdateMutation.mutate({
                unlimitedPacks: !unlimitedPacks,
                unlimitedCoins,
                unlockAllShop,
              })
            }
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

      <div className="rounded-xl border border-white/10 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Coins className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold text-white">
                {language === "de" ? "Unendlich BommelCoins" : "Unlimited BommelCoins"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Im Shop Packs & Cosmetics sowie Kopfgelder testen, ohne dass Coins abgezogen werden."
                  : "Purchase packs, cosmetics, and post bounties in Debug Mode without spending any BommelCoins."}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={enterOrUpdateMutation.isPending}
            onClick={() =>
              enterOrUpdateMutation.mutate({
                unlimitedPacks,
                unlimitedCoins: !unlimitedCoins,
                unlockAllShop,
              })
            }
            className={`rounded-xl border px-4 py-2 font-extrabold transition disabled:opacity-50 ${
              isActive && unlimitedCoins
                ? "border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
            }`}
          >
            {isActive && unlimitedCoins ? t("admin.debugEnabled") : t("admin.debugDisabled")}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-surface-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShoppingBag className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
            <div>
              <p className="font-bold text-white">
                {language === "de" ? "Alle Shop-Items freischalten" : "Unlock All Shop Cosmetics"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Alle Pack-Skins, Kartenrücken, Profilrahmen, Namensstile und Sound-Packs sofort zum Ausrüsten freischalten."
                  : "Unlock all pack wrappers, card backs, profile frames, name styles, and sound packs immediately to equip and test."}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={enterOrUpdateMutation.isPending}
            onClick={() =>
              enterOrUpdateMutation.mutate({
                unlimitedPacks,
                unlimitedCoins,
                unlockAllShop: !unlockAllShop,
              })
            }
            className={`rounded-xl border px-4 py-2 font-extrabold transition disabled:opacity-50 ${
              isActive && unlockAllShop
                ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                : "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
            }`}
          >
            {isActive && unlockAllShop ? t("admin.debugEnabled") : t("admin.debugDisabled")}
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-fuchsia-500/35 bg-surface-950 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Flame className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-400" />
            <div>
              <p className="font-bold text-white">
                {language === "de"
                  ? "Lokales Test-Event hosten (Nur für dich · reale Pack-Chancen)"
                  : "Host Local Debug Event (Only For You · Real Server Pack RNG)"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Startet ein privates Live-Event nur für deine Session (kein globaler Broadcast, kein Discord-Webhook). Ideal um Holo- und Bommel-Multiplikatoren mit echten Packs zu prüfen."
                  : "Starts a private live event visible and active ONLY for you (no global broadcast, no Discord webhook). Ideal for verifying Holo & Bommel odds with real packs."}
              </p>
            </div>
          </div>

          {isLocalEventActive && activeLocalEventRaw && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className="rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 font-extrabold text-emerald-200 hover:bg-emerald-500/25"
              >
                {language === "de" ? "Zu Home & Packs testen" : "Go Home & Test Packs"}
              </button>
              <button
                type="button"
                disabled={localEventMutation.isPending}
                onClick={() => localEventMutation.mutate(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/15 px-3 py-1.5 font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
              >
                <Square className="h-3 w-3" />
                {language === "de" ? "Stoppen" : "Stop"}
              </button>
            </div>
          )}
        </div>

        {isLocalEventActive && activeLocalEventRaw && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/15 px-3 py-2 text-[11px] font-bold text-fuchsia-100">
            <span className="rounded bg-fuchsia-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
              ACTIVE
            </span>
            <span>Holo {activeLocalEventRaw.holo_multiplier}×</span>
            <span>·</span>
            <span>Bommel {activeLocalEventRaw.bommel_multiplier}×</span>
            <span>·</span>
            <span>
              {language === "de" ? "Zerlegen" : "Dismantle"} {activeLocalEventRaw.dismantle_multiplier}×
            </span>
            <span>·</span>
            <span>
              {language === "de" ? "Pack-Speed" : "Pack Speed"} {activeLocalEventRaw.pack_regen_multiplier}×
            </span>
            <span className="ml-auto font-mono text-fuchsia-200">
              {Math.max(
                1,
                Math.ceil((new Date(activeLocalEventRaw.ends_at).getTime() - Date.now()) / 60000),
              )}
              m {language === "de" ? "übrig" : "left"}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              label: "10× Holo (~85% Holo / 10% Bommel)",
              holo: 10,
              bommel: 1,
              dismantle: 1,
              packSpeed: 1,
            },
            {
              label: "50× Bommel (50% Bommel)",
              holo: 1,
              bommel: 50,
              dismantle: 1,
              packSpeed: 1,
            },
            {
              label: "95× Bommel (95% Bommel)",
              holo: 1,
              bommel: 95,
              dismantle: 1,
              packSpeed: 1,
            },
            {
              label: "5× Holo + 25× Bommel",
              holo: 5,
              bommel: 25,
              dismantle: 1,
              packSpeed: 1,
            },
            {
              label: "3× Dismantle + 4× Pack Speed",
              holo: 1,
              bommel: 1,
              dismantle: 3,
              packSpeed: 4,
            },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={localEventMutation.isPending}
              onClick={() => {
                setLocalHoloMult(String(preset.holo));
                setLocalBommelMult(String(preset.bommel));
                setLocalDismantleMult(String(preset.dismantle));
                setLocalPackSpeedMult(String(preset.packSpeed));
                localEventMutation.mutate(
                  buildLocalEventPayload({
                    holo: preset.holo,
                    bommel: preset.bommel,
                    dismantle: preset.dismantle,
                    packSpeed: preset.packSpeed,
                  }),
                );
              }}
              className="rounded-lg border border-fuchsia-400/30 bg-surface-900 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200 hover:border-fuchsia-300/60 hover:bg-fuchsia-500/15 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">Holo × (1–100)</span>
            <input
              type="number"
              min={1}
              max={100}
              step="0.5"
              value={localHoloMult}
              onChange={(e) => setLocalHoloMult(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">Bommel × (1–100)</span>
            <input
              type="number"
              min={1}
              max={100}
              step="0.5"
              value={localBommelMult}
              onChange={(e) => setLocalBommelMult(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {language === "de" ? "Zerlegen ×" : "Dismantle ×"}
            </span>
            <input
              type="number"
              min={1}
              max={20}
              step="0.25"
              value={localDismantleMult}
              onChange={(e) => setLocalDismantleMult(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {language === "de" ? "Pack-Speed ×" : "Pack Speed ×"}
            </span>
            <input
              type="number"
              min={1}
              max={20}
              step="0.25"
              value={localPackSpeedMult}
              onChange={(e) => setLocalPackSpeedMult(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {language === "de" ? "Rarity-Boost" : "Rarity Boost"}
            </span>
            <div className="flex gap-1">
              <select
                value={localBoostRarityId}
                onChange={(e) => setLocalBoostRarityId(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface-900 px-2 py-1.5 text-[11px] text-white"
              >
                <option value="">{language === "de" ? "Keine" : "None"}</option>
                {catalog.rarities
                  .slice()
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {language === "de" ? r.name_de : r.name_en}
                    </option>
                  ))}
              </select>
              {localBoostRarityId && (
                <input
                  type="number"
                  min={1}
                  max={50}
                  step="0.5"
                  value={localBoostRarityMult}
                  onChange={(e) => setLocalBoostRarityMult(e.target.value)}
                  className="w-14 rounded-lg border border-white/10 bg-surface-900 px-1.5 py-1.5 font-mono text-white"
                />
              )}
            </div>
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {language === "de" ? "Dauer (Min)" : "Duration (min)"}
            </span>
            <input
              type="number"
              min={1}
              max={1440}
              value={localDurationMins}
              onChange={(e) => setLocalDurationMins(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 font-mono text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-surface-900/75 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-bold text-slate-300">
              {language === "de" ? "Effektive Finish-Chancen je Karte:" : "Effective finish odds per card:"}
            </span>
            <span className="rounded bg-slate-500/20 px-2 py-0.5 font-mono font-bold text-slate-200">
              Normal {(effNormal * 100).toFixed(1)}%
            </span>
            <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono font-bold text-cyan-200">
              Holo {(effHolo * 100).toFixed(1)}%
            </span>
            <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono font-bold text-rose-200">
              Bommel {(effBommel * 100).toFixed(1)}%
            </span>
          </div>

          <button
            type="button"
            disabled={localEventMutation.isPending}
            onClick={() => localEventMutation.mutate(buildLocalEventPayload())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-500 px-4 py-2 text-xs font-extrabold text-surface-950 hover:bg-fuchsia-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isLocalEventActive
              ? language === "de"
                ? "Lokales Event aktualisieren"
                : "Update Local Event"
              : language === "de"
                ? "Lokales Event starten"
                : "Start Local Event"}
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

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-surface-900/75 px-3.5 py-2.5">
          <div>
            <p className="font-bold text-amber-200">
              {language === "de"
                ? "2-Karten-Auswahl-Animation testen (Lokal)"
                : "Test Pick-1-of-2 Choice Animation (Local)"}
            </p>
            <p className="text-[11px] text-slate-400">
              {language === "de"
                ? "Simuliert ein Pack mit einer Legendary+/Mythical/Special-Edition-Auswahl ohne DB-Änderungen."
                : "Simulates a pack opening with a 2-card choice prompt without modifying the database."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={choicePreviewRarityId}
              onChange={(e) => setChoicePreviewRarityId(e.target.value)}
              className="rounded-lg border border-white/15 bg-surface-950 px-2.5 py-1.5 text-xs text-white"
            >
              {choiceCandidateRarities.map((r) => (
                <option key={r.id} value={r.id}>
                  {language === "de" ? r.name_de : r.name_en}
                  {r.choice_enabled ? ` (${Number(r.choice_chance ?? 0)}%)` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={choiceCandidateRarities.length === 0}
              onClick={handleSimulateChoicePack}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {language === "de" ? "Auswahl testen" : "Test Choice"}
            </button>
          </div>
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

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-fuchsia-400/20 bg-surface-900/75 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-fuchsia-300" />
            <div>
              <p className="font-bold text-slate-100">
                {language === "de"
                  ? "Pack-Runner: Unbesiegbar (Kein Game Over)"
                  : "Pack Runner: Invincible (No Game Over)"}
              </p>
              <p className="text-[11px] text-slate-400">
                {language === "de"
                  ? "Deaktiviert Tod durch Hindernisse im Hauptmenü-Minispiel zum Testen ab 1.000+ Punkten (überschreibt keinen Highscore)."
                  : "Prevents dying on obstacles in the home Pack Runner mini-game for testing 1,000+ Puddle Hard Mode (does not overwrite high score)."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDebugDinoInvincible(!debugDinoInvincible)}
              className={`rounded-lg border px-3 py-1.5 font-extrabold transition ${
                debugDinoInvincible
                  ? "border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200"
                  : "border-white/15 bg-surface-800 text-slate-300 hover:bg-surface-700"
              }`}
            >
              {debugDinoInvincible ? t("admin.debugEnabled") : t("admin.debugDisabled")}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 font-bold text-slate-200 hover:bg-surface-700"
            >
              {language === "de" ? "Zur Startseite" : "Go Home"}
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
                {language === "de" ? "Update-Leiste sofort an Spieler senden" : "Broadcast Update Banner to Players"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === "de"
                  ? "Zeigt allen Online-Spielern sofort die gelbe Update-Leiste oben mit Version & Installieren-Button."
                  : "Immediately shows the top yellow update bar with version & install button to all online players."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              value={announceVersion}
              onChange={(e) => setAnnounceVersion(e.target.value)}
              placeholder="1.2.2"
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
                  ? "Update-Leiste zeigen"
                  : "Show Update Banner"}
            </button>
          </div>
        </div>
      </div>

      <PackOpenerModal catalog={catalog} userId={profile.id} />
    </section>
  );
}
