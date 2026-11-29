export const PACK_ANIMATION_CONFIG = {
  SPEED_MULTIPLIER: 0.65,
  OPEN_ALL_TEAR_MS: 950,
  SINGLE_SLICE_MS: 1050,
  SINGLE_FLY_MS: 1150,
  FIRST_CARD_FLIP_DELAY_MS: 700,
  NORMAL_CARD_FLIP_DELAY_MS: 1200,
  RARE_CARD_FLIP_DELAY_MS: 1550,
  DONE_SETTLE_MS: 450,
  CARD_FLIP_TRANSITION_MS: 700,
  CSS_PACK_TEAR_MS: 950,
  CSS_FOIL_RIP_MS: 850,
  CSS_PACK_DROP_MS: 900,
  CSS_PACK_DROP_DELAY_MS: 250,
  CSS_PACK_BURST_MS: 900,
  CSS_CARD_FLY_MS: 780,
  CSS_CARD_FLY_STAGGER_MS: 160,
  CSS_CARD_REVEAL_MS: 450,
  CSS_RARE_FLASH_MS: 1100,
  CSS_SPOTLIGHT_POP_MS: 750,
} as const;

export function scaledPackMs(ms: number): number {
  return Math.max(40, Math.round(ms * PACK_ANIMATION_CONFIG.SPEED_MULTIPLIER));
}

export function getPackAnimationCssVars(): Record<string, string> {
  const s = scaledPackMs;
  const stagger = s(PACK_ANIMATION_CONFIG.CSS_CARD_FLY_STAGGER_MS);
  return {
    "--pack-tear-dur": `${s(PACK_ANIMATION_CONFIG.CSS_PACK_TEAR_MS)}ms`,
    "--foil-rip-dur": `${s(PACK_ANIMATION_CONFIG.CSS_FOIL_RIP_MS)}ms`,
    "--pack-drop-dur": `${s(PACK_ANIMATION_CONFIG.CSS_PACK_DROP_MS)}ms`,
    "--pack-drop-delay": `${s(PACK_ANIMATION_CONFIG.CSS_PACK_DROP_DELAY_MS)}ms`,
    "--pack-burst-dur": `${s(PACK_ANIMATION_CONFIG.CSS_PACK_BURST_MS)}ms`,
    "--card-fly-dur": `${s(PACK_ANIMATION_CONFIG.CSS_CARD_FLY_MS)}ms`,
    "--card-fly-delay-1": `${stagger}ms`,
    "--card-fly-delay-2": `${stagger * 2}ms`,
    "--card-reveal-dur": `${s(PACK_ANIMATION_CONFIG.CSS_CARD_REVEAL_MS)}ms`,
    "--rare-flash-dur": `${s(PACK_ANIMATION_CONFIG.CSS_RARE_FLASH_MS)}ms`,
    "--spotlight-pop-dur": `${s(PACK_ANIMATION_CONFIG.CSS_SPOTLIGHT_POP_MS)}ms`,
  };
}
