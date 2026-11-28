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
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";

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
      pushToast("Profile colors & banner saved", "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Save failed", "error"),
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
      pushToast(t("settings.savedToast", { defaultValue: "Profile & settings saved" }), "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Save failed", "error"),
  });

  const unblockMutation = useMutation({
    mutationFn: (blockId: string) => settingsService.unblockById(blockId),
    onSuccess: () => {
      pushToast("Player unblocked", "info");
      void queryClient.invalidateQueries({ queryKey: ["blocked-users", profile.id] });
    },
  });

  const refreshAvatarMutation = useMutation({
    mutationFn: () => settingsService.refreshDiscordAvatar(profile.id),
    onSuccess: () => {
      pushToast("Discord profile picture refreshed", "success");
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => settingsService.deleteAccount(deleteInput),
    onSuccess: () => {
      onSignedOut();
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Could not delete account", "error"),
  });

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
          <h2 className="text-base font-extrabold text-white">Profile</h2>

          <label className="block space-y-1.5">
            <span className="text-slate-400">Username</span>
            <input
              type="text"
              maxLength={50}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              You can change your username once every 14 days.
              {!canChangeUsername && profile.username_changed_at && (
                <span className="ml-1 text-amber-300">
                  (Available again on{" "}
                  {new Date(new Date(profile.username_changed_at).getTime() + 14 * 86400_000).toLocaleDateString()})
                </span>
              )}
            </p>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span>Bio</span>
              <span className="font-mono text-[11px]">{bio.length} / 250</span>
            </div>
            <textarea
              rows={3}
              maxLength={250}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">Your profile picture is your Discord avatar.</p>
          </label>

          <button
            type="button"
            disabled={profileEditBanned}
            onClick={() => setCustomizeOpen(true)}
            className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Customize colors and banner
          </button>

          <div className="space-y-3 border-t border-white/[0.07] pt-4">
            <h3 className="text-sm font-extrabold text-white">Community</h3>

            <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
              <input
                type="checkbox"
                checked={announceRarePulls}
                onChange={() => setAnnounceRarePulls((v) => !v)}
                className="h-4 w-4 accent-rose-500"
              />
              <span>Announce my rare pulls in the community feed</span>
            </label>

            <label className="block space-y-1.5">
              <span className="text-slate-400">Who can send you trade requests</span>
              <select
                value={tradePermission}
                onChange={(e) => setTradePermission(e.target.value as "everyone" | "nobody")}
                className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="nobody">Nobody</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:opacity-45"
          >
            Save profile
          </button>
        </section>

        <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          <h2 className="text-base font-extrabold text-white">Sound &amp; preferences</h2>

          <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            <span>Sound effects</span>
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Volume</span>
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
            <span className="text-slate-400">Default collection layout</span>
            <select
              value={defaultCollectionLayout}
              onChange={(e) => setDefaultCollectionLayout(e.target.value as "compact" | "large")}
              className="w-full rounded-xl border border-white/10 bg-surface-950 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="compact">Compact grid</option>
              <option value="large">Large cards</option>
            </select>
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

          <p className="text-[11px] text-slate-500">Saved to your account, so they follow you across devices.</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => soundService.playTestSound(soundVolume)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700"
            >
              <Volume2 className="h-3.5 w-3.5" /> Test sound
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
        <h2 className="text-base font-extrabold text-white">Blocked players</h2>
        {(blockedQuery.data ?? []).length === 0 ? (
          <p className="text-slate-400">
            You haven&apos;t blocked anyone. You can block a player from their profile.
          </p>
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
                  Unblock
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
          Your account is linked to Discord. That&apos;s how you log in.
        </p>
        <p className="text-slate-400">
          Changed your Discord profile picture? It updates here when you log in, or right now:
        </p>
        <button
          type="button"
          disabled={refreshAvatarMutation.isPending}
          onClick={() => refreshAvatarMutation.mutate()}
          className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-100 hover:bg-surface-700"
        >
          Refresh Discord picture
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-rose-500/35 bg-surface-900 p-5 text-xs">
        <h2 className="text-base font-extrabold text-white">Delete account</h2>
        <p className="text-slate-400">
          This permanently deletes your account and every card in your collection. Pending trades are cancelled. You can&apos;t undo this.
        </p>
        <p className="font-bold text-white">
          You won&apos;t be able to make a new account with this Discord account for 1 week.
        </p>
        <div className="space-y-1.5 pt-1">
          <span className="block text-slate-400">Type your username ({profile.username}) to confirm</span>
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
              Delete my account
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
