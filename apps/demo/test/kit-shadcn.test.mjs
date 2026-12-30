// A shadcn/ui theme reaching the views, on kit-shadcn.html. The page puts a published theme on itself as it ships
// and adds the two `presetCss` blocks `shadcnPreset` produces, so the claim under test is that the app's chrome and
// our Gantt, Scheduler and Grid end up painting the same colors, in light and in dark, with the app's own `dark`
// class doing the switching and no theme code running on the toggle.
// Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

/** The page in `theme`, opened light, with the three views drawn. */
async function open(theme = 'default') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/kit-shadcn.html?shadcn=${theme}&mode=light`);
  await tab.waitForSelector('.fs-gantt-bar');
  await tab.waitForSelector('.fs-sched-ev');
  await tab.waitForSelector('.fs-grid-text');
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
/**
 * The channels a color paints, through the browser's own parser. The two sides of this page reach the same color
 * from different notations, and a computed background keeps the notation it was written in: the app's chrome says
 * `oklch(1 0 0)` where our token says `#ffffff`. Reading both as pixels is what makes them comparable.
 */
const channels = (tab, value) => tab.evaluate((v) => {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 1, 1);
  return [...ctx.getImageData(0, 0, 1, 1).data].join(',');
}, value);
const paint = async (tab, selector, property = 'backgroundColor') => channels(tab, await tab.$eval(selector, (el, p) => getComputedStyle(el)[p], property));
const variable = (tab, name) => tab.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test('the views paint the theme the app chrome paints, and all three are drawn', { skip }, async (t) => {
  const tab = await open();
  // The comparison below only means anything if this browser reads the notation the theme is written in.
  assert.equal(await channels(tab, 'oklch(1 0 0)'), '255,255,255,255', 'the browser reads OKLCH');
  // What the app's own stylesheet painted from `--background` and `--card`, with no `--fs-` token involved.
  const page = await paint(tab, '.kit-body');
  const card = await paint(tab, '.kit-card');
  t.diagnostic(`app background ${page}, card ${card}`);
  for (const [what, selector] of [['Gantt grid', '.fs-grid-bg, .fs-gantt'], ['Scheduler', '.fs-sched'], ['Grid', '.fs-grid']]) {
    assert.equal(await paint(tab, selector), page, `${what} draws on the app's own background`);
  }
  // The header reads `--card`, and the Gantt's own task grid header reads `--fs-surface-1`, which `--card` set.
  assert.equal(await paint(tab, '.kit-bar'), card, 'the app header is the card color');
  for (const [theirs, ours] of [['--background', '--fs-bg'], ['--card', '--fs-surface-1'], ['--border', '--fs-border'], ['--muted-foreground', '--fs-muted-fg']]) {
    assert.equal(await channels(tab, await variable(tab, ours)), await channels(tab, await variable(tab, theirs)), `${theirs} became ${ours}`);
  }
  await close(tab);
});

test('the app\'s own dark class switches the chrome and the views together, with no theme call', { skip }, async (t) => {
  const tab = await open();
  const before = { page: await paint(tab, '.kit-body'), gantt: await paint(tab, '.fs-gantt'), grid: await paint(tab, '.fs-grid'), sched: await paint(tab, '.fs-sched') };
  // The button toggles the class and nothing else; the page applies no preset after load.
  await tab.click('#mode');
  await tab.waitForFunction(() => document.documentElement.classList.contains('dark'));
  const now = { page: await paint(tab, '.kit-body'), gantt: await paint(tab, '.fs-gantt'), grid: await paint(tab, '.fs-grid'), sched: await paint(tab, '.fs-sched') };
  t.diagnostic(`light ${before.page} -> dark ${now.page}`);
  for (const part of ['page', 'gantt', 'grid', 'sched']) assert.notEqual(now[part], before[part], `${part} changed with the class`);
  for (const part of ['gantt', 'grid', 'sched']) assert.equal(now[part], now.page, `${part} follows the dark page`);
  // The element carries no inline token, so what moved was the stylesheet the page wrote once.
  assert.equal(await tab.evaluate(() => document.documentElement.getAttribute('style')), null, 'no preset was applied at run time');
  assert.equal(await tab.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark', 'and the browser knows the page is dark');
  await close(tab);
});

test('a theme in the older bare HSL triplets reaches the views too', { skip }, async (t) => {
  const tab = await open('taxonomy');
  // taxonomy writes `--background: 0 0% 100%`, which only means a color through `hsl()`. The views still get a color.
  assert.equal(await variable(tab, '--background'), '0 0% 100%');
  assert.equal(await variable(tab, '--fs-bg'), '#ffffff');
  t.diagnostic(`--fs-bg ${await variable(tab, '--fs-bg')} from the triplet ${await variable(tab, '--background')}`);
  assert.equal(await paint(tab, '.fs-gantt'), '255,255,255,255');
  await tab.click('#mode');
  await tab.waitForFunction(() => document.documentElement.classList.contains('dark'));
  assert.equal(await variable(tab, '--fs-bg'), '#030711', 'and the dark block of the same theme');
  await close(tab);
});

test('a theme whose brand color is a mid-tone keeps a readable primary on the page', { skip }, async () => {
  const tab = await open('vintage-paper');
  const [primary, onPrimary, bg] = await Promise.all(['--fs-primary', '--fs-on-primary', '--fs-bg'].map((n) => variable(tab, n)));
  const ratio = (a, b) => {
    const lum = (hex) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  assert.ok(ratio(primary, bg) >= 3, `primary ${primary} on ${bg} is ${ratio(primary, bg).toFixed(2)}:1`);
  assert.ok(ratio(onPrimary, primary) >= 4.5, `its text ${onPrimary} is ${ratio(onPrimary, primary).toFixed(2)}:1`);
  await close(tab);
});
