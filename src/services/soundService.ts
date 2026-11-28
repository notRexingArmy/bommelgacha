import { useUiStore } from "@/stores/uiStore";

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

function getGainScale(): number {
  const { soundEnabled, soundVolume } = useUiStore.getState();
  if (!soundEnabled || soundVolume <= 0) return 0;
  return (soundVolume / 100) * 0.25;
}

function playTone(freq: number, duration: number, type: OscillatorType = "sine", delay = 0, forceVolume?: number) {
  const scale = forceVolume !== undefined ? (forceVolume / 100) * 0.25 : getGainScale();
  if (scale <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;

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
}

export const soundService = {
  playPackTear() {
    playTone(220, 0.12, "triangle", 0);
    playTone(330, 0.14, "triangle", 0.08);
    playTone(480, 0.18, "sine", 0.16);
  },
  playCardFlip() {
    playTone(540, 0.08, "sine", 0);
  },
  playRareReveal() {
    playTone(523.25, 0.18, "triangle", 0);
    playTone(659.25, 0.2, "triangle", 0.1);
    playTone(783.99, 0.25, "sine", 0.2);
    playTone(1046.5, 0.4, "sine", 0.32);
  },
  playMythicalReveal() {
    playTone(261.63, 0.25, "sawtooth", 0);
    playTone(392.0, 0.25, "triangle", 0.12);
    playTone(523.25, 0.3, "triangle", 0.24);
    playTone(659.25, 0.35, "sine", 0.36);
    playTone(1046.5, 0.6, "sine", 0.5);
  },
  playTestSound(volumeOverride?: number) {
    const vol = volumeOverride ?? useUiStore.getState().soundVolume;
    const effective = Math.max(5, vol);
    playTone(440, 0.12, "sine", 0, effective);
    playTone(659.25, 0.18, "sine", 0.1, effective);
  },
};