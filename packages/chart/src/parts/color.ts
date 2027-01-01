import { sceneColor } from '@flowact/dom/internal';
import type { SceneOptions } from '@flowact/export';

/** Default series colors in slot order, a categorical palette whose neighbours stay apart under color vision deficiency. */
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
// Limit: past 8 series the slots repeat; give such a chart fewer series or set the variables per slot if it matters.
/** Series slot `s`'s color, from 0: its `--fs-chart-series-*` variable over the theme's `--fs-chart-*` over the default. */
export const seriesColor = (s: number): string => {
  const k = s % SERIES.length;
  return `var(--fs-chart-series-${k + 1},var(--fs-chart-${k + 1},${SERIES[k]}))`;
};

const VAR = /^var\((--[\w-]+),(.+)\)$/;
/**
 * A color value with its `var(--name,default)` read through `theme`: the CSS variables on `root` for `'screen'`. A
 * default that is itself a `var()` (a component variable over a theme token) is read the same way, down to its color.
 */
export function colors(theme: NonNullable<SceneOptions['theme']>, root?: Element): (value: string) => string {
  const css = theme === 'screen' && root ? root.ownerDocument.defaultView?.getComputedStyle(root) : undefined;
  const plain = css && root ? sceneColor(root) : (value: string): string => value;
  const color = (value: string): string => {
    const m = VAR.exec(value);
    if (!m) return plain(value);
    const v = typeof theme === 'function' ? theme(m[1]!) : css && plain(css.getPropertyValue(m[1]!).trim());
    return v || color(m[2]!);
  };
  return color;
}

const HEX = /#([\da-f]{3}|[\da-f]{6})\)*$/i;

/**
 * Black or white, whichever contrasts more with `color` (WCAG relative luminance), so at least 4.5:1, when it is hex or
 * a `var()` whose innermost fallback is; the text color otherwise. For a label drawn on a filled mark: pass the mark's
 * color as the renderer paints it (`Frame.color`), since a theme's color can be far from the fallback.
 */
export function ink(color: string): string {
  const m = HEX.exec(color.trim());
  if (!m) return 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
  const hex = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#000' : '#fff';
}
