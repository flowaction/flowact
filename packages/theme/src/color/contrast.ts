import { fromLinearRgb, hexToOklch, linearRgb, oklchToHex, parseHex, toHex } from './oklch.ts';

/**
 * The opaque `#rrggbb` a color paints when it is laid over `bg`. `#rrggbb` and anything that is not a color come
 * back unchanged, `transparent` reads as `bg`. Contrast is a property of what reaches the eye, so a value carrying
 * alpha has to come through here before it is measured: `#00000066` reads as black against white, 21:1, while what
 * it draws there is `#999999`, 2.85:1.
 */
export function flatten(value: string, bg: string): string {
  if (value === 'transparent') return bg;
  if (value.length !== 9) return value;
  const alpha = parseInt(value.slice(7), 16) / 255;
  const [fg, back] = [parseHex(value), parseHex(bg)];
  return toHex([0, 1, 2].map((i) => fg[i]! * alpha + back[i]! * (1 - alpha)) as [number, number, number]);
}

/** WCAG 2 relative luminance of `#rrggbb`. */
export function luminance(hex: string): number {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio of two `#rrggbb` colors, 1..21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * `fg` moved in OKLCH lightness, away from `bg`, until its contrast with `bg` reaches `min`. Hue and chroma stay. Returns
 * `fg` unchanged when it already passes, and the end of the lightness range when nothing reaches `min`.
 */
export function ensureContrast(fg: string, bg: string, min: number): string {
  if (contrast(fg, bg) >= min) return fg;
  const color = hexToOklch(fg);
  const darker = hexToOklch(bg).l > 0.6;
  for (let step = 1; step <= 100; step++) {
    const l = darker ? color.l - step * 0.01 : color.l + step * 0.01;
    const hex = oklchToHex({ ...color, l });
    if (contrast(hex, bg) >= min || l <= 0 || l >= 1) return hex;
  }
  return darker ? '#000000' : '#ffffff';
}

/** Whichever of `light` and `dark` has more contrast with `bg`. */
export function onColor(bg: string, light = '#ffffff', dark = '#111111'): string {
  return contrast(light, bg) >= contrast(dark, bg) ? light : dark;
}

/**
 * The stretch of a low-to-high ramp whose colors keep `min` contrast with `bg`, resampled to as many steps. Colors blend
 * in linear light, where luminance is linear, so luminance keeps running one way and the order survives. The cut end is
 * the one that fails; a ramp that passes at both ends, or fails at both, comes back as it is.
 */
export function fitRamp(colors: readonly string[], bg: string, min: number): readonly string[] {
  const lin = colors.map(linearRgb);
  const last = lin.length - 1;
  const at = (t: number): string => {
    const i = Math.min(Math.floor(t * last), last - 1);
    const f = t * last - i;
    return fromLinearRgb([0, 1, 2].map((k) => lin[i]![k]! * (1 - f) + lin[i + 1]![k]! * f) as [number, number, number]);
  };
  const ok = (t: number): boolean => contrast(at(t), bg) >= min;
  const [low, high] = [ok(0), ok(1)];
  if (low === high) return colors;
  // Halve between the failing end and the passing end; `good` always passes after rounding to #rrggbb.
  let [bad, good] = low ? [1, 0] : [0, 1];
  for (let i = 0; i < 30; i++) {
    const mid = (bad + good) / 2;
    if (ok(mid)) good = mid;
    else bad = mid;
  }
  const [from, to] = low ? [0, good] : [good, 1];
  return colors.map((_, i) => at(from + ((to - from) * i) / last));
}
