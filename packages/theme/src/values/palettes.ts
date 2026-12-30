// Chart palettes. Values with a source line are copied from that source
// (attribution: package README, source notice section); the rest are own values in OKLCH.
import { oklchToHex } from '../color/oklch.ts';

const own = (l: number, c: number, hues: readonly number[]): string[] => hues.map((h) => oklchToHex({ l, c, h }));
const HUES = [255, 45, 145, 25, 295, 190, 350, 80, 220, 60];

// Source: Okabe & Ito 2008 "Color Universal Design" (public color list). Slots 9-10 are own grays.
const SAFE = ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#000000', '#999999', '#5c5c5c'];
// Source: d3-scale-chromatic@3.1.1 dist/d3-scale-chromatic.js schemeSet2, schemeDark2 (ColorBrewer, Apache-2.0).
// Slots 9-10 are own.
const SET2 = ['#66c2a5', '#fc8d62', '#8da0cb', '#e78ac3', '#a6d854', '#ffd92f', '#e5c494', '#b3b3b3', '#7fb8d8', '#d9a6a6'];
const DARK2 = ['#1b9e77', '#d95f02', '#7570b3', '#e7298a', '#66a61e', '#e6ab02', '#a6761d', '#666666', '#2b6c9e', '#9e2b48'];
// Source: nordtheme/nord develop@005e87ea src/nord.scss (MIT), nord10, nord11, nord14, nord13, nord15, nord8, nord12, nord7, nord9, nord3.
const GLACIER = ['#5e81ac', '#bf616a', '#a3be8c', '#ebcb8b', '#b48ead', '#88c0d0', '#d08770', '#8fbcbb', '#81a1c1', '#4c566a'];
// Source: @catppuccin/palette@1.8.0 esm/palette.js (MIT), latte blue, peach, green, red, mauve, teal, pink, yellow,
// sapphire, maroon.
const CANDY = ['#1e66f5', '#fe640b', '#40a02b', '#d20f39', '#8839ef', '#179299', '#ea76cb', '#df8e1d', '#209fb5', '#e64553'];

/** Categorical palettes, 10 colors each. `suite` is the default. */
export const CATEGORICAL = {
  suite: own(0.6, 0.15, HUES),
  vivid: own(0.63, 0.21, HUES),
  muted: own(0.6, 0.08, HUES),
  pastel: own(0.85, 0.08, HUES),
  deep: own(0.45, 0.13, HUES),
  safe: SAFE,
  'brewer-set2': SET2,
  'brewer-dark2': DARK2,
  glacier: GLACIER,
  candy: CANDY,
} as const satisfies Record<string, readonly string[]>;

// Source: d3-scale-chromatic@3.1.1 dist/d3-scale-chromatic.js. viridis and magma (matplotlib, CC0) sampled at 9 even
// stops of their 256-entry ramps; cividis from its polynomial at t = 0, 1/8 .. 1; Blues, Greens, RdBu, PRGn, BrBG are
// the 9-class ColorBrewer schemes (Apache-2.0).
const VIRIDIS = ['#440154', '#472d7b', '#3b528b', '#2c728e', '#21918c', '#27ad81', '#5cc863', '#aadc32', '#fde725'];
const MAGMA = ['#000004', '#1d1147', '#51127c', '#832681', '#b73779', '#e55064', '#fb8761', '#fec287', '#fcfdbf'];
const CIVIDIS = ['#002051', '#11366c', '#3c4d6e', '#62646f', '#7f7c75', '#9a9478', '#bbaf71', '#e2cb5c', '#fdea45'];
const BLUES = ['#f7fbff', '#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'];
const GREENS = ['#f7fcf5', '#e5f5e0', '#c7e9c0', '#a1d99b', '#74c476', '#41ab5d', '#238b45', '#006d2c', '#00441b'];
const RDBU = ['#b2182b', '#d6604d', '#f4a582', '#fddbc7', '#f7f7f7', '#d1e5f0', '#92c5de', '#4393c3', '#2166ac'];
const PRGN = ['#762a83', '#9970ab', '#c2a5cf', '#e7d4e8', '#f7f7f7', '#d9f0d3', '#a6dba0', '#5aae61', '#1b7837'];
const BRBG = ['#8c510a', '#bf812d', '#dfc27d', '#f6e8c3', '#f5f5f5', '#c7eae5', '#80cdc1', '#35978f', '#01665e'];

/**
 * Sequential palettes, 9 colors in luminance order. `resolvePreset` turns one round where its last color stands out
 * less against the background than its first, so step 9 is always the high end. `accent-ramp` is built from the accent
 * scale at resolve time.
 */
export const SEQUENTIAL = { viridis: VIRIDIS, cividis: CIVIDIS, magma: MAGMA, blues: BLUES, greens: GREENS } as const;
/** Diverging palettes, 9 colors, 5 is the middle. `accent-gray` is built at resolve time. */
export const DIVERGING = { 'red-blue': RDBU, 'purple-green': PRGN, 'brown-teal': BRBG } as const;

export type CategoricalName = keyof typeof CATEGORICAL;
export type SequentialName = keyof typeof SEQUENTIAL | 'accent-ramp';
export type DivergingName = keyof typeof DIVERGING | 'accent-gray';

/** Palettes whose low contrast is the point; their pairs report as exempt. */
export const LOW_CONTRAST_PALETTES: ReadonlySet<string> = new Set(['pastel']);
