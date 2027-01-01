// Scene output parity. Each output page opens under the default preset, its dark mode, the
// high-contrast preset, and the `print` output (the `?theme=` query, which theme-query.ts applies before the page draws).
// There every color the Grid, Gantt, Scheduler, Kanban, Timeline view, graph, `createChart`, and `createPlot` scene
// draws is a color the screen computes inside the component, and the scene draws the screen's background and text. The
// print Gantt draws no shadow on screen, and the Gantt, Scheduler (resource rows and units columns), and Timeline view
// scenes stripe non-working time where the screen does. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/%#▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 500])), name: 'ThemeOutputTest' })];

const THEMES = [
  ['default', 'theme=default'],
  ['dark', 'theme=default&mode=dark'],
  ['high-contrast', 'theme=high-contrast'],
  ['print', 'theme=default&output=print'],
];
/**
 * Name, output page, the component's screen root, and the part whose background and text color the scene must draw (an
 * svg part's text color is its fill).
 */
const COMPONENTS = [
  ['Grid', 'grid-output.html?rows=20&cols=3', '.fs-grid', '.fs-grid'],
  ['Gantt', 'gantt-output.html?tasks=40', '.fs-gantt', '.fs-gantt .fs-grid'],
  ['Scheduler', 'scheduler-output.html', '.fs-sched', '.fs-sched'],
  ['Kanban', 'kanban-output.html', '.fs-kb', '.fs-kb-card'],
  ['Timeline view', 'timeline-view-output.html', '.fs-tl', '.fs-tl'],
  ['graph', 'graph-output.html?layered', '.fs-graph', '.fs-graph-node'],
  ['createChart', 'chart-output.html?recipe=flow', '#root', '#root .fs-chart-svg text'],
  ['createPlot', 'chart-plot-output.html', 'section[aria-labelledby=bar-title]', 'section[aria-labelledby=bar-title] .fs-chart-svg text'],
];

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

async function open(page, query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${page.includes('?') ? '&' : '?'}${query}`);
  await tab.waitForFunction(() => window.readFont || window.output?.gridScene || window.output?.ganttScene || window.output?.draw || window.output?.font, null, { timeout: 60_000 });
  tab.errors = errors;
  return tab;
}

/**
 * The component's scene, the colors it fills and strokes with, the colors the screen computes inside `root` (backgrounds
 * and their gradients, text, borders, outlines, box shadows, svg fill and stroke, on elements and their `::before` and
 * `::after`), and the background and text color of `part`. Colors are [r, g, b, a]. The page's own SVG of a scene is
 * not screen.
 */
const read = (tab, name, root, part) =>
  tab.evaluate(
    async ({ name, root, part, bytes }) => {
      bytes = new Uint8Array(bytes);
      const fonts = () => [(window.readFont ?? window.output.readFont)(bytes)];
      const scene = await {
        Grid: () => window.output.gridScene(window.grid, { fonts: fonts() }),
        Gantt: () => window.output.ganttScene(window.gantt, { fonts: fonts() }),
        Scheduler: () => window.schedulerScene(window.scheduler, { fonts: fonts() }),
        Kanban: () => window.kanbanScene(window.kanban, { fonts: fonts() }),
        'Timeline view': async () => (await window.output.draw(bytes)).scene,
        graph: async () => (await window.output.draw(bytes, { paged: false, svg: false })).scene,
        createChart: async () => (await window.output.draw(bytes, false)).scene,
        createPlot: async () => (await window.output.font(bytes), window.output.scene('bar')),
      }[name]();
      const ctx = document.createElement('canvas').getContext('2d');
      // A color-mix() computes as color(srgb ...), which a canvas does not write back as rgb.
      const rgba = (c) => {
        const srgb = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(c);
        if (srgb) return [...srgb.slice(1, 4).map((v) => Math.round(Math.min(Math.max(+v, 0), 1) * 255)), srgb[4] === undefined ? 1 : +srgb[4]];
        ctx.fillStyle = '#010203';
        ctx.fillStyle = c;
        const s = ctx.fillStyle;
        if (s.startsWith('#')) return s === '#010203' && c !== '#010203' ? null : [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)).concat(1);
        const m = s.match(/[\d.]+/g)?.map(Number);
        return m ? [m[0], m[1], m[2], m[3] ?? 1] : null;
      };
      const colors = [];
      const walk = (items) => {
        for (const i of items) {
          for (const c of [i.fill, i.stroke]) if (c) colors.push(rgba(c));
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const screen = [];
      const add = (c) => {
        const v = c && rgba(c);
        if (v && v[3] > 0) screen.push(v);
      };
      const box = document.querySelector(root);
      for (const el of [box, ...box.querySelectorAll('*')]) {
        if (el.closest('.scene')) continue;
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          if (pseudo && cs.content === 'none') continue;
          add(cs.backgroundColor);
          add(cs.color);
          for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(cs[`border${side}Width`]) > 0) add(cs[`border${side}Color`]);
          if (parseFloat(cs.outlineWidth) > 0) add(cs.outlineColor);
          for (const c of cs.boxShadow.match(/(rgba?|color)\([^)]*\)/g) ?? []) add(c);
          // A pattern's stripes, such as print's non-working time, are colors the screen paints too.
          for (const c of cs.backgroundImage.match(/(rgba?|color)\([^)]*\)/g) ?? []) add(c);
          if (el instanceof SVGElement) [cs.fill, cs.stroke].forEach(add);
        }
      }
      const p = getComputedStyle(document.querySelector(part));
      const el = document.querySelector(part);
      return { colors, screen, bg: rgba(p.backgroundColor), fg: rgba(el instanceof SVGElement ? p.fill : p.color) };
    },
    { name, root, part, bytes: FONT },
  );

/** Same color, a channel off by one at most: the browser and the scene round a color-mix() each their own way. */
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= (i === 3 ? 0.01 : 1));
const hex = ([r, g, b, a]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}${a < 1 ? `/${a}` : ''}`;

for (const [name, page, root, part] of COMPONENTS) {
  test(`${name}: the scene draws the screen's colors under default, dark, high-contrast, and print`, { skip, timeout: 240_000 }, async () => {
    for (const [theme, query] of THEMES) {
      const tab = await open(page, query);
      const r = await read(tab, name, root, part);
      assert.ok(r.colors.length > 0, `${name} ${theme}: the scene draws`);
      const off = r.colors.filter((c) => !r.screen.some((s) => same(c, s)));
      assert.deepEqual([...new Set(off.map(hex))], [], `${name} ${theme}: scene colors the screen does not compute`);
      for (const [what, c] of [['background', r.bg], ['text', r.fg]]) {
        if (c[3] > 0) assert.ok(r.colors.some((s) => same(c, s)), `${name} ${theme}: the scene draws the screen's ${what} ${hex(c)}`);
      }
      assert.deepEqual(tab.errors, []);
      await tab.close();
    }
  });
}

/**
 * Label, component, output page, and the screen's non-working shade of the components that shade it besides the Gantt:
 * the Scheduler's resource rows, units columns and, with its own calendar, time-grid columns, the Timeline view's lanes.
 */
const SHADED = [
  ['Scheduler resource rows', 'Scheduler', 'scheduler-output.html?view=resource-day&resources=4', '.fs-sched-shade'],
  ['Scheduler units columns', 'Scheduler', 'scheduler-output.html?view=units&resources=4', '.fs-sched-shade'],
  ['Scheduler week calendar', 'Scheduler', 'scheduler-output.html?view=week&calendar=1', '.fs-sched-shade'],
  ['Timeline view lanes', 'Timeline view', 'timeline-view-output.html', '.fs-tl-shade'],
];

/**
 * The screen's stripe color over `shade`, and the scene's shading: rects in the shade color narrower than half the
 * scene (not a background) and stripes over them in the stripe color, each as [x, y, width, height].
 */
const shading = (tab, name, shade) =>
  tab.evaluate(
    async ({ name, shade, bytes }) => {
      bytes = new Uint8Array(bytes);
      const font = () => (window.readFont ?? window.output.readFont)(bytes);
      const scene = await {
        Gantt: () => window.output.ganttScene(window.gantt, { fonts: [font()] }),
        Scheduler: () => window.schedulerScene(window.scheduler, { fonts: [font()] }),
        'Timeline view': async () => (await window.output.draw(bytes)).scene,
      }[name]();
      const ctx = document.createElement('canvas').getContext('2d');
      const norm = (c) => ((ctx.fillStyle = '#010203'), (ctx.fillStyle = c), ctx.fillStyle);
      const cs = getComputedStyle(document.querySelector(shade));
      const fill = norm(cs.backgroundColor);
      const stripe = /repeating-linear-gradient\(135deg, (rgb\([^)]*\)) 0px/.exec(cs.backgroundImage)?.[1];
      const stripeHex = stripe && norm(stripe);
      const rects = [];
      const clips = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'rect' && norm(i.fill) === fill && i.width < scene.width / 2) rects.push(i);
          if (i.kind === 'clip' && i.items.length === 1 && i.items[0].kind === 'path' && i.items[0].stroke === stripeHex) clips.push(i);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const box = (r) => [r.x, r.y, r.width, r.height];
      return { stripe: stripeHex, shades: rects.map(box), stripes: clips.map(box) };
    },
    { name, shade, bytes: FONT },
  );

/** Under print the screen stripes `shade` and each shaded run of the scene carries the stripes; under default, neither. */
async function stripesAsScreen(name, page, shade) {
  const print = await open(page, 'theme=default&output=print');
  await print.waitForSelector(shade);
  const p = await shading(print, name, shade);
  assert.equal(p.stripe, '#cccccc', 'the screen stripes non-working time');
  assert.ok(p.shades.length > 0, 'the scene shades non-working time');
  assert.deepEqual(p.stripes, p.shades, 'each shaded run carries the stripes in the screen color');
  assert.deepEqual(print.errors, []);
  await print.close();

  const plain = await open(page, 'theme=default');
  await plain.waitForSelector(shade);
  const d = await shading(plain, name, shade);
  assert.equal(d.stripe, undefined, 'the default theme draws no stripes on screen');
  assert.ok(d.shades.length > 0);
  assert.deepEqual(d.stripes, [], 'nor in the scene');
  await plain.close();
}

test('the print Gantt draws no shadow and its scene stripes non-working time as the screen does', { skip, timeout: 120_000 }, async () => {
  const print = await open('gantt-output.html?tasks=40', 'theme=default&output=print');
  const p = await print.evaluate(() => {
    const root = document.querySelector('.fs-gantt');
    const cs = getComputedStyle(root);
    const shadows = [];
    for (const el of root.querySelectorAll('*')) {
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      for (const s of getComputedStyle(el).boxShadow.split(/,(?![^(]*\))/)) {
        // `inset` bars (a critical bar's top edge) are fills, not shadows: a shadow blurs or spreads outside.
        if (s !== 'none' && !/inset/.test(s) && !/rgba\(0, 0, 0, 0\)/.test(s)) shadows.push(`${el.className}: ${s}`);
      }
    }
    return { tokens: ['--fs-shadow-1', '--fs-shadow-2', '--fs-shadow-3'].map((t) => cs.getPropertyValue(t).trim()), shadows };
  });
  assert.deepEqual(p.tokens, ['none', 'none', 'none'], 'print resolves every shadow token to none');
  assert.deepEqual(p.shadows, [], 'no shown part of the print Gantt casts a shadow');
  assert.deepEqual(print.errors, []);
  await print.close();
  await stripesAsScreen('Gantt', 'gantt-output.html?tasks=40', '.fs-gantt-shade');
});

for (const [label, name, page, shade] of SHADED) {
  test(`${label}: the scene stripes non-working time as the screen does under print, and neither does under default`, { skip, timeout: 120_000 }, () => stripesAsScreen(name, page, shade));
}
