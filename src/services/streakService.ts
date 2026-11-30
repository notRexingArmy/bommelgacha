import type { LoginStreakClaimResult } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const STREAK_CYCLE_REWARDS = [
  { day: 1, coins: 15, packs: 0 },
  { day: 2, coins: 20, packs: 0 },
  { day: 3, coins: 25, packs: 0 },
  { day: 4, coins: 35, packs: 0 },
  { day: 5, coins: 45, packs: 0 },
  { day: 6, coins: 60, packs: 0 },
  { day: 7, coins: 100, packs: 2 },
] as const;

interface ServerStreakClockSync {
  remainingAtSyncMs: number;
  syncedAtPerfMs: number;
  serverOffsetMs: number;
  nextResetAtIso: string;
}

let serverClockSync: ServerStreakClockSync | null = null;

function syncServerClock(res: LoginStreakClaimResult) {
  const resetMs = Date.parse(res.next_reset_at);
  if (!Number.isFinite(resetMs)) return;
  const serverNowMs = res.server_now ? Date.parse(res.server_now) : Date.now();
  const baseNowMs = Number.isFinite(serverNowMs) ? serverNowMs : Date.now();
  const remaining = Math.max(0, resetMs - baseNowMs);
  serverClockSync = {
    remainingAtSyncMs: remaining,
    syncedAtPerfMs: performance.now(),
    serverOffsetMs: baseNowMs - Date.now(),
    nextResetAtIso: res.next_reset_at,
  };
}

export function getSyncedNow(): Date {
  if (serverClockSync) {
    return new Date(Date.now() + serverClockSync.serverOffsetMs);
  }
  return new Date();
}

export function getBerlinDateKey(date: Date = getSyncedNow()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function getFallbackMsUntilBerlinMidnight(now: Date): number {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const s = Number(parts.find((p) => p.type === "second")?.value ?? 0);
  const elapsedSec = h * 3600 + m * 60 + s;
  const approxMidnight = new Date(now.getTime() + (86400 - elapsedSec) * 1000);
  const checkParts = fmt.formatToParts(approxMidnight);
  const checkH = Number(checkParts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  let adjusted = approxMidnight.getTime();
  if (checkH === 1) adjusted -= 3600 * 1000;
  else if (checkH === 23) adjusted += 3600 * 1000;
  return Math.max(1000, adjusted - now.getTime());
}

export function getMsUntilNextBerlinMidnight(now?: Date): number {
  if (!now && serverClockSync) {
    const elapsed = performance.now() - serverClockSync.syncedAtPerfMs;
    const left = serverClockSync.remainingAtSyncMs - elapsed;
    if (left > 0) return left;
    return getFallbackMsUntilBerlinMidnight(getSyncedNow());
  }
  return getFallbackMsUntilBerlinMidnight(now ?? getSyncedNow());
}

export function getBerlinTimeZoneLabel(date: Date = getSyncedNow()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Berlin",
      timeZoneName: "short",
    }).formatToParts(date);
    return parts.find((p) => p.type === "timeZoneName")?.value ?? "CET";
  } catch {
    return "CET";
  }
}

export const streakService = {
  async claimDailyStreak(): Promise<LoginStreakClaimResult> {
    const { data, error } = await getSupabaseClient().rpc("claim_daily_login_streak");
    if (error) throw error;
    const result = data as unknown as LoginStreakClaimResult;
    syncServerClock(result);
    return result;
  },
};
