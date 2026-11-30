import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Trash2, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isProfileEditBanned } from "@/features/profile/banUtils";
import { CustomizeProfileModal, type ProfileCustomizationPayload } from "@/features/profile/CustomizeProfileModal";
import { useCatalog } from "@/hooks/useCatalog";
import { catalogService } from "@/services/catalogService";
import { collectionService } from "@/services/collectionService";
import { settingsService } from "@/services/settingsService";
import { soundService } from "@/services/soundService";
import { storageService } from "@/services/storageService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore, type HomeSectionKey } from "@/stores/uiStore";
import type { CollectionLayout, ProfileRecord } from "@/types/domain";

export function SettingsPage({
  profile,
  onSignedOut,
}: {
  profile: ProfileRecord;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const {
    language,
    setLanguage,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    defaultCollectionLayout,
    setDefaultCollectionLayout,
    showStreakPopup,
    setShowStreakPopup,
    confirmShopPurchase,
    setConfirmShopPurchase,
    confirmTop3MintFusion,
    setConfirmTop3MintFusion,
    homeSections,
    setHomeSectionVisible,
    setAcceptingTrades,
  } = useUiStore();

  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [announceRarePulls, setAnnounceRarePulls] = useState(profile.announce_rare_pulls ?? true);
  const [tradePermission, setTradePermission] = useState<"everyone" | "nobody">(
    profile.accepting_trades ? "everyone" : "nobody",
  );
  const [deleteInput, setDeleteInput] = useState("");
  const [cacheCleared, setCacheCleared] = useState(false);

  const [autoDismantleEnabled, setAutoDismantleEnabled] = useState(
    Boolean(profile.auto_dismantle_enabled),
  );
  const [autoDismantleKeep, setAutoDismantleKeep] = useState(
    profile.auto_dismantle_keep_count ?? 3,
  );
  const [autoDismantleMaxSort, setAutoDismantleMaxSort] = useState(
    profile.auto_dismantle_max_rarity_sort ?? 7,
  );
  const [confirmRunAutoDismantle, setConfirmRunAutoDismantle] = useState(false);

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const catalogQuery = useCatalog();
  const userCardsQuery = useQuery({
    queryKey: ["user-cards", profile.id],
    queryFn: () => collectionService.fetchUserCards(profile.id),
  });

  const ownedUniqueCards = useMemo(() => {
    const catalog = catalogQuery.data;
    const cards = userCardsQuery.data;
    if (!catalog || !cards) return [];
    const ownedIds = new Set(cards.map((uc) => uc.card_id));
    return catalog.cards.filter((c) => ownedIds.has(c.id));
  }, [catalogQuery.data, userCardsQuery.data]);

  const profileEditBanned = isProfileEditBanned(profile);

  const saveCustomizationMutation = useMutation({
    mutationFn: (payload: ProfileCustomizationPayload) => settingsService.saveProfileCustomization(payload),
    onSuccess: () => {
      setCustomizeOpen(false);
      pushToast(t("settings.customizationSaved"), "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : t("settings.saveFailed"), "error"),
  });

  const blockedQuery = useQuery({
    queryKey: ["blocked-users", profile.id],
    queryFn: () => settingsService.listBlocked(profile.id),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      settingsService.saveSettings({
        username,
        bio,
        announce_rare_pulls: announceRarePulls,
        accepting_trades: tradePermission === "everyone",
        sound_enabled: soundEnabled,
        sound_volume: soundVolume,
        default_collection_layout: defaultCollectionLayout,
      }),
    onSuccess: (updated) => {
      setAcceptingTrades(updated.accepting_trades);
      pushToast(t("settings.savedToast"), "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : t("settings.saveFailed"), "error"),
  });

  const unblockMutation = useMutation({
    mutationFn: (blockId: string) => settingsService.unblockById(blockId),
    onSuccess: () => {
      pushToast(t("settings.playerUnblocked"), "info");
      void queryClient.invalidateQueries({ queryKey: ["blocked-users", profile.id] });
    },
  });

  const refreshAvatarMutation = useMutation({
    mutationFn: () => settingsService.refreshDiscordAvatar(profile.id),
    onSuccess: () => {
      pushToast(t("settings.discordAvatarRefreshed"), "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => settingsService.deleteAccount(deleteInput),
    onSuccess: () => {
      onSignedOut();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : t("settings.deleteFailed"), "error"),
  });

  const saveAutoDismantleMutation = useMutation({
    mutationFn: () =>
      settingsService.saveAutoDismantleSettings({
        enabled: autoDismantleEnabled,
        keepCount: autoDismantleKeep,
        maxRaritySort: autoDismantleMaxSort,
      }),
    onSuccess: () => {
      pushToast(
        language === "de"
          ? "Auto-Zerlegen-Regeln gespeichert!"
          : "Auto-dismantle rules saved!",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : t("settings.saveFailed"), "error"),
  });

  const runAutoDismantleMutation = useMutation({
    mutationFn: async () => {
      await settingsService.saveAutoDismantleSettings({
        enabled: autoDismantleEnabled,
        keepCount: autoDismantleKeep,
        maxRaritySort: autoDismantleMaxSort,
      });
      return settingsService.runAutoDismantleNow(crypto.randomUUID());
    },
    onSuccess: (res) => {
      setConfirmRunAutoDismantle(false);
      if (res.dismantled_count === 0) {
        pushToast(
          language === "de"
            ? "Keine passenden Duplikate zum Zerlegen gefunden."
            : "No eligible duplicates found to dismantle.",
          "info",
        );
      } else {
        pushToast(
          language === "de"
            ? `${res.dismantled_count} Duplikate für +${res.coins_earned.toLocaleString()} Coins zerlegt!`
            : `Dismantled ${res.dismantled_count} duplicates for +${res.coins_earned.toLocaleString()} Coins!`,
          "success",
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : t("settings.saveFailed"), "error"),
  });

  const autoDismantleRarityOptions = useMemo(() => {
    const rarities = (catalogQuery.data?.rarities ?? [])
      .filter((r) => !r.is_secret && r.sort_order >= 4)
      .sort((a, b) => b.sort_order - a.sort_order);
    return rarities;
  }, [catalogQuery.data?.rarities]);

  const handleClearCache = async () => {
    await storageService.clearDiskCache();
    catalogService.clearCache();
    setCacheCleared(true);
    pushToast(t("settings.cacheCleared"), "info");
    setTimeout(() => setCacheCleared(false), 2000);
  };

  const canChangeUsername =
    !profile.username_changed_at ||
    Date.now() - new Date(profile.username_changed_at).getTime() >= 14 * 86400_000;

  return (
    <div className="w-full space-y-5 px-6 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{t("settings.title")}</h1>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          <h2 className="text-base font-extrabold text-white">{t("settings.profileSection")}</h2>

          <label className="block space-y-1.5">
            <span className="text-slate-400">{t("profile.username")}</span>
            <input
              type="text"
              maxLength={50}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              {t("settings.usernameCooldownHint")}
              {!canChangeUsername && profile.username_changed_at && (
                <span className="ml-1 text-amber-300">
                  {t("settings.usernameAvailableOn", {
                    date: new Date(
                      new Date(profile.username_changed_at).getTime() + 14 * 86400_000,
                    ).toLocaleDateString(language === "de" ? "de-DE" : "en-US"),
                  })}
                </span>
              )}
            </p>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span>{t("settings.bioLabel")}</span>
              <span className="font-mono text-[11px]">{bio.length} / 250</span>
            </div>
            <textarea
              rows={3}
              maxLength={250}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">{t("settings.discordAvatarHint")}</p>
          </label>

          <button
            type="button"
            disabled={profileEditBanned}
            onClick={() => setCustomizeOpen(true)}
            className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {t("settings.customizeColorsBanner")}
          </button>

          <div className="space-y-3 border-t border-white/[0.07] pt-4">
            <h3 className="text-sm font-extrabold text-white">{t("settings.communitySection")}</h3>

            <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
              <input
                type="checkbox"
                checked={announceRarePulls}
                onChange={() => setAnnounceRarePulls((v) => !v)}
                className="h-4 w-4 accent-rose-500"
              />
              <span>{t("settings.announceRarePulls")}</span>
            </label>

            <label className="block space-y-1.5">
              <span className="text-slate-400">{t("settings.whoCanTrade")}</span>
              <select
                value={tradePermission}
                onChange={(e) => setTradePermission(e.target.value as "everyone" | "nobody")}
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white"
              >
                <option value="everyone">{t("settings.everyone")}</option>
                <option value="nobody">{t("settings.nobody")}</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:opacity-45"
          >
            {t("settings.saveProfile")}
          </button>
        </section>

        <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          <h2 className="text-base font-extrabold text-white">{t("settings.soundPreferencesSection")}</h2>

          <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            <span>{t("settings.sound")}</span>
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">{t("settings.volume")}</span>
              <span className="font-mono font-bold text-white">{soundVolume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={soundVolume}
              onChange={(e) => setSoundVolume(Number(e.target.value))}
              className="w-full accent-rose-500"
            />
          </div>

          <label className="block space-y-1.5">
            <span className="text-slate-400">{t("settings.defaultCollectionLayout")}</span>
            <select
              value={defaultCollectionLayout}
              onChange={(e) => setDefaultCollectionLayout(e.target.value as CollectionLayout)}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="compact">{t("settings.compactGrid")}</option>
              <option value="large">{t("settings.largeCards")}</option>
              <option value="list">{t("settings.listMode")}</option>
            </select>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={showStreakPopup}
              onChange={(e) => setShowStreakPopup(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>{t("settings.showStreakPopup")}</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={confirmShopPurchase}
              onChange={(e) => setConfirmShopPurchase(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>{t("settings.confirmShopPurchase")}</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={confirmTop3MintFusion}
              onChange={(e) => setConfirmTop3MintFusion(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>
              {language === "de"
                ? "Vor dem Fusionieren von Top-3-Mint-Karten (#1–#3) nach Bestätigung fragen"
                : "Ask for confirmation before fusing Top 3 mint cards (#1–#3)"}
            </span>
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-400">{t("settings.language")}</span>
            <div className="flex rounded-lg border border-white/10 bg-surface-950 p-0.5">
              <button
                type="button"
                onClick={() => setLanguage("de")}
                className={`rounded px-3 py-1 font-bold ${
                  language === "de" ? "bg-amber-500 text-surface-950" : "text-slate-400"
                }`}
              >
                DE
              </button>
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded px-3 py-1 font-bold ${
                  language === "en" ? "bg-amber-500 text-surface-950" : "text-slate-400"
                }`}
              >
                EN
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">{t("settings.savedToAccountHint")}</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => soundService.playTestSound(soundVolume)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700"
            >
              <Volume2 className="h-3.5 w-3.5" /> {t("settings.testSound")}
            </button>
            <button
              type="button"
              onClick={() => void handleClearCache()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-semibold text-slate-300 hover:bg-surface-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {cacheCleared ? t("settings.cacheCleared") : t("settings.clearCache")}
            </button>
          </div>
        </section>
      </div>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div>
          <h2 className="text-base font-extrabold text-white">{t("settings.homepageLayoutTitle")}</h2>
          <p className="mt-0.5 text-slate-400">{t("settings.homepageLayoutDesc")}</p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              { key: "recentlyCollected", label: t("home.recentlyCollected") },
              { key: "yourRarest", label: t("home.yourRarest") },
              { key: "featuredTop", label: t("home.featuredTop") },
              { key: "recentTrades", label: t("home.recentTrades") },
              { key: "rarePulls", label: t("home.communityRarePulls") },
            ] as Array<{ key: HomeSectionKey; label: string }>
          ).map((item) => {
            const visible = homeSections[item.key];
            return (
              <label
                key={item.key}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                  visible
                    ? "border-amber-400/25 bg-surface-950/75 text-slate-100"
                    : "border-white/[0.05] bg-surface-950/40 text-slate-500"
                }`}
              >
                <span className="font-semibold">{item.label}</span>
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) => setHomeSectionVisible(item.key, e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-amber-500"
                />
              </label>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div>
          <h2 className="text-base font-extrabold text-white">
            {language === "de" ? "Duplikate automatisch zerlegen" : "Duplicate Auto-Dismantle Rules"}
          </h2>
          <p className="mt-0.5 text-slate-400">
            {language === "de"
              ? "Zerlege überschüssige normale Duplikate automatisch beim Pack-Öffnen. Favoriten, gesperrte Karten, getauschte Karten sowie Holo/Bommel-Finishes bleiben immer sicher."
              : "Automatically dismantle extra Normal duplicates above your limit when opening packs. Favorites, locked cards, traded cards, and Holo/Bommel finishes are always kept safe."}
          </p>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
          <input
            type="checkbox"
            checked={autoDismantleEnabled}
            onChange={(e) => setAutoDismantleEnabled(e.target.checked)}
            className="h-4 w-4 accent-amber-500"
          />
          <span className="font-semibold">
            {language === "de"
              ? "Automatisches Zerlegen beim Pack-Öffnen aktivieren"
              : "Enable automatic dismantling when opening packs"}
          </span>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-slate-400">
              {language === "de"
                ? "Normale Kopien pro Karte behalten"
                : "Normal copies to keep per card"}
            </span>
            <input
              type="number"
              min={1}
              max={20}
              value={autoDismantleKeep}
              onChange={(e) =>
                setAutoDismantleKeep(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
              }
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 font-mono text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-slate-400">
              {language === "de" ? "Maximale Seltenheit" : "Maximum rarity to auto-dismantle"}
            </span>
            <select
              value={autoDismantleMaxSort}
              onChange={(e) => setAutoDismantleMaxSort(Number(e.target.value))}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white"
            >
              {autoDismantleRarityOptions.length > 0 ? (
                autoDismantleRarityOptions.map((r) => (
                  <option key={r.id} value={r.sort_order}>
                    {language === "de" ? `Bis ${r.name_de}` : `Up to ${r.name_en}`}
                  </option>
                ))
              ) : (
                <>
                  <option value={9}>{language === "de" ? "Nur Gewöhnlich" : "Common only"}</option>
                  <option value={8}>{language === "de" ? "Bis Ungewöhnlich" : "Up to Uncommon"}</option>
                  <option value={7}>{language === "de" ? "Bis Selten" : "Up to Rare"}</option>
                  <option value={6}>{language === "de" ? "Bis Episch" : "Up to Epic"}</option>
                </>
              )}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={saveAutoDismantleMutation.isPending}
            onClick={() => saveAutoDismantleMutation.mutate()}
            className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-4 py-2 font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:opacity-45"
          >
            {language === "de" ? "Regel speichern" : "Save Rule"}
          </button>

          {!confirmRunAutoDismantle ? (
            <button
              type="button"
              disabled={runAutoDismantleMutation.isPending}
              onClick={() => setConfirmRunAutoDismantle(true)}
              className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-45"
            >
              {language === "de"
                ? "Jetzt auf Sammlung anwenden"
                : "Clean Up Existing Duplicates Now"}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5">
              <span className="font-semibold text-amber-200">
                {language === "de"
                  ? `Alle normalen Duplikate über ${autoDismantleKeep} Kopien jetzt zerlegen?`
                  : `Dismantle all eligible Normal copies above ${autoDismantleKeep} now?`}
              </span>
              <button
                type="button"
                disabled={runAutoDismantleMutation.isPending}
                onClick={() => runAutoDismantleMutation.mutate()}
                className="rounded-lg bg-amber-400 px-2.5 py-1 font-extrabold text-surface-950 hover:bg-amber-300"
              >
                {language === "de" ? "Bestätigen" : "Confirm"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRunAutoDismantle(false)}
                className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-semibold text-slate-300 hover:bg-surface-800"
              >
                {t("common.cancel")}
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <h2 className="text-base font-extrabold text-white">{t("settings.blockedPlayers")}</h2>
        {(blockedQuery.data ?? []).length === 0 ? (
          <p className="text-slate-400">{t("settings.noBlockedPlayers")}</p>
        ) : (
          <div className="space-y-2">
            {(blockedQuery.data ?? []).map((entry) => (
              <div
                key={entry.block_id}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-surface-950/70 px-4 py-2.5"
              >
                <span className="font-bold text-white">{entry.blocked_profile.username}</span>
                <button
                  type="button"
                  disabled={unblockMutation.isPending}
                  onClick={() => unblockMutation.mutate(entry.block_id)}
                  className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1 font-semibold text-slate-200 hover:bg-surface-700"
                >
                  {t("settings.unblock")}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <h2 className="text-base font-extrabold text-white">Discord</h2>
        <p className="inline-flex items-center gap-1.5 text-slate-300">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          {t("settings.discordLinked")}
        </p>
        <p className="text-slate-400">{t("settings.discordRefreshHint")}</p>
        <button
          type="button"
          disabled={refreshAvatarMutation.isPending}
          onClick={() => refreshAvatarMutation.mutate()}
          className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700"
        >
          {t("settings.refreshDiscordPicture")}
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-rose-500/35 bg-surface-900 p-5 text-xs">
        <h2 className="text-base font-extrabold text-white">{t("settings.deleteAccount")}</h2>
        <p className="text-slate-400">{t("settings.deleteAccountDesc")}</p>
        <p className="font-bold text-white">{t("settings.deleteCooldownWarn")}</p>
        <div className="space-y-1.5 pt-1">
          <span className="block text-slate-400">
            {t("settings.deleteConfirmLabel", { username: profile.username })}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              className="min-w-[260px] flex-1 rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white focus:border-rose-500/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={deleteInput.trim() !== profile.username || deleteAccountMutation.isPending}
              onClick={() => deleteAccountMutation.mutate()}
              className="rounded-xl border border-rose-500/50 bg-rose-950/35 px-4 py-2.5 font-bold text-rose-300 hover:bg-rose-900/45 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("settings.deleteAccountBtn")}
            </button>
          </div>
        </div>
      </section>
      {customizeOpen && (
        <CustomizeProfileModal
          profile={profile}
          ownedCards={ownedUniqueCards}
          isSaving={saveCustomizationMutation.isPending}
          onClose={() => setCustomizeOpen(false)}
          onSave={(payload) => saveCustomizationMutation.mutate(payload)}
        />
      )}
    </div>
  );
}
