// Every view's export scene under a theme written in oklch(), as shadcn/ui writes its tokens: the scene holds the colors
// the same theme gives in hex, a border token with an alpha keeps it, and `toPdf` takes every one of them. A theme in
// hex is passed on as it is written. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { paginate, readFont, toPdf } from '../../../packages/export/src/index.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 560])) });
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

const THEME = {
  '--fs-bg': 'oklch(0.97 0.02 90)',
  '--fs-card-bg': 'oklch(0.99 0.01 200)',
  '--fs-fg': 'oklch(0.25 0.05 260)',
  '--fs-muted': 'oklch(0.93 0.02 260)',
  '--fs-muted-fg': 'oklch(0.5 0.05 260)',
  '--fs-surface-1': 'oklch(0.95 0.02 120)',
  '--fs-border': 'oklch(0.6 0.05 260 / 40%)',
  '--fs-border-strong': 'oklch(0.7 0.05 260)',
  '--fs-primary': 'oklch(0.55 0.2 30)',
  '--fs-accent': 'oklch(0.5 0.2 300)',
  '--fs-item-blue': 'oklch(0.6 0.2 150)',
  '--fs-chart-1': 'oklch(0.6 0.2 60)',
  '--fs-time-nonworking': 'oklch(0.5 0.05 260 / 12%)',
};

/** Each view's page and its scene there, made from the font bytes. */
const VIEWS = {
  gantt: ['gantt-output.html?tasks=40', (b) => window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(b)] })],
  grid: ['grid-output.html?rows=20&group', (b) => window.output.gridScene(window.grid, { fonts: [window.output.readFont(b)] })],
  scheduler: ['scheduler-output.html', (b) => window.schedulerScene(window.scheduler, { fonts: [window.readFont(b)] })],
  kanban: ['kanban-output.html', (b) => window.kanbanScene(window.kanban, { fonts: [window.readFont(b)] })],
  'timeline view': ['timeline-view-output.html?load=1', async (b) => (await window.output.draw(b)).scene],
  graph: ['graph-output.html', async (b) => (await window.output.draw(b, { paged: false })).scene],
  chart: ['chart-output.html', async (b) => (await window.output.draw(b, false)).scene],
  plot: ['chart-plot-output.html', async (b) => (await window.output.font(b), window.output.scene('canvas'))],
};
const ready = () => window.output || window.kanbanScene || window.schedulerScene;

/** The scene's fill and stroke values in drawing order, with `theme` on the page. */
async function paints(tab, make, theme) {
  await tab.evaluate((t) => {
    for (const [k, v] of Object.entries(t)) document.documentElement.style.setProperty(k, v);
    document.documentElement.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
    document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  }, theme);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab.evaluate(
    async ([source, bytes]) => {
      const scene = await (0, eval)(`(${source})`)(new Uint8Array(bytes));
      const out = [];
      const walk = (items) => {
        for (const i of items ?? []) {
          out.push(...[i.fill, i.stroke].filter((c) => typeof c === 'string'));
          walk(i.items);
          walk(i.runs);
        }
      };
      walk(scene.items);
      // A color read off an element comes as rgba(); the writers take both spellings, so they count as one.
      return out.map((c) => {
        const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c);
        return m ? `#${[m[1], m[2], m[3], ...(m[4] ? [Math.round(m[4] * 255)] : [])].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : c;
      });
    },
    [make.toString(), [...FONT]],
  );
}

/** `#rrggbb` or `#rrggbbaa` of each value of `theme`, by the browser. */
const inHex = (tab, theme) =>
  tab.evaluate((t) => {
    const pen = document.createElement('canvas').getContext('2d');
    return Object.fromEntries(
      Object.entries(t).map(([k, v]) => {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = v;
        pen.fillRect(0, 0, 1, 1);
        const px = [...pen.getImageData(0, 0, 1, 1).data];
        return [k, `#${(px[3] === 255 ? px.slice(0, 3) : px).map((n) => n.toString(16).padStart(2, '0')).join('')}`];
      }),
    );
  }, theme);

/** Equal, or two hex colors at most 1 of 255 apart in a channel: WebKit keeps the fractions of an oklch() color in a mix. */
const near = (a, b) =>
  a === b || (/^#([\da-f]{2}){3,4}$/i.test(a) && a.length === b?.length && a.match(/[\da-f]{2}/gi).every((h, i) => Math.abs(parseInt(h, 16) - parseInt(b.match(/[\da-f]{2}/gi)[i], 16)) <= 1));

for (const [name, [page, make]] of Object.entries(VIEWS))
  test(`${name}: a theme in oklch() exports as the same theme in hex, and to PDF`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    tab.setDefaultTimeout(20_000);
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}`);
    await tab.waitForFunction(ready);
    const hex = await inHex(tab, THEME);
    const plain = await paints(tab, make, hex);
    const colors = await paints(tab, make, THEME);
    assert.ok(plain.length > 5, `${plain.length} painted parts`);
    assert.ok(plain.some((c) => Object.values(hex).includes(c)), 'the theme reaches the scene');
    const off = colors.map((c, i) => [c, plain[i]]).filter(([a, b]) => !near(a, b));
    assert.deepEqual([colors.length, off.slice(0, 5)], [plain.length, []]);
    // Each distinct color as one rectangle through the real writer.
    const items = [...new Set(colors)].filter((c) => c !== 'none').map((fill, i) => ({ kind: 'rect', x: 0, y: i, width: 10, height: 1, fill }));
    const scene = { width: 10, height: items.length, direction: 'ltr', lang: 'en', title: name, fonts: [readFont(new Uint8Array(FONT))], items, bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, missing: [] };
    assert.ok((await toPdf(paginate(scene))).length > 0);
    assert.deepEqual(errors, []);
    await tab.close();
  });

test('scheduler: an event color in oklch() or with an alpha exports as the screen paints it', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.goto(`${base}/scheduler-output.html?groups`);
  await tab.waitForFunction(ready);
  for (const color of ['oklch(0.6 0.2 30)', 'rgb(180 83 9 / .5)']) {
    const want = await tab.evaluate((c) => {
      window.store.transact((d) => window.store.ids().forEach((id) => d.update(id, (r) => ({ ...r, color: c }))));
      const pen = document.createElement('canvas').getContext('2d');
      const fill = getComputedStyle(document.querySelector('.fs-sched-ev')).backgroundColor;
      for (const v of ['#fff', fill]) {
        pen.fillStyle = v;
        pen.fillRect(0, 0, 1, 1);
      }
      return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, color);
    const got = await paints(tab, VIEWS.scheduler[1], {});
    assert.ok(got.every((c) => /^#([\da-f]{3}){1,2}([\da-f]{2})?$|^rgba?\(|^(none|transparent)$/i.test(c)), `${color}: ${got.find((c) => !/^(#|rgb)/.test(c))}`);
    assert.ok(got.some((c) => /^#[\da-f]{6}$/i.test(c) && [1, 3, 5].every((i, k) => Math.abs(parseInt(c.slice(i, i + 2), 16) - want[k]) <= 2)), `${color}: the fill ${want} is in the scene`);
  }
  await tab.close();
});
