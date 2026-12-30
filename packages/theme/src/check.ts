import { contrast, flatten } from './color/contrast.ts';
import { simulate, type Deficiency } from './color/cvd.ts';
import { oklabDistance, parseHex, toHex } from './color/oklch.ts';
import { effectiveDisplay, resolvePreset, type Display, type Preset, type Tokens } from './preset.ts';
import { LOW_CONTRAST_PALETTES } from './values/palettes.ts';
import { ITEMS } from './values/items.ts';

export interface PairResult {
  readonly fg: string;
  readonly bg: string;
  readonly ratio: number;
  readonly min: number;
  readonly exempt: boolean;
}

export interface VisionResult {
  readonly a: string;
  readonly b: string;
  readonly deficiency: Deficiency;
  readonly distance: number;
}

export interface CheckResult {
  /** True when no non-exempt pair is under its minimum and, in a vision variant, no pair is closer than 0.1. */
  readonly ok: boolean;
  readonly failures: readonly PairResult[];
  readonly exempt: readonly PairResult[];
  readonly vision: readonly VisionResult[];
  readonly checked: number;
}

const TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ['fg', 'bg'], ['fg', 'surface-1'], ['fg', 'surface-2'], ['muted-fg', 'bg'], ['muted-fg', 'surface-1'], ['on-muted', 'muted'],
  ['on-primary', 'primary'], ['on-danger', 'danger'], ['on-warning', 'warning'], ['on-success', 'success'],
  ['on-info', 'info'], ['accent', 'bg'], ...Object.keys(ITEMS).map((n) => [`item-${n}-fg`, `item-${n}`] as const),
  ...['primary', 'danger', 'warning', 'success', 'info'].map((n) => [`on-${n}-subtle`, `${n}-subtle`] as const),
];
const PART_PAIRS = [
  'primary', 'ring', 'border-strong', 'time-today', 'time-critical', 'time-dependency', 'time-milestone', 'time-baseline',
  ...Array.from({ length: 9 }, (_, i) => `seq-${i + 1}`),
  // An item color is a line and a fill on the page, not only a background for its own text.
  ...Object.keys(ITEMS).map((n) => `item-${n}`),
];
const EXEMPT = ['border', 'time-nonworking'];
const VISION_MIN = 0.1;

/** The opaque `#rrggbb` a token paints, a translucent one laid over `bg`. */
const solid = (tokens: Tokens, name: string, bg: string): string => flatten(tokens[`--fs-${name}`]!, bg);

/**
 * WCAG 2 contrast of the checked token pairs, and in a vision variant the OKLab distance of neighbor chart colors
 * and of the four status colors after Machado 2009 simulation. High contrast raises text to 7:1 and parts to 4.5:1.
 */
export function checkPreset(preset: Preset, display: Partial<Display> = {}): CheckResult {
  const d = effectiveDisplay(preset, display);
  const tokens = resolvePreset(preset, display);
  const high = d.contrast === 'high' || d.output === 'presentation';
  const bg = tokens['--fs-bg']!;
  const results: PairResult[] = [];
  const pair = (fg: string, back: string, min: number, exempt = false): void => {
    const ratio = contrast(solid(tokens, fg, bg), solid(tokens, back, bg));
    results.push({ fg, bg: back, ratio: Math.round(ratio * 100) / 100, min, exempt });
  };
  for (const [fg, back] of TEXT_PAIRS) pair(fg, back, high ? 7 : 4.5);
  pair('on-selection', 'selection', high ? 7 : 4.5);
  for (const fg of PART_PAIRS) pair(fg, 'bg', high ? 4.5 : 3);
  const categorical = preset.chart?.categorical ?? 'suite';
  const lowChart = d.vision === 'default' && LOW_CONTRAST_PALETTES.has(categorical);
  for (let i = 1; i <= 8; i++) pair(`chart-${i}`, 'bg', high ? 4.5 : 3, lowChart);
  for (const fg of EXEMPT) pair(fg, 'bg', 3, true);

  const vision: VisionResult[] = [];
  if (d.vision !== 'default') {
    const kinds: readonly Deficiency[] = d.vision === 'red-green' ? ['protan', 'deutan'] : ['tritan'];
    const chart = Array.from({ length: 8 }, (_, i) => `chart-${i + 1}`);
    const status = ['danger', 'warning', 'success', 'info'];
    const pairs: [string, string][] = [];
    for (let i = 0; i + 1 < chart.length; i++) pairs.push([chart[i]!, chart[i + 1]!]);
    for (let i = 0; i < status.length; i++) for (let j = i + 1; j < status.length; j++) pairs.push([status[i]!, status[j]!]);
    for (const kind of kinds) {
      for (const [x, y] of pairs) {
        const distance = oklabDistance(simulate(solid(tokens, x, bg), kind), simulate(solid(tokens, y, bg), kind));
        if (distance < VISION_MIN) vision.push({ a: x, b: y, deficiency: kind, distance: Math.round(distance * 1000) / 1000 });
      }
    }
  }
  const failures = results.filter((r) => !r.exempt && r.ratio < r.min);
  return { ok: failures.length === 0 && vision.length === 0, failures, exempt: results.filter((r) => r.exempt), vision, checked: results.length };
}
