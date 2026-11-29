import type { ProfileRecord } from "@/types/domain";

export const FEATURE_FLAGS = {
  SHOP_PUBLIC_ENABLED: import.meta.env.VITE_ENABLE_SHOP === "true",
} as const;

export function canAccessShop(profile: ProfileRecord | null | undefined): boolean {
  if (FEATURE_FLAGS.SHOP_PUBLIC_ENABLED) return true;
  if (!profile) return false;
  return profile.role === "admin" && Boolean(profile.debug_mode_active);
}
