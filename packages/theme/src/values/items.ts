import type { Oklch } from '../color/oklch.ts';
import { ACCENTS } from './accents.ts';

/** Named item colors for labels, events, and status marks. Data stores the name; each mode sets the value. */
export const ITEMS = {
  gray: { l: 0.55, c: 0.01, h: 250 },
  brown: ACCENTS.brown,
  orange: ACCENTS.orange,
  yellow: ACCENTS.amber,
  lime: ACCENTS.lime,
  green: ACCENTS.green,
  teal: ACCENTS.teal,
  cyan: ACCENTS.cyan,
  sky: ACCENTS.sky,
  blue: ACCENTS.blue,
  indigo: ACCENTS.indigo,
  violet: ACCENTS.violet,
  purple: ACCENTS.purple,
  pink: ACCENTS.pink,
  red: ACCENTS.red,
  rose: ACCENTS.rose,
} as const satisfies Record<string, Oklch>;

export type ItemName = keyof typeof ITEMS;
