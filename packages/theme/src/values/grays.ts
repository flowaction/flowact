import type { Oklch } from '../color/oklch.ts';

/** Neutral base hues. Lightness is set per step by the scale; only hue and chroma come from here. */
export const GRAYS = {
  neutral: { l: 0.5, c: 0, h: 0 },
  cool: { l: 0.5, c: 0.012, h: 250 },
  warm: { l: 0.5, c: 0.011, h: 65 },
  steel: { l: 0.5, c: 0.024, h: 240 },
  sand: { l: 0.5, c: 0.018, h: 85 },
  sage: { l: 0.5, c: 0.017, h: 150 },
  plum: { l: 0.5, c: 0.019, h: 320 },
  olive: { l: 0.5, c: 0.021, h: 112 },
} as const satisfies Record<string, Oklch>;

export type GrayName = keyof typeof GRAYS;
