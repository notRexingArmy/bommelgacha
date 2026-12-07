import { useUiStore } from "@/stores/uiStore";

export type SoundThemeId =
  | "default"
  | "chiptune"
  | "crystal"
  | "synthwave"
  | "arcade"
  | "orchestral"
  | "lofi"
  | "cyberpunk"
  | "zen";

let audioCtx: AudioContext | null = null;
let activeSoundTheme: SoundThemeId = "default";

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

if (typeof window !== "undefined") {
  const unlockAudio = () => {
    const ctx = getCtx();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
  window.addEventListener("keydown", unlockAudio, { once: true, passive: true });
}

function getGainScale(): number {
  const { soundEnabled, soundVolume } = useUiStore.getState();
  if (!soundEnabled || soundVolume <= 0) return 0;
  return (soundVolume / 100) * 0.25;
}

function playTone(freq: number, duration: number, type: OscillatorType = "sine", delay = 0, forceVolume?: number) {
  const scale = forceVolume !== undefined ? (forceVolume / 100) * 0.25 : getGainScale();
  if (scale <= 0) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;

    const schedule = () => {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, scale), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  } catch {
    return;
  }
}

function playTearForTheme(theme: SoundThemeId, forceVolume?: number) {
  if (theme === "chiptune") {
    playTone(330, 0.08, "square", 0, forceVolume);
    playTone(440, 0.08, "square", 0.06, forceVolume);
    playTone(660, 0.12, "square", 0.12, forceVolume);
    return;
  }
  if (theme === "crystal") {
    playTone(880, 0.16, "sine", 0, forceVolume);
    playTone(1174.66, 0.18, "sine", 0.07, forceVolume);
    playTone(1567.98, 0.24, "triangle", 0.14, forceVolume);
    return;
  }
  if (theme === "synthwave") {
    playTone(196, 0.14, "sawtooth", 0, forceVolume);
    playTone(293.66, 0.16, "sawtooth", 0.08, forceVolume);
    playTone(587.33, 0.22, "triangle", 0.16, forceVolume);
    return;
  }
  if (theme === "arcade") {
    playTone(523.25, 0.06, "square", 0, forceVolume);
    playTone(659.25, 0.06, "square", 0.05, forceVolume);
    playTone(783.99, 0.07, "square", 0.1, forceVolume);
    playTone(1046.5, 0.14, "triangle", 0.15, forceVolume);
    return;
  }
  if (theme === "orchestral") {
    playTone(196, 0.22, "triangle", 0, forceVolume);
    playTone(261.63, 0.24, "triangle", 0.04, forceVolume);
    playTone(329.63, 0.26, "sine", 0.09, forceVolume);
    playTone(392.0, 0.32, "triangle", 0.15, forceVolume);
    return;
  }
  if (theme === "lofi") {
    playTone(261.63, 0.24, "sine", 0, forceVolume);
    playTone(329.63, 0.24, "sine", 0.05, forceVolume);
    playTone(392.0, 0.26, "sine", 0.1, forceVolume);
    playTone(493.88, 0.3, "triangle", 0.15, forceVolume);
    return;
  }
  if (theme === "cyberpunk") {
    playTone(146.83, 0.11, "sawtooth", 0, forceVolume);
    playTone(220.0, 0.12, "square", 0.05, forceVolume);
    playTone(440.0, 0.14, "sawtooth", 0.1, forceVolume);
    playTone(659.25, 0.2, "sawtooth", 0.16, forceVolume);
    return;
  }
  if (theme === "zen") {
    playTone(523.25, 0.32, "sine", 0, forceVolume);
    playTone(659.25, 0.35, "sine", 0.1, forceVolume);
    playTone(783.99, 0.45, "sine", 0.2, forceVolume);
    return;
  }
  playTone(220, 0.12, "triangle", 0, forceVolume);
  playTone(330, 0.14, "triangle", 0.08, forceVolume);
  playTone(480, 0.18, "sine", 0.16, forceVolume);
}

function playFlipForTheme(theme: SoundThemeId, forceVolume?: number) {
  if (theme === "chiptune") {
    playTone(720, 0.06, "square", 0, forceVolume);
    return;
  }
  if (theme === "crystal") {
    playTone(1318.5, 0.12, "sine", 0, forceVolume);
    return;
  }
  if (theme === "synthwave") {
    playTone(440, 0.09, "sawtooth", 0, forceVolume);
    return;
  }
  if (theme === "arcade") {
    playTone(987.77, 0.055, "square", 0, forceVolume);
    playTone(1318.51, 0.09, "square", 0.045, forceVolume);
    return;
  }
  if (theme === "orchestral") {
    playTone(392.0, 0.12, "triangle", 0, forceVolume);
    playTone(587.33, 0.14, "sine", 0.03, forceVolume);
    return;
  }
  if (theme === "lofi") {
    playTone(311.13, 0.12, "sine", 0, forceVolume);
    return;
  }
  if (theme === "cyberpunk") {
    playTone(880, 0.05, "sawtooth", 0, forceVolume);
    playTone(440, 0.08, "square", 0.035, forceVolume);
    return;
  }
  if (theme === "zen") {
    playTone(1046.5, 0.22, "sine", 0, forceVolume);
    return;
  }
  playTone(540, 0.08, "sine", 0, forceVolume);
}

function playMythicalForTheme(theme: SoundThemeId, forceVolume?: number) {
  if (theme === "chiptune") {
    playTone(523.25, 0.12, "square", 0, forceVolume);
    playTone(659.25, 0.12, "square", 0.1, forceVolume);
    playTone(783.99, 0.14, "square", 0.2, forceVolume);
    playTone(1046.5, 0.35, "square", 0.3, forceVolume);
    return;
  }
  if (theme === "crystal") {
    playTone(587.33, 0.22, "sine", 0, forceVolume);
    playTone(880, 0.24, "sine", 0.1, forceVolume);
    playTone(1174.66, 0.28, "sine", 0.2, forceVolume);
    playTone(1760, 0.5, "sine", 0.32, forceVolume);
    return;
  }
  if (theme === "synthwave") {
    playTone(220, 0.22, "sawtooth", 0, forceVolume);
    playTone(329.63, 0.24, "sawtooth", 0.1, forceVolume);
    playTone(440, 0.28, "sawtooth", 0.2, forceVolume);
    playTone(659.25, 0.45, "triangle", 0.32, forceVolume);
    return;
  }
  if (theme === "arcade") {
    playTone(523.25, 0.09, "square", 0, forceVolume);
    playTone(659.25, 0.09, "square", 0.07, forceVolume);
    playTone(783.99, 0.09, "square", 0.14, forceVolume);
    playTone(1046.5, 0.12, "square", 0.21, forceVolume);
    playTone(1567.98, 0.36, "triangle", 0.3, forceVolume);
    return;
  }
  if (theme === "orchestral") {
    playTone(130.81, 0.35, "triangle", 0, forceVolume);
    playTone(261.63, 0.3, "triangle", 0.06, forceVolume);
    playTone(329.63, 0.3, "triangle", 0.14, forceVolume);
    playTone(392.0, 0.35, "triangle", 0.22, forceVolume);
    playTone(523.25, 0.45, "sine", 0.3, forceVolume);
    playTone(783.99, 0.65, "sine", 0.4, forceVolume);
    return;
  }
  if (theme === "lofi") {
    playTone(261.63, 0.32, "sine", 0, forceVolume);
    playTone(329.63, 0.34, "sine", 0.08, forceVolume);
    playTone(392.0, 0.36, "sine", 0.16, forceVolume);
    playTone(493.88, 0.4, "sine", 0.24, forceVolume);
    playTone(587.33, 0.55, "triangle", 0.32, forceVolume);
    return;
  }
  if (theme === "cyberpunk") {
    playTone(110.0, 0.24, "sawtooth", 0, forceVolume);
    playTone(220.0, 0.22, "sawtooth", 0.08, forceVolume);
    playTone(440.0, 0.25, "square", 0.16, forceVolume);
    playTone(659.25, 0.28, "sawtooth", 0.24, forceVolume);
    playTone(880.0, 0.48, "sawtooth", 0.32, forceVolume);
    return;
  }
  if (theme === "zen") {
    playTone(523.25, 0.4, "sine", 0, forceVolume);
    playTone(659.25, 0.45, "sine", 0.12, forceVolume);
    playTone(783.99, 0.5, "sine", 0.24, forceVolume);
    playTone(1046.5, 0.6, "sine", 0.36, forceVolume);
    playTone(1318.51, 0.75, "sine", 0.48, forceVolume);
    return;
  }
  playTone(261.63, 0.25, "sawtooth", 0, forceVolume);
  playTone(392.0, 0.25, "triangle", 0.12, forceVolume);
  playTone(523.25, 0.3, "triangle", 0.24, forceVolume);
  playTone(659.25, 0.35, "sine", 0.36, forceVolume);
  playTone(1046.5, 0.6, "sine", 0.5, forceVolume);
}

export const soundService = {
  setActiveSoundTheme(theme: SoundThemeId) {
    activeSoundTheme = theme;
  },
  previewSoundTheme(theme: SoundThemeId) {
    const vol = Math.max(20, useUiStore.getState().soundVolume);
    playMythicalForTheme(theme, vol);
  },
  previewSoundThemeEffect(theme: SoundThemeId, kind: "tear" | "flip" | "mythical") {
    const vol = Math.max(20, useUiStore.getState().soundVolume);
    if (kind === "tear") playTearForTheme(theme, vol);
    else if (kind === "flip") playFlipForTheme(theme, vol);
    else playMythicalForTheme(theme, vol);
  },
  playPackTear() {
    playTearForTheme(activeSoundTheme);
  },
  playSliceTick(progress: number) {
    const baseFreq =
      activeSoundTheme === "crystal"
        ? 900
        : activeSoundTheme === "zen"
          ? 760
          : activeSoundTheme === "arcade"
            ? 660
            : activeSoundTheme === "synthwave" || activeSoundTheme === "cyberpunk"
              ? 360
              : activeSoundTheme === "lofi"
                ? 420
                : 520;
    const oscType: OscillatorType =
      activeSoundTheme === "arcade" || activeSoundTheme === "chiptune"
        ? "square"
        : activeSoundTheme === "cyberpunk"
          ? "sawtooth"
          : activeSoundTheme === "lofi" || activeSoundTheme === "zen" || activeSoundTheme === "crystal"
            ? "sine"
            : "triangle";
    const freq = baseFreq + Math.min(100, Math.max(0, progress)) * 3.5;
    playTone(freq, 0.045, oscType, 0);
  },
  playCaseTick(pitchBoost = 0) {
    playTone(760 + pitchBoost, 0.024, "triangle", 0);
  },
  playDinoJump() {
    playTone(340, 0.05, "square", 0);
    playTone(540, 0.06, "triangle", 0.03);
  },
  playDinoPoint() {
    playTone(784, 0.07, "square", 0);
    playTone(1046.5, 0.11, "square", 0.07);
  },
  playDinoHit() {
    playTone(150, 0.12, "sawtooth", 0);
    playTone(95, 0.16, "triangle", 0.05);
  },
  playCardFlip() {
    playFlipForTheme(activeSoundTheme);
  },
  playRareReveal() {
    playTone(523.25, 0.18, "triangle", 0);
    playTone(659.25, 0.2, "triangle", 0.1);
    playTone(783.99, 0.25, "sine", 0.2);
    playTone(1046.5, 0.4, "sine", 0.32);
  },
  playMythicalReveal() {
    playMythicalForTheme(activeSoundTheme);
  },
  playSecretFakeoutSting() {
    playTone(145, 0.14, "sawtooth", 0);
    playTone(108, 0.16, "square", 0.04);
    playTone(220, 0.45, "sawtooth", 0.14);
    playTone(329.63, 0.55, "triangle", 0.18);
    playTone(493.88, 0.65, "sine", 0.24);
    playTone(739.99, 0.75, "sine", 0.32);
    playTone(987.77, 0.9, "sine", 0.42);
  },
  playTestSound(volumeOverride?: number) {
    const vol = volumeOverride ?? useUiStore.getState().soundVolume;
    const effective = Math.max(5, vol);
    playTone(440, 0.12, "sine", 0, effective);
    playTone(659.25, 0.18, "sine", 0.1, effective);
  },
};
