// Preset scope and the theme pages. (1) Two roots of one page take two presets through `applyPreset`:
// each root's subtree resolves its own preset's tokens, nothing outside the roots changes its look or the page root's
// tokens, and the release functions bring every element back. (2) In the theme editor every axis control, over every
// value, moves only the tokens of its axis: a color axis changes colors only and leaves
// the chart palettes alone, a shape or time axis changes its own token names only. (3) A preset code copied from the
// editor and loaded into a fresh editor gives the same tokens on the page and on every preview pane. (4) Tab reaches
// every axis control of the editor and keys alone change each one (type-ahead on a select, Space on the seed toggle, a
// typed hex in the seed hex field: WebKit never tabs to the seed color, so the hex field is the keyboard path to it in
// every browser, and a malformed hex is marked invalid and leaves the seed alone). (5) The gallery draws 30 presets x light
// and dark: every swatch chip has a box and paints the token value it names. (6) Under every font set the Grid number
// columns end their digits at the cell's right padding.
// The theme module runs in the page from the installed @flowact/theme with its types stripped (node:module), so the
// test uses the real `applyPreset` and presets without a demo page of its own. Builds the demo first. Runs in Chrome,
// Firefox, and WebKit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { FONTS, UI_STYLES, definePreset, resolvePreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

const skip = browserSkip();
const THEME_SRC = new URL('.', import.meta.resolve('@flowact/theme'));

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** A new tab on `page` with `/__theme/<file>.ts` served from the theme source as JavaScript. Page errors fail the test. */
async function open(page, ready) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/__theme/**', (r) => {
    const file = new URL(new URL(r.request().url()).pathname.slice('/__theme/'.length), THEME_SRC);
    return r.fulfill({ contentType: 'text/javascript', body: stripTypeScriptTypes(readFileSync(file, 'utf8')) });
  });
  await tab.goto(`${base}/${page}`);
  if (ready) await tab.waitForFunction(ready);
  await settle(tab);
  return { tab, errors, done: () => context.close() };
}

/** Two frames, so a theme change has been drawn. */
const settle = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('two roots keep two presets, nothing outside them changes, and releasing both restores the page', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('ui-kit.html?ui=clean', () => document.querySelectorAll('.uk-row').length >= 3);
  try {
    const out = await tab.evaluate(async () => {
      const { applyPreset, resolvePreset } = await import('/__theme/index.ts');
      const { PRESETS } = await import('/__theme/presets/index.ts');
      const [a, b] = document.querySelectorAll('.uk-row');
      const PROPS = ['color', 'background-color', 'border-top-color', 'border-top-width', 'border-top-left-radius', 'box-shadow', 'outline-color', 'font-family', 'font-size', 'font-variant-numeric', 'fill', 'stroke'];
      const all = [...document.querySelectorAll('*')];
      const look = () => all.map((el) => { const s = getComputedStyle(el); return PROPS.map((p) => s.getPropertyValue(p)).join(';'); });
      const pageTokens = () => document.documentElement.style.cssText + '|' + document.body.style.cssText;
      const computed = (el, names) => JSON.stringify(names.map((n) => getComputedStyle(el).getPropertyValue(n).trim()));
      const own = (el, names) => JSON.stringify(Object.fromEntries(names.map((n) => [n, el.style.getPropertyValue(n)])));
      // Colors transition into a preset; the look is read once they end.
      const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        .then(() => Promise.all(document.getAnimations().filter((t) => t instanceof CSSTransition).map((t) => t.finished.catch(() => {}))));
      const before = look();
      const beforePage = pageTokens();
      const events = [];
      document.addEventListener('fs-themechange', (e) => events.push(e.target === a ? 'a' : e.target === b ? 'b' : 'other'));
      const pa = PRESETS.find((p) => p.name === 'midnight');
      const pb = PRESETS.find((p) => p.name === 'terminal');
      const releaseA = applyPreset(a, pa);
      const releaseB = applyPreset(b, pb);
      await drawn();
      const applied = look();
      const outside = all.flatMap((el, i) => (a.contains(el) || b.contains(el) || applied[i] === before[i] ? [] : [`${el.tagName}.${el.className}`]));
      const changedIn = (root) => all.filter((el, i) => root.contains(el) && applied[i] !== before[i]).length;
      const wantA = resolvePreset(pa);
      const wantB = resolvePreset(pb);
      // The root holds its preset's tokens, and the deepest element under it inherits them.
      const leaf = (root) => [...root.querySelectorAll('*')].at(-1);
      const holds = (root, want, names = Object.keys(want)) => own(root, names) === JSON.stringify(want) && computed(leaf(root), names) === computed(root, names);
      const result = {
        outside, pageSame: pageTokens() === beforePage, changedA: changedIn(a), changedB: changedIn(b),
        presets: [a.dataset.fsPreset, b.dataset.fsPreset, document.documentElement.dataset.fsPreset],
        aOk: holds(a, wantA), bOk: holds(b, wantB),
        events: [...events],
      };
      releaseA();
      releaseB();
      await drawn();
      const released = look();
      result.restored = all.filter((el, i) => released[i] !== before[i]).map((el) => `${el.tagName}.${el.className}`);
      result.rootsClean = [a, b].map((el) => el.getAttribute('style') ?? '');
      return result;
    });
    assert.deepEqual(out.outside, [], 'no element outside the two roots changes its look');
    assert.ok(out.pageSame, 'the page root and body keep their tokens');
    assert.deepEqual(out.presets.slice(0, 2), ['midnight', 'terminal'], 'each root names its own preset');
    assert.ok(out.changedA > 0 && out.changedB > 0, 'each root redraws under its preset');
    assert.ok(out.aOk, 'the first root subtree resolves midnight tokens');
    assert.ok(out.bOk, 'the second root subtree resolves terminal tokens');
    assert.deepEqual(out.events, ['a', 'b'], 'fs-themechange comes from each root once');
    assert.deepEqual(out.restored, [], 'releasing both roots restores every element');
    assert.deepEqual(out.rootsClean, ['', ''], 'the roots keep no token after release');
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

/** The editor with its preview panes loaded and themed. */
const EDITOR_READY = () => document.documentElement.dataset.fsPreset === 'default-custom' &&
  [...document.querySelectorAll('iframe')].every((f) => f.contentDocument?.readyState === 'complete' && f.contentDocument.documentElement.dataset.fsPreset === 'default-custom');

const HEIGHTS = /^--fs-(density|control-(xs|sm|md|lg)|tab-h|cell-size)$/;
// Sequential steps are fitted to the background, so an axis that moves the background moves them.
const PALETTE = /^--fs-(chart|div)-\d+$/;
/** `value` with every `#rrggbb(aa)` color replaced, so two values that differ in colors only compare equal. */
const shape = (value) => value?.replace(/#[0-9a-f]{6}([0-9a-f]{2})?\b/gi, '#');
const colorsOnly = (name, from, to) => shape(from) === shape(to);
const brandColor = (name, from, to) => colorsOnly(name, from, to) && !PALETTE.test(name);
const named = (re) => (name) => re.test(name);
/**
 * The tokens the interface style owns: the names `ui` moves in the resolved tokens of a built-in preset. A name the
 * four styles agree on everywhere is left out, since the editor's `ui` control cannot move it either.
 */
const UI_NAMES = new Set();
for (const preset of PRESETS) {
  const resolved = UI_STYLES.map((ui) => resolvePreset(definePreset({ ...preset, name: `${preset.name}-${ui}`, ui })));
  for (const tokens of resolved.slice(1)) for (const name of Object.keys(tokens)) if (tokens[name] !== resolved[0][name]) UI_NAMES.add(name);
}
/**
 * Per editor control: whether a token change (name, value before, value after) belongs to that axis. Color axes may
 * move any brand color (contrast repairs carry a gray or accent change into rings and fills) but no shape and no
 * categorical or diverging palette; `contrast` and `vision` also re-pick the chart colors for contrast and color vision.
 */
const OWN = {
  seed: brandColor,
  gray: brandColor,
  accent: brandColor,
  style: (n, f, t) => brandColor(n, f, t) || HEIGHTS.test(n) || /^--fs-(selection(-bar|-outline)?|border-width|shadow-\d|radius.*)$/.test(n),
  ui: (n) => UI_NAMES.has(n),
  radius: named(/^--fs-(radius.*|toolbar-radius)$/),
  font: named(/^--fs-font(-heading)?$/),
  numeric: named(/^--fs-numeric$/),
  surface: brandColor,
  selection: named(/^--fs-selection(-bar|-outline)?$/),
  categorical: named(/^--fs-chart-\d+$/),
  sequential: named(/^--fs-seq-\d+$/),
  diverging: named(/^--fs-div-\d+$/),
  nonworking: named(/^--fs-time-nonworking-pattern$/),
  today: named(/^--fs-time-today-(band|width)$/),
  critical: named(/^--fs-time-(noncritical-opacity|critical-(fill|width))$/),
  baseline: named(/^--fs-time-baseline-opacity$/),
  slack: named(/^--fs-time-slack-style$/),
  progress: named(/^--fs-time-progress-pattern$/),
  mode: brandColor,
  contrast: (n, f, t) => colorsOnly(n, f, t) || /^--fs-(focus-width|border-width|hover-layer|press-layer|focus-ring|field-focus|field-border(-bottom|-width)?)$/.test(n),
  vision: (n, f, t) => colorsOnly(n, f, t) || n === '--fs-status-pattern',
  density: named(HEIGHTS),
  scale: (n) => HEIGHTS.test(n) || n === '--fs-text-scale',
  textSize: named(/^--fs-text-scale$/),
};

test('theme editor: every axis control, over every value, moves only its own tokens', { skip, timeout: 120_000 }, async () => {
  const { tab, errors, done } = await open('theme-editor.html', EDITOR_READY);
  try {
    const diffs = await tab.evaluate(() => {
      const tokens = () => Object.fromEntries([...document.documentElement.style].filter((n) => n.startsWith('--')).map((n) => [n, document.documentElement.style.getPropertyValue(n)]));
      const ref = tokens();
      const diff = () => { const now = tokens(); return [...new Set([...Object.keys(ref), ...Object.keys(now)])].filter((n) => now[n] !== ref[n]).map((n) => [n, ref[n], now[n]]); };
      const fire = (el) => el.dispatchEvent(new Event('input', { bubbles: true }));
      const out = {};
      for (const select of document.querySelectorAll('#form select[name]')) {
        out[select.name] = [];
        for (const { value } of [...select.options].slice(1)) {
          select.value = value;
          fire(select);
          out[select.name].push([value, diff()]);
        }
        select.value = '';
        fire(select);
      }
      const [seed, use] = [document.querySelector('input[type=color]'), document.querySelector('input[type=checkbox]')];
      seed.value = '#c2410c';
      use.checked = true;
      fire(use);
      out.seed = [['#c2410c', diff()]];
      return out;
    });
    assert.deepEqual(Object.keys(diffs).sort(), Object.keys(OWN).sort(), 'the editor has a control for every axis this test knows');
    for (const [axis, runs] of Object.entries(diffs)) {
      const foreign = runs.flatMap(([value, changes]) => changes.filter(([n, f, t]) => !OWN[axis](n, f, t)).map(([n, f, t]) => `${value}: ${n} ${f} -> ${t}`));
      assert.deepEqual(foreign, [], `${axis} moves only its own tokens`);
      assert.ok(runs.some(([, changes]) => changes.length > 0), `${axis} moves some token`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

/** In the page: the tokens, preset, and mode on the editor root and on every preview pane root. */
const PREVIEW = () => [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument)].map((d) => ({
  page: d.location.pathname,
  preset: d.documentElement.dataset.fsPreset,
  mode: d.documentElement.dataset.fsMode,
  icons: d.documentElement[Symbol.for('flowact.icons')] ? Object.keys(d.documentElement[Symbol.for('flowact.icons')]).length : 0,
  tokens: Object.fromEntries([...d.documentElement.style].filter((n) => n.startsWith('--')).map((n) => [n, d.documentElement.style.getPropertyValue(n)])),
}));

test('theme editor: an exported preset code pasted back gives the same preview', { skip, timeout: 60_000 }, async () => {
  const first = await open('theme-editor.html', EDITOR_READY);
  let code, want;
  try {
    const { tab } = first;
    // A base with hand-set modes and an icon set, a seed accent, and axes from every group of the code.
    await tab.selectOption('#form select:not([name])', 'retro');
    for (const [name, value] of [['gray', 'olive'], ['ui', 'soft'], ['radius', '12'], ['font', 'mono'], ['numeric', 'proportional'], ['surface', 'layered'], ['selection', 'bar'], ['categorical', 'safe'], ['sequential', 'accent-ramp'], ['diverging', 'accent-gray'], ['today', 'band'], ['critical', 'fade-others'], ['progress', 'stripe']]) {
      const options = await tab.locator(`select[name=${name}] option`).evaluateAll((os) => os.map((o) => o.value));
      await tab.selectOption(`select[name=${name}]`, options.includes(value) ? value : options.at(-1));
    }
    await tab.locator('input[type=color]').evaluate((el) => { el.value = '#0e7490'; });
    await tab.locator('input[type=checkbox]').check();
    await settle(tab);
    code = await tab.locator('#form output').textContent();
    want = await tab.evaluate(PREVIEW);
    assert.deepEqual(first.errors, []);
  } finally {
    await first.done();
  }
  assert.match(code, /^fs2\.retro\./, 'the editor writes a preset code on the chosen base');
  const second = await open('theme-editor.html', EDITOR_READY);
  try {
    const { tab, errors } = second;
    await tab.fill('textarea[aria-label="Preset code to load"]', code);
    await tab.click('button:text("Load code")');
    await settle(tab);
    const got = await tab.evaluate(PREVIEW);
    assert.equal(got.length, 5, 'the editor and its four preview panes');
    assert.deepEqual(got, want, 'the same tokens, preset, mode, and icons on the editor and every pane');
    assert.equal(await tab.locator('#form output').textContent(), code, 'the loaded preset writes the same code');
    assert.deepEqual(errors, []);
  } finally {
    await second.done();
  }
});

test('theme editor: Tab reaches every axis control and keys alone change each one', { skip, timeout: 120_000 }, async () => {
  const { tab, errors, done } = await open('theme-editor.html', EDITOR_READY);
  try {
    await tab.evaluate(() => {
      window.__changes = 0;
      document.documentElement.addEventListener('fs-themechange', (e) => e.target === document.documentElement && window.__changes++);
    });
    const all = await tab.evaluate(() => [...document.querySelectorAll('#form select')].map((s) => s.name || 'base'));
    const reached = [];
    const failed = [];
    let hexDriven = false;
    for (let i = 0; i < 60 && reached.length < all.length; i++) {
      await tab.keyboard.press('Tab');
      const stop = await tab.evaluate(() => {
        const el = document.activeElement;
        if (el instanceof HTMLSelectElement) {
          const labels = [...el.options].map((o) => o.label);
          // The last option no other label starts with, so type-ahead lands on it alone.
          const target = [...el.options].reverse().find((o) => o.index !== el.selectedIndex && labels.filter((l) => l.startsWith(o.label)).length === 1);
          return { kind: 'select', name: el.name || 'base', label: target.label, value: target.value, changes: window.__changes };
        }
        if (el instanceof HTMLInputElement) return { kind: el.type, changes: window.__changes, checked: el.checked };
        return { kind: el.tagName };
      });
      if (stop.kind === 'select') {
        await tab.keyboard.type(stop.label);
        const after = await tab.evaluate(() => ({ value: document.activeElement.value, changes: window.__changes }));
        reached.push(stop.name);
        if (after.value !== stop.value || after.changes === stop.changes) failed.push(`${stop.name}: typed ${stop.label}, got ${after.value}, ${after.changes - stop.changes} theme changes`);
      } else if (stop.kind === 'checkbox') {
        await tab.keyboard.press('Space');
        const after = await tab.evaluate(() => ({ checked: document.activeElement.checked, changes: window.__changes }));
        if (after.checked === stop.checked || after.changes === stop.changes) failed.push('Use seed: Space did not toggle it');
      } else if (stop.kind === 'text') {
        const field = () => tab.evaluate(() => ({ invalid: document.activeElement.getAttribute('aria-invalid'), seed: document.querySelector('input[type=color]').value }));
        const before = await field();
        await tab.keyboard.press('ControlOrMeta+a');
        await tab.keyboard.type('#0e749');
        const bad = await field();
        if (bad.invalid !== 'true' || bad.seed !== before.seed) failed.push(`Seed hex: #0e749 gave aria-invalid ${bad.invalid}, seed ${bad.seed}`);
        await tab.keyboard.type('0');
        const good = await field();
        if (good.invalid !== 'false' || good.seed !== '#0e7490') failed.push(`Seed hex: #0e7490 gave aria-invalid ${good.invalid}, seed ${good.seed}`);
        hexDriven = true;
      }
    }
    assert.deepEqual(reached, all, 'Tab reaches every select in order');
    // WebKit leaves `input[type=color]` out of the Tab order, tabindex or not, so the hex field is the keyboard path.
    assert.ok(hexDriven, 'Tab reaches the seed hex field');
    assert.deepEqual(failed, [], 'keys alone change every axis');
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

/** `#rrggbb(aa)` as [r, g, b, a] with a from 0 to 1. */
const hexRgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1);

test('preset gallery draws 30 presets in light and dark, every chip painted with the token it names', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html', () => document.querySelectorAll('#cards .card').length > 0);
  try {
    const cards = await tab.evaluate(() => [...document.querySelectorAll('#cards .card')].map((card) => ({
      name: card.querySelector('h2').textContent,
      links: [...card.querySelectorAll('.modes > a')].map((a) => ({
        label: a.getAttribute('aria-label'),
        chips: [...a.querySelectorAll('.swatches > span')].map((chip) => {
          const box = chip.getBoundingClientRect();
          const s = getComputedStyle(chip);
          return { title: chip.title, drawn: box.width > 0 && box.height > 0 && s.visibility === 'visible', paint: s.backgroundColor };
        }),
      })),
    })));
    assert.equal(cards.length, 30, '30 cards');
    assert.deepEqual(cards.map((c) => c.name), PRESETS.map((p) => p.name), 'one card per built-in preset, in order');
    const wrong = [];
    for (const { name, links } of cards) {
      assert.deepEqual(links.map((l) => l.label), [`${name} light samples`, `${name} dark samples`], `${name}: a light and a dark cell`);
      for (const { label, chips } of links) {
        if (chips.length !== 14) wrong.push(`${label}: ${chips.length} chips`);
        for (const { title, drawn, paint } of chips) {
          const [token, hex] = title.split(' ');
          const got = paint.match(/[\d.]+/g).map(Number);
          const want = hexRgba(hex);
          if (!drawn || got.length < 3 || want.some((v, i) => Math.abs(v - (got[i] ?? 1)) > (i === 3 ? 0.01 : 1))) wrong.push(`${label} ${token}: ${hex} drawn as ${paint}${drawn ? '' : ' (no box)'}`);
        }
      }
    }
    assert.deepEqual(wrong, [], 'every chip of every cell is drawn in its token color');
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

/** In the page: samples not measured yet, and those whose page still scrolls by more than 10 px on an axis. A time list scrolls by design. */
const SAMPLES_CUT = () => {
  const panes = [...document.querySelectorAll('.sample')];
  const cut = panes.flatMap((pane) => {
    const frame = pane.querySelector('iframe');
    const box = frame.parentElement.getBoundingClientRect();
    const drawn = frame.getBoundingClientRect();
    const doc = frame.contentDocument;
    if (!('fitted' in pane.dataset) || !doc.body) return [];
    const scrolls = [doc.scrollingElement, ...doc.body.querySelectorAll('*:not(.fs-timelist)')].some((el) => {
      const s = frame.contentWindow.getComputedStyle(el);
      const can = (o) => el === doc.scrollingElement || /auto|scroll/.test(o);
      return (can(s.overflowX) && el.scrollWidth - el.clientWidth > 10) || (can(s.overflowY) && el.scrollHeight - el.clientHeight > 10);
    });
    return scrolls || drawn.width > box.width + 1 || drawn.height > box.height + 1 ? [pane.querySelector('a').textContent] : [];
  });
  return { count: panes.length, waiting: panes.filter((p) => !('fitted' in p.dataset)).length, cut };
};
/** Scrolls through the samples, which load near the viewport, until all are measured. */
async function allSamples(tab) {
  for (let i = 0; i < 300; i++) {
    const out = await tab.evaluate(SAMPLES_CUT);
    if (out.count && !out.waiting) return out;
    await tab.evaluate(() => document.querySelector('.sample:not([data-fitted])')?.scrollIntoView());
    await tab.waitForTimeout(100);
  }
  assert.fail('a sample was never measured');
}

test('preset gallery shows every sample whole: no page scrolls inside its pane, in a standard and a spacious preset', { skip, timeout: 120_000 }, async () => {
  for (const query of ['theme=default', 'theme=touch&density=spacious']) {
    const { tab, errors, done } = await open(`theme-gallery.html?view=samples&${query}`, () => document.querySelectorAll('.sample').length > 0);
    try {
      const out = await allSamples(tab);
      assert.ok(out.count > 50, `${out.count} samples`);
      assert.deepEqual(out.cut, [], `${query}: samples that still scroll or stick out`);
      assert.deepEqual(errors, []);
    } finally {
      await done();
    }
  }
});

test('preset gallery: picking a preset and mode restyles the drawn samples in place and the address keeps the choice', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html?view=samples&group=highlights&theme=default', () => document.querySelectorAll('.sample').length > 0);
  try {
    await allSamples(tab);
    await tab.evaluate(() => { for (const f of document.querySelectorAll('iframe')) f.contentWindow.__kept = true; });
    await tab.selectOption('select[name=theme]', 'plum');
    await tab.selectOption('select[name=mode]', 'dark');
    const out = await allSamples(tab);
    assert.deepEqual(out.cut, []);
    const roots = await tab.evaluate(() => [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument)].map((d) => [d.documentElement.dataset.fsPreset, d.documentElement.dataset.fsMode, d.defaultView.__kept ?? d === document].join()));
    assert.deepEqual([...new Set(roots)], ['plum,dark,true'], 'the gallery and every sample, none loaded again');
    assert.equal(await tab.evaluate(() => new URLSearchParams(location.search).get('theme')), 'plum');
    assert.match(await tab.locator('.sample a').first().getAttribute('href'), /theme=plum&mode=dark/, 'a title opens the sample in the chosen look');
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

test('preset gallery: a preset picked while the samples still load reaches every one of them', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html?view=samples&group=Graph&theme=default', () => document.querySelectorAll('.sample').length > 0);
  try {
    // Slow scripts leave each new frame's document in place before its own theme module runs.
    await tab.route('**/assets/*.js', async (r) => { await new Promise((done) => setTimeout(done, 300)); await r.continue(); });
    await tab.reload({ waitUntil: 'commit' });
    await tab.waitForSelector('.sample');
    await tab.waitForTimeout(100);
    await tab.selectOption('select[name=theme]', 'plum');
    await allSamples(tab);
    const presets = await tab.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.contentDocument.documentElement.dataset.fsPreset));
    assert.deepEqual([...new Set(presets)], ['plum']);
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

test('preset gallery: a display value the theme does not take is dropped, and the choices follow from view to view', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html?view=samples&group=Graph&theme=plum&mode=dark&textSize=abc&motion=zzz', () => document.querySelectorAll('.sample').length > 0);
  try {
    assert.equal(await tab.evaluate(() => document.documentElement.dataset.fsPreset), 'plum');
    await tab.click('#views a:text("One sample in every preset")');
    await tab.waitForSelector('#views a[aria-current]:text("One sample in every preset")');
    await tab.click('#views a:text("Preset colors")');
    await tab.waitForSelector('#cards .card');
    const back = new URL(await tab.locator('#views a:text("All samples in one preset")').getAttribute('href'), tab.url()).searchParams;
    assert.deepEqual(['theme', 'group', 'mode', 'textSize', 'motion'].map((k) => back.get(k)), ['plum', 'Graph', 'dark', null, null]);
    const muted = () => tab.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs-muted-fg'));
    const before = await muted();
    await tab.selectOption('select[name=contrast]', 'high');
    assert.notEqual(await muted(), before, 'this page follows a choice too');
    // A color row opens every sample, whatever group was picked before.
    assert.equal(new URL(await tab.locator('.card a').first().getAttribute('href'), tab.url()).searchParams.get('group'), null);
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

test('preset gallery: the toolbar shows whole in wide presets and the selected cells draw a chart', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html?view=sample&sample=Toolbar&density=spacious', () => document.querySelectorAll('.sample').length > 0);
  try {
    await allSamples(tab);
    // These boxes clip with overflow: hidden, which `SAMPLES_CUT` does not see.
    const clipped = await tab.evaluate(() => [...document.querySelectorAll('.sample')].filter((p) => [...p.querySelector('iframe').contentDocument.querySelectorAll('.uk-row *')].some((el) => el.querySelector('button, [role=radio]') && el.scrollWidth > el.clientWidth + 2)).map((p) => p.querySelector('a').textContent));
    assert.deepEqual(clipped, []);
    await tab.goto(new URL('grid-chart.html?selected', tab.url()).href);
    await tab.waitForFunction(() => window.chart);
    assert.equal(await tab.locator('.fs-chart-legend li').count(), 3);
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

test('preset gallery: one sample in all 30 presets, each pane in its own preset', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('theme-gallery.html?view=sample&sample=Bars', () => document.querySelectorAll('.sample').length > 0);
  try {
    const out = await allSamples(tab);
    assert.deepEqual(out.cut, []);
    const got = await tab.evaluate(() => [...document.querySelectorAll('.sample')].map((p) => [p.querySelector('a').textContent, p.querySelector('iframe').contentDocument.documentElement.dataset.fsPreset]));
    assert.deepEqual(got, PRESETS.map((p) => [p.name, p.name]));
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});

test('Grid number columns stay right-aligned under every font set', { skip, timeout: 60_000 }, async () => {
  const { tab, errors, done } = await open('grid.html', () => performance.getEntriesByName('fs:first-render').length > 0);
  try {
    const off = [];
    for (const font of Object.keys(FONTS)) {
      const out = await tab.evaluate(async (font) => {
        const { applyPreset, definePreset } = await import('/__theme/index.ts');
        const { PRESETS } = await import('/__theme/presets/index.ts');
        applyPreset(document.documentElement, definePreset({ extends: PRESETS[0], name: `font-${font}`, font }));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const cells = [...document.querySelectorAll('.fs-grid-body .fs-grid-cell[data-numeric]')].filter((c) => c.querySelector('.fs-grid-text')?.textContent);
        return {
          family: getComputedStyle(cells[0]).fontFamily,
          want: document.documentElement.style.getPropertyValue('--fs-font'),
          cells: cells.length,
          off: cells.flatMap((c) => {
            const box = c.getBoundingClientRect();
            const text = c.querySelector('.fs-grid-text').getBoundingClientRect();
            const end = box.right - parseFloat(getComputedStyle(c).paddingRight);
            return Math.abs(text.right - end) > 0.5 ? [`${c.getAttribute('aria-colindex')}:${c.textContent} ends ${(text.right - end).toFixed(1)} px from the padding`] : [];
          }),
        };
      }, font);
      assert.equal(out.family.replace(/\s/g, ''), out.want.replace(/\s/g, ''), `${font}: the cells take the font set`);
      assert.ok(out.cells > 10, `${font}: number cells drawn`);
      off.push(...out.off.map((o) => `${font} ${o}`));
    }
    assert.deepEqual(off, [], 'every number ends at the cell padding');
    assert.deepEqual(errors, []);
  } finally {
    await done();
  }
});
