import { contrast, ensureContrast, fitRamp, flatten, luminance, onColor } from './color/contrast.ts';
import { hexToOklch, type Oklch } from './color/oklch.ts';
import { makeScale, type Contrast, type Mode, type Scale } from './color/scale.ts';
import { ICON_NAMES, type IconSet } from './icons/names.ts';
import { ACCENTS, type AccentName } from './values/accents.ts';
import { FONTS, MONO, type FontName } from './values/fonts.ts';
import { GRAYS, type GrayName } from './values/grays.ts';
import { ITEMS } from './values/items.ts';
import { CATEGORICAL, DIVERGING, LOW_CONTRAST_PALETTES, SEQUENTIAL, type CategoricalName, type DivergingName, type SequentialName } from './values/palettes.ts';
import { DENSITY, STYLES, shadows, type DensityName, type RadiusName, type SelectionStyle, type StyleName, type Surface } from './values/styles.ts';
import { UI_STYLES, uiTokens, type UiName } from './values/ui.ts';

export type { Contrast, Mode } from './color/scale.ts';

/** Time display style. */
export interface TimeStyle {
  readonly nonworking: 'shade' | 'pattern' | 'hide';
  readonly today: 'line' | 'band' | 'none';
  readonly critical: 'color' | 'fade-others' | 'outline';
  readonly baseline: 'bar-below' | 'ghost' | 'hide';
  readonly slack: 'dashed' | 'none';
  readonly progress: 'fill' | 'stripe';
}

/** Token values a preset sets by hand on top of the generated ones, per brightness family. Keys are full names. */
export type ModeOverride = Readonly<Record<string, string>>;

/** A named bundle of brand axes. Build one with `definePreset`. */
export interface Preset {
  readonly name: string;
  readonly gray: GrayName;
  /** An accent name, or a `#rrggbb` seed the scale is generated from. */
  readonly accent: AccentName | `#${string}`;
  readonly style: StyleName;
  readonly radius?: RadiusName;
  readonly font: FontName;
  readonly numeric?: 'tabular' | 'proportional';
  readonly surface?: Surface;
  readonly selection?: SelectionStyle;
  readonly chart?: { readonly categorical?: CategoricalName; readonly sequential?: SequentialName; readonly diverging?: DivergingName };
  readonly time?: Partial<TimeStyle>;
  /** Hand-set token values per brightness. `dim` and `black` fall back to `dark` when absent. */
  readonly modes?: Partial<Record<Mode, ModeOverride>>;
  readonly defaultMode?: Mode;
  /** Display settings the preset turns on by default; the user's display still wins. */
  readonly display?: Partial<Display>;
  /** Interface style: anatomy, states, and motion of controls. `clean` when absent. */
  readonly ui?: UiName;
  /**
   * Icon set the components under the root draw, a map from `@flowact/theme/icons/<name>`. `applyPreset`
   * hands it to them; `presetCss` cannot. Without it components draw their default thin outline icons.
   */
  readonly icons?: IconSet;
}

/** Display settings (axes 1-3, 8, 9, 12, 19-21). They belong to the user, not the brand. */
export interface Display {
  readonly mode: Mode | 'system';
  readonly contrast: Contrast;
  readonly vision: 'default' | 'red-green' | 'blue-yellow';
  readonly density?: DensityName;
  readonly scale: 90 | 95 | 100 | 105 | 110;
  readonly textSize: 90 | 95 | 100 | 110 | 120;
  readonly motion: 'full' | 'reduced' | 'none';
  readonly a11y: { readonly underline: boolean; readonly patterns: boolean; readonly spacing: boolean; readonly buttonFill: boolean };
  readonly output: 'screen' | 'print' | 'presentation';
}

/** Token name to value, names with their leading `--`. */
export type Tokens = Readonly<Record<string, string>>;

export const DEFAULT_DISPLAY: Display = {
  mode: 'light',
  contrast: 'standard',
  vision: 'default',
  scale: 100,
  textSize: 100,
  motion: 'full',
  // `patterns` is on: an over-allocated or over-limit cell must be told by more than its color.
  a11y: { underline: false, patterns: true, spacing: false, buttonFill: false },
  output: 'screen',
};

// `critical: 'outline'`: a thicker border is the default mark, so a critical bar is not told by color alone.
const DEFAULT_TIME: TimeStyle = { nonworking: 'shade', today: 'line', critical: 'outline', baseline: 'bar-below', slack: 'dashed', progress: 'fill' };

const ENUMS = {
  gray: Object.keys(GRAYS),
  style: Object.keys(STYLES),
  radius: ['0', '2', '4', '6', '8', '12', '16', 'full'],
  font: Object.keys(FONTS),
  numeric: ['tabular', 'proportional'],
  surface: ['solid', 'layered', 'translucent'],
  selection: ['fill', 'outline', 'bar'],
  defaultMode: ['light', 'dark', 'dim', 'black'],
  ui: UI_STYLES,
} as const;
const CHART_ENUMS = {
  categorical: Object.keys(CATEGORICAL),
  sequential: [...Object.keys(SEQUENTIAL), 'accent-ramp'],
  diverging: [...Object.keys(DIVERGING), 'accent-gray'],
};
const TIME_ENUMS: Record<keyof TimeStyle, readonly string[]> = {
  nonworking: ['shade', 'pattern', 'hide'],
  today: ['line', 'band', 'none'],
  critical: ['color', 'fade-others', 'outline'],
  baseline: ['bar-below', 'ghost', 'hide'],
  slack: ['dashed', 'none'],
  progress: ['fill', 'stripe'],
};
const DISPLAY_ENUMS: Record<string, readonly unknown[]> = {
  mode: ['light', 'dark', 'dim', 'black', 'system'],
  contrast: ['standard', 'high'],
  vision: ['default', 'red-green', 'blue-yellow'],
  density: Object.keys(DENSITY),
  scale: [90, 95, 100, 105, 110],
  textSize: [90, 95, 100, 110, 120],
  motion: ['full', 'reduced', 'none'],
  output: ['screen', 'print', 'presentation'],
};
const HEX_SEED = /^#[0-9a-f]{6}$/i;
const TOKEN_VALUE = /^(#[0-9a-f]{6}([0-9a-f]{2})?|transparent)$/i;
const A11Y_KEYS = ['underline', 'patterns', 'spacing', 'buttonFill'];

function oneOf(axis: string, value: unknown, allowed: readonly unknown[]): void {
  if (!allowed.includes(value)) throw new RangeError(`${axis}: unknown value ${JSON.stringify(value)}`);
}

/** Throws `RangeError` for an unknown display key or value. */
export function checkDisplay(display: Partial<Display>): void {
  for (const [key, value] of Object.entries(display)) {
    if (key === 'a11y') {
      for (const [k, v] of Object.entries(value ?? {})) {
        if (!A11Y_KEYS.includes(k)) throw new RangeError(`display.a11y: unknown key ${k}`);
        if (typeof v !== 'boolean') throw new RangeError(`display.a11y.${k}: not a boolean`);
      }
      continue;
    }
    const allowed = DISPLAY_ENUMS[key];
    if (!allowed) throw new RangeError(`display: unknown axis ${key}`);
    if (value !== undefined) oneOf(key, value, allowed);
  }
}

type PresetInput = Omit<Preset, 'gray' | 'accent' | 'style' | 'font'> & Partial<Pick<Preset, 'gray' | 'accent' | 'style' | 'font'>> & { readonly extends?: Preset };

/**
 * A checked preset. `extends` copies another preset first, then the given axes replace its own (`chart`, `time`, `modes`,
 * `display` merge key by key). Throws `RangeError` for an unknown axis or value, or a missing required axis.
 */
export function definePreset(input: PresetInput): Preset {
  const base = input.extends;
  const { extends: _, ...own } = input;
  const merged = {
    ...base,
    ...own,
    chart: { ...base?.chart, ...own.chart },
    time: { ...base?.time, ...own.time },
    modes: Object.fromEntries((['light', 'dark', 'dim', 'black'] as const).map((m) => [m, { ...base?.modes?.[m], ...own.modes?.[m] }])),
    display: { ...base?.display, ...own.display },
  } as Preset;
  const known = new Set(['name', 'gray', 'accent', 'style', 'radius', 'font', 'numeric', 'surface', 'selection', 'chart', 'time', 'modes', 'defaultMode', 'display', 'ui', 'icons']);
  for (const key of Object.keys(merged)) if (!known.has(key)) throw new RangeError(`preset: unknown axis ${key}`);
  if (typeof merged.name !== 'string' || !merged.name) throw new RangeError('preset: name is required');
  for (const axis of ['gray', 'style', 'font'] as const) oneOf(axis, merged[axis], ENUMS[axis]);
  if (!Object.hasOwn(ACCENTS, merged.accent) && !HEX_SEED.test(merged.accent)) throw new RangeError(`accent: unknown value ${JSON.stringify(merged.accent)}`);
  for (const axis of ['radius', 'numeric', 'surface', 'selection', 'defaultMode', 'ui'] as const) {
    if (merged[axis] !== undefined) oneOf(axis, merged[axis], ENUMS[axis]);
  }
  for (const [key, value] of Object.entries(merged.chart ?? {})) {
    const allowed = CHART_ENUMS[key as keyof typeof CHART_ENUMS];
    if (!allowed) throw new RangeError(`chart: unknown key ${key}`);
    if (value !== undefined) oneOf(`chart.${key}`, value, allowed);
  }
  for (const [key, value] of Object.entries(merged.time ?? {})) {
    const allowed = TIME_ENUMS[key as keyof TimeStyle];
    if (!allowed) throw new RangeError(`time: unknown key ${key}`);
    if (value !== undefined) oneOf(`time.${key}`, value, allowed);
  }
  for (const [mode, values] of Object.entries(merged.modes ?? {})) {
    oneOf('modes', mode, ENUMS.defaultMode);
    for (const [name, value] of Object.entries(values ?? {})) {
      if (!name.startsWith('--fs-')) throw new RangeError(`modes.${mode}: not a token name ${name}`);
      if (!TOKEN_VALUE.test(value)) throw new RangeError(`modes.${mode}.${name}: not a #rrggbb color ${value}`);
    }
  }
  checkDisplay(merged.display ?? {});
  if (merged.icons !== undefined) {
    const { name, stroke, icons } = merged.icons;
    if (typeof name !== 'string' || !name) throw new RangeError('icons: name is required');
    if (stroke !== undefined && !(stroke > 0)) throw new RangeError(`icons.stroke: not a positive number ${stroke}`);
    for (const [key, value] of Object.entries(icons ?? {})) {
      if (!(ICON_NAMES as readonly string[]).includes(key)) throw new RangeError(`icons: unknown icon ${key}`);
      if (typeof value !== 'string') throw new RangeError(`icons.${key}: not a string`);
    }
  }
  return merged;
}

const seedOf = (accent: Preset['accent']): Oklch => (Object.hasOwn(ACCENTS, accent) ? ACCENTS[accent as AccentName] : hexToOklch(accent));
const STRIPES = (color: string): string => `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 7px)`;

/**
 * Status hues per vision variant: danger, warning, success, info. The variant sets were picked by a search over OKLCH
 * hue and lightness for the largest smallest OKLab distance after simulation, separately for light and dark fills,
 * because dark modes lift fills and high contrast moves them (smallest distance 0.24 and 0.25 light, 0.16 and 0.19 dark).
 */
function statusSeeds(vision: Display['vision'], dark: boolean): readonly [Oklch, Oklch, Oklch, Oklch] {
  const c = 0.16;
  if (vision === 'red-green') {
    return dark
      ? [{ l: 0.66, c, h: 15 }, { l: 0.86, c, h: 95 }, { l: 0.86, c, h: 215 }, { l: 0.66, c, h: 255 }]
      : [{ l: 0.5, c, h: 35 }, { l: 0.74, c, h: 75 }, { l: 0.74, c, h: 235 }, { l: 0.5, c, h: 255 }];
  }
  if (vision === 'blue-yellow') {
    return dark
      ? [{ l: 0.66, c, h: 15 }, { l: 0.66, c, h: 145 }, { l: 0.86, c, h: 200 }, { l: 0.86, c, h: 315 }]
      : [{ l: 0.5, c, h: 25 }, { l: 0.74, c, h: 335 }, { l: 0.5, c, h: 145 }, { l: 0.74, c, h: 185 }];
  }
  return [ACCENTS.red, ACCENTS.amber, ACCENTS.green, ACCENTS.sky];
}

/** Order of the `safe` palette in a vision variant, picked by search so neighbors stay apart after simulation. */
const VISION_ORDER = { 'red-green': [2, 4, 0, 7, 3, 1, 5, 6, 8, 9], 'blue-yellow': [1, 0, 2, 6, 4, 5, 7, 3, 8, 9] } as const;

/** The display a preset ends up with: defaults, then the preset's `display`, then the user's. `system` stays. */
export function effectiveDisplay(preset: Preset, display: Partial<Display> = {}): Display {
  checkDisplay(display);
  const d = { ...DEFAULT_DISPLAY, mode: preset.defaultMode ?? DEFAULT_DISPLAY.mode, ...preset.display, ...display } as Display;
  // Paper is white: print always resolves as light.
  return { ...d, ...(d.output === 'print' ? { mode: 'light' as const } : {}), a11y: { ...DEFAULT_DISPLAY.a11y, ...preset.display?.a11y, ...display.a11y } };
}

/**
 * Every theme and interface token for `preset` under `display`, with `#rrggbb`
 * colors. A pure function: the same input gives the same object. `mode: 'system'` resolves as light; `applyPreset` and `presetCss` handle system.
 */
export function resolvePreset(preset: Preset, display: Partial<Display> = {}): Tokens {
  const d = effectiveDisplay(preset, display);
  const mode: Mode = d.mode === 'system' ? 'light' : d.mode;
  const dark = mode !== 'light';
  const level: Contrast = d.contrast === 'high' || d.output === 'presentation' ? 'high' : 'standard';
  const style = STYLES[preset.style];
  const gray = makeScale(GRAYS[preset.gray], mode, level, true);
  const accent = makeScale(seedOf(preset.accent), mode, level);
  const [danger, warning, success, info] = statusSeeds(d.vision, dark).map((s) => makeScale(s, mode, level)) as [Scale, Scale, Scale, Scale];
  const t: Record<string, string> = {};
  const set = (name: string, value: string): void => void (t[`--fs-${name}`] = value);
  const g = (step: number): string => gray[step - 1]!;
  const a = (step: number): string => accent[step - 1]!;
  const textMin = level === 'high' ? 7 : 4.5;
  const ink = dark ? g(1) : g(12);
  const partMin = level === 'high' ? 4.5 : 3;

  const print = d.output === 'print';
  const bg = print ? '#ffffff' : g(1);
  const surface = preset.surface ?? style.surface;
  // Layered: cards lift off the page. In light the page is gray 2 under white cards; in dark the cards are lighter.
  const layered = surface === 'layered' && !print;
  set('bg', layered && !dark ? g(2) : bg);
  set('surface-1', layered ? (dark ? g(3) : g(1)) : g(2));
  set('surface-2', layered ? (dark ? g(3) : g(1)) : g(3));
  set('surface-3', g(4));
  if (surface === 'translucent') for (const n of [1, 2, 3]) t[`--fs-surface-${n}`] = `${t[`--fs-surface-${n}`]}d9`;
  set('fg', g(12));
  set('surface-fg', g(12));
  set('muted', g(3));
  set('muted-fg', g(11));
  set('border', level === 'high' ? g(8) : g(6));
  set('border-strong', level === 'high' ? g(11) : g(8));
  set('input', print ? '#ffffff' : g(1));
  set('primary', a(9));
  set('accent', a(11));
  set('ring', a(8));
  for (const [name, scale] of [['danger', danger], ['warning', warning], ['success', success], ['info', info]] as const) set(name, scale[8]!);

  const selection = preset.selection ?? style.selection;
  set('selection', selection === 'fill' ? a(4) : 'transparent');
  set('on-selection', g(12));
  set('selection-bar', selection === 'bar' ? '3px' : selection === 'fill' ? 'var(--fs-selected-bar)' : '0px');
  set('selection-outline', selection === 'outline' ? '2px' : '0px');

  const [s1, s2, s3] = print ? (['none', 'none', 'none'] as const) : shadows(style.shadow, dark);
  set('shadow-1', s1);
  set('shadow-2', s2);
  set('shadow-3', s3);
  const radiusName = preset.radius ?? style.radius;
  const radius = radiusName === 'full' ? 8 : Number(radiusName);
  set('radius', `${radius}px`);
  set('radius-sm', `${Math.min(Math.round(radius / 2), 4)}px`);
  set('radius-lg', `${Math.round(radius * 1.5)}px`);
  set('radius-pill', radiusName === 'full' ? '999px' : `${Math.min(Math.round(radius / 2), 4)}px`);
  set('border-width', `${level === 'high' ? Math.max(style.border, 1) : style.border}px`);
  set('focus-width', level === 'high' ? '3px' : '2px');
  set('focus-offset', '2px');

  const font = FONTS[preset.font];
  set('font', font.body);
  set('font-heading', font.heading);
  set('font-mono', MONO);
  set('numeric', preset.numeric === 'proportional' ? 'normal' : 'tabular-nums');
  const textScale = (d.textSize / 100) * (d.scale / 100) * (d.output === 'presentation' ? 1.2 : 1);
  set('text-scale', String(Math.round(textScale * 1000) / 1000));
  set('density', String(Math.round(DENSITY[d.density ?? style.density] * (d.scale / 100) * 1000) / 1000));
  set('motion', d.motion === 'none' ? '0' : d.motion === 'reduced' ? '0.3' : '1');
  set('link-decoration', d.a11y.underline ? 'underline' : 'none');
  const patterns = d.a11y.patterns || d.vision !== 'default';
  set('status-pattern', patterns ? STRIPES(dark ? '#ffffff40' : '#00000033') : 'none');
  set('letter-spacing', d.a11y.spacing ? '0.02em' : 'normal');
  set('button-fill', d.a11y.buttonFill ? g(3) : 'transparent');

  const time = { ...DEFAULT_TIME, ...preset.time };
  // Warning, not danger: a today line in the critical path's red reads as a mark on the schedule rather than the date.
  set('time-today', warning[8]!);
  set('time-today-band', time.today === 'band' ? a(3) : 'transparent');
  set('time-today-width', time.today === 'none' ? '0px' : '2px');
  // High contrast takes the step whose ramp jump makes the shade show (1.8:1 light, 2.4:1 dark; gray 3 is 1.1:1).
  set('time-nonworking', print ? '#f2f2f2' : level === 'high' ? g(6) : g(3));
  set('time-nonworking-pattern', time.nonworking === 'pattern' || print ? STRIPES(dark ? g(6) : g(7)) : 'none');
  set('time-dependency', g(9));
  set('time-critical', danger[8]!);
  // 'outline' marks a critical bar with a thicker border over its own fill, so a bar colored by the app still reads;
  // 'color' and 'fade-others' fill it.
  set('time-critical-fill', time.critical === 'outline' ? 'transparent' : danger[8]!);
  set('time-critical-width', time.critical === 'outline' ? '2px' : '1px');
  set('time-noncritical-opacity', time.critical === 'fade-others' ? '0.45' : '1');
  set('time-baseline', g(7));
  set('time-baseline-opacity', time.baseline === 'hide' ? '0' : time.baseline === 'ghost' ? '0.4' : '1');
  set('time-slack', g(8));
  set('time-slack-style', time.slack);
  set('time-progress', a(11));
  set('time-progress-pattern', time.progress === 'stripe' ? STRIPES(dark ? '#00000040' : '#ffffff59') : 'none');
  set('time-milestone', a(11));
  set('time-overallocated', danger[8]!);
  // What a task has done, and where the work was last reported: both are facts, not plan, so they read apart from
  // the planned bar and from the progress fill over it.
  set('time-actual', success[8]!);
  set('time-status', info[8]!);
  set('time-drop', a(9));
  set('time-marker', info[8]!);

  const chart = preset.chart ?? {};
  const categoricalName = d.vision !== 'default' ? 'safe' : (chart.categorical ?? 'suite');
  const categorical = d.vision === 'default' ? CATEGORICAL[categoricalName] : VISION_ORDER[d.vision].map((i) => CATEGORICAL.safe[i]!);
  const lowContrast = LOW_CONTRAST_PALETTES.has(categoricalName);
  categorical.forEach((c, i) => set(`chart-${i + 1}`, c));
  const seq = chart.sequential === 'accent-ramp' ? [2, 3, 4, 5, 6, 7, 8, 9, 12].map(a) : SEQUENTIAL[chart.sequential ?? 'viridis'];
  seq.forEach((c, i) => set(`seq-${i + 1}`, c));
  const div = chart.diverging === 'accent-gray'
    ? [...[11, 9, 7, 5].map(a), g(3), ...[5, 7, 9, 11].map(g)]
    : DIVERGING[chart.diverging ?? 'red-blue'];
  div.forEach((c, i) => set(`div-${i + 1}`, c));

  for (const [name, seed] of Object.entries(ITEMS)) set(`item-${name}`, makeScale(seed, mode, level)[8]!);

  const own = preset.modes?.[mode];
  const overrides = own && Object.keys(own).length ? own : dark ? preset.modes?.dark : undefined;
  // In a vision variant the moved status colors and the reordered chart palette win over hand-set brand values.
  const visionOwned = d.vision === 'default' ? undefined : /^--fs-(danger|warning|success|info|chart-\d+)$/;
  for (const [name, value] of Object.entries(overrides ?? {})) if (!visionOwned?.test(name)) t[name] = value;

  // Final pass, after hand-set values: every checked pair reaches its minimum. Text moves away from its
  // background; a fill moves away from the text drawn on it.
  const base = t['--fs-bg']!;
  const backs = [base, flatten(t['--fs-surface-1']!, base), flatten(t['--fs-surface-2']!, base)];
  for (const name of ['fg', 'surface-fg', 'muted-fg', 'accent']) {
    for (const back of name === 'fg' || name === 'surface-fg' ? backs : backs.slice(0, 2)) {
      // Text handed over by another kit can carry alpha, as `rgba()` text does. Measured
      // as opaque it would always pass and never be moved, so it is laid over its background first. A value that
      // already reaches the minimum keeps its alpha; one that has to move loses it, there being no lightness a
      // translucent color can take that the background does not pull back.
      const flat = flatten(t[`--fs-${name}`]!, back);
      const moved = ensureContrast(flat, back, textMin);
      if (moved !== flat) t[`--fs-${name}`] = moved;
    }
  }
  // Quiet text on the muted fill, as in tabs and segments. A theme can hold the pair short, as the default shadcn/ui one does.
  const muted = flatten(t['--fs-muted']!, base);
  set('on-muted', ensureContrast(flatten(t['--fs-muted-fg']!, muted), muted, textMin));
  for (const name of ['primary', 'ring', 'border-strong', 'time-today', 'time-critical', 'time-dependency', 'time-milestone', 'time-baseline']) {
    t[`--fs-${name}`] = ensureContrast(t[`--fs-${name}`]!, base, partMin);
  }
  // The high contrast shade is too far from the background for one value to keep these marks at 3:1 over it (dark
  // critical needs it under 1.6:1 on the background, baseline nearly the background), so the marks move off it instead.
  if (level === 'high') {
    const shade = t['--fs-time-nonworking']!.slice(0, 7);
    for (const name of ['time-critical', 'time-dependency', 'time-today', 'time-baseline']) t[`--fs-${name}`] = ensureContrast(t[`--fs-${name}`]!, shade, 3);
  }
  for (const name of ['primary', 'danger', 'warning', 'success', 'info']) {
    let fill = t[`--fs-${name}`]!;
    let on = onColor(fill, '#ffffff', ink);
    if (contrast(on, fill) < textMin) {
      const moved = ensureContrast(fill, on, textMin);
      // The primary fill is also a part on the page. Moving a mid-tone one toward the page's own ink walks it back
      // across the 3:1 it reached just above, which a hand-set fill (an editor palette, a theme read from another
      // kit) can sit close enough to the page to hit. Plain black or white is further from the fill than the ink is,
      // so there the label is carried by that instead and the fill moves away from the page, or not at all.
      if (name !== 'primary' || contrast(moved, base) >= partMin) {
        fill = moved;
        on = onColor(fill, '#ffffff', ink);
      } else {
        on = dark ? '#000000' : '#ffffff';
        fill = ensureContrast(fill, on, textMin);
      }
      t[`--fs-${name}`] = fill;
    }
    set(`on-${name}`, on);
  }
  // An item color is drawn as a line, a tint and a fill on the page, so it holds the part minimum against the page
  // the way a chart color does, before the text drawn on it is chosen. The two minimums can leave the fill no
  // lightness: then plain black or white carries the label, and last the fill moves further from the page, which is
  // the one direction that keeps both. The text that remains is the page's own light or dark.
  for (const name of Object.keys(ITEMS)) {
    let fill = ensureContrast(t[`--fs-item-${name}`]!, base, partMin);
    let on = onColor(fill, '#ffffff', ink);
    if (contrast(on, fill) < textMin) on = onColor(fill, '#ffffff', '#000000');
    if (contrast(on, fill) < textMin) {
      on = dark ? '#000000' : '#ffffff';
      fill = ensureContrast(fill, on, textMin);
    }
    t[`--fs-item-${name}`] = fill;
    set(`item-${name}-fg`, on);
  }
  // What a label mixes with an item color for its words, over a tint of the same color. A preset whose text is soft
  // starts it further from the page, since the mix takes contrast away: at 9:1 every item color ends over 4.5:1.
  set('tag-ink', ensureContrast(t['--fs-fg']!, base, 9));
  set('on-accent', onColor(t['--fs-accent']!, '#ffffff', ink));
  if (!lowContrast) for (let i = 1; i <= 8; i++) t[`--fs-chart-${i}`] = ensureContrast(t[`--fs-chart-${i}`]!, base, partMin);
  // A heatmap draws sequential steps on the plot background, so the ramp keeps only the stretch that reaches it, and
  // runs toward the end that stands out most there: a high value never fades into the background.
  const ramp = [...fitRamp(Array.from({ length: 9 }, (_, i) => t[`--fs-seq-${i + 1}`]!), base, partMin)];
  if (contrast(ramp[8]!, base) < contrast(ramp[0]!, base)) ramp.reverse();
  ramp.forEach((c, i) => set(`seq-${i + 1}`, c));

  // Subtle fills: steps 3 and 11 of a scale seeded by the final fill, so hand-set fills (a gray
  // wireframe, an editor palette) get matching tints. Text moves to its minimum on the tint.
  for (const name of ['primary', 'danger', 'warning', 'success', 'info']) {
    const scale = makeScale(hexToOklch(t[`--fs-${name}`]!), mode, level);
    set(`${name}-subtle`, scale[2]!);
    set(`on-${name}-subtle`, ensureContrast(scale[10]!, scale[2]!, textMin));
  }
  const surface1 = t['--fs-surface-1']!.slice(0, 7);
  const ui = uiTokens(preset.ui ?? 'clean', {
    r: radius, dark, high: level === 'high', density: Number(t['--fs-density']), motion: Number(t['--fs-motion']),
    raised: luminance(surface1) > luminance(base) ? surface1 : base,
    bg: base, fg: t['--fs-fg']!, primary: t['--fs-primary']!, ring: t['--fs-ring']!, danger: t['--fs-danger']!,
  });
  for (const [name, value] of Object.entries(ui)) set(name, value);
  // The line that marks a chosen row, tab or button is drawn on any of these fills, and it is what tells the state. It
  // is the primary the preset ends up with, unless the preset sets the line by hand.
  t['--fs-selection-line'] ??= t['--fs-primary']!;
  for (const name of ['bg', 'surface-1', 'surface-2', 'surface-3', 'muted', 'input', 'selection', 'primary-subtle']) {
    t['--fs-selection-line'] = ensureContrast(t['--fs-selection-line']!, flatten(t[`--fs-${name}`]!, base), partMin);
  }
  // `.fs-btn` sets its own tracking over the inherited letter spacing, so the letter spacing toggle adds to it.
  if (d.a11y.spacing) set('control-tracking', `${Math.round((parseFloat(ui['control-tracking']!) + 0.02) * 1000) / 1000}em`);
  // An icon set drawn at its own weight (bold outline, filled) keeps it over the interface style's stroke.
  if (preset.icons?.stroke) set('icon-stroke', String(preset.icons.stroke));
  return t;
}
