// Source: shadcn/ui, the CSS variable names and their meaning, from https://ui.shadcn.com/docs/theming and the
// registry's own globals.css. Names and semantics only; no code was taken.
import { hexToOklch, linearToOklab, oklchToHex, toHex, toLinear, type Oklch, type Rgb } from './color/oklch.ts';
import { definePreset, type ModeOverride, type Preset } from './preset.ts';
import { GRAYS, type GrayName } from './values/grays.ts';
import type { RadiusName } from './values/styles.ts';

/**
 * Which shadcn/ui variable sets which of our tokens. A variable with no row here is read and left alone, either
 * because the suite has nothing it means (`--sidebar-*`, there being no sidebar) or because the token it would set is
 * computed from another one further down: `--primary-foreground` and `--destructive-foreground` lose to the text color
 * `resolvePreset` picks for the fill it ends up with, `--popover` and `--secondary` to the surfaces the interface style
 * derives, and `--input`, which in shadcn is the border of a field and not its background, has no counterpart at all.
 */
const COLORS: readonly (readonly [source: string, tokens: readonly string[]])[] = [
  ['background', ['--fs-bg', '--fs-input']],
  ['foreground', ['--fs-fg']],
  ['card', ['--fs-surface-1']],
  ['card-foreground', ['--fs-surface-fg']],
  ['muted', ['--fs-muted', '--fs-surface-2']],
  ['muted-foreground', ['--fs-muted-fg']],
  ['accent', ['--fs-surface-3']],
  ['primary', ['--fs-primary']],
  ['destructive', ['--fs-danger']],
  ['border', ['--fs-border']],
  ['ring', ['--fs-ring']],
  ...Array.from({ length: 5 }, (_, i) => [`chart-${i + 1}`, [`--fs-chart-${i + 1}`]] as const),
];

/** Without these three there is no theme to read, so a text that lacks one is reported rather than half applied. */
const REQUIRED = ['background', 'foreground', 'primary'];

/** A block counts as the light set when one of these starts a selector of it. */
const ROOT = /^(:root|:host|html|body|\*)\b/;

/** `.dark`, `:root.dark`, `[data-theme='dark']` and `@media (prefers-color-scheme: dark)` all carry the word. */
const DARK = /\bdark\b/i;

interface Block {
  /** The selectors around the declarations, outermost first. */
  readonly path: readonly string[];
  readonly vars: ReadonlyMap<string, string>;
}

/** Every block of `css` that declares a custom property, with the selectors it sits under. */
function blocks(css: string): Block[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Block[] = [];
  const path: string[] = [];
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    const brace = text[i];
    if (brace !== '{' && brace !== '}') continue;
    const body = text.slice(at, i);
    at = i + 1;
    if (brace === '{') {
      path.push(body.trim());
      continue;
    }
    const vars = new Map<string, string>();
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) vars.set(name!, value!.trim());
    if (vars.size) out.push({ path: [...path], vars });
    path.pop();
  }
  return out;
}

/** The declarations of `picked`, later blocks winning, which is what the cascade does for blocks of equal weight. */
function merge(picked: readonly Block[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of picked) for (const [name, value] of block.vars) out.set(name, value);
  return out;
}

/**
 * A selector without its `:not()` parts. `:root:not(.dark)` is a common way to write the light block, and it names
 * dark in order to exclude it, so the word has to go before the block is read as the dark one.
 */
const bare = (selector: string): string => selector.replace(/:not\([^()]*\)/g, '');

const isRoot = (block: Block): boolean => (bare(block.path.at(-1) ?? '')).split(',').some((part) => ROOT.test(part.trim()));
const isDark = (block: Block): boolean => block.path.some((part) => DARK.test(bare(part)));

const byte = (v: number): string => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0');
/** A percentage reads as its fraction, so `50%` and `0.5` are the same number. */
const num = (text: string): number => (text.endsWith('%') ? parseFloat(text) / 100 : parseFloat(text));

/** `#rrggbb` from HSL, hue in degrees and the rest 0..1 (the conversion in the CSS Color specification). */
function hslHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return toHex([f(0), f(8), f(4)]);
}

/** Linear-light sRGB from the other spaces, row by row (the matrices of the CSS Color specification, with D50 adapted to D65). */
const FROM_D50 = [3.1341358529, -1.6173863321, -0.490661946, -0.9787955029, 1.9162543774, 0.0334427312, 0.0719553799, -0.2289768264, 1.4053860583];
const FROM_D65 = [3.2409699419, -1.5373831776, -0.4986107603, -0.9692436363, 1.8759675015, 0.0415550574, 0.0556300797, -0.2039769589, 1.0569715142];
const FROM_P3 = [1.2249401763, -0.2249401763, 0, -0.0420569547, 1.0420569547, 0, -0.0196375546, -0.0786360456, 1.0982736001];
const times = (m: readonly number[], [x, y, z]: Rgb): Rgb => [m[0]! * x + m[1]! * y + m[2]! * z, m[3]! * x + m[4]! * y + m[5]! * z, m[6]! * x + m[7]! * y + m[8]! * z];
const linear = (rgb: Rgb): Rgb => rgb.map((v) => Math.sign(v) * toLinear(Math.abs(v))) as unknown as Rgb;

/** The spaces of `color()` read here. */
const SPACES: Readonly<Record<string, (v: Rgb) => Rgb>> = {
  srgb: linear,
  'srgb-linear': (v) => v,
  'display-p3': (v) => times(FROM_P3, linear(v)),
  xyz: (v) => times(FROM_D65, v),
  'xyz-d65': (v) => times(FROM_D65, v),
  'xyz-d50': (v) => times(FROM_D50, v),
};

/** `#rrggbb` from OKLab, a color outside sRGB at less chroma, as `oklchToHex` has it. */
const oklabHex = ([l, a, b]: Rgb): string => oklchToHex({ l, c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180) / Math.PI });

/** `#rrggbb` from CIE Lab, lightness 0..100. */
function labHex(l: number, a: number, b: number): string {
  const y = (l + 16) / 116;
  const back = (t: number): number => (t > 6 / 29 ? t ** 3 : (t - 4 / 29) * (108 / 841));
  return oklabHex(linearToOklab(times(FROM_D50, [0.9642956764 * back(y + a / 500), back(y), 0.8251046025 * back(y - b / 200)])));
}

/** Three numbers where the last two are percentages: the triplet shadcn wrote before it moved to OKLCH. */
const TRIPLET = /^[\d.]+(?:deg)?\s+[\d.]+%\s+[\d.]+%$/;

/**
 * `#rrggbb` of a color value, or `#rrggbbaa` when it carries alpha. Reads the forms a shadcn theme is written in:
 * `#rgb` to `#rrggbbaa`, `oklch()`, `hsl()`, `rgb()`, and a bare HSL triplet such as `0 0% 100%`, and the forms a build
 * tool or a browser writes in their place: `lab()`, `lch()`, `oklab()`, and `color()` in `srgb`, `srgb-linear`,
 * `display-p3`, or an `xyz` space. A color outside sRGB comes back at less chroma. undefined for anything else, which the
 * caller reports with the variable it came from.
 */
export function readColor(raw: string): string | undefined {
  const value = raw.trim().replace(/\s*!important$/, '');
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value);
  if (hex) {
    const digits = hex[1]!;
    if (digits.length === 3 || digits.length === 4) return `#${[...digits].map((d) => d + d).join('')}`.toLowerCase();
    if (digits.length === 6 || digits.length === 8) return `#${digits.toLowerCase()}`;
    return undefined;
  }
  const call = /^(oklch|oklab|lch|lab|color|hsla?|rgba?)\(([^)]*)\)$/i.exec(value);
  const kind = call ? call[1]!.toLowerCase().replace(/a$/, '') : TRIPLET.test(value.split('/')[0]!.trim()) ? 'hsl' : undefined;
  if (!kind) return undefined;
  const [main, extra, ...rest] = (call ? call[2]! : value).split('/');
  if (rest.length) return undefined;
  const parts = main!.trim().split(/[\s,]+/).filter(Boolean);
  const space = kind === 'color' ? SPACES[parts.shift()?.toLowerCase() ?? ''] : undefined;
  if (kind === 'color' && !space) return undefined;
  if (parts.length < 3 || parts.length > 4) return undefined;
  // `rgb(0 0 0 / 50%)` and `rgb(0, 0, 0, 0.5)` both exist, so a fourth number is the alpha.
  const alphaText = extra ?? (parts.length === 4 ? parts[3]! : undefined);
  const alpha = alphaText === undefined ? 1 : num(alphaText.trim());
  const [a, b, c] = parts.map((p) => (p === 'none' ? 0 : num(p)));
  if (![a, b, c, alpha].every((n) => Number.isFinite(n))) return undefined;
  // Hue is degrees, not a fraction, so it is read from the text rather than through `num`.
  const hue = parseFloat(parts[2]!) || 0;
  /** Channel `i`, where 100% is `full`. */
  const of = (i: number, full: number): number => [a!, b!, c!][i]! * (parts[i]!.endsWith('%') ? full : 1);
  const polar = (chroma: number): [number, number] => [chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)];
  const base = kind === 'oklch'
    ? oklchToHex({ l: a!, c: of(1, 0.4), h: hue })
    : kind === 'oklab'
      ? oklabHex([a!, of(1, 0.4), of(2, 0.4)])
    : kind === 'lab'
      ? labHex(of(0, 100), of(1, 125), of(2, 125))
    : kind === 'lch'
      ? labHex(of(0, 100), ...polar(of(1, 150)))
    : space
      ? oklabHex(linearToOklab(space([a!, b!, c!])))
    : kind === 'hsl'
      ? hslHex(parseFloat(parts[0]!) || 0, b!, c!)
      // `num` already turned a percentage into its fraction; a plain channel is 0..255.
      : toHex([a!, b!, c!].map((v, i) => (parts[i]!.endsWith('%') ? v : v / 255)) as [number, number, number]);
  return alpha >= 1 ? base : `${base}${byte(alpha)}`;
}

/** The gray of ours whose hue and chroma sit closest to `hex`, so the surfaces we derive carry the theme's own tint. */
function nearestGray(hex: string): GrayName {
  const point = ({ c, h }: Oklch): readonly [number, number] => [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const [x, y] = point(hexToOklch(hex));
  let best: GrayName = 'neutral';
  let least = Infinity;
  for (const [name, seed] of Object.entries(GRAYS) as [GrayName, Oklch][]) {
    const [u, v] = point(seed);
    const away = Math.hypot(x - u, y - v);
    if (away < least) [best, least] = [name, away];
  }
  return best;
}

const RADII: readonly (readonly [RadiusName, number])[] = [['0', 0], ['2', 2], ['4', 4], ['6', 6], ['8', 8], ['12', 12], ['16', 16]];

/** The radius step nearest `--radius`, the smaller one on a tie. A radius of 24px or more is the pill. */
function readRadius(raw: string): RadiusName | undefined {
  const m = /^(-?[\d.]+)(rem|em|px)?$/.exec(raw.trim());
  if (!m) return undefined;
  const px = m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16;
  if (!(px >= 0)) return undefined;
  if (px >= 24) return 'full';
  return RADII.reduce((best, step) => (Math.abs(step[1] - px) < Math.abs(best[1] - px) ? step : best))[0];
}

/** The token values one brightness of the theme sets. Throws `RangeError` naming the variable it could not read. */
function override(vars: ReadonlyMap<string, string>, where: string): ModeOverride {
  const out: Record<string, string> = {};
  for (const [source, tokens] of COLORS) {
    const raw = vars.get(`--${source}`);
    if (raw === undefined) continue;
    const hex = readColor(raw);
    if (!hex) throw new RangeError(`shadcn theme: ${where} --${source}: ${raw} is not a color this reads (#rrggbb, rgb(), hsl(), oklch(), oklab(), lab(), lch(), color(), or a bare HSL triplet such as "0 0% 100%")`);
    for (const token of tokens) out[token] = hex;
  }
  return out;
}

/**
 * A preset from the text of a shadcn/ui `globals.css`: the `:root` block is the light set and the block under `.dark`
 * (or any other selector with `dark` in it, `prefers-color-scheme` included) is the dark one, so the app's own way of
 * turning on dark mode keeps working. Both the current OKLCH values and the bare HSL triplets of the older convention
 * are read. The brand axes the text does not carry are taken from it where it can be: the accent scale is grown from
 * `--primary`, the gray family is whichever of ours sits closest to `--muted-foreground`, and `--radius` is snapped to
 * the nearest radius step. The rest of the tokens, among them every dark value of a token the theme does not name, are
 * generated as usual, and the contrast pass of `resolvePreset` still runs last, so a pair the theme leaves short is
 * moved into range.
 *
 * Throws `RangeError`, naming what is wrong, when the text has no `:root` block of custom properties, when
 * `--background`, `--foreground` or `--primary` is missing from a block, or when a value is in a form it cannot read.
 * Pass the result through `definePreset({ extends: ... })` to set the axes a shadcn theme has no word for, such as the
 * font or the interface style.
 */
export function shadcnPreset(css: string): Preset {
  const found = blocks(css);
  const light = merge(found.filter((block) => isRoot(block) && !isDark(block)));
  const dark = merge(found.filter(isDark));
  if (!light.size) throw new RangeError('shadcn theme: no :root block declaring CSS variables. A globals.css holds its light values in `:root { --background: ...; }`');
  for (const name of REQUIRED) {
    if (!light.has(`--${name}`)) throw new RangeError(`shadcn theme: :root has no --${name}`);
    if (dark.size && !dark.has(`--${name}`)) throw new RangeError(`shadcn theme: the dark block has no --${name}`);
  }
  const hex = (name: string): string | undefined => {
    const raw = light.get(name);
    if (raw === undefined) return undefined;
    const read = readColor(raw);
    if (!read) throw new RangeError(`shadcn theme: :root ${name}: ${raw} is not a color this reads`);
    return read.slice(0, 7);
  };
  const radiusText = light.get('--radius');
  const radius = radiusText === undefined ? undefined : readRadius(radiusText);
  if (radiusText !== undefined && !radius) throw new RangeError(`shadcn theme: --radius: ${radiusText} is not a length in px, rem or em`);
  return definePreset({
    name: 'shadcn',
    gray: nearestGray(hex('--muted-foreground') ?? hex('--border') ?? hex('--foreground')!),
    accent: hex('--primary') as `#${string}`,
    // The numbers of the `clean` interface style came from shadcn's own components, and `standard` is its 1px border,
    // weak shadow and filled selection.
    style: 'standard',
    font: 'system',
    ui: 'clean',
    ...(radius ? { radius } : {}),
    modes: { light: override(light, ':root'), ...(dark.size ? { dark: override(dark, 'the dark block') } : {}) },
  });
}
