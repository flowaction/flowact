import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCENTS, GRAYS, contrast, hexToOklch, makeScale, oklchToHex, simulate, type Oklch } from '../src/index.ts';

const HEX = /^#[0-9a-f]{6}$/;
const MODES = ['light', 'dark', 'dim', 'black'] as const;
const LEVELS = ['standard', 'high'] as const;
const hueGap = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

// Pairs and ratios from the examples of the W3C ACT rule "Text has minimum contrast" (afw4f7),
// https://www.w3.org/WAI/standards-guidelines/act/rules/afw4f7/. The rule writes ratios cut, not rounded, to the shown decimals.
const PUBLISHED: readonly (readonly [string, string, string])[] = [
  ['#000000', '#ffffff', '21'],
  ['#333333', '#ffffff', '12.6'],
  ['#0000ee', '#ffffff', '9.39'],
  ['#777777', '#eeeeee', '3.85'],
  ['#000000', '#666666', '3.6'],
  ['#aaaaaa', '#ffffff', '2.3'],
];

test('the contrast of every listed reference pair matches its published value to two decimals', () => {
  for (const [fg, bg, published] of PUBLISHED) {
    const places = published.split('.')[1]?.length ?? 0;
    const cut = Math.floor(contrast(fg, bg) * 10 ** places) / 10 ** places;
    assert.equal(cut.toFixed(places), published, `${fg} on ${bg}`);
    assert.equal(contrast(bg, fg), contrast(fg, bg), 'order does not matter');
  }
  assert.equal(contrast('#5a5a5a', '#5a5a5a'), 1);
});

test('oklch round-trips every sRGB corner within 1e-6', () => {
  for (const hex of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff']) {
    assert.equal(oklchToHex(hexToOklch(hex)), hex);
  }
  const white = hexToOklch('#ffffff');
  const black = hexToOklch('#000000');
  assert.ok(Math.abs(white.l - 1) < 1e-6 && white.c < 1e-6, JSON.stringify(white));
  assert.ok(black.l < 1e-6 && black.c < 1e-6, JSON.stringify(black));
});

test('an out-of-gamut color keeps hue and lightness when chroma is cut', () => {
  for (let h = 0; h < 360; h += 15) {
    for (const l of [0.2, 0.35, 0.5, 0.65, 0.8, 0.9]) {
      const asked: Oklch = { l, c: 0.4, h };
      const got = hexToOklch(oklchToHex(asked));
      assert.ok(Math.abs(got.l - l) < 0.005, `lightness ${JSON.stringify(asked)} -> ${JSON.stringify(got)}`);
      assert.ok(hueGap(got.h, h) < 2.5, `hue ${JSON.stringify(asked)} -> ${JSON.stringify(got)}`);
      assert.ok(got.c < 0.4, 'chroma is cut');
    }
  }
});

test('the protan matrix maps a pure red to the paper\'s value', () => {
  // Machado 2009 severity 1.0, first column of protan: linear red 0.152286, green 0.114503, blue -0.003882 (clamped to 0).
  assert.equal(simulate('#ff0000', 'protan'), '#6d5f00');
  // The other columns, and the other two matrices, each through a pure primary (out-of-range channels clamped).
  assert.deepEqual(['#00ff00', '#0000ff'].map((hex) => simulate(hex, 'protan')), ['#ffe500', '#0059ff']);
  assert.deepEqual(['#ff0000', '#00ff00', '#0000ff'].map((hex) => simulate(hex, 'deutan')), ['#a39000', '#efd63a', '#003dfb']);
  assert.deepEqual(['#ff0000', '#00ff00', '#0000ff'].map((hex) => simulate(hex, 'tritan')), ['#ff000f', '#00f7d9', '#006b96']);
  for (const kind of ['protan', 'deutan', 'tritan'] as const) {
    assert.equal(simulate('#ffffff', kind), '#ffffff', `${kind} keeps white`);
    assert.equal(simulate('#000000', kind), '#000000', `${kind} keeps black`);
  }
});

const SEEDS = [
  ...Object.entries(GRAYS).map(([name, seed]) => ({ name, seed, neutral: true })),
  ...Object.entries(ACCENTS).map(([name, seed]) => ({ name, seed, neutral: false })),
];

test('every gray and accent has 12 steps in each brightness and contrast', () => {
  assert.equal(Object.keys(GRAYS).length, 8);
  assert.equal(Object.keys(ACCENTS).length, 18);
  for (const { name, seed, neutral } of SEEDS) {
    for (const mode of MODES) for (const level of LEVELS) {
      const at = `${name} ${mode} ${level}`;
      const steps = makeScale(seed, mode, level, neutral);
      assert.equal(steps.length, 12, at);
      for (const step of steps) assert.match(step, HEX, at);
      // Steps 1-8 (backgrounds, part states, borders) move away from the page: darker in light, lighter in the dark modes.
      const l = steps.map((hex) => hexToOklch(hex).l);
      for (let i = 1; i < 8; i++) assert.ok(mode === 'light' ? l[i]! < l[i - 1]! : l[i]! > l[i - 1]!, `${at} step ${i + 1}`);
      assert.ok(mode === 'light' ? l[0]! > 0.95 : l[0]! < 0.3, `${at} step 1 lightness ${l[0]}`);
      // Step 9 is the accent seed itself in light mode, with the hue kept where the chroma is cut.
      if (mode === 'light' && !neutral) {
        const nine = hexToOklch(steps[8]!);
        assert.ok(Math.abs(nine.l - seed.l) < 0.005 && hueGap(nine.h, seed.h) < 1, `${at} step 9 ${steps[8]}`);
      }
    }
  }
});

test('a generated scale meets each step\'s contrast target on step 1, light and dark', () => {
  for (const { name, seed, neutral } of SEEDS) {
    for (const mode of MODES) for (const level of LEVELS) {
      const at = `${name} ${mode} ${level}`;
      const steps = makeScale(seed, mode, level, neutral);
      const text = contrast(steps[10]!, steps[0]!);
      assert.ok(text >= (level === 'high' ? 7 : 4.5), `${at} step 11 ${text}`);
      assert.ok(contrast(steps[11]!, steps[0]!) >= text, `${at} step 12 is at least step 11`);
    }
  }
});
