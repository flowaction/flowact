import { contrast, ensureContrast } from './contrast.ts';
import { oklchToHex, type Oklch } from './oklch.ts';

/** Display brightness. `dim` is a lighter dark, `black` the darkest. */
export type Mode = 'light' | 'dark' | 'dim' | 'black';
export type Contrast = 'standard' | 'high';

/** A 12-step scale. Index 0 is step 1. Roles: 1-2 backgrounds, 3-5 part states, 6-8 borders, 9-10 fills, 11-12 text. */
export type Scale = readonly string[];

// Lightness targets per step. Step 9 takes the seed's own lightness so a brand color comes out as given.
const LIGHT = [0.993, 0.982, 0.96, 0.936, 0.912, 0.884, 0.846, 0.784, NaN, NaN, 0.5, 0.27];
const DARK = [0.17, 0.2, 0.24, 0.27, 0.3, 0.335, 0.39, 0.465, NaN, NaN, 0.8, 0.95];
// Chroma factor per step, relative to the seed chroma.
const CHROMA_LIGHT = [0.04, 0.1, 0.2, 0.3, 0.4, 0.5, 0.62, 0.82, 1, 1, 0.92, 0.55];
const CHROMA_DARK = [0.14, 0.2, 0.34, 0.44, 0.52, 0.6, 0.7, 0.84, 1, 1, 0.8, 0.4];

function targets(mode: Mode): number[] {
  if (mode === 'light') return LIGHT.slice();
  const dark = DARK.slice();
  if (mode === 'dim') return dark.map((l, i) => (i < 8 ? l + 0.06 : l));
  if (mode === 'black') return dark.map((l, i) => (i < 8 ? [0, 0.11, 0.16, 0.2, 0.235, 0.275, 0.335, 0.42][i]! : l));
  return dark;
}

/**
 * A 12-step scale from `seed`. `neutral` scales (grays) keep the seed chroma on every step instead of the accent curve.
 * After generation, step 11 and 12 are pushed until step 11 has 4.5:1 (7:1 at high contrast) against step 1, and high
 * contrast darkens (light) or lightens (dark) steps 6-8 by one notch.
 */
export function makeScale(seed: Oklch, mode: Mode, level: Contrast = 'standard', neutral = false): Scale {
  const light = mode === 'light';
  const lt = targets(mode);
  const step9 = light ? seed.l : Math.max(seed.l, 0.62);
  lt[8] = step9;
  lt[9] = light ? step9 - 0.045 : step9 + 0.045;
  if (level === 'high') {
    for (const i of [5, 6, 7]) lt[i] = light ? lt[i]! - 0.08 : lt[i]! + 0.1;
    lt[10] = light ? 0.4 : 0.88;
    lt[11] = light ? 0.17 : 0.99;
  }
  const factors = light ? CHROMA_LIGHT : CHROMA_DARK;
  const steps = lt.map((l, i) => oklchToHex({ l, c: neutral ? seed.c * (i === 11 ? 0.8 : 1) : seed.c * factors[i]!, h: seed.h }));
  const min = level === 'high' ? 7 : 4.5;
  if (contrast(steps[10]!, steps[0]!) < min) steps[10] = ensureContrast(steps[10]!, steps[0]!, min);
  if (contrast(steps[11]!, steps[0]!) < min + 3) steps[11] = ensureContrast(steps[11]!, steps[0]!, Math.min(min + 3, 15));
  return steps;
}
