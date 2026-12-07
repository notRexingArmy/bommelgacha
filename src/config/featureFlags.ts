import type { ProfileRecord } from "@/types/domain";

export const FEATURE_FLAGS = {
  SHOP_PUBLIC_ENABLED: true,
  WRAPPED_PUBLIC_ENABLED: false,
  SETS_PUBLIC_ENABLED: false,
} as const;

export function canAccessShop(profile: ProfileRecord | null | undefined): boolean {
  if (FEATURE_FLAGS.SHOP_PUBLIC_ENABLED) return true;
  if (!profile) return false;
  return profile.role === "admin" && Boolean(profile.debug_mode_active);
}

export function canAccessWrapped(profile: ProfileRecord | null | undefined): boolean {
  if (FEATURE_FLAGS.WRAPPED_PUBLIC_ENABLED) return true;
  if (!profile) return false;
  return profile.role === "admin" && Boolean(profile.debug_mode_active);
}

export function canAccessSets(profile: ProfileRecord | null | undefined): boolean {
  if (FEATURE_FLAGS.SETS_PUBLIC_ENABLED) return true;
  if (!profile) return false;
  return profile.role === "admin" && Boolean(profile.debug_mode_active);
}
