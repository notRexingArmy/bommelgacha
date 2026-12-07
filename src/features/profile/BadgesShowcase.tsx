import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getAllBadgeFamilies, pickBadgeText, type BadgeFamilyDef } from "@/config/badges";
import { useCatalog } from "@/hooks/useCatalog";
import { badgeService } from "@/services/badgeService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import { BadgeArt } from "./BadgeArt";
import { BadgeDetailModal } from "./BadgeDetailModal";
import { resolveEquippedBadge } from "./EquippedBadgeIcon";

export function BadgesShowcase({
  profileId,
  pinnedFamily,
  isOwn,
}: {
  profileId: string;
  pinnedFamily: string | null;
  isOwn: boolean;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const viewingProfileBadgeFamily = useUiStore((s) => s.viewingProfileBadgeFamily);
  const clearProfileBadgeFocus = useUiStore((s) => s.clearProfileBadgeFocus);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [selectedFamily, setSelectedFamily] = useState<BadgeFamilyDef | null>(null);
  const catalogQuery = useCatalog();

  const allFamilies = useMemo(
    () => getAllBadgeFamilies(catalogQuery.data?.customBadges),
    [catalogQuery.data?.customBadges],
  );

  const equippedResolved = useMemo(
    () => resolveEquippedBadge(pinnedFamily, catalogQuery.data?.customBadges),
    [pinnedFamily, catalogQuery.data?.customBadges],
  );
  const equippedFamilyId = equippedResolved?.family.id ?? null;

  useEffect(() => {
    if (!viewingProfileBadgeFamily) return;
    const found = allFamilies.find((f) => f.id === viewingProfileBadgeFamily);
    if (found) {
      setSelectedFamily(found);
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    clearProfileBadgeFocus();
  }, [viewingProfileBadgeFamily, clearProfileBadgeFocus, allFamilies]);

  const userBadgesQuery = useQuery({
    queryKey: ["user-badges", profileId],
    queryFn: () => badgeService.fetchUserBadges(profileId),
  });

  const pctQuery = useQuery({
    queryKey: ["badge-percentages"],
    queryFn: () => badgeService.fetchBadgePercentages(),
    staleTime: 60_000,
  });

  const progressQuery = useQuery({
    queryKey: ["user-badge-progress", profileId],
    queryFn: () => badgeService.fetchUserBadgeProgress(profileId),
    staleTime: 30_000,
  });

  const equipMutation = useMutation({
    mutationFn: (nextBadgeKey: string | null) => badgeService.setPinnedBadge(nextBadgeKey),
    onSuccess: (_data, nextBadgeKey) => {
      pushToast(
        nextBadgeKey
          ? language === "de"
            ? "Abzeichen ausgerüstet!"
            : "Badge equipped!"
          : language === "de"
            ? "Abzeichen abgelegt."
            : "Badge unequipped.",
        "success",
      );
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-view", profileId] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["card-owners"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const earnedMap = useMemo(
    () => new Map((userBadgesQuery.data ?? []).map((b) => [b.badge_key, b])),
    [userBadgesQuery.data],
  );

  const pctMap = useMemo(
    () => new Map((pctQuery.data ?? []).map((p) => [p.badge_key, p.pct])),
    [pctQuery.data],
  );

  const orderedFamilies = useMemo(() => {
    return [...allFamilies].sort((a, b) => {
      const aEquipped = equippedFamilyId === a.id ? 1 : 0;
      const bEquipped = equippedFamilyId === b.id ? 1 : 0;
      if (aEquipped !== bEquipped) return bEquipped - aEquipped;
      const aEarned = a.tiers.some((tier) => earnedMap.has(tier.key)) ? 1 : 0;
      const bEarned = b.tiers.some((tier) => earnedMap.has(tier.key)) ? 1 : 0;
      if (aEarned !== bEarned) return bEarned - aEarned;
      return 0;
    });
  }, [allFamilies, equippedFamilyId, earnedMap]);

  const progress = progressQuery.data ?? null;

  return (
    <section ref={sectionRef} className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold tracking-wide text-amber-300">{t("profile.badges")}</h2>
        <span className="font-mono text-[11px] text-slate-400">
          {earnedMap.size} / {allFamilies.reduce((sum, f) => sum + f.tiers.length, 0)}
        </span>
      </div>

      <div className="bommel-scroll flex gap-2.5 overflow-x-auto pb-2">
        {orderedFamilies.map((family) => {
          const earnedCount = family.tiers.filter((tier) => earnedMap.has(tier.key)).length;
          const isUnlocked = earnedCount > 0;
          const isMaxed = earnedCount === family.tiers.length;
          const highestTier =
            [...family.tiers].reverse().find((tier) => earnedMap.has(tier.key)) ?? family.tiers[0];
          const nextLockedTier = family.tiers.find((tier) => !earnedMap.has(tier.key)) ?? null;
          const nextProg =
            !isMaxed && nextLockedTier && progress && family.getProgress
              ? family.getProgress(progress, nextLockedTier)
              : null;
          const pctFill =
            nextProg && nextProg.target > 0
              ? Math.min(100, Math.round((nextProg.current / nextProg.target) * 100))
              : 0;
          const isEquipped = equippedFamilyId === family.id;
          const displayTier = isEquipped && equippedResolved ? equippedResolved.tier : highestTier;

          return (
            <button
              key={family.id}
              type="button"
              onClick={() => setSelectedFamily(family)}
              className={`group relative flex w-[112px] shrink-0 flex-col items-center rounded-2xl border px-2.5 py-3 text-center transition hover:-translate-y-0.5 ${
                isEquipped
                  ? "border-amber-400/70 bg-gradient-to-b from-amber-500/10 to-surface-900 shadow-[0_0_16px_rgba(251,191,36,0.2)]"
                  : isMaxed
                    ? "border-fuchsia-400/55 bg-gradient-to-b from-surface-900 to-[#191624] shadow-[0_0_16px_rgba(168,85,247,0.18)]"
                    : isUnlocked
                      ? "border-white/10 bg-surface-900 hover:border-amber-400/40"
                      : "border-white/[0.05] bg-surface-900/55 opacity-75 hover:opacity-100"
              }`}
            >
              {isEquipped && (
                <span
                  className="absolute right-2 top-2 text-amber-400"
                  title={language === "de" ? "Ausgerüstet" : "Equipped"}
                >
                  <Sparkles className="h-3.5 w-3.5 fill-amber-400/40" />
                </span>
              )}

              <BadgeArt
                shape={family.shape}
                icon={family.icon}
                metal={displayTier.metal}
                pill={displayTier.pill}
                locked={!isUnlocked}
                size={54}
              />

              <span
                className={`mt-2 line-clamp-2 min-h-[28px] text-[11px] font-bold leading-tight ${
                  isUnlocked ? "text-slate-100" : "text-slate-500"
                }`}
              >
                {pickBadgeText(displayTier.name, language)}
              </span>

              {family.tiers.length > 1 && (
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                  {family.tiers.map((tier) => (
                    <span
                      key={tier.key}
                      className={`h-1.5 w-1.5 rounded-full ${
                        earnedMap.has(tier.key) ? "bg-amber-400" : "bg-white/15"
                      }`}
                    />
                  ))}
                </div>
              )}

              {nextProg && nextProg.current > 0 && (
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400"
                    style={{ width: `${pctFill}%` }}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {selectedFamily && (
        <BadgeDetailModal
          family={selectedFamily}
          earnedMap={earnedMap}
          pctMap={pctMap}
          progress={progress}
          isOwn={isOwn}
          equippedBadgeKey={pinnedFamily}
          equipPending={equipMutation.isPending}
          onEquipBadge={(badgeKey) => equipMutation.mutate(badgeKey)}
          onClose={() => setSelectedFamily(null)}
        />
      )}
    </section>
  );
}
