import type { ProfileRecord } from "@/types/domain";

export interface ActiveBanInfo {
  key: "game" | "leaderboard" | "trade" | "profile" | "card_request" | "bug_report";
  label: string;
  untilIso: string | null;
  isPermanent: boolean;
  durationLabel: string;
}

export function isFutureTimestamp(iso: string | null | undefined): boolean {
  return Boolean(iso && new Date(iso).getTime() > Date.now());
}

export function isTradeBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(profile && isFutureTimestamp(profile.trade_banned_until));
}

export function isProfileEditBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(profile && isFutureTimestamp(profile.profile_edit_banned_until));
}

export function isCardRequestBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(
    profile &&
      (profile.is_card_request_permanently_banned || isFutureTimestamp(profile.card_request_banned_until)),
  );
}

export function isBugReportBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(
    profile &&
      (profile.is_bug_report_permanently_banned || isFutureTimestamp(profile.bug_report_banned_until)),
  );
}

export function isLeaderboardBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(
    profile &&
      (profile.is_leaderboard_permanently_banned || isFutureTimestamp(profile.leaderboard_banned_until)),
  );
}

export function isGameBanned(profile: ProfileRecord | null | undefined): boolean {
  return Boolean(profile && (profile.is_permanently_banned || isFutureTimestamp(profile.game_banned_until)));
}

export function formatBanDuration(iso: string | null, isPermanent: boolean): string {
  if (isPermanent) return "Permanent";
  if (!iso) return "";
  const ms = Math.max(0, new Date(iso).getTime() - Date.now());
  const totalMin = Math.ceil(ms / 60_000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;

  const remaining =
    days > 0 ? `${days}d ${hours}h left` : hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;

  const untilCet = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

  return `Until ${untilCet} CET (${remaining})`;
}

export function getActiveProfileBans(profile: ProfileRecord): ActiveBanInfo[] {
  const bans: ActiveBanInfo[] = [];

  if (isGameBanned(profile)) {
    bans.push({
      key: "game",
      label: "Game Banned",
      untilIso: profile.game_banned_until,
      isPermanent: profile.is_permanently_banned,
      durationLabel: formatBanDuration(profile.game_banned_until, profile.is_permanently_banned),
    });
  }

  if (isLeaderboardBanned(profile)) {
    bans.push({
      key: "leaderboard",
      label: "Leaderboard Banned",
      untilIso: profile.leaderboard_banned_until,
      isPermanent: profile.is_leaderboard_permanently_banned,
      durationLabel: formatBanDuration(
        profile.leaderboard_banned_until,
        profile.is_leaderboard_permanently_banned,
      ),
    });
  }

  if (isTradeBanned(profile)) {
    bans.push({
      key: "trade",
      label: "Trade Banned",
      untilIso: profile.trade_banned_until,
      isPermanent: false,
      durationLabel: formatBanDuration(profile.trade_banned_until, false),
    });
  }

  if (isProfileEditBanned(profile)) {
    bans.push({
      key: "profile",
      label: "Profile Edit Banned",
      untilIso: profile.profile_edit_banned_until,
      isPermanent: false,
      durationLabel: formatBanDuration(profile.profile_edit_banned_until, false),
    });
  }

  if (isCardRequestBanned(profile)) {
    bans.push({
      key: "card_request",
      label: "Card Submission Banned",
      untilIso: profile.card_request_banned_until ?? null,
      isPermanent: Boolean(profile.is_card_request_permanently_banned),
      durationLabel: formatBanDuration(
        profile.card_request_banned_until ?? null,
        Boolean(profile.is_card_request_permanently_banned),
      ),
    });
  }

  if (isBugReportBanned(profile)) {
    bans.push({
      key: "bug_report",
      label: "Bug Report Banned",
      untilIso: profile.bug_report_banned_until ?? null,
      isPermanent: Boolean(profile.is_bug_report_permanently_banned),
      durationLabel: formatBanDuration(
        profile.bug_report_banned_until ?? null,
        Boolean(profile.is_bug_report_permanently_banned),
      ),
    });
  }

  return bans;
}
