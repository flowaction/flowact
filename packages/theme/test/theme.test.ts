import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyDisplay, applyPreset, checkPreset, DEFAULT_DISPLAY, contrast, decodePreset, definePreset, encodePreset, ensureContrast, hexToOklch,
  oklchToHex, presetCss, resolvePreset, ICON_NAMES, UI_STYLES,
} from '../src/index.ts';
import { filled } from '../src/icons/filled.ts';
import { line } from '../src/icons/line.ts';
import { lineBold } from '../src/icons/line-bold.ts';
import { compact } from '../src/icons/compact.ts';
import { rounded } from '../src/icons/rounded.ts';
import { weight, weightBold, weightLight } from '../src/icons/weight.ts';
import { PRESETS, defaultPreset, highContrast, presentation, soft, terminal, wireframe } from '../src/presets/index.ts';

const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

test('hex survives a trip through OKLCH, and contrast follows WCAG 2', () => {
  for (const hex of ['#3b73d9', '#e69f00', '#000000', '#ffffff', '#7c3aed']) assert.equal(oklchToHex(hexToOklch(hex)), hex);
  assert.equal(contrast('#000000', '#ffffff'), 21);
  const moved = ensureContrast('#9a9a9a', '#ffffff', 4.5);
  assert.ok(contrast(moved, '#ffffff') >= 4.5);
  assert.equal(ensureContrast('#222222', '#ffffff', 4.5), '#222222');
});

test('definePreset rejects unknown axes and values, and extends merges axis by axis', () => {
  assert.throws(() => definePreset({ ...defaultPreset, name: 'x', gray: 'pink' as never }), RangeError);
  assert.throws(() => definePreset({ ...defaultPreset, name: 'x', colour: 'red' } as never), RangeError);
  assert.throws(() => definePreset({ ...defaultPreset, name: 'x', accent: '#12345' as never }), RangeError);
  assert.throws(() => definePreset({ ...defaultPreset, name: 'x', display: { mode: 'sepia' as never } }), RangeError);
  const mine = definePreset({ extends: soft, name: 'mine', accent: '#0f766e', chart: { sequential: 'magma' } });
  assert.equal(mine.style, 'soft');
  assert.equal(mine.accent, '#0f766e');
  assert.equal(mine.chart?.sequential, 'magma');
});

test('resolvePreset gives every token as a plain value, the same each call, and follows the display', () => {
  const light = resolvePreset(defaultPreset);
  assert.deepEqual(resolvePreset(defaultPreset), light);
  assert.ok(Object.keys(light).length > 120);
  for (const name of ['--fs-bg', '--fs-fg', '--fs-primary', '--fs-time-today', '--fs-chart-1', '--fs-seq-9', '--fs-div-5', '--fs-item-blue']) {
    assert.match(light[name]!, COLOR, name);
  }
  const dark = resolvePreset(defaultPreset, { mode: 'dark' });
  assert.ok(hexToOklch(dark['--fs-bg']!).l < 0.3 && hexToOklch(light['--fs-bg']!).l > 0.95);
  assert.equal(resolvePreset(defaultPreset, { density: 'compact' })['--fs-density'], '0.8');
  assert.equal(resolvePreset(defaultPreset, { textSize: 120, scale: 110 })['--fs-text-scale'], '1.32');
  assert.equal(resolvePreset(defaultPreset, { mode: 'dark', output: 'print' })['--fs-bg'], '#ffffff');
  const seeded = resolvePreset(definePreset({ ...defaultPreset, name: 's', accent: '#2563eb' }));
  assert.equal(seeded['--fs-primary'], '#2563eb');
  assert.notEqual(resolvePreset(defaultPreset, { vision: 'red-green' })['--fs-status-pattern'], 'none');
});

test('every built-in preset passes its contrast pairs in every brightness and contrast', () => {
  assert.equal(PRESETS.length, 30);
  assert.equal(new Set(PRESETS.map((p) => p.name)).size, 30);
  for (const preset of PRESETS) for (const mode of ['light', 'dark', 'dim', 'black'] as const) for (const level of ['standard', 'high'] as const) {
    const result = checkPreset(preset, { mode, contrast: level });
    assert.ok(result.ok, `${preset.name} ${mode} ${level}: ${JSON.stringify([...result.failures, ...result.vision])}`);
  }
});

test('checkPreset reports a pair the preset sets below its minimum', () => {
  const bad = definePreset({ ...defaultPreset, name: 'bad', modes: { light: { '--fs-selection': '#202020' } } });
  const result = checkPreset(bad);
  assert.equal(result.ok, false);
  assert.deepEqual(result.failures.map((f) => `${f.fg}/${f.bg}`), ['on-selection/selection']);
});

test('a preset code reads back to the same axes, and a malformed code throws', () => {
  const mine = definePreset({ extends: soft, name: 'mine', accent: '#0f766e', radius: '4', time: { today: 'band' } });
  const code = encodePreset(mine, soft);
  assert.match(code, /^fs2\.soft\..*\.soft$/);
  const back = decodePreset(code, PRESETS);
  assert.deepEqual(resolvePreset(back), resolvePreset(mine));
  assert.equal(decodePreset(code.replace(/soft$/, 'crisp'), PRESETS).ui, 'crisp');
  const old = decodePreset(encodePreset(defaultPreset).replace(/^fs2/, 'fs1').replace(/\.clean$/, ''));
  assert.equal(old.ui, undefined);
  assert.equal(resolvePreset(old)['--fs-control-md'], '36px');
  assert.throws(() => decodePreset('fs2.x'), RangeError);
  assert.throws(() => decodePreset(`${code}.`, PRESETS), RangeError);
  assert.throws(() => decodePreset(code.replace('soft', 'nope'), PRESETS), RangeError);
});

test('presetCss writes a dark block for system mode', () => {
  const css = presetCss(defaultPreset, { mode: 'system' });
  assert.match(css, /^:root\{color-scheme:light;--fs-bg:#/);
  assert.match(css, /@media \(prefers-color-scheme: dark\)\{:root\{color-scheme:dark;/);
  assert.doesNotMatch(presetCss(defaultPreset, { mode: 'dark' }, '.app'), /@media/);
  assert.doesNotMatch(presetCss(defaultPreset), /@media/);
});

test('applyPreset sets tokens on the root only, sends fs-themechange, and its return removes them', () => {
  const props = new Map<string, string>();
  const events: string[] = [];
  const root = {
    style: { setProperty: (k: string, v: string) => props.set(k, v), removeProperty: (k: string) => props.delete(k) },
    dataset: {} as Record<string, string>,
    ownerDocument: { defaultView: { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) } },
    dispatchEvent: (e: Event) => events.push(e.type),
  } as unknown as HTMLElement;
  const stop = applyPreset(root, defaultPreset, { mode: 'system' });
  assert.equal(root.dataset.fsMode, 'dark');
  assert.equal(props.get('--fs-bg'), resolvePreset(defaultPreset, { mode: 'dark' })['--fs-bg']);
  applyDisplay(root, { density: 'spacious' });
  assert.equal(props.get('--fs-density'), '1.3');
  const replace = applyPreset(root, soft);
  stop();
  assert.equal(root.dataset.fsPreset, 'soft', 'a remover from an earlier call leaves the newer preset');
  replace();
  assert.equal(props.size, 0);
  assert.deepEqual(events, Array(4).fill('fs-themechange'));
});

test('presentation scales text once, and wireframe has no hue in any color token', () => {
  assert.equal(resolvePreset(presentation)['--fs-text-scale'], '1.2');
  for (const mode of ['light', 'dark'] as const) {
    for (const [name, value] of Object.entries(resolvePreset(wireframe, { mode }))) {
      if (COLOR.test(value)) assert.ok(hexToOklch(value).c < 0.02, `${mode} ${name} ${value}`);
    }
  }
});

/** Interface token names, and the four that replace the prototype's style-specific selectors. */
const UI_TOKENS = [
  'control-xs', 'control-sm', 'control-md', 'control-lg', 'control-pad-xs', 'control-pad-sm', 'control-pad-md', 'control-pad-lg',
  'control-gap', 'control-font-size', 'control-weight', 'control-tracking', 'control-border-width', 'label-size', 'label-weight',
  'icon-size', 'icon-stroke', ...['control', 'field', 'card', 'popover', 'item', 'check', 'badge', 'cell', 'tab', 'tab-list', 'avatar',
    'event', 'kbd', 'tooltip', 'switch'].map((n) => `radius-${n}`),
  'layer-color', 'hover-layer', 'press-layer', 'press-shift', 'focus-ring', 'primary-shadow', 'primary-hover-shadow', 'secondary-bg',
  'secondary-fg', 'secondary-border', 'secondary-shadow', 'outline-bg', 'outline-border', 'outline-shadow', 'selected-bg', 'selected-fg', 'selected-bar', 'check-invalid-width',
  'field-bg', 'field-border', 'field-border-bottom', 'field-border-width', 'field-shadow', 'field-pad', 'field-focus',
  'field-focus-border', 'field-invalid', 'addon-bg', 'check-size', 'check-border-width', 'check-shadow', 'switch-w', 'switch-h',
  'switch-thumb-off', 'switch-thumb-on', 'switch-off-bg', 'switch-off-ring', 'switch-thumb-off-bg', 'switch-thumb-shadow',
  'item-active-bg', 'item-selected-bar', 'tab-list-bg', 'tab-list-pad', 'tab-list-shadow', 'tab-h', 'tab-active-bg', 'tab-active-fg',
  'tab-active-shadow', 'tab-indicator', 'seg-bg', 'seg-pad', 'seg-border', 'seg-divider', 'seg-active-bg', 'seg-active-fg',
  'seg-active-shadow', 'seg-check', 'card-bg', 'card-border-width', 'card-pad', 'elev-card', 'elev-popover', 'elev-dialog', 'pop-bg',
  'pop-border-width', 'toolbar-bg', 'toolbar-border-width', 'toolbar-radius', 'toolbar-shadow', 'toolbar-pad', 'kbd-bg',
  'kbd-border-width', 'kbd-shadow', 'cell-size', 'today-bg', 'today-fg', 'today-ring', 'today-dot', 'range-bg', 'range-fg', 'event-mix',
  'event-fg', 'event-bar', 'event-outline', 'event-dot', 'event-shadow', 'badge-h', 'badge-pad', 'badge-font-size', 'badge-weight',
  'avatar-overlap', 'duration', 'ease', ...['primary', 'danger', 'warning', 'success', 'info'].flatMap((n) => [`${n}-subtle`, `on-${n}-subtle`]),
  'radio-on-fill', 'radio-on-dot', 'range-end-shadow', 'event-pad', 'tab-gap',
];

test('every interface style emits every UI kit token, and composable shadows are never none', () => {
  for (const ui of UI_STYLES) {
    const t = resolvePreset(definePreset({ extends: defaultPreset, name: ui, ui }));
    for (const name of UI_TOKENS) assert.ok(t[`--fs-${name}`], `${ui} --fs-${name}`);
    for (const [name, value] of Object.entries(t)) if (/shadow|ring|elev/.test(name)) assert.notEqual(value, 'none', `${ui} ${name}`);
    for (const name of ['primary-subtle', 'on-primary-subtle', 'danger-subtle']) assert.match(t[`--fs-${name}`]!, COLOR);
    assert.doesNotMatch(Object.values(t).join(';'), /color-mix|oklch\(/);
  }
  assert.equal(resolvePreset(defaultPreset)['--fs-control-md'], '36px');
  assert.equal(resolvePreset(terminal)['--fs-control-md'], '28px');
});

test('interface style radius follows the preset radius, heights follow density, and display moves states and motion', () => {
  const tonal = (over: object, display = {}) => resolvePreset(definePreset({ extends: defaultPreset, name: 't', ui: 'tonal', ...over }), display);
  assert.equal(tonal({})['--fs-radius-card'], '16px');
  assert.equal(tonal({ radius: '12' })['--fs-radius-card'], '24px', 'capped at 24');
  assert.equal(tonal({ radius: '0' })['--fs-radius-control'], '0px', 'a pill is square at radius 0');
  assert.equal(tonal({ radius: '0' })['--fs-radius-tab-list'], '0px');
  const compact = tonal({}, { density: 'compact' });
  assert.equal(compact['--fs-control-md'], '32px');
  for (const name of ['control-xs', 'control-sm', 'control-lg', 'tab-h', 'cell-size']) assert.equal(parseFloat(compact[`--fs-${name}`]!) % 2, 0, name);
  assert.equal(tonal({}, { motion: 'none' })['--fs-duration'], '0ms');
  assert.equal(tonal({}, { motion: 'reduced' })['--fs-duration'], '60ms');
  const high = resolvePreset(defaultPreset, { contrast: 'high' });
  assert.equal(high['--fs-hover-layer'], '0.12');
  for (const mode of ['light', 'dark'] as const) {
    const t = resolvePreset(highContrast, { mode });
    assert.ok(contrast(t['--fs-time-nonworking']!, t['--fs-bg']!) >= 1.8, `${mode}: the high contrast nonworking shade shows`);
  }
  // Marks a time view draws across non-working columns keep 3:1 against the raised shade, in every preset and mode.
  for (const preset of PRESETS) for (const mode of ['light', 'dark', 'dim', 'black'] as const) {
    const t = resolvePreset(preset, { mode, contrast: 'high' });
    const shade = t['--fs-time-nonworking']!.slice(0, 7);
    for (const mark of ['time-critical', 'time-dependency', 'time-today', 'time-baseline']) {
      assert.ok(contrast(t[`--fs-${mark}`]!, shade) >= 3, `${preset.name} ${mode}: ${mark} ${t[`--fs-${mark}`]} on the shade ${shade}`);
    }
  }
  assert.equal(high['--fs-field-border'], 'var(--fs-border-strong)');
  assert.equal(high['--fs-focus-ring'], '0 0 0 3px var(--fs-ring)');
  const alphaOf = (shadow: string): number => parseInt(/#000000([0-9a-f]{2})/.exec(shadow)![1]!, 16);
  const light = resolvePreset(defaultPreset)['--fs-elev-dialog']!;
  const dark = resolvePreset(defaultPreset, { mode: 'dark' })['--fs-elev-dialog']!;
  assert.equal(alphaOf(dark), Math.round(0.14 * 2.2 * 255));
  assert.equal(alphaOf(light), Math.round(0.14 * 255));
  assert.throws(() => definePreset({ ...defaultPreset, name: 'x', ui: 'glass' as never }), RangeError);
});

test('every icon set fills every icon name, and a preset hands its set to the root and sets the stroke token', () => {
  for (const set of [line, lineBold, filled, weightLight, weight, weightBold, rounded, compact]) {
    assert.deepEqual(Object.keys(set.icons), [...ICON_NAMES], set.name);
    assert.doesNotThrow(() => definePreset({ extends: soft, name: 'x', icons: set }), set.name);
  }
  // Sets drawn as filled outlines keep their own grid in a nested viewBox and leave the stroke token to the ui axis.
  for (const set of [weightLight, weight, weightBold, rounded, compact]) {
    assert.equal(set.stroke, undefined, set.name);
    for (const value of Object.values(set.icons)) assert.match(value!, /^<svg viewBox="[-\d ]+" fill="currentColor" stroke="none">(<path( fill-rule="evenodd")? d="[^"<>]+"\/>)+<\/svg>$/, set.name);
  }
  assert.equal(resolvePreset(definePreset({ extends: defaultPreset, name: 'x', icons: rounded }))['--fs-icon-stroke'], '2');
  assert.notEqual(weightLight.icons.check, weightBold.icons.check);
  // Without an icon set the interface style's stroke stands; a set with its own weight wins.
  assert.equal(resolvePreset(defaultPreset)['--fs-icon-stroke'], '2');
  assert.equal(resolvePreset(soft)['--fs-icon-stroke'], String(filled.stroke));
  assert.throws(() => definePreset({ extends: soft, name: 'x', icons: { name: 'mine', icons: { gear: 'M0 0' } as never } }), /unknown icon gear/);
  const key = Symbol.for('flowact.icons');
  const root = {
    style: { setProperty() {}, removeProperty() {} },
    dataset: {} as Record<string, string>,
    ownerDocument: { defaultView: {} },
    dispatchEvent() {},
  } as unknown as HTMLElement & Record<symbol, unknown>;
  const stop = applyPreset(root, soft);
  assert.equal(root[key], filled.icons);
  applyPreset(root, defaultPreset);
  assert.equal(root[key], undefined, 'a preset without icons takes the earlier set away');
  applyPreset(root, soft);
  stop();
  assert.equal(root[key], filled.icons, 'a remover from an earlier call leaves the newer set');
});

test('the letter spacing toggle adds 0.02em to the control tracking of every interface style; off, the tracking is the style\'s own', () => {
  for (const ui of UI_STYLES) {
    const preset = definePreset({ ...defaultPreset, name: `r57-14-${ui}`, ui });
    const off = resolvePreset(preset);
    const on = resolvePreset(preset, { a11y: { ...DEFAULT_DISPLAY.a11y, spacing: true } });
    assert.equal(off['--fs-letter-spacing'], 'normal');
    assert.equal(on['--fs-letter-spacing'], '0.02em');
    assert.equal(Math.round((parseFloat(on['--fs-control-tracking']!) - parseFloat(off['--fs-control-tracking']!)) * 1000) / 1000, 0.02, ui);
    assert.match(on['--fs-control-tracking']!, /^\d+(\.\d+)?em$/, ui);
  }
});

test('the today line keeps a color of its own, apart from the critical path', () => {
  // A red today line on a red critical path says nothing: in every preset and mode the two stay apart.
  for (const preset of PRESETS) for (const mode of ['light', 'dark', 'dim', 'black'] as const) {
    // wireframe paints every time mark one gray on purpose.
    if (preset.name === 'wireframe') continue;
    const t = resolvePreset(preset, { mode });
    assert.notEqual(t['--fs-time-today'], t['--fs-time-critical'], `${preset.name} ${mode}: the today line and the critical path share a color`);
  }
});

test('time.critical picks how a critical bar is marked', () => {
  // 'outline' marks a critical bar with a thicker border and leaves its fill, so a bar's own color still shows;
  // 'color', the default, fills it. Before this the setting did nothing.
  const of = (critical: 'color' | 'outline') => resolvePreset(definePreset({ extends: defaultPreset, name: critical, time: { ...defaultPreset.time, critical } }));
  const outline = of('outline');
  const colored = of('color');
  assert.equal(outline['--fs-time-critical-fill'], 'transparent');
  assert.equal(colored['--fs-time-critical-fill'], colored['--fs-time-critical']);
  assert.equal(outline['--fs-time-critical-width'], '2px');
  assert.equal(colored['--fs-time-critical-width'], '1px');
});
