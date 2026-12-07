import { useEffect, useRef, useState } from "react";
import { X, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GAME_CONFIG } from "@/config/gameConfig";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { useUiStore } from "@/stores/uiStore";
import type { PackStatus } from "@/types/domain";
import { isMobilePlatform } from "@/utils/platform";
import { PackDinoGame } from "./PackDinoGame";

interface PackHeroProps {
  userId: string;
  status: PackStatus;
  packRegenMultiplier?: number;
  isOpening: boolean;
  isDebugMode?: boolean;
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
  isDebugMode = false,
  onOpenOne,
  onOpenAll,
  onTimerExpired,
}: PackHeroProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const { equipped } = useEquippedCosmetics(userId);
  const packSkin = equipped.packWrapper;
  const canPlayDino = !isMobilePlatform();
  const [playingDino, setPlayingDino] = useState(false);
  const speedMult = Math.max(1, packRegenMultiplier);
  const effectiveRegenSeconds = Math.max(10, Math.round(GAME_CONFIG.PACK_REGEN_SECONDS / speedMult));
  const initialSeconds = Math.min(status.next_pack_in_seconds, effectiveRegenSeconds);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [instantSnap, setInstantSnap] = useState(true);
  const targetAtMsRef = useRef(Date.now() + initialSeconds * 1000);
  const prevSecondsRef = useRef(initialSeconds);
  const prevSpeedMultRef = useRef(speedMult);

  useEffect(() => {
    const nextSec = Math.min(status.next_pack_in_seconds, effectiveRegenSeconds);
    targetAtMsRef.current = Date.now() + nextSec * 1000;
    setInstantSnap(true);
    prevSecondsRef.current = nextSec;
    setSecondsLeft(nextSec);
  }, [status.next_pack_in_seconds, status.packs_stored, status.last_pack_regen_at, effectiveRegenSeconds]);

  useEffect(() => {
    if (!instantSnap) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setInstantSnap(false));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [instantSnap, secondsLeft]);

  useEffect(() => {
    const prevSpeed = prevSpeedMultRef.current;
    prevSpeedMultRef.current = speedMult;
    if (speedMult > prevSpeed) {
      setInstantSnap(true);
      setSecondsLeft((prev) => {
        const clampedPrev = Math.min(prev, effectiveRegenSeconds);
        targetAtMsRef.current = Date.now() + clampedPrev * 1000;
        prevSecondsRef.current = clampedPrev;
        return clampedPrev;
      });
    }
  }, [speedMult, effectiveRegenSeconds]);

  useEffect(() => {
    if (status.packs_stored >= status.pack_cap) return;

    const syncFromClock = (forceSnap: boolean) => {
      const nextSec = Math.max(0, Math.ceil((targetAtMsRef.current - Date.now()) / 1000));
      if (nextSec <= 0) {
        setInstantSnap(true);
        targetAtMsRef.current = Date.now() + effectiveRegenSeconds * 1000;
        prevSecondsRef.current = effectiveRegenSeconds;
        setSecondsLeft(effectiveRegenSeconds);
        onTimerExpired();
        return;
      }
      if (forceSnap || Math.abs(prevSecondsRef.current - nextSec) > 2) {
        setInstantSnap(true);
      }
      prevSecondsRef.current = nextSec;
      setSecondsLeft(nextSec);
    };

    const id = window.setInterval(() => syncFromClock(false), 1000);
    const onResume = () => {
      if (document.visibilityState === "visible") {
        syncFromClock(true);
      }
    };
    const onFocus = () => syncFromClock(true);
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onFocus);
    };
  }, [status.packs_stored, status.pack_cap, effectiveRegenSeconds, onTimerExpired]);

  const isFull = status.packs_stored >= status.pack_cap;
  const basePacks = Math.min(status.packs_stored, status.pack_cap);
  const extraPacks = Math.max(0, status.packs_stored - status.pack_cap);
  const isBoosted = speedMult > 1;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const progress = isFull ? 1 : 1 - secondsLeft / effectiveRegenSeconds;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clamped);
  const angleRad = clamped * Math.PI * 2 - Math.PI / 2;
  const dotX = 64 + radius * Math.cos(angleRad);
  const dotY = 64 + radius * Math.sin(angleRad);

  const isDinoActive = canPlayDino && playingDino;

  return (
    <section
      className={`relative rounded-2xl border border-white/[0.07] bg-surface-900 transition-all duration-300 ${
        isDinoActive ? "px-4 py-5 sm:px-6 sm:py-6" : "px-4 py-5 sm:px-8 sm:py-7"
      }`}
    >
      {isDinoActive ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black tracking-tight text-white tabular-nums">
                  {basePacks}
                </span>
                <span className="text-sm font-bold text-slate-400 tabular-nums">/ {status.pack_cap}</span>
                {extraPacks > 0 && (
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-xs font-black text-emerald-300 tabular-nums">
                    +{extraPacks}
                  </span>
                )}
              </div>
              <span className="text-xs font-bold text-slate-400">·</span>
              <span className={`font-mono text-xs font-black ${isFull || isBoosted ? "text-emerald-300" : "text-amber-300"}`}>
                {isFull ? t("home.full") : `${t("home.nextPack")}: ${formatTimer(secondsLeft)}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {status.packs_stored >= 1 && (
                <button
                  type="button"
                  disabled={isOpening}
                  onClick={() => {
                    setPlayingDino(false);
                    onOpenOne();
                  }}
                  className="rounded-lg bg-gradient-to-r from-[#d9534f] via-[#df7a3a] to-[#d99b38] px-3.5 py-1.5 text-xs font-extrabold text-surface-950 shadow hover:brightness-110 disabled:opacity-45"
                >
                  {t("home.openPack")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPlayingDino(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-surface-800 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-surface-700 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                {language === "de" ? "Beenden" : "Exit"}
              </button>
            </div>
          </div>

          <PackDinoGame
            packSkin={packSkin}
            language={language}
            isDebugMode={isDebugMode}
            onExit={() => setPlayingDino(false)}
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-[1fr_auto_1fr]">
            <div className="mx-auto max-w-sm space-y-2 text-center lg:mx-0 lg:text-left">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                {t("home.packReady")}
              </p>
              <div className="flex items-baseline justify-center gap-1.5 lg:justify-start">
                <span className="text-5xl font-black tracking-tight text-white tabular-nums">
                  {basePacks}
                </span>
                <span className="text-xl font-bold text-slate-400 tabular-nums">/ {status.pack_cap}</span>
                {extraPacks > 0 && (
                  <span className="ml-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-lg font-black text-emerald-300 tabular-nums">
                    +{extraPacks}
                  </span>
                )}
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
                    className="flex h-12 w-12 items-center justify-center rounded-xl border p-1 shadow-lg"
                    style={
                      packSkin
                        ? { background: `${packSkin.accent}22`, borderColor: `${packSkin.accent}88` }
                        : {
                            background: "linear-gradient(135deg, rgba(249,115,22,0.22), rgba(251,191,36,0.22))",
                            borderColor: "rgba(251,191,36,0.55)",
                          }
                    }
                  >
                    <img
                      src="/app-icon.png"
                      alt="Bommel Gacha"
                      draggable={false}
                      className="h-full w-full rounded-lg object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
                    />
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
                    className={instantSnap ? "transition-none" : "transition-[stroke-dashoffset] duration-500"}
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

          {canPlayDino && (
            <button
              type="button"
              onClick={() => setPlayingDino(true)}
              className="absolute bottom-2 left-3 select-none text-[10px] font-black uppercase tracking-[0.22em] text-slate-500/35 transition hover:text-amber-300"
            >
              PLAY
            </button>
          )}
        </>
      )}
    </section>
  );
}