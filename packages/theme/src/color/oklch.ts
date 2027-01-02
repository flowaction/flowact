/** A color in OKLCH: lightness 0..1, chroma 0..~0.4, hue in degrees. */
export interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** Linear-light sRGB channels, 0..1 inside the gamut. */
export type Rgb = readonly [number, number, number];

const HEX = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i;

/** `#rrggbb` (or `#rrggbbaa`, alpha dropped) to sRGB channels 0..1. Throws `RangeError` on anything else. */
export function parseHex(hex: string): Rgb {
  const m = HEX.exec(hex.trim());
  if (!m) throw new RangeError(`not a #rrggbb color: ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** sRGB channels 0..1 to `#rrggbb`, clamped. */
export function toHex(rgb: Rgb): string {
  return '#' + rgb.map((v) => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
}

export const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function linearRgb(hex: string): Rgb {
  const [r, g, b] = parseHex(hex);
  return [toLinear(r), toLinear(g), toLinear(b)];
}

export function fromLinearRgb(rgb: Rgb): string {
  return toHex([fromLinear(rgb[0]), fromLinear(rgb[1]), fromLinear(rgb[2])]);
}

/** OKLab from linear sRGB (Björn Ottosson's published matrices). */
export function linearToOklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklch(hex: string): Oklch {
  const [L, a, b] = linearToOklab(linearRgb(hex));
  const c = Math.hypot(a, b);
  return { l: L, c, h: c < 1e-4 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

const inGamut = (rgb: Rgb): boolean => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const rad = (h * Math.PI) / 180;
  return oklabToLinear([l, c * Math.cos(rad), c * Math.sin(rad)]);
}

/** OKLCH to `#rrggbb`. Out of the sRGB gamut, chroma shrinks at the same lightness and hue until it fits. */
export function oklchToHex(color: Oklch): string {
  const l = Math.min(Math.max(color.l, 0), 1);
  let rgb = oklchToLinear({ ...color, l });
  if (!inGamut(rgb)) {
    let [lo, hi] = [0, color.c];
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l, c: mid, h: color.h }))) lo = mid;
      else hi = mid;
    }
    rgb = oklchToLinear({ l, c: lo, h: color.h });
  }
  return fromLinearRgb(rgb);
}

/** Euclidean distance in OKLab between two `#rrggbb` colors. */
export function oklabDistance(a: string, b: string): number {
  const [x, y] = [linearToOklab(linearRgb(a)), linearToOklab(linearRgb(b))];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** `a` and `b` mixed in OKLab, `p` of `a` (0..1): CSS `color-mix(in oklab, a p, b)` as `#rrggbb`. */
export function mixOklab(a: string, b: string, p: number): string {
  const [x, y] = [linearToOklab(linearRgb(a)), linearToOklab(linearRgb(b))];
  return fromLinearRgb(oklabToLinear([0, 1, 2].map((i) => x[i]! * p + y[i]! * (1 - p)) as unknown as Rgb));
}
