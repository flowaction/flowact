// The app's own header text and a fiscal year on test/gantt-plan-fixture: the Gantt and the Timeline view, on screen and
// in the output. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-–:+%/#'].map((c) => [c, 500])), name: 'ScaleTextTest' })];
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  return tab;
}

/** The header texts of the Gantt, and those of them the scene writes too. */
const heads = (tab) =>
  tab.evaluate((font) => {
    const shown = [...document.querySelectorAll('.fs-gantt-cell')].filter((e) => e.getClientRects().length).map((e) => e.textContent);
    const drawn = new Set(window.scene(font).items.map((i) => i.text));
    return { shown, drawn: shown.filter((t) => drawn.has(t)) };
  }, FONT);

test('the Gantt header shows the text the app gives, and its own where the app gives none', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    const start = window.at(2, 0);
    window.make({ zoom: 'week', zoomLevels: [{ name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 20 }], scaleText: ({ unit, start: from, end, text }) => (unit === 'week' ? `W${(from - start) / (end - from) + 1} ${text}` : undefined) });
  });
  const { shown, drawn } = await heads(tab);
  for (const text of ['2026-11', 'W1 11-02', 'W2 11-09']) {
    assert.ok(shown.includes(text), `${text} on screen: ${shown}`);
    assert.ok(drawn.includes(text), `${text} in the output: ${drawn}`);
  }
  // A new function takes effect with update, as the wrappers pass it on.
  await tab.evaluate(() => window.gantt.update({ scaleText: ({ text }) => `(${text})` }));
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-gantt-cell')].some((e) => e.textContent === '(11-02)'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a fiscal year cuts and names the quarters and years of the Gantt', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => void window.make({ zoom: 'quarter', fiscalYearStart: 11, zoomLevels: [{ name: 'quarter', rows: [{ unit: 'year' }, { unit: 'quarter' }], pxPerDay: 3 }] }));
  const { shown, drawn } = await heads(tab);
  assert.ok(shown.includes('2026/27 Q1') && shown.includes('2025/26 Q4') && shown.includes('2026/27'), shown.join());
  assert.ok(drawn.includes('2026/27 Q1'), drawn.join());
  // The cell of the first quarter starts on November 1.
  const off = await tab.evaluate(() => {
    const cell = [...document.querySelectorAll('.fs-gantt-cell')].find((e) => e.textContent === '2026/27 Q1').getBoundingClientRect();
    const bar = document.querySelector('.fs-gantt-bar[data-id="A"]').getBoundingClientRect();
    return bar.left - cell.left;
  });
  assert.ok(Math.abs(off - 3 * (1 + 9 / 24)) < 1, `${off}`);
  const refused = await tab.evaluate(() => [13, 0].map((fiscalYearStart) => { try { window.make({ fiscalYearStart }); return 'made'; } catch (e) { return e.name; } }));
  assert.deepEqual(refused, ['RangeError', 'RangeError']);
  await tab.close();
});

test('the Timeline view takes the same two options', { skip }, async () => {
  const tab = await open();
  const texts = () => tab.evaluate(() => [...document.querySelectorAll('.fs-tl-up, .fs-tl-tick')].map((e) => e.textContent));
  await tab.evaluate(() => void window.timeline({ preset: 'month', scaleText: ({ unit, start, end, text }) => (unit === 'week' ? `Week ${Math.round((start - window.at(2, 0)) / (end - start)) + 1}` : undefined) }));
  let shown = await texts();
  assert.ok(shown.includes('Week 1') && shown.includes('Week 2') && shown.includes('30'), shown.join());
  const drawn = await tab.evaluate((font) => window.timelineScene(font).map((i) => i.text), FONT);
  assert.ok(drawn.includes('Week 1') && drawn.includes('30'), drawn.join());
  await tab.evaluate(() => window.view.update({ scaleText: ({ text }) => `<${text}>` }));
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-tl-tick')].some((e) => e.textContent === '<30>'));
  await tab.evaluate(() => void window.timeline({ preset: 'quarter', fiscalYearStart: 11 }));
  assert.equal(await tab.evaluate(() => window.view.getRangeTitle()), 'November 2026 – January 2027');
  shown = await texts();
  assert.ok(shown.includes('November') && shown.includes('January') && !shown.includes('October'), shown.join());
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
