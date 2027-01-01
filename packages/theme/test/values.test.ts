import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FONTS, STYLES, applyPreset, contrast, definePreset, luminance, presetCss, resolvePreset, type FontName, type Tokens } from '../src/index.ts';
import { PRESETS, defaultPreset } from '../src/presets/index.ts';
import { flatten } from '../src/color/contrast.ts';
import { simulate } from '../src/color/cvd.ts';

const MODES = ['light', 'dark', 'dim', 'black'] as const;
const plain = (over: object) => definePreset({ name: 't', gray: 'neutral', accent: 'blue', style: 'standard', font: 'system', ...over });

// The style table: radius, border, shadow, default density, selection, surface.
const STYLE_TABLE = {
  standard: ['6', 1, 'weak', 'standard', 'fill', 'solid'],
  sharp: ['0', 1, 'none', 'standard', 'bar', 'solid'],
  soft: ['12', 0, 'medium', 'comfortable', 'fill', 'layered'],
  flat: ['4', 0, 'none', 'standard', 'fill', 'solid'],
  outline: ['6', 1.5, 'none', 'standard', 'outline', 'solid'],
  elevated: ['8', 0, 'strong', 'comfortable', 'fill', 'layered'],
  dense: ['2', 1, 'none', 'compact', 'bar', 'solid'],
  rounded: ['16', 1, 'weak', 'spacious', 'fill', 'layered'],
} as const;
const SHADOW_RANK = { none: 0, weak: 1, medium: 2, strong: 3 } as const;
/** Largest blur radius in a shadow list; `none` is 0. */
const blur = (shadow: string): number => (shadow === 'none' ? 0 : Math.max(...[...shadow.matchAll(/\S+px (\d+)px/g)].map((m) => Number(m[1]))));

test('the line that marks a chosen part keeps its contrast on every fill, in every built-in preset and brightness', () => {
  for (const preset of PRESETS) for (const mode of ['light', 'dark', 'dim', 'black'] as const) for (const level of ['standard', 'high'] as const) {
    const t = resolvePreset(preset, { mode, contrast: level });
    for (const name of ['bg', 'surface-1', 'surface-2', 'surface-3', 'muted', 'input', 'selection', 'primary-subtle']) {
      const back = flatten(t[`--fs-${name}`]!, t['--fs-bg']!);
      assert.ok(contrast(t['--fs-selection-line']!, back) >= (level === 'high' ? 4.5 : 3), `${preset.name} ${mode} ${level} on ${name}`);
    }
  }
});

test('the line that marks a chosen part follows a primary set by hand, and a line set by hand wins', () => {
  const line = (values: Record<string, string>): string => resolvePreset(definePreset({ extends: defaultPreset, name: 'brand', modes: { light: values } }))['--fs-selection-line']!;
  assert.equal(line({ '--fs-primary': '#7a1fa2' }), '#7a1fa2');
  const pale = line({ '--fs-primary': '#ffd54f' });
  assert.ok(contrast(pale, '#fdfdfd') >= 3, `a pale primary is moved: ${pale}`);
  assert.equal(line({ '--fs-primary': '#7a1fa2', '--fs-selection-line': '#00695c' }), '#00695c');
});

test('style 8 bundle values match the style table', () => {
  assert.deepEqual(Object.keys(STYLES), Object.keys(STYLE_TABLE));
  const shadowBlur = new Map<number, number>();
  for (const [style, [radius, border, shadow, density, selection, surface]] of Object.entries(STYLE_TABLE)) {
    const t = resolvePreset(plain({ style }));
    assert.equal(t['--fs-radius'], `${radius}px`, `${style} radius`);
    assert.equal(t['--fs-border-width'], `${border}px`, `${style} border`);
    assert.equal(t['--fs-density'], resolvePreset(plain({ style }), { density })['--fs-density'], `${style} density`);
    assert.equal(t['--fs-selection'] !== 'transparent', selection === 'fill', `${style} selection fill`);
    assert.equal(t['--fs-selection-bar'], { bar: '3px', fill: 'var(--fs-selected-bar)', outline: '0px' }[selection], `${style} selection bar`);
    assert.equal(t['--fs-selection-outline'] !== '0px', selection === 'outline', `${style} selection outline`);
    // Layered: in light the page sits under lighter cards; solid cards are a step darker than the page.
    assert.equal(luminance(t['--fs-surface-1']!) > luminance(t['--fs-bg']!), surface === 'layered', `${style} surface`);
    const rank = SHADOW_RANK[shadow];
    assert.equal(t['--fs-shadow-1'] === 'none', rank === 0, `${style} shadow`);
    const b = blur(t['--fs-shadow-2']!);
    if (shadowBlur.has(rank)) assert.equal(b, shadowBlur.get(rank), `${style} shadow ${shadow} like the other ${shadow} styles`);
    shadowBlur.set(rank, b);
  }
  const ranks = [...shadowBlur.keys()].sort();
  for (let i = 1; i < ranks.length; i++) assert.ok(shadowBlur.get(ranks[i]!)! > shadowBlur.get(ranks[i - 1]!)!, 'a stronger shadow spreads further');
});

// The families each set names, in order, and the generic family it ends on.
const FONT_TABLE: Record<FontName, { readonly names: readonly string[]; readonly generic: string; readonly heading?: string }> = {
  system: { names: ['system-ui'], generic: 'sans-serif' },
  'neutral-sans': { names: ['Inter', 'Geist'], generic: 'sans-serif' },
  korean: { names: ['Pretendard', 'SUIT', '"Noto Sans KR"', 'system-ui'], generic: 'sans-serif' },
  plex: { names: ['"IBM Plex Sans"', '"IBM Plex Sans KR"'], generic: 'sans-serif' },
  humanist: { names: ['"Source Sans 3"', '"Public Sans"'], generic: 'sans-serif' },
  legible: { names: ['"Atkinson Hyperlegible Next"'], generic: 'sans-serif' },
  mono: { names: ['"JetBrains Mono"', '"Geist Mono"'], generic: 'monospace' },
  'serif-heading': { names: ['system-ui'], generic: 'sans-serif', heading: 'serif' },
};
const FAMILY = /^("[A-Za-z0-9 ]+"|-?[A-Za-z][A-Za-z0-9-]*)$/;

test('a font set names fonts only and loads nothing', () => {
  assert.deepEqual(Object.keys(FONTS), Object.keys(FONT_TABLE));
  for (const [font, row] of Object.entries(FONT_TABLE)) {
    const preset = plain({ font });
    const t = resolvePreset(preset);
    for (const [token, generic] of [['--fs-font', row.generic], ['--fs-font-heading', row.heading ?? row.generic]] as const) {
      const stack = t[token]!.split(', ');
      for (const family of stack) assert.match(family, FAMILY, `${font} ${token}`);
      assert.equal(stack.at(-1), generic, `${font} ${token} ends on a generic family`);
    }
    const body = t['--fs-font']!.split(', ');
    const at = row.names.map((name) => body.indexOf(name));
    assert.ok(at.every((i, n) => i >= 0 && (n === 0 || i > at[n - 1]!)), `${font} names ${row.names.join(', ')} in order: ${t['--fs-font']}`);
    for (const display of [{}, { mode: 'system' as const }, { output: 'print' as const }]) {
      assert.doesNotMatch(presetCss(preset, display), /url\(|@font-face|@import|\.woff|\.ttf|\.otf/, `${font} css`);
    }
  }
});

// The heatmap draws sequential steps on the plot background, so every step is a graphical object (WCAG 1.4.11).
// The fit keeps the palette's lightness order, also as each color vision deficiency sees it.
test('every step of the sequential palette keeps 3:1 against the plot background in every built-in preset and brightness, in order', () => {
  const low: { at: string; ratio: number }[] = [];
  const unordered: string[] = [];
  const turned: string[] = [];
  for (const preset of PRESETS) for (const mode of MODES) {
    const t = resolvePreset(preset, { mode });
    const seq = Array.from({ length: 9 }, (_, i) => t[`--fs-seq-${i + 1}`]!);
    const ratios = seq.map((c) => contrast(c, t['--fs-bg']!));
    const ratio = Math.min(...ratios);
    if (ratios[8]! <= ratios[0]!) turned.push(`${preset.name} ${mode}`);
    if (ratio < 3) low.push({ at: `${preset.name} ${mode} seq-${ratios.indexOf(ratio) + 1}`, ratio });
    for (const kind of [undefined, 'protan', 'deutan', 'tritan'] as const) {
      const lum = seq.map((c) => luminance(kind ? simulate(c, kind) : c));
      const up = lum[8]! > lum[0]!;
      if (lum.some((l, i) => i > 0 && (up ? l <= lum[i - 1]! : l >= lum[i - 1]!))) unordered.push(`${preset.name} ${mode} ${kind ?? 'default'}`);
    }
  }
  low.sort((a, b) => a.ratio - b.ratio);
  assert.equal(low.length, 0, `${low.length} of ${PRESETS.length * MODES.length} variants under 3:1, lowest ${low.slice(0, 3).map((l) => `${l.at} ${l.ratio.toFixed(2)}`).join(', ')}`);
  assert.deepEqual(unordered, [], 'luminance runs one way along the palette');
  assert.deepEqual(turned, [], 'the highest step stands out most against the background');
});

/** `:root{a:b;c:d}` as a name-to-value map. */
function declarations(css: string): Tokens {
  const body = /^:root\{(.*)\}$/.exec(css)![1]!;
  return Object.fromEntries(body.split(';').map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)]));
}

test('presetCss of default equals the adopted sheet text', () => {
  for (const mode of ['light', 'dark'] as const) {
    const props: Record<string, string> = {};
    const root = {
      style: { setProperty: (k: string, v: string) => void (props[k] = v), removeProperty: (k: string) => delete props[k] },
      dataset: {} as Record<string, string>,
      ownerDocument: { defaultView: {} },
      dispatchEvent() {},
    } as unknown as HTMLElement;
    applyPreset(root, defaultPreset, { mode });
    assert.deepEqual(declarations(presetCss(defaultPreset, { mode })), props, mode);
  }
});
