import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import type { EquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { soundService } from "@/services/soundService";
import { useUiStore } from "@/stores/uiStore";

const HIGH_SCORE_KEY = "bommel_pack_runner_hi";
const HEIGHT_STORAGE_KEY = "bommel_pack_runner_height";
const DEFAULT_ARENA_HEIGHT = 360;
const MIN_ARENA_HEIGHT = 220;
const MAX_ARENA_HEIGHT = 680;
const PACK_W = 40;
const PACK_H = 56;
const GROUND_BOTTOM_PX = 28;
const GRAVITY = 2400;
const JUMP_VELOCITY = 780;
const PUDDLE_JUMP_VELOCITY = 560;
const MIN_JUMP_H_NORMAL = 44;
const MIN_JUMP_H_PUDDLE = 34;

const CARD_VARIANTS = [
  { border: "#facc15", artTop: "#713f12", artBot: "#ca8a04" },
  { border: "#c084fc", artTop: "#3b0764", artBot: "#9333ea" },
  { border: "#38bdf8", artTop: "#0c4a6e", artBot: "#0284c7" },
  { border: "#fb7185", artTop: "#4c0519", artBot: "#e11d48" },
];

interface RunnerObstacle {
  x: number;
  w: number;
  h: number;
  bottomOffset: number;
  kind: "single" | "double" | "tall" | "card";
  cardVariant?: number;
  bobPhase?: number;
}

interface RunnerPuddle {
  x: number;
  w: number;
  phase: number;
}

interface SplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface RunnerStar {
  x: number;
  yRatio: number;
  r: number;
  speedFactor: number;
}

export function PackDinoGame({
  packSkin,
  language,
  isDebugMode = false,
  onExit,
}: {
  packSkin?: EquippedCosmetics["packWrapper"];
  language: "de" | "en";
  isDebugMode?: boolean;
  onExit: () => void;
}) {
  const debugDinoInvincible = useUiStore((s) => s.debugDinoInvincible);
  const invincible = Boolean(isDebugMode && debugDinoInvincible);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const packRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const scoreElRef = useRef<HTMLSpanElement | null>(null);
  const puddleBadgeRef = useRef<HTMLSpanElement | null>(null);
  const hardBannerRef = useRef<HTMLDivElement | null>(null);

  const [gameOver, setGameOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [highScore, setHighScore] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(HIGH_SCORE_KEY));
      return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
    } catch {
      return 0;
    }
  });
  const [runKey, setRunKey] = useState(0);
  const [arenaHeight, setArenaHeight] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(HEIGHT_STORAGE_KEY));
      if (Number.isFinite(saved)) {
        return Math.max(MIN_ARENA_HEIGHT, Math.min(MAX_ARENA_HEIGHT, Math.round(saved)));
      }
    } catch {
    }
    return DEFAULT_ARENA_HEIGHT;
  });
  const [isResizing, setIsResizing] = useState(false);
  const resizeDragRef = useRef<{ active: boolean; startY: number; startH: number }>({
    active: false,
    startY: 0,
    startH: DEFAULT_ARENA_HEIGHT,
  });

  const highScoreRef = useRef(highScore);
  highScoreRef.current = highScore;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const accentRef = useRef(packSkin?.accent ?? "#fbbf24");
  accentRef.current = packSkin?.accent ?? "#fbbf24";
  const invincibleRef = useRef(invincible);
  invincibleRef.current = invincible;

  const gameRef = useRef<{
    status: "playing" | "over";
    y: number;
    vy: number;
    fastDrop: boolean;
    jumpHeld: boolean;
    cutApplied: boolean;
    activeJumpMinH: number;
    activeJumpInPuddle: boolean;
    jumpBufferMs: number;
    hitFlashSec: number;
    groundDist: number;
    speed: number;
    scoreFloat: number;
    lastMilestone: number;
    hardTriggered: boolean;
    hardBannerSec: number;
    spawnInPx: number;
    puddleSpawnInPx: number;
    obstacles: RunnerObstacle[];
    puddles: RunnerPuddle[];
    splashes: SplashDrop[];
    stars: RunnerStar[];
    overAtMs: number;
    width: number;
    height: number;
    packX: number;
  }>({
    status: "playing",
    y: 0,
    vy: 0,
    fastDrop: false,
    jumpHeld: false,
    cutApplied: false,
    activeJumpMinH: MIN_JUMP_H_NORMAL,
    activeJumpInPuddle: false,
    jumpBufferMs: 0,
    hitFlashSec: 0,
    groundDist: 0,
    speed: 335,
    scoreFloat: 0,
    lastMilestone: 0,
    hardTriggered: false,
    hardBannerSec: 0,
    spawnInPx: 400,
    puddleSpawnInPx: 260,
    obstacles: [],
    puddles: [],
    splashes: [],
    stars: [],
    overAtMs: 0,
    width: 720,
    height: 224,
    packX: 92,
  });

  const isPackOverPuddle = (g: typeof gameRef.current): boolean => {
    const pLeft = g.packX + 6;
    const pRight = g.packX + PACK_W - 6;
    for (const pud of g.puddles) {
      if (pRight > pud.x + 6 && pLeft < pud.x + pud.w - 6) {
        return true;
      }
    }
    return false;
  };

  const launchJump = (g: typeof gameRef.current) => {
    const inPuddle = isPackOverPuddle(g);
    g.activeJumpInPuddle = inPuddle;
    g.activeJumpMinH = inPuddle ? MIN_JUMP_H_PUDDLE : MIN_JUMP_H_NORMAL;
    g.vy = inPuddle ? PUDDLE_JUMP_VELOCITY : JUMP_VELOCITY;
    g.cutApplied = false;
    g.fastDrop = false;
    g.jumpBufferMs = 0;
    soundService.playDinoJump();
  };

  const requestJumpStart = () => {
    const g = gameRef.current;
    g.jumpHeld = true;
    if (g.status === "over") {
      if (performance.now() - g.overAtMs > 280) {
        setRunKey((k) => k + 1);
      }
      return;
    }
    if (g.y <= 1) {
      launchJump(g);
    } else {
      g.jumpBufferMs = 110;
    }
  };

  const requestJumpEnd = () => {
    gameRef.current.jumpHeld = false;
  };

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const measureStage = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gameRef.current.width = w;
      gameRef.current.height = h;
      gameRef.current.packX = Math.max(44, Math.min(180, Math.round(w * 0.22)));
    };

    measureStage();

    const wInit = gameRef.current.width;
    const hInit = gameRef.current.height;
    const stars: RunnerStar[] = Array.from({ length: 24 }, (_, i) => ({
      x: ((i * 97) % Math.max(320, wInit)) + Math.random() * 40,
      yRatio: 0.08 + ((i * 37) % 72) / 100,
      r: i % 3 === 0 ? 1.7 : 1.0,
      speedFactor: i % 2 === 0 ? 0.14 : 0.24,
    }));

    gameRef.current = {
      status: "playing",
      y: 0,
      vy: 0,
      fastDrop: false,
      jumpHeld: false,
      cutApplied: false,
      activeJumpMinH: MIN_JUMP_H_NORMAL,
      activeJumpInPuddle: false,
      jumpBufferMs: 0,
      hitFlashSec: 0,
      groundDist: 0,
      speed: 335,
      scoreFloat: 0,
      lastMilestone: 0,
      hardTriggered: false,
      hardBannerSec: 0,
      spawnInPx: Math.max(340, wInit * 0.52),
      puddleSpawnInPx: 260,
      obstacles: [],
      puddles: [],
      splashes: [],
      stars,
      overAtMs: 0,
      width: wInit,
      height: hInit,
      packX: Math.max(44, Math.min(180, Math.round(wInit * 0.22))),
    };

    setGameOver(false);
    setFinalScore(0);
    setIsNewBest(false);
    if (scoreElRef.current) {
      scoreElRef.current.textContent = "00000";
    }
    if (puddleBadgeRef.current) {
      puddleBadgeRef.current.style.opacity = "0";
    }
    if (hardBannerRef.current) {
      hardBannerRef.current.style.opacity = "0";
    }

    const observer = new ResizeObserver(() => measureStage());
    observer.observe(stage);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        if (!e.repeat) requestJumpStart();
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        if (gameRef.current.status === "playing" && gameRef.current.y > 0) {
          gameRef.current.fastDrop = true;
        }
      } else if (e.code === "Escape") {
        e.preventDefault();
        onExitRef.current();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        requestJumpEnd();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", requestJumpEnd);

    let prevTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const g = gameRef.current;
      const w = g.width;
      const h = g.height;
      const groundY = h - GROUND_BOTTOM_PX;

      if (g.status === "playing") {
        const currentScore = Math.floor(g.scoreFloat);
        const isHardMode = currentScore >= 1000;
        const accel = isHardMode ? 19.5 : 10.5;
        const maxSpeed = isHardMode ? 880 : 620;
        g.speed = Math.min(maxSpeed, g.speed + dt * accel);

        const stepDx = g.speed * dt;
        g.groundDist += stepDx;
        g.scoreFloat += dt * (g.speed / (isHardMode ? 24 : 28));

        const intScore = Math.floor(g.scoreFloat);
        if (scoreElRef.current) {
          scoreElRef.current.textContent = String(intScore).padStart(5, "0");
        }
        if (intScore >= 1000 && !g.hardTriggered) {
          g.hardTriggered = true;
          g.hardBannerSec = 2.6;
          g.puddleSpawnInPx = 140;
          soundService.playDinoPoint();
        }
        if (g.hardBannerSec > 0) {
          g.hardBannerSec = Math.max(0, g.hardBannerSec - dt);
        }
        if (hardBannerRef.current) {
          hardBannerRef.current.style.opacity = g.hardBannerSec > 0 ? "1" : "0";
        }
        if (g.hitFlashSec > 0) {
          g.hitFlashSec = Math.max(0, g.hitFlashSec - dt);
        }

        const milestone = Math.floor(intScore / 100);
        if (milestone > g.lastMilestone && intScore >= 100) {
          g.lastMilestone = milestone;
          soundService.playDinoPoint();
        }

        if (g.jumpBufferMs > 0) {
          g.jumpBufferMs = Math.max(0, g.jumpBufferMs - dt * 1000);
        }

        if (g.y > 0 || g.vy > 0) {
          if (!g.cutApplied && !g.jumpHeld && g.vy > 70 && g.y >= g.activeJumpMinH) {
            g.vy = 70;
            g.cutApplied = true;
          }
          const baseGrav = g.activeJumpInPuddle && g.vy > 0 ? GRAVITY * 1.08 : GRAVITY;
          const effectiveGrav = g.fastDrop ? GRAVITY * 2.5 : baseGrav;
          g.vy -= effectiveGrav * dt;
          g.y += g.vy * dt;
          if (g.y <= 0) {
            g.y = 0;
            g.vy = 0;
            g.fastDrop = false;
            g.cutApplied = false;
            g.activeJumpInPuddle = false;
            if (g.jumpBufferMs > 0) {
              launchJump(g);
            }
          }
        }

        for (const s of g.stars) {
          s.x -= stepDx * s.speedFactor;
          if (s.x < -8) {
            s.x = w + 12 + Math.random() * 40;
          }
        }

        if (intScore >= 1000) {
          g.puddleSpawnInPx -= stepDx;
          if (g.puddleSpawnInPx <= 0) {
            const pWidth = 132 + Math.round(Math.random() * 76);
            const pX = w + 30;
            g.puddles.push({ x: pX, w: pWidth, phase: Math.random() * 6.28 });
            g.puddleSpawnInPx = pWidth + 280 + Math.random() * 260;
          }
        }

        for (let i = g.puddles.length - 1; i >= 0; i -= 1) {
          const pud = g.puddles[i];
          pud.x -= stepDx;
          pud.phase += dt * 4;
          if (pud.x + pud.w < -40) {
            g.puddles.splice(i, 1);
          }
        }

        const groundedInPuddle = g.y <= 2 && isPackOverPuddle(g);
        if (puddleBadgeRef.current) {
          puddleBadgeRef.current.style.opacity = groundedInPuddle || g.activeJumpInPuddle ? "1" : "0";
        }
        if (groundedInPuddle && Math.random() < 0.45) {
          g.splashes.push({
            x: g.packX + 8 + Math.random() * (PACK_W - 16),
            y: 3,
            vx: -g.speed * 0.25 + (Math.random() - 0.5) * 70,
            vy: 85 + Math.random() * 90,
            life: 0.35,
          });
        }
        for (let i = g.splashes.length - 1; i >= 0; i -= 1) {
          const sp = g.splashes[i];
          sp.life -= dt;
          sp.vy -= 520 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          if (sp.life <= 0 || sp.y < 0) {
            g.splashes.splice(i, 1);
          }
        }

        g.spawnInPx -= stepDx;
        if (g.spawnInPx <= 0) {
          const spawnX = w + 24;
          const nearPuddle = g.puddles.some(
            (pud) => spawnX >= pud.x - 45 && spawnX <= pud.x + pud.w + 115,
          );
          const airChance = isHardMode ? 0.32 : 0.22;
          const allowAirCard = intScore >= 240 && Math.random() < airChance;
          let obs: RunnerObstacle;
          if (allowAirCard) {
            obs = {
              x: spawnX,
              w: 24,
              h: 32,
              bottomOffset: nearPuddle ? 16 : Math.random() < 0.5 ? 42 : 16,
              kind: "card",
              cardVariant: Math.floor(Math.random() * CARD_VARIANTS.length),
              bobPhase: Math.random() * 6.28,
            };
          } else {
            const roll = Math.random();
            if (nearPuddle || roll < 0.42) {
              obs = { x: spawnX, w: 20, h: 35, bottomOffset: 0, kind: "single" };
            } else if (roll < 0.76) {
              obs = { x: spawnX, w: 38, h: 34, bottomOffset: 0, kind: "double" };
            } else {
              obs = { x: spawnX, w: 24, h: 48, bottomOffset: 0, kind: "tall" };
            }
          }
          g.obstacles.push(obs);
          const minGapFactor = isHardMode ? 0.5 : 0.62;
          const randGapFactor = isHardMode ? 0.38 : 0.54;
          const minGap = Math.max(isHardMode ? 195 : 220, g.speed * minGapFactor);
          const randGap = Math.random() * Math.max(120, g.speed * randGapFactor);
          g.spawnInPx = minGap + randGap;
        }

        for (let i = g.obstacles.length - 1; i >= 0; i -= 1) {
          const o = g.obstacles[i];
          const cardFactor = isHardMode ? 1.2 : 1.12;
          o.x -= stepDx * (o.kind === "card" ? cardFactor : 1);
          if (o.kind === "card") {
            o.bobPhase = (o.bobPhase ?? 0) + dt * 6;
          }
          if (o.x + o.w < -40) {
            g.obstacles.splice(i, 1);
          }
        }

        const pLeft = g.packX + 7;
        const pRight = g.packX + PACK_W - 7;
        const pBottom = g.y + 4;
        const pTop = g.y + PACK_H - 5;

        for (const o of g.obstacles) {
          const bobShift = o.kind === "card" ? Math.sin(o.bobPhase ?? 0) * 3 : 0;
          const oLeft = o.x + 3;
          const oRight = o.x + o.w - 3;
          const oBottom = o.bottomOffset + bobShift + 3;
          const oTop = o.bottomOffset + bobShift + o.h - 3;

          if (pRight > oLeft && pLeft < oRight && pTop > oBottom && pBottom < oTop) {
            if (invincibleRef.current) {
              g.hitFlashSec = 0.25;
            } else {
              g.status = "over";
              g.overAtMs = performance.now();
              g.jumpHeld = false;
              soundService.playDinoHit();
              const finalInt = Math.floor(g.scoreFloat);
              setFinalScore(finalInt);
              if (finalInt > highScoreRef.current) {
                setIsNewBest(true);
                setHighScore(finalInt);
                try {
                  localStorage.setItem(HIGH_SCORE_KEY, String(finalInt));
                } catch {
                }
              }
              setGameOver(true);
              break;
            }
          }
        }
      }

      ctx.clearRect(0, 0, w, h);

      const starSkyH = Math.max(40, groundY - 22);
      for (const s of g.stars) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.22)";
        ctx.beginPath();
        ctx.arc(s.x, 10 + s.yRatio * starSkyH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(w, groundY);
      ctx.stroke();

      ctx.fillStyle = "rgba(148, 163, 184, 0.26)";
      const dashSpacing = 44;
      const startDash = -(g.groundDist % dashSpacing);
      for (let gx = startDash; gx < w; gx += dashSpacing) {
        ctx.fillRect(gx, groundY + 7, 14, 2);
        ctx.fillRect(gx + 22, groundY + 13, 6, 2);
      }

      for (const pud of g.puddles) {
        const grad = ctx.createLinearGradient(pud.x, groundY - 4, pud.x, groundY + 8);
        grad.addColorStop(0, "rgba(56, 189, 248, 0.78)");
        grad.addColorStop(1, "rgba(14, 116, 144, 0.85)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(pud.x, groundY - 3, pud.w, 9, 4.5);
        ctx.fill();

        ctx.fillStyle = "rgba(186, 230, 253, 0.75)";
        ctx.fillRect(pud.x + 8, groundY - 3, Math.max(12, pud.w - 16), 2);

        const rippleOffset = Math.sin(pud.phase) * 6;
        ctx.fillStyle = "rgba(224, 242, 254, 0.45)";
        ctx.fillRect(pud.x + 18 + rippleOffset, groundY + 1, Math.min(28, pud.w * 0.22), 1.5);
        if (pud.w > 110) {
          ctx.fillRect(pud.x + pud.w * 0.58 - rippleOffset, groundY + 2, 22, 1.5);
        }
      }

      for (const sp of g.splashes) {
        ctx.fillStyle = `rgba(125, 211, 252, ${Math.min(1, sp.life * 2.5).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sp.x, groundY - sp.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const o of g.obstacles) {
        const bobShift = o.kind === "card" ? Math.sin(o.bobPhase ?? 0) * 3 : 0;
        const oy = groundY - o.bottomOffset - bobShift - o.h;
        if (o.kind === "card") {
          const palette = CARD_VARIANTS[(o.cardVariant ?? 0) % CARD_VARIANTS.length];
          const cx = o.x + o.w / 2;
          const cy = oy + o.h / 2;

          ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(o.x + o.w + 3, oy + 7);
          ctx.lineTo(o.x + o.w + 15, oy + 7);
          ctx.moveTo(o.x + o.w + 5, oy + 16);
          ctx.lineTo(o.x + o.w + 19, oy + 16);
          ctx.moveTo(o.x + o.w + 2, oy + 24);
          ctx.lineTo(o.x + o.w + 12, oy + 24);
          ctx.stroke();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-0.16);
          const cw = o.w;
          const ch = o.h;
          const lx = -cw / 2;
          const ty = -ch / 2;

          ctx.fillStyle = "#131624";
          ctx.beginPath();
          ctx.roundRect(lx, ty, cw, ch, 3.5);
          ctx.fill();

          const artGrad = ctx.createLinearGradient(lx, ty + 3, lx, ty + ch - 10);
          artGrad.addColorStop(0, palette.artTop);
          artGrad.addColorStop(1, palette.artBot);
          ctx.fillStyle = artGrad;
          ctx.beginPath();
          ctx.roundRect(lx + 2.5, ty + 3, cw - 5, ch - 13, 2);
          ctx.fill();

          ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
          ctx.beginPath();
          ctx.moveTo(lx + 4, ty + 14);
          ctx.lineTo(lx + 11, ty + 3.5);
          ctx.lineTo(lx + 15, ty + 3.5);
          ctx.lineTo(lx + 8, ty + 14);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = "#fbbf24";
          ctx.fillRect(lx + 3.5, ty + 4, 4.5, 2.5);

          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.fillRect(lx + 3, ty + ch - 7.5, cw - 8, 2);
          ctx.fillStyle = palette.border;
          ctx.fillRect(lx + 3, ty + ch - 4.2, cw - 6, 1.8);

          ctx.strokeStyle = palette.border;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(lx, ty, cw, ch, 3.5);
          ctx.stroke();
          ctx.restore();
        } else if (o.kind === "double") {
          ctx.fillStyle = "#10b981";
          ctx.fillRect(o.x + 4, oy + 4, 10, o.h - 4);
          ctx.fillRect(o.x, oy + 12, 4, 10);
          ctx.fillRect(o.x + 14, oy + 9, 4, 11);
          ctx.fillRect(o.x + 23, oy, 10, o.h);
          ctx.fillRect(o.x + 19, oy + 10, 4, 10);
          ctx.fillRect(o.x + 33, oy + 14, 4, 10);
          ctx.fillStyle = accentRef.current;
          ctx.fillRect(o.x + 7, oy + 7, 3, 10);
          ctx.fillRect(o.x + 26, oy + 4, 3, 12);
        } else {
          ctx.fillStyle = o.kind === "tall" ? "#22d3ee" : "#34d399";
          const midW = o.kind === "tall" ? 10 : 8;
          const midX = o.x + (o.w - midW) / 2;
          ctx.fillRect(midX, oy, midW, o.h);
          ctx.fillRect(o.x, oy + 11, (o.w - midW) / 2, 11);
          ctx.fillRect(midX + midW, oy + 8, (o.w - midW) / 2, 12);
          ctx.fillStyle = "rgba(255,255,255,0.28)";
          ctx.fillRect(midX + 2, oy + 4, 2, o.h - 8);
        }
      }

      const packEl = packRef.current;
      if (packEl) {
        const bob = g.status === "playing" && g.y === 0 ? Math.sin(g.groundDist * 0.08) * 1.8 : 0;
        const tilt = g.y > 0 ? Math.max(-14, Math.min(12, -g.vy * 0.015)) : Math.sin(g.groundDist * 0.08) * 3;
        const posY = -(g.y + bob);
        packEl.style.transform = `translate3d(${g.packX}px, ${posY.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;
        packEl.style.opacity = g.hitFlashSec > 0 ? "0.45" : "1";
      }

      const shadowEl = shadowRef.current;
      if (shadowEl) {
        const ratio = Math.max(0.35, 1 - g.y / 140);
        shadowEl.style.transform = `translate3d(${g.packX}px, 0, 0) scaleX(${ratio.toFixed(2)})`;
        shadowEl.style.opacity = String((0.5 * ratio).toFixed(2));
      }

      if (g.status === "playing") {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", requestJumpEnd);
    };
  }, [runKey]);

  const packGradient =
    packSkin?.gradient ?? "linear-gradient(180deg, #3b373b 0%, #262328 55%, #1a181c 100%)";
  const packBorder = packSkin?.border ?? "rgba(255,255,255,0.22)";
  const packAccent = packSkin?.accent ?? "#fbbf24";

  return (
    <div className="w-full space-y-1.5">
      <div
        ref={stageRef}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          requestJumpStart();
        }}
        onPointerUp={requestJumpEnd}
        onPointerCancel={requestJumpEnd}
        onPointerLeave={requestJumpEnd}
        style={{ height: `${arenaHeight}px` }}
        className="relative w-full cursor-pointer select-none overflow-hidden rounded-xl border border-white/10 bg-[#090b10] shadow-inner touch-manipulation"
      >
      <canvas ref={canvasRef} className="pointer-events-none block h-full w-full" />

      <div
        ref={shadowRef}
        className="pointer-events-none absolute rounded-full bg-black blur-[2px]"
        style={{
          bottom: `${GROUND_BOTTOM_PX - 3}px`,
          left: 0,
          width: `${PACK_W}px`,
          height: "6px",
        }}
      />

      <div
        ref={packRef}
        className="pointer-events-none absolute left-0 flex flex-col items-center justify-between overflow-hidden rounded-[5px] border px-1 py-1.5 shadow-lg will-change-transform"
        style={{
          bottom: `${GROUND_BOTTOM_PX}px`,
          width: `${PACK_W}px`,
          height: `${PACK_H}px`,
          background: packGradient,
          borderColor: packBorder,
          boxShadow: `0 0 14px ${packAccent}44`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1 opacity-55"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, rgba(255,255,255,0.5) 0 1.5px, transparent 1.5px 4px)",
          }}
        />
        <span
          className="mt-0.5 text-[4.5px] font-black uppercase tracking-wider"
          style={{ color: packAccent }}
        >
          BOMMEL
        </span>
        <div
          className="flex h-5 w-5 items-center justify-center rounded border p-0.5"
          style={{ background: `${packAccent}22`, borderColor: `${packAccent}88` }}
        >
          <img
            src="/app-icon.png"
            alt=""
            draggable={false}
            className="h-full w-full rounded-sm object-contain drop-shadow"
          />
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1 opacity-55"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, rgba(255,255,255,0.5) 0 1.5px, transparent 1.5px 4px)",
          }}
        />
      </div>

      <div className="pointer-events-none absolute right-3 top-2.5 flex items-center gap-2.5 font-mono text-xs font-extrabold">
        {invincible && (
          <span className="rounded border border-fuchsia-400/55 bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-black text-fuchsia-200">
            GOD MODE
          </span>
        )}
        <span
          ref={puddleBadgeRef}
          className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 transition-opacity duration-150"
          style={{ opacity: 0 }}
        >
          {language === "de" ? "PFÜTZE (-SPRUNG)" : "PUDDLE (-JUMP)"}
        </span>
        {highScore > 0 && (
          <span className="text-slate-400">HI {String(highScore).padStart(5, "0")}</span>
        )}
        <span ref={scoreElRef} className="text-amber-300">
          00000
        </span>
      </div>

      <div className="pointer-events-none absolute left-3 top-2.5 text-[10px] font-bold text-slate-500">
        {language === "de" ? "Leertaste / Halten = Sprunghöhe" : "Space / Hold = Jump Height"}
      </div>

      <div
        ref={hardBannerRef}
        className="pointer-events-none absolute left-1/2 top-9 -translate-x-1/2 rounded-full border border-rose-400/50 bg-rose-500/20 px-3 py-0.5 font-mono text-[10px] font-black uppercase tracking-widest text-rose-200 transition-opacity duration-300"
        style={{ opacity: 0 }}
      >
        {language === "de" ? "1.000+ SCHWERER MODUS · PFÜTZEN!" : "1,000+ HARD MODE · PUDDLES!"}
      </div>

      {gameOver && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center backdrop-blur-[2px]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-black tracking-[0.2em] text-rose-300">
              GAME OVER
            </span>
            {isNewBest && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
                {language === "de" ? "NEUER REKORD!" : "NEW BEST!"}
              </span>
            )}
          </div>
          <p className="font-mono text-xs font-bold text-slate-200">
            Score: {finalScore} · Best: {highScore}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-surface-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {language === "de" ? "Nochmal" : "Retry"}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-surface-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-surface-700"
            >
              <X className="h-3.5 w-3.5" />
              {language === "de" ? "Schließen" : "Close"}
            </button>
          </div>
        </div>
      )}
    </div>

      <div
        role="separator"
        aria-orientation="horizontal"
        title={language === "de" ? "Ziehen zum Vergrößern/Verkleinern · Doppelklick = Standard" : "Drag to resize height · Double-click to reset"}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          resizeDragRef.current = {
            active: true,
            startY: e.clientY,
            startH: arenaHeight,
          };
          setIsResizing(true);
        }}
        onPointerMove={(e) => {
          if (!resizeDragRef.current.active) return;
          const nextH = Math.max(
            MIN_ARENA_HEIGHT,
            Math.min(MAX_ARENA_HEIGHT, Math.round(resizeDragRef.current.startH + (e.clientY - resizeDragRef.current.startY))),
          );
          setArenaHeight(nextH);
        }}
        onPointerUp={(e) => {
          if (!resizeDragRef.current.active) return;
          resizeDragRef.current.active = false;
          setIsResizing(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          try {
            localStorage.setItem(HEIGHT_STORAGE_KEY, String(arenaHeight));
          } catch {
          }
        }}
        onPointerCancel={() => {
          resizeDragRef.current.active = false;
          setIsResizing(false);
        }}
        onDoubleClick={() => {
          setArenaHeight(DEFAULT_ARENA_HEIGHT);
          try {
            localStorage.setItem(HEIGHT_STORAGE_KEY, String(DEFAULT_ARENA_HEIGHT));
          } catch {
          }
        }}
        className="group flex h-4 w-full cursor-ns-resize select-none items-center justify-center rounded-md transition hover:bg-white/[0.04]"
      >
        <div className="flex items-center gap-2">
          <span
            className={`h-1 w-14 rounded-full transition ${
              isResizing ? "bg-amber-400" : "bg-white/20 group-hover:bg-amber-300/75"
            }`}
          />
          {isResizing && (
            <span className="font-mono text-[10px] font-bold text-amber-300">{arenaHeight}px</span>
          )}
        </div>
      </div>
    </div>
  );
}
