import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkPreset, contrast, definePreset, presetCss, readColor, resolvePreset, shadcnPreset, type Tokens } from '../src/index.ts';
import { defaultPreset } from '../src/presets/default.ts';

const FIXTURES = new URL('../../../fixtures/shadcn/', import.meta.url).pathname;
const read = (name: string): string => readFileSync(join(FIXTURES, name), 'utf8');
const themes = (): string[] => readdirSync(FIXTURES).filter((f) => f.endsWith('.css')).sort();

test('readColor reads every color form a shadcn theme is written in', () => {
  // The current form: OKLCH, with alpha as a percentage or a fraction, and lightness either way.
  assert.equal(readColor('oklch(1 0 0)'), '#ffffff');
  assert.equal(readColor('oklch(0.145 0 0)'), '#0a0a0a');
  assert.equal(readColor('oklch(1 0 0 / 10%)'), '#ffffff1a');
  assert.equal(readColor('oklch(0.12 0 0 / 0.06)'), '#0606060f');
  assert.equal(readColor('oklch(0% 0 0)'), '#000000');
  // The older convention: a bare HSL triplet, read as `hsl(var(--x))`.
  assert.equal(readColor('0 0% 100%'), '#ffffff');
  assert.equal(readColor('222.2 84% 4.9%'), '#020817');
  assert.equal(readColor('214.3 31.8% 91.4%'), '#e2e8f0');
  // And the forms the shadcn CLI also accepts.
  assert.equal(readColor('hsl(210 40% 98%)'), '#f8fafc');
  assert.equal(readColor('#abc'), '#aabbcc');
  assert.equal(readColor('#1A2B3C'), '#1a2b3c');
  assert.equal(readColor('rgb(25, 118, 210)'), '#1976d2');
  assert.equal(readColor('rgb(25 118 210 / 50%)'), '#1976d280');
  // What a bundler and a browser write in place of them. The first is Turbopack's text for oklch(0.55 0.2 300).
  assert.equal(readColor('lab(44.4689% 46.1814 -61.6621)'), readColor('oklch(0.55 0.2 300)'));
  assert.equal(readColor('lab(100 0 0 / 0.1)'), '#ffffff1a');
  assert.equal(readColor('lab(54.29 80.81 69.89)'), '#ff0000');
  assert.equal(readColor('lch(54.29% 106.84 40.86)'), '#ff0000');
  assert.equal(readColor('oklab(0.62796 0.22486 0.12585)'), '#ff0000');
  assert.equal(readColor('color(srgb 0.098 0.463 0.824 / 50%)'), '#1976d280');
  assert.equal(readColor('color(srgb-linear 0 0 1)'), '#0000ff');
  assert.equal(readColor('color(display-p3 0.6 0.6 0.6)'), '#999999');
  assert.equal(readColor('color(xyz 0.95046 1 1.08906)'), '#ffffff');
  assert.match(readColor('color(display-p3 1 0 0)')!, /^#ff/, 'outside sRGB');
  assert.equal(readColor('color(rec2020 1 0 0)'), undefined);
  // Not a color, so the caller can name the variable it came from.
  for (const value of ['var(--color-blue-300)', 'color-mix(in oklab, red, blue)', '0.625rem', 'rebeccapurple', '212.7 26.8% 83.9']) {
    assert.equal(readColor(value), undefined, value);
  }
});

test('shadcnPreset reads the current scaffold into the tokens the views draw from', () => {
  const preset = shadcnPreset(read('default.css'));
  const light = resolvePreset(preset, { mode: 'light' });
  const dark = resolvePreset(preset, { mode: 'dark' });
  // The theme's own values, under our names, in both brightnesses.
  assert.equal(light['--fs-bg'], '#ffffff');
  assert.equal(dark['--fs-bg'], '#0a0a0a');
  assert.equal(light['--fs-fg'], '#0a0a0a');
  assert.equal(dark['--fs-fg'], '#fafafa');
  assert.equal(light['--fs-surface-1'], '#ffffff', '--card');
  assert.equal(dark['--fs-surface-1'], '#171717');
  assert.equal(light['--fs-muted-fg'], '#737373');
  assert.equal(dark['--fs-border'], '#ffffff1a', 'a translucent border keeps its alpha');
  // `--radius: 0.625rem` is 10px, which sits between two steps and takes the smaller.
  assert.equal(preset.radius, '8');
  assert.equal(light['--fs-radius'], '8px');
  // A shadcn theme has no word for a warning, a non-working day or a heatmap ramp, so those are still ours.
  for (const name of ['--fs-surface-3', '--fs-warning', '--fs-success', '--fs-time-nonworking', '--fs-seq-9', '--fs-item-blue']) {
    assert.match(light[name]!, /^#[0-9a-f]{6}$/, name);
  }
  // And they follow the brightness asked for, which is what makes the dark side of a read theme hold together.
  for (const name of ['--fs-surface-3', '--fs-time-nonworking', '--fs-seq-9', '--fs-item-blue']) {
    assert.notEqual(light[name], dark[name], `${name} differs between light and dark`);
  }
});

test('shadcnPreset reads the older bare HSL triplets and a theme nested in @layer', () => {
  const slate = resolvePreset(shadcnPreset(read('slate-hsl.css')), { mode: 'light' });
  assert.equal(slate['--fs-bg'], '#ffffff');
  assert.equal(slate['--fs-border'], '#e2e8f0');
  // taxonomy declares its blocks inside `@layer base`, with blank lines between them and no chart colors.
  const taxonomy = shadcnPreset(read('taxonomy.css'));
  assert.equal(resolvePreset(taxonomy, { mode: 'dark' })['--fs-bg'], '#030711');
  assert.equal(taxonomy.modes!.light!['--fs-chart-1'], undefined, 'a theme without chart colors keeps ours');
  assert.match(resolvePreset(taxonomy, { mode: 'light' })['--fs-chart-1']!, /^#[0-9a-f]{6}$/);
});

test('the app keeps its own dark class: presetCss writes a block per brightness', () => {
  const preset = shadcnPreset(read('default.css'));
  const light = resolvePreset(preset, { mode: 'light' })['--fs-bg'];
  const dark = resolvePreset(preset, { mode: 'dark' })['--fs-bg'];
  const css = `${presetCss(preset, { mode: 'light' }, ':root')}\n${presetCss(preset, { mode: 'dark' }, '.dark')}`;
  assert.match(css, new RegExp(`:root\\{color-scheme:light;[^}]*--fs-bg:${light}`));
  assert.match(css, new RegExp(`\\.dark\\{color-scheme:dark;[^}]*--fs-bg:${dark}`));
  assert.ok(css.indexOf('.dark{') > css.indexOf(':root{'), 'the dark block comes second, so it wins the tie');
});

test('definePreset takes the result further, and the axes a theme has no word for are ours', () => {
  const base = shadcnPreset(read('default.css'));
  const mine = definePreset({ extends: base, name: 'mine', font: 'humanist', ui: 'soft', style: 'elevated' });
  assert.equal(resolvePreset(mine)['--fs-bg'], resolvePreset(base)['--fs-bg'], 'the theme survives');
  assert.match(resolvePreset(mine)['--fs-font']!, /Source Sans 3/);
  assert.notEqual(resolvePreset(mine)['--fs-card-border-width'], resolvePreset(base)['--fs-card-border-width'], 'the interface style changed');
});

test('a light block written as :root:not(.dark) is the light one', () => {
  // The selector names dark in order to exclude it, so reading it as the dark block loses the light values whole.
  const css = ':root:not(.dark){--background:oklch(1 0 0);--foreground:oklch(0.145 0 0);--primary:oklch(0.2 0 0)}'
    + '.dark{--background:oklch(0.145 0 0);--foreground:oklch(1 0 0);--primary:oklch(0.9 0 0)}';
  const preset = shadcnPreset(css);
  assert.equal(resolvePreset(preset, { mode: 'light' })['--fs-bg'], '#ffffff');
  assert.equal(resolvePreset(preset, { mode: 'dark' })['--fs-bg'], '#0a0a0a');
});

/**
 * Other kits write their text colors as `rgba()`, and the kit guide tells a reader to hand those over.
 * Measured as opaque, `#00000066` is black on white at 21:1 and nothing would ever move it; what it paints there is
 * `#999999` at 2.85:1, under the 4.5:1 body text needs.
 */
test('a translucent text color is measured over its background, and moved when what it paints is short', () => {
  const page = { '--fs-bg': '#ffffff' };
  const read = (value: string): Tokens =>
    resolvePreset(definePreset({ extends: defaultPreset, name: 'kit', modes: { light: { ...page, '--fs-muted-fg': value } } }), { mode: 'light' });

  // Opaque, this reads as 21:1 and passes; over white it paints #999999, so it has to move.
  const short = read('#00000066');
  assert.equal(contrast('#00000066'.slice(0, 7), '#ffffff'), 21, 'the opaque reading passes');
  assert.ok(contrast('#999999', '#ffffff') < 4.5, 'and what it paints does not');
  assert.notEqual(short['--fs-muted-fg'], '#00000066');
  assert.ok(contrast(short['--fs-muted-fg']!, '#ffffff') >= 4.5, `${short['--fs-muted-fg']} reaches the minimum`);
  assert.equal(short['--fs-muted-fg']!.length, 7, 'and it is opaque, a translucent one being pulled back by the page');

  // rgba(0, 0, 0, 0.6), a common secondary text color, paints 5.3:1 and is left as it was.
  assert.equal(read('#00000099')['--fs-muted-fg'], '#00000099', 'a translucent color that passes keeps its alpha');
  assert.deepEqual(checkPreset(definePreset({ extends: defaultPreset, name: 'kit', modes: { light: { ...page, '--fs-muted-fg': '#00000066' } } }), { mode: 'light' }).failures, []);
});

test('bad or partial input is reported with the variable that caused it', () => {
  const ok = ':root{--background:oklch(1 0 0);--foreground:oklch(0.145 0 0);--primary:oklch(0.2 0 0);}';
  assert.throws(() => shadcnPreset('body{color:red}'), /no :root block/);
  assert.throws(() => shadcnPreset('.theme-zinc{--background:oklch(1 0 0)}'), /no :root block/);
  assert.throws(() => shadcnPreset(':root{--background:oklch(1 0 0)}'), /:root has no --foreground/);
  assert.throws(() => shadcnPreset(`${ok}.dark{--background:oklch(0.1 0 0)}`), /the dark block has no --foreground/);
  assert.throws(() => shadcnPreset(ok.replace('oklch(0.2 0 0)', 'var(--brand)')), /--primary: var\(--brand\) is not a color/);
  // The malformed triplet that shadcn's own legacy data carries: the last percent sign is missing.
  assert.throws(() => shadcnPreset(ok.replace('oklch(0.2 0 0)', '212.7 26.8% 83.9')), /--primary: 212\.7 26\.8% 83\.9 is not a color/);
  assert.throws(() => shadcnPreset(`${ok}:root{--radius:1vw}`), /--radius: 1vw is not a length/);
});

/**
 * Every real theme under fixtures/shadcn, in both brightnesses and at both contrast levels. The pairs the suite
 * checks have to pass, because a theme read from an app is exactly where a value nobody generated arrives.
 */
test('every published theme passes the contrast check in light and dark, standard and high', () => {
  const failed: string[] = [];
  for (const file of themes()) {
    const preset = shadcnPreset(read(file));
    for (const mode of ['light', 'dark'] as const) {
      for (const level of ['standard', 'high'] as const) {
        const result = checkPreset(preset, { mode, contrast: level });
        for (const f of result.failures) failed.push(`${file} ${mode}/${level}: ${f.fg} on ${f.bg} ${f.ratio} under ${f.min}`);
      }
    }
  }
  assert.deepEqual(failed, []);
  assert.ok(themes().length >= 6, `${themes().length} themes read`);
});

/**
 * What the contrast pass moves away from the theme's own value, written down so a change to that pass shows up here
 * as a name rather than as a different screenshot. A token that is drawn on the page (text, a part) can only move
 * further from the page; the four status fills are only ever a background for their own label, so they are allowed
 * to move either way and `slate-hsl.css light --fs-danger` in fact moves nearer the page, from 3.76:1 to 3.20:1.
 */
test('the values the contrast pass moves are these, and the ones drawn on the page move away from it', () => {
  const ON_PAGE = /^--fs-(fg|surface-fg|muted-fg|primary|ring|chart-\d+)$/;
  const moved: string[] = [];
  for (const file of themes()) {
    const preset = shadcnPreset(read(file));
    for (const mode of ['light', 'dark'] as const) {
      const tokens = resolvePreset(preset, { mode });
      const bg = tokens['--fs-bg']!.slice(0, 7);
      for (const [name, value] of Object.entries(preset.modes?.[mode] ?? {})) {
        if (tokens[name] === value) continue;
        const [before, after] = [value, tokens[name]!].map((hex) => contrast(hex.slice(0, 7), bg));
        if (ON_PAGE.test(name)) assert.ok(after! >= before!, `${file} ${mode} ${name} moved nearer the page, ${before} to ${after}`);
        moved.push(`${file} ${mode} ${name}`);
      }
    }
  }
  assert.deepEqual(moved, [
    'ai-chatbot.css light --fs-muted-fg', 'ai-chatbot.css light --fs-chart-4', 'ai-chatbot.css light --fs-chart-5',
    'ai-chatbot.css dark --fs-muted-fg', 'ai-chatbot.css dark --fs-ring', 'ai-chatbot.css dark --fs-chart-1',
    'default.css light --fs-ring', 'default.css light --fs-chart-4', 'default.css light --fs-chart-5',
    'default.css dark --fs-chart-1',
    'docs-sidebar-hsl.css light --fs-ring', 'docs-sidebar-hsl.css light --fs-chart-4', 'docs-sidebar-hsl.css light --fs-chart-5',
    'doom-64.css light --fs-muted-fg', 'doom-64.css light --fs-chart-3', 'doom-64.css light --fs-chart-4', 'doom-64.css light --fs-chart-5',
    'slate-hsl.css light --fs-danger', 'slate-hsl.css light --fs-chart-4', 'slate-hsl.css light --fs-chart-5',
    'taxonomy.css light --fs-danger', 'taxonomy.css light --fs-ring',
    'taxonomy.css dark --fs-ring',
    'vintage-paper.css light --fs-primary', 'vintage-paper.css light --fs-chart-4', 'vintage-paper.css light --fs-chart-5',
    'vintage-paper.css dark --fs-chart-5',
  ]);
});

/**
 * The case that made the primary fill branch in `resolvePreset`: a mid-tone brand color on a light page. Lightening
 * the fill until the page's own dark ink reads on it walks it back under the 3:1 it holds against the page, so the
 * label is plain white instead and the fill moves the other way, which keeps both.
 */
test('a mid-tone primary on a light page is darkened, not lightened, and holds both minimums', () => {
  const preset = shadcnPreset(read('vintage-paper.css'));
  const tokens = resolvePreset(preset, { mode: 'light' });
  const [theme, ours, bg] = [preset.modes!.light!['--fs-primary']!, tokens['--fs-primary']!, tokens['--fs-bg']!];
  assert.ok(contrast(ours, bg) > contrast(theme, bg), `${theme} at ${contrast(theme, bg).toFixed(2)}:1 moved away from the page`);
  assert.ok(contrast(ours, bg) >= 3, 'so it is still a visible part on the page');
  assert.ok(contrast(tokens['--fs-on-primary']!, ours) >= 4.5, 'with readable text on it');
  assert.equal(tokens['--fs-on-primary'], '#ffffff', 'which is plain white, not the page ink');
});
