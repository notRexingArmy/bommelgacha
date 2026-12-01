import { useEffect, useRef, useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GAME_CONFIG } from "@/config/gameConfig";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import type { PackStatus } from "@/types/domain";

interface PackHeroProps {
  userId: string;
  status: PackStatus;
  packRegenMultiplier?: number;
  isOpening: boolean;
  onOpenOne: () => void;
  onOpenAll: () => void;
  onTimerExpired: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PackHero({
  userId,
  status,
  packRegenMultiplier = 1,
  isOpening,
  onOpenOne,
  onOpenAll,
  onTimerExpired,
}: PackHeroProps) {
  const { t } = useTranslation();
  const { equipped } = useEquippedCosmetics(userId);
  const packSkin = equipped.packWrapper;
  const speedMult = Math.max(1, packRegenMultiplier);
  const effectiveRegenSeconds = Math.max(10, Math.round(GAME_CONFIG.PACK_REGEN_SECONDS / speedMult));
  const [secondsLeft, setSecondsLeft] = useState(
    Math.min(status.next_pack_in_seconds, effectiveRegenSeconds),
  );
  const prevSpeedMultRef = useRef(speedMult);

  useEffect(() => {
    setSecondsLeft(Math.min(status.next_pack_in_seconds, effectiveRegenSeconds));
  }, [status.next_pack_in_seconds, status.packs_stored, status.last_pack_regen_at]);

  useEffect(() => {
    const prevSpeed = prevSpeedMultRef.current;
    prevSpeedMultRef.current = speedMult;
    if (speedMult > prevSpeed) {
      setSecondsLeft((prev) => Math.min(prev, effectiveRegenSeconds));
    }
  }, [speedMult, effectiveRegenSeconds]);

  useEffect(() => {
    if (status.packs_stored >= status.pack_cap) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          onTimerExpired();
          return effectiveRegenSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status.packs_stored, status.pack_cap, effectiveRegenSeconds, onTimerExpired]);

  const isFull = status.packs_stored >= status.pack_cap;
  const isBoosted = speedMult > 1;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const progress = isFull ? 1 : 1 - secondsLeft / effectiveRegenSeconds;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clamped);
  const angleRad = clamped * Math.PI * 2 - Math.PI / 2;
  const dotX = 64 + radius * Math.cos(angleRad);
  const dotY = 64 + radius * Math.sin(angleRad);

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-surface-900 px-4 py-5 sm:px-8 sm:py-7">
      <div className="grid grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-[1fr_auto_1fr]">
        <div className="mx-auto max-w-sm space-y-2 text-center lg:mx-0 lg:text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            {t("home.packReady")}
          </p>
          <div className="flex items-baseline justify-center gap-1.5 lg:justify-start">
            <span className="font-mono text-5xl font-black tracking-tight text-white">
              {status.packs_stored}
            </span>
            <span className="font-mono text-xl font-bold text-slate-400">/ {status.pack_cap}</span>
          </div>
          <p className="pt-1 text-xs leading-relaxed text-slate-400">{t("home.packRegenDesc")}</p>
          {isBoosted && (
            <p className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              <Zap className="h-3 w-3" />
              {speedMult}× · 1 Pack / {formatTimer(effectiveRegenSeconds)}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center">
          <div
            className="relative flex h-56 w-40 flex-col items-center justify-between overflow-hidden rounded-md border border-white/15 bg-gradient-to-b from-[#3b373b] via-[#262328] to-[#1a181c] px-4 py-5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
            style={
              packSkin
                ? {
                    background: packSkin.gradient,
                    borderColor: packSkin.border,
                  }
                : undefined
            }
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-3 opacity-45"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 2px, transparent 2px 6px)",
              }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3 opacity-45"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 2px, transparent 2px 6px)",
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.06] to-transparent" />

            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.25em] text-slate-300">
              {packSkin?.label ?? "CLASSIC SERIES"}
            </span>

            <div className="flex flex-col items-center text-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500/80 to-amber-400/80 text-surface-950 shadow-lg"
                style={packSkin ? { background: packSkin.accent } : undefined}
              >
                <Sparkles className="h-6 w-6" />
              </div>
              <span
                className="mt-3 text-xs font-extrabold uppercase tracking-[0.22em] text-slate-300"
                style={packSkin ? { color: packSkin.accent } : undefined}
              >
                BOMMEL
              </span>
              <span className="text-lg font-black tracking-wider text-white">GACHA</span>
            </div>

            <span className="rounded border border-white/15 bg-black/40 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-slate-300">
              3 CARDS
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={isOpening || status.packs_stored < 1}
              onClick={onOpenOne}
              className="rounded-xl bg-gradient-to-r from-[#d9534f] via-[#df7a3a] to-[#d99b38] px-7 py-2.5 text-sm font-extrabold text-surface-950 shadow-lg shadow-orange-950/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isOpening ? t("home.opening") : t("home.openPack")}
            </button>

            {status.packs_stored >= 2 && (
              <button
                type="button"
                disabled={isOpening}
                onClick={onOpenAll}
                className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-5 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-45"
              >
                {t("home.openAll", { count: status.packs_stored })}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center lg:items-end">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg className="h-36 w-36" viewBox="0 0 128 128">
              <circle cx="64" cy="64" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke={isFull ? "#34d399" : isBoosted ? "#34d399" : "#f59e0b"}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 64 64)"
                className="transition-[stroke-dashoffset] duration-700"
              />
              {!isFull && <circle cx={dotX} cy={dotY} r="5" fill={isBoosted ? "#6ee7b7" : "#fb923c"} />}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
              <span className="max-w-[78px] text-[9px] font-bold uppercase leading-tight tracking-wide text-slate-400">
                {t("home.nextPack")}
              </span>
              <span className={`mt-1 font-mono text-xl font-black leading-none ${isFull ? "text-emerald-300" : isBoosted ? "text-emerald-300" : "text-white"}`}>
                {isFull ? t("home.full") : formatTimer(secondsLeft)}
              </span>
              {!isFull && isBoosted && (
                <span className="mt-1 inline-flex items-center gap-0.5 font-mono text-[10px] font-black text-emerald-400">
                  <Zap className="h-2.5 w-2.5" />
                  {speedMult}× ({formatTimer(effectiveRegenSeconds)})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}