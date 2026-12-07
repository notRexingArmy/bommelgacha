import {
  getAllBadgeFamilies,
  pickBadgeText,
  type BadgeFamilyDef,
  type BadgeTierDef,
} from "@/config/badges";
import { useCatalog } from "@/hooks/useCatalog";
import { useUiStore } from "@/stores/uiStore";
import type { CustomBadgeRecord } from "@/types/domain";
import { BadgeArt } from "./BadgeArt";

export function resolveEquippedBadge(
  equippedKey: string | null | undefined,
  customBadges?: CustomBadgeRecord[],
): { family: BadgeFamilyDef; tier: BadgeTierDef } | null {
  if (!equippedKey) return null;
  const families = getAllBadgeFamilies(customBadges);
  for (const family of families) {
    const found = family.tiers.find((t) => t.key === equippedKey);
    if (found) return { family, tier: found };
  }
  const legacyFamily = families.find((f) => f.id === equippedKey);
  if (legacyFamily && legacyFamily.tiers[0]) {
    return { family: legacyFamily, tier: legacyFamily.tiers[0] };
  }
  return null;
}

export function EquippedBadgeIcon({
  badgeKey,
  userId,
  size = 22,
  stopPropagation = false,
  onBeforeNavigate,
}: {
  badgeKey: string | null | undefined;
  userId: string;
  size?: number;
  stopPropagation?: boolean;
  onBeforeNavigate?: () => void;
}) {
  const language = useUiStore((s) => s.language);
  const openProfileBadge = useUiStore((s) => s.openProfileBadge);
  const catalogQuery = useCatalog();

  const resolved = resolveEquippedBadge(badgeKey, catalogQuery.data?.customBadges);
  if (!resolved) return null;

  const badgeName = pickBadgeText(resolved.tier.name, language);

  return (
    <button
      type="button"
      title={badgeName}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        onBeforeNavigate?.();
        openProfileBadge(userId, resolved.family.id);
      }}
      className="group/badge relative inline-flex shrink-0 items-center justify-center rounded-md transition hover:scale-110 focus:outline-none"
    >
      <BadgeArt
        shape={resolved.family.shape}
        icon={resolved.family.icon}
        metal={resolved.tier.metal}
        size={size}
      />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#101116]/95 px-2 py-1 text-[11px] font-bold text-white opacity-0 shadow-xl transition group-hover/badge:opacity-100">
        {badgeName}
      </span>
    </button>
  );
}
