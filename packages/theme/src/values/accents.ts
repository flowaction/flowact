import type { Oklch } from '../color/oklch.ts';

/** Accent seeds. Step 9 of each scale is this color in light mode. Own values, picked in OKLCH. */
export const ACCENTS = {
  red: { l: 0.58, c: 0.21, h: 25 },
  orange: { l: 0.66, c: 0.19, h: 48 },
  amber: { l: 0.76, c: 0.16, h: 75 },
  yellow: { l: 0.86, c: 0.16, h: 95 },
  lime: { l: 0.79, c: 0.19, h: 128 },
  green: { l: 0.6, c: 0.16, h: 148 },
  emerald: { l: 0.62, c: 0.14, h: 163 },
  teal: { l: 0.6, c: 0.11, h: 185 },
  cyan: { l: 0.66, c: 0.12, h: 215 },
  sky: { l: 0.64, c: 0.14, h: 237 },
  blue: { l: 0.56, c: 0.19, h: 260 },
  indigo: { l: 0.5, c: 0.2, h: 275 },
  violet: { l: 0.54, c: 0.22, h: 292 },
  purple: { l: 0.52, c: 0.22, h: 305 },
  fuchsia: { l: 0.6, c: 0.25, h: 325 },
  pink: { l: 0.62, c: 0.21, h: 355 },
  rose: { l: 0.6, c: 0.21, h: 12 },
  brown: { l: 0.52, c: 0.07, h: 55 },
} as const satisfies Record<string, Oklch>;

export type AccentName = keyof typeof ACCENTS;
