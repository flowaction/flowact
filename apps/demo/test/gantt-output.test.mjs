// ganttScene on gantt-output.html, with a test font made in test code: bars sit where the screen draws them at the same
// zoom, in the scene, on the paged scene, and in the PDF; a bar or a dependency line across a page cut shows on both
// pages and continues; the default time is the project range, widened so links and milestones at its edges show in
// full; a one-date bar's progress and late mark and the new-task and loading rows' text sit as on screen; a
// right-to-left Gantt's time axis runs leftward as on screen and, in both directions, stays inside the timeline head; non-working shading, split task segments,
// baselines, three of them a row included, slack, deadlines, links, the today line, and markers sit where the screen draws them, in both directions. The PNG and print paths run once `@flowact/dom` has `toPng` and
// `printPages`; until then they skip. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { content, pages as pdfPages, readPdf } from '../../../packages/export/test/pdf-read.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'GanttOutputTest' })];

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

async function open(query, viewport = { width: 2400, height: 1600 }) {
  const context = await browser.newContext({ viewport, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  const external = [];
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1' || url.startsWith('blob:')) return r.continue();
    external.push(url);
    return r.abort();
  });
  await tab.goto(`${base}/gantt-output.html?${query}`);
  await tab.waitForFunction(() => window.gantt && window.output && document.querySelector('.fs-gantt-bar'));
  await tab.evaluate((bytes) => {
    window.fonts = [window.output.readFont(new Uint8Array(bytes))];
    /** The scene's bars by accessible name, each a list of its places: the outer box of its first shape, a milestone's diamond as its centre. */
    window.barsOf = (items, out = new Map()) => {
      for (const i of items) {
        if (i.kind === 'clip') window.barsOf(i.items, out);
        if (i.kind !== 'group') continue;
        if (i.role !== 'figure' || !i.items.length || i.items[0].kind === 'group' || i.items[0].kind === 'clip') {
          window.barsOf(i.items, out);
          continue;
        }
        const [s] = i.items;
        const n = s.kind === 'path' ? s.d.match(/[-\d.e]+/g).map(Number) : null;
        const box = n
          ? { cx: n[0], cy: n[3] }
          : s.stroke
            ? { x: s.x - 0.5, y: s.y - 0.5, width: s.width + 1, height: s.height + 1 }
            : { x: s.x, y: s.y, width: s.width, height: s.height };
        out.set(i.name, [...(out.get(i.name) ?? []), box]);
      }
      return out;
    };
  }, FONT);
  return { tab, context, external };
}

/**
 * The bars the screen draws, by accessible name: left, top, width and height in timeline content px, kind, and the
 * screen x of `from` as `gantt.xOf` gives it.
 */
const SCREEN = (from) => {
  const bars = [...document.querySelectorAll('.fs-gantt-bar:not([data-split])')].map((el) => ({
    name: el.getAttribute('aria-label'),
    kind: el.dataset.kind,
    single: el.dataset.single ?? null,
    left: parseFloat(el.style.left),
    top: parseFloat(el.style.top),
    width: parseFloat(el.style.width),
    height: parseFloat(el.style.height),
  }));
  return { bars, origin: window.gantt.xOf(from) };
};

/** The earliest task start in the store, at its UTC day start: a time the scene starts at, which `gantt.xOf` places on screen. */
const DAY_START = () => Math.floor(Math.min(...[...window.store.ids()].map((id) => window.store.get(id).start ?? Infinity)) / 1440) * 1440;

test('PDF bar start x is within 1px of the screen bar at the same scale', { skip, timeout: 180_000 }, async () => {
  const { tab, context, external } = await open('tasks=80');
  const got = await tab.evaluate(
    async ({ SCREEN, DAY_START }) => {
      const from = eval(DAY_START)();
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts, time: { from, to: from + 120 * 1440 } });
      const pages = window.output.paginate(scene, { size: { width: 8000, height: 6000 } });
      const bytes = await window.output.toPdf(pages);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { ...eval(SCREEN)(from), scene: [...window.barsOf(scene.items)], start: scene.repeat.start, head: scene.repeat.top, pages: pages.length, pdf: btoa(s) };
    },
    { SCREEN: SCREEN.toString(), DAY_START: DAY_START.toString() },
  );
  const scene = new Map(got.scene);
  assert.equal(got.pages, 1, 'one page holds the scene');
  const pdf = readPdf(Uint8Array.from(Buffer.from(got.pdf, 'base64')));
  const [page] = pdfPages(pdf);
  // A rounded rectangle's path starts one radius (3.5 px, the 4 px event radius less the half px) past its left edge, half a px inside the 1 px border.
  const starts = [...content(pdf, page).matchAll(/([-\d.]+) ([-\d.]+) m/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const margin = 48;
  let checked = 0;
  for (const b of got.bars) {
    if (b.kind === 'milestone' || b.single) continue;
    const [s] = scene.get(b.name) ?? [];
    assert.ok(s, `the scene has bar "${b.name}"`);
    const x = got.start + b.left - got.origin;
    assert.ok(Math.abs(s.x - x) <= 1, `"${b.name}" scene start x ${s.x}, screen ${x}`);
    assert.ok(Math.abs(s.width - b.width) <= 1, `"${b.name}" scene width ${s.width}, screen ${b.width}`);
    if (b.kind === 'summary') {
      // A summary is a square 3 px band along the bottom of its box, as on screen.
      assert.equal(s.y + s.height - got.head, b.top + b.height, `"${b.name}" band sits on its screen box bottom`);
      checked++;
      continue;
    }
    assert.equal(s.y - got.head, b.top, `"${b.name}" sits in its screen row`);
    const pdfStart = starts.find(([px, py]) => Math.abs(py - (margin + s.y + 0.5)) < 0.01 && Math.abs(px - 4 - (margin + x)) <= 1);
    assert.ok(pdfStart, `"${b.name}" PDF bar starts within 1 px of ${margin + x}`);
    checked++;
  }
  assert.ok(checked > 20, `bars compared with the screen: ${checked}`);
  let diamonds = 0;
  for (const b of got.bars) {
    if (b.kind !== 'milestone') continue;
    const [s] = scene.get(b.name);
    assert.ok(Math.abs(s.cx - (got.start + b.left + b.width / 2 - got.origin)) <= 1, `milestone "${b.name}" centre x`);
    assert.ok(Math.abs(s.cy - got.head - (b.top + b.height / 2)) <= 1, `milestone "${b.name}" centre y`);
    diamonds++;
  }
  assert.ok(diamonds > 0, 'milestones compared with the screen');
  assert.deepEqual(external, []);
  await context.close();
});

test('bars crossing a page boundary continue on both pages', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('tasks=80');
  const got = await tab.evaluate(() => {
    const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
    const pages = window.output.paginate(scene, { orientation: 'landscape' });
    // Each page's last clip is its body strip; a bar's places on the pages, with that clip.
    return pages.map((p) => {
      const body = p.items.at(-1);
      return { clip: { x: body.x, width: body.width }, bars: [...window.barsOf([body])], headers: p.items.length };
    });
  });
  assert.ok(got.length > 2, `the scene takes several pages: ${got.length}`);
  const crossing = [];
  for (const [i, a] of got.entries()) {
    for (const [name, [box]] of a.bars) {
      if (!('width' in box) || box.x + box.width <= a.clip.x + a.clip.width + 1e-6) continue;
      const next = got.slice(i + 1).find((p) => p.bars.some(([n]) => n === name));
      assert.ok(next, `"${name}" runs past page ${i + 1} and shows on a later page`);
      const [b] = next.bars.find(([n]) => n === name)[1];
      assert.ok(b.x < next.clip.x, `"${name}" starts before the later page's body edge`);
      assert.ok(Math.abs(box.x + box.width - (a.clip.x + a.clip.width) - (b.x + b.width - next.clip.x)) < 1e-6, `"${name}" continues where page ${i + 1} cut it`);
      crossing.push(name);
    }
  }
  assert.ok(crossing.length > 0, 'bars cross a page cut');
  assert.ok(got.every((p) => p.headers === 4), 'every page repeats the axis and the task grid');
  await context.close();
});

test('the default time is the project range at the Gantt zoom, and zoom picks another level', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('tasks=80');
  const got = await tab.evaluate(() => {
    const day = window.output.ganttScene(window.gantt, { fonts: window.fonts });
    const week = window.output.ganttScene(window.gantt, { fonts: window.fonts, zoom: 'week' });
    const boxes = (scene) => [...window.barsOf(scene.items).values()].flat().filter((b) => 'width' in b);
    /** The x of every point of the timeline's paths: dependency lines and milestone diamonds. */
    const pathXs = (items, out = []) => {
      for (const i of items) {
        if (i.kind === 'path') out.push(...i.d.match(/[-\d.e]+/g).map(Number).filter((_, k) => k % 2 === 0));
        if (i.items) pathXs(i.items, out);
      }
      return out;
    };
    const span = (scene) => {
      const b = boxes(scene);
      const xs = pathXs(scene.items.at(-1).items).map((x) => x - scene.repeat.start);
      return {
        lo: Math.min(...b.map((x) => x.x)) - scene.repeat.start,
        hi: Math.max(...b.map((x) => x.x + x.width)) - scene.repeat.start,
        marks: [Math.min(...xs), Math.max(...xs)],
        width: scene.width - scene.repeat.start,
        cells: scene.bands.columns.length,
      };
    };
    return { day: span(day), week: span(week), zoom: window.gantt.getZoom() };
  });
  assert.equal(got.zoom, 'day');
  // The range starts at the day of the earliest bar and ends at the day after the latest bar ends, or at its midnight,
  // with one more day on a side that a link stub or a milestone reaches past.
  for (const [zoom, z] of Object.entries({ day: got.day, week: got.week })) {
    const cell = z.width / (z.cells - 1);
    assert.ok(z.lo >= 0 && z.lo < 2 * cell, `${zoom}: the first bar starts in the first two cells: ${z.lo}, cell ${cell}`);
    assert.ok(z.hi <= z.width + 1e-6 && z.width - z.hi < 2 * cell, `${zoom}: the last bar ends in the last two cells: ${z.hi} of ${z.width}`);
    assert.ok(z.marks[0] >= 0 && z.marks[1] <= z.width, `${zoom}: links and milestones lie inside the range: ${z.marks.join('..')} of ${z.width}`);
  }
  assert.ok(got.week.width < got.day.width / 2, `the week zoom draws the same range narrower: ${got.week.width} against ${got.day.width}`);
  await context.close();
});

test('an SS link from the first task and an FF link into the last task are drawn in full', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=4&scheduler=0', 'tasks=4&scheduler=0&rtl', 'tasks=4&scheduler=0&hide']) {
    const { tab, context } = await open(query);
    // Date-only tasks at day zoom: the first starts and the last ends on a day boundary, the edges of the project range.
    await tab.evaluate(() => {
      const D = Date.UTC(2026, 10, 2) / 60_000;
      const day = 1440;
      const tasks = [
        { id: 'a', name: 'Alpha', kind: 'task', start: D, end: D + 2 * day },
        { id: 'b', name: 'Bravo', kind: 'task', start: D, end: D + 3 * day, preds: [{ source: 'a', type: 'SS' }] },
        { id: 'c', name: 'Charlie', kind: 'task', start: D + day, end: D + 4 * day },
        { id: 'd', name: 'Delta', kind: 'task', start: D + 2 * day, end: D + 4 * day, preds: [{ source: 'c', type: 'FF' }] },
        { id: 'm', name: 'Finish', kind: 'milestone', start: D + 4 * day, end: D + 4 * day, preds: [{ source: 'c' }] },
      ];
      window.store.transact((draft) => {
        for (const id of window.store.ids()) draft.remove(id);
        for (const t of tasks) draft.add(t);
      });
    });
    await tab.waitForFunction(() => document.querySelectorAll('.fs-gantt-links path[data-id]').length === 3);
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const timeline = scene.items.at(-1).items.at(-1);
      const paths = [];
      let diamond = null;
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'path' && i.arrow) paths.push(i.d);
          if (i.kind === 'path' && !i.arrow && i.d.endsWith('Z')) diamond = i.d;
          if (i.items) walk(i.items);
        }
      };
      walk(timeline.items);
      const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
      const bar = document.querySelector('.fs-gantt-bar[aria-label]');
      const r = bar.getBoundingClientRect();
      const svg = document.querySelector('.fs-gantt-links svg').getBoundingClientRect();
      return {
        paths,
        diamond,
        clip: { x0: timeline.x, x1: timeline.x + timeline.width },
        scene: window.barsOf(scene.items).get(bar.getAttribute('aria-label'))[0],
        screen: { x: r.left - body.left, y: r.top - body.top },
        links: [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => p.getAttribute('d').match(/[-\d.e]+/g).map((n, k) => +n + (k % 2 ? svg.top : svg.left) - (k % 2 ? body.top : body.left))),
      };
    });
    assert.equal(got.paths.length, 3, `${query}: the scene draws the SS, FF, and milestone links`);
    const inside = (xs) => xs.every((x) => x >= got.clip.x0 - 1e-6 && x <= got.clip.x1 + 1e-6);
    const paths = got.paths.map(pointsOf);
    for (const p of paths) assert.ok(inside(p.filter((_, k) => k % 2 === 0)), `${query}: link ${p.join(' ')} lies inside the timeline ${got.clip.x0}..${got.clip.x1}`);
    assert.ok(inside(pointsOf(got.diamond).filter((_, k) => k % 2 === 0)), `${query}: the milestone ${got.diamond} lies inside the timeline`);
    // The screen's links, moved by the distance between the first bar on screen and in the scene.
    const [dx, dy] = [got.scene.x - got.screen.x, got.scene.y - got.screen.y];
    for (const p of got.links) {
      const q = p.map((v, k) => v + (k % 2 ? dy : dx));
      assert.ok(
        paths.some((r) => r.length === q.length && r.every((v, k) => Math.abs(v - q[k]) <= 1)),
        `${query}: screen link ${q.join(' ')} is in the scene`,
      );
    }
    await context.close();
  }
});

test('one-date bars fill their progress and late mark as the screen does', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=4&scheduler=0', 'tasks=4&scheduler=0&rtl']) {
    const { tab, context } = await open(query);
    await tab.evaluate(() => {
      const D = Date.UTC(2026, 10, 2) / 60_000;
      const day = 1440;
      const tasks = [
        { id: 'a', name: 'Alpha', kind: 'task', start: D, end: D + 4 * day },
        { id: 's', name: 'Sierra', kind: 'task', start: D + day, progress: 0.5, deadline: D },
        { id: 'e', name: 'Echo', kind: 'task', end: D + 3 * day, progress: 0.4, deadline: D + day },
      ];
      window.store.transact((draft) => {
        for (const id of window.store.ids()) draft.remove(id);
        for (const t of tasks) draft.add(t);
      });
    });
    await tab.waitForFunction(() => document.querySelectorAll('.fs-gantt-bar[data-single][data-late] .fs-gantt-progress').length === 2);
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const figures = new Map();
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'group' && i.role === 'figure' && i.name) figures.set(i.name, i.items);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const box = (r) => ({ x: r.left, y: r.top, width: r.width, height: r.height });
      // The late mark is the danger token (the ui-css default when the page has no theme), else the old red.
      const danger = getComputedStyle(document.querySelector('.fs-gantt')).getPropertyValue('--fs-danger').trim() || '#b91c1c';
      return [...document.querySelectorAll('.fs-gantt-bar[data-single]')].map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const [bl, br, bb] = [cs.borderLeftWidth, cs.borderRightWidth, cs.borderBottomWidth].map(parseFloat);
        const items = figures.get(el.getAttribute('aria-label')) ?? [];
        return {
          name: el.getAttribute('aria-label'),
          single: el.dataset.single,
          bar: box(r),
          progress: box(el.querySelector('.fs-gantt-progress').getBoundingClientRect()),
          late: { x: r.left + bl, y: r.bottom - bb - 3, width: r.width - bl - br, height: 3 },
          scene: {
            bar: items[0],
            progress: items.find((i) => i.kind === 'rect' && i.opacity === 0.45),
            late: items.find((i) => i.kind === 'rect' && i.fill === danger && i.height === 3),
          },
        };
      });
    });
    assert.equal(got.length, 2, `${query}: the screen draws two one-date bars`);
    for (const b of got) {
      const what = `${query}: ${b.single} bar "${b.name}"`;
      assert.ok(b.scene.bar, `${what} is in the scene`);
      // Screen to scene: the distance between the bar's border box on screen and in the scene.
      const [dx, dy] = [b.scene.bar.x - b.bar.x, b.scene.bar.y - b.bar.y];
      for (const kind of ['late', 'progress']) {
        const s = b.scene[kind];
        assert.ok(s, `${what} has its ${kind} mark in the scene`);
        const want = { x: b[kind].x + dx, y: b[kind].y + dy, width: b[kind].width, height: b[kind].height };
        for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(s[k] - want[k]) <= 1, `${what}: ${kind} ${k} ${s[k]}, screen ${want[k]}`);
      }
    }
    await context.close();
  }
});

test('constraint marks and a conflicted bar\'s dashed border sit in the scene where the screen draws them', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=4&scheduler=0&constraints', 'tasks=4&scheduler=0&constraints&rtl']) {
    const { tab, context } = await open(query);
    await tab.evaluate(() => {
      const D = Date.UTC(2026, 10, 2) / 60_000;
      const day = 1440;
      const tasks = [
        { id: 'a', name: 'Alpha', kind: 'task', start: D + 480, end: D + 1020, duration: 480 },
        { id: 'b', name: 'Bravo', kind: 'task', start: D + day + 480, end: D + day + 1020, duration: 480, preds: [{ source: 'a' }], constraint: { type: 'FNLT', date: D + 1020 } },
        { id: 'c', name: 'Charlie', kind: 'task', start: D + 2 * day + 480, end: D + 2 * day + 1020, duration: 480, constraint: { type: 'SNET', date: D + 2 * day + 480 } },
        { id: 'm', name: 'Mike', kind: 'milestone', start: D + 3 * day + 480, end: D + 3 * day + 480, constraint: { type: 'MSO', date: D + 3 * day + 480 } },
      ];
      window.store.transact((draft) => {
        for (const id of window.store.ids()) draft.remove(id);
        for (const t of tasks) draft.add(t);
      });
    });
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-bar[data-conflict]') && document.querySelectorAll('.fs-gantt-constraint').length === 3);
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const figures = new Map();
      const rects = [];
      const paths = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'group' && i.role === 'figure' && i.name) figures.set(i.name, i.items);
          if (i.kind === 'rect') rects.push(i);
          if (i.kind === 'path') paths.push(i);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const box = (r) => ({ x: r.left, y: r.top, width: r.width, height: r.height });
      const bar = document.querySelector('.fs-gantt-bar[data-conflict]');
      const name = bar.getAttribute('aria-label');
      const items = figures.get(name) ?? [];
      const marks = [...document.querySelectorAll('.fs-gantt-constraint')].map((el) => ({ side: el.dataset.side, ...box(el.getBoundingClientRect()), color: getComputedStyle(el).backgroundColor }));
      return {
        name,
        bar: box(bar.getBoundingClientRect()),
        first: items[0],
        dashed: items.findIndex((i) => i.dash && i.strokeWidth === 2),
        items,
        marks,
        rects: rects.filter((r) => r.width === 2 && !r.stroke),
        heads: paths.filter((p) => p.fill && !p.stroke),
        border: getComputedStyle(bar).borderTopColor,
        outline: getComputedStyle(bar).outlineColor,
      };
    });
    assert.match(got.name, /, finish no later than .*, schedule conflict/, `${query}: the scene names the conflict as the screen does`);
    assert.ok(got.first && got.dashed > 0, `${query}: the conflicted bar has a dashed border in the scene`);
    const [under, dashed] = [got.items[got.dashed - 1], got.items[got.dashed]];
    // Dashes over a background-colored ring, as the screen draws its dashed outline over the bar's solid border.
    const hex = (rgb) => `#${rgb.match(/\d+/g).slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
    assert.deepEqual([under.stroke, dashed.stroke], [hex(got.border), hex(got.outline)], `${query}: ring and dash colors`);
    for (const k of ['x', 'y', 'width', 'height', 'd']) assert.equal(under[k], dashed[k], `${query}: ring ${k}`);
    // Screen to scene: the distance between the bar's border box on screen and in the scene (its first shape, a 1 px frame).
    const [dx, dy] = [got.first.x - 0.5 - got.bar.x, got.first.y - 0.5 - got.bar.y];
    const want = { x: got.bar.x + dx + 1, y: got.bar.y + dy + 1, width: got.bar.width - 2, height: got.bar.height - 2 };
    for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(dashed[k] - want[k]) <= 1, `${query}: dashed ${k} ${dashed[k]}, screen ${want[k]}`);
    assert.deepEqual(got.marks.map((m) => m.side).sort(), ['after', 'before', 'fixed']);
    const fills = new Set();
    for (const m of got.marks) {
      const line = { x: m.x + dx, y: m.y + dy, width: m.width, height: m.height };
      const r = got.rects.find((r) => ['x', 'y', 'width', 'height'].every((k) => Math.abs(r[k] - line[k]) <= 1));
      assert.ok(r, `${query}: ${m.side} mark line ${JSON.stringify(line)} is in the scene`);
      fills.add(r.fill);
    }
    assert.equal(fills.size, 1, `${query}: one mark color`);
    assert.equal(got.heads.filter((p) => fills.has(p.fill)).length, 2, `${query}: the after and before marks have their heads`);
    await context.close();
  }
});

test('summary bars fill their work-weighted progress as the screen does', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=4&scheduler=0', 'tasks=4&scheduler=0&rtl']) {
    const { tab, context } = await open(query);
    await tab.evaluate(() => {
      const D = Date.UTC(2026, 10, 2) / 60_000;
      const day = 1440;
      const tasks = [
        { id: 'P', name: 'Papa', kind: 'summary' },
        { id: 'a', name: 'Alpha', kind: 'task', parent: 'P', start: D, end: D + 3 * day, progress: 0.5 },
        { id: 'b', name: 'Bravo', kind: 'task', parent: 'P', start: D + 3 * day, end: D + 4 * day },
        { id: 'm', name: 'Mike', kind: 'milestone', parent: 'P', start: D + 6 * day, progress: 1 },
      ];
      window.store.transact((draft) => {
        for (const id of window.store.ids()) draft.remove(id);
        for (const t of tasks) draft.add(t);
      });
    });
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-bar[data-id="P"] .fs-gantt-progress'));
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const figures = new Map();
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'group' && i.role === 'figure' && i.name) figures.set(i.name, i.items);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const el = document.querySelector('.fs-gantt-bar[data-id="P"]');
      const box = (r) => ({ x: r.left, y: r.top, width: r.width, height: r.height });
      const items = figures.get(el.getAttribute('aria-label')) ?? [];
      return {
        bar: box(el.getBoundingClientRect()),
        progress: box(el.querySelector('.fs-gantt-progress').getBoundingClientRect()),
        band: items[0],
        fill: items.find((i) => i.kind === 'rect' && i.opacity === 0.45),
      };
    });
    assert.ok(got.band && got.fill, `${query}: the summary and its fill are in the scene`);
    // Monday 2026-11-02 on: Alpha's 3 working days half done over Alpha and Bravo's 4, 37.5% of the whole summary box.
    assert.ok(Math.abs(got.progress.width / got.bar.width - 0.375) < 0.01, `${query}: screen fill ${got.progress.width} of ${got.bar.width}`);
    // Screen to scene: the summary's band lies along the bottom of its box.
    const [dx, dy] = [got.band.x - got.bar.x, got.band.y + 3 - (got.bar.y + got.bar.height)];
    for (const k of ['x', 'y', 'width', 'height']) {
      const want = got.progress[k] + (k === 'x' ? dx : k === 'y' ? dy : 0);
      assert.ok(Math.abs(got.fill[k] - want) <= 1, `${query}: fill ${k} ${got.fill[k]}, screen ${want}`);
    }
    await context.close();
  }
});

test('an inactive bar and one-date mark carry the screen hatch in the scene, faded; a milestone its line', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('tasks=4&scheduler=0');
  await tab.evaluate(() => {
    const D = Date.UTC(2026, 10, 2) / 60_000;
    const tasks = [
      { id: 'a', name: 'Alpha', kind: 'task', start: D, end: D + 3 * 1440, active: false },
      { id: 'e', name: 'Echo', kind: 'task', end: D + 4 * 1440, active: false },
      { id: 'm', name: 'Mike', kind: 'milestone', start: D + 6 * 1440, active: false },
    ];
    window.store.transact((draft) => {
      for (const id of window.store.ids()) draft.remove(id);
      for (const t of tasks) draft.add(t);
    });
  });
  await tab.waitForFunction(() => document.querySelectorAll('.fs-gantt-bar[data-inactive]').length === 3);
  const got = await tab.evaluate(() => {
    const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
    const figures = new Map();
    const walk = (items) => {
      for (const i of items) {
        if (i.kind === 'group' && i.role === 'figure' && i.name) figures.set(i.name, i.items);
        if (i.items) walk(i.items);
      }
    };
    walk(scene.items);
    return Object.fromEntries(['a', 'e', 'm'].map((id) => [id, figures.get(document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('aria-label')).at(-1)]));
  });
  for (const id of ['a', 'e']) {
    const [line] = got[id].items ?? [];
    assert.equal(got[id].kind, 'clip', `${id}: the hatch is clipped to the bar`);
    assert.ok(line.kind === 'path' && line.strokeWidth === 1.5 && line.opacity === 0.4 && line.d.split('M').length > 2, `${id}: faded hatch lines ${JSON.stringify(line)}`);
  }
  assert.deepEqual([got.m.kind, got.m.height, got.m.opacity], ['rect', 2, 0.4], 'the milestone keeps a line');
  await context.close();
});

test('loading rows carry the screen text, and the new-task row is left out', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=200&branch&create', 'tasks=200&branch&create&rtl']) {
    const { tab, context } = await open(query);
    await tab.evaluate(() => {
      window.branchServer.delay = 600_000;
      window.gantt.setCollapsed('p0', false);
    });
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-more') && document.querySelector('.fs-gantt-new'));
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const texts = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'text') texts.push({ text: i.text, x: i.x, y: i.y });
          if (i.items) walk(i.items);
        }
      };
      // The task grid: every item but the timeline figure.
      walk(scene.items.slice(0, -1));
      const rtl = scene.direction === 'rtl';
      const screen = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-toggle + span')].map((s) => {
        const r = s.getBoundingClientRect();
        return { text: s.textContent, x: rtl ? r.right : r.left, y: r.top };
      });
      return { texts, screen };
    });
    const ref = got.screen.find((s) => s.text === 'Greenhouse retrofit');
    const sceneRef = got.texts.find((t) => t.text === 'Greenhouse retrofit');
    assert.ok(ref && sceneRef, `${query}: Greenhouse retrofit is on screen and in the scene`);
    const [dx, dy] = [sceneRef.x - ref.x, sceneRef.y - ref.y];
    assert.ok(got.screen.some((t) => t.text === 'New task') && !got.texts.some((t) => t.text === 'New task'), `${query}: the input row is on the screen only`);
    for (const text of ['Loading subtasks']) {
      const s = got.screen.find((t) => t.text === text);
      assert.ok(s, `${query}: the screen shows "${text}"`);
      const t = got.texts.find((u) => u.text === text);
      assert.ok(t, `${query}: the scene draws "${text}"`);
      assert.ok(Math.abs(t.x - (s.x + dx)) <= 1 && Math.abs(t.y - (s.y + dy)) <= 1, `${query}: "${text}" at ${t.x},${t.y}, screen ${s.x + dx},${s.y + dy}`);
    }
    await context.close();
  }
});

/** Too long for the name column, in a left-to-right and a right-to-left script. */
const LONG = { ltr: 'Quarterly planning review with every regional team lead', rtl: 'סקירת תכנון רבעונית עם כל ראשי הצוותים האזוריים' };

test('a task name cut with an ellipsis starts at the start of its own direction like the screen', { skip, timeout: 180_000 }, async () => {
  const cases = [
    ['tasks=20&rtl', LONG.ltr],
    ['tasks=20', LONG.rtl],
  ];
  const got = [];
  for (const [query, text] of cases) {
    const { tab, context } = await open(query);
    await tab.evaluate((text) => {
      const first = document.querySelector('.fs-grid-body [role=row]:not([hidden]) .fs-grid-tree > .fs-grid-text').textContent;
      const id = [...window.store.ids()].find((i) => window.store.get(i).name === first);
      window.store.transact((d) => d.update(id, { name: text }));
    }, text);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    got.push(
      await tab.evaluate((text) => {
        const texts = [];
        const walk = (items) => {
          for (const i of items) {
            if (i.kind === 'text') texts.push(i);
            if (i.items) walk(i.items);
          }
        };
        walk(window.output.ganttScene(window.gantt, { fonts: window.fonts }).items.slice(0, -1));
        // The edge a name lines up at: its text-align side or, when it overflows, the start of its own direction, where
        // its dir=auto box starts a line too long for it.
        const edge = (e) => {
          const range = document.createRange();
          range.selectNodeContents(e.firstChild);
          const r = range.getBoundingClientRect();
          const s = getComputedStyle(e);
          return (e.scrollWidth > e.clientWidth ? s.direction === 'rtl' : s.textAlign === 'right') ? r.right : r.left;
        };
        const names = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-tree > .fs-grid-text')];
        const long = names.find((e) => e.textContent === text);
        // A name that fits and that the scene draws once gives the scene's offset from the screen.
        const ref = names.find((e) => e !== long && e.scrollWidth <= e.clientWidth && texts.filter((t) => t.text === e.textContent).length === 1);
        const dx = texts.find((t) => t.text === ref.textContent).x - edge(ref);
        const t = texts.find((x) => x.text.startsWith(text.slice(0, 4)));
        return { overflow: long.scrollWidth > long.clientWidth, cut: t.text.endsWith('…'), screen: edge(long) + dx, scene: t.x };
      }, text),
    );
    await context.close();
  }
  for (const [i, [query]] of cases.entries()) assert.ok(got[i].overflow && got[i].cut, `${query}: the screen and the scene both cut the name: ${JSON.stringify(got[i])}`);
  assert.deepEqual(
    got.map((g, i) => `${cases[i][0]}: ${Math.abs(g.scene - g.screen) <= 1 ? 'same edge' : `scene ${g.scene}, screen ${g.screen}`}`),
    cases.map(([query]) => `${query}: same edge`),
  );
});

test('a mount, time, or duration tree column leaves the new-task and loading rows to the grid cell text', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=200&branch&create&tree=mount', 'tasks=200&branch&create&tree=start', 'tasks=200&branch&create&decimal=d&tree=work']) {
    const { tab, context } = await open(query);
    await tab.evaluate(() => {
      window.branchServer.delay = 600_000;
      window.gantt.setCollapsed('p0', false);
    });
    await tab.waitForFunction(() => window.branchServer.requests.length === 1);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const texts = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'text') texts.push(i.text);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items.slice(0, -1));
      const grid = document.querySelector('.fs-gantt-left .fs-grid');
      return { texts, screen: grid.textContent, rows: grid.querySelectorAll('.fs-grid-body [role=row]:not([hidden])').length, tasks: window.store.ids().length };
    });
    assert.equal(got.rows, got.tasks + 2, `${query}: the screen shows the input row and the loading row`);
    assert.ok(got.texts.includes('Greenhouse retrofit'), `${query}: the scene draws the task grid`);
    for (const text of ['New task', 'Loading subtasks']) assert.ok(!got.screen.includes(text), `${query}: the screen does not show "${text}"`);
    const own = got.texts.filter((t) => /^(New|Load)/.test(t));
    assert.deepEqual(own, [], `${query}: the scene draws the grid cell text, not the Gantt's own row text`);
    await context.close();
  }
});

test('the RTL time axis runs as the screen does', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('tasks=80&rtl');
  const got = await tab.evaluate(
    async ({ SCREEN, DAY_START }) => {
      const from = eval(DAY_START)();
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts, time: { from, to: from + 120 * 1440 } });
      const axis = scene.items.find((i) => i.role === 'figure').items[0].items.filter((i) => i.role === 'header');
      const label = (t) => (t.kind === 'clip' ? t.items[0] : t);
      const cells = [...document.querySelectorAll('.fs-gantt-cell')].map((c) => ({ text: c.textContent, left: parseFloat(c.style.left), width: parseFloat(c.style.width), top: parseFloat(c.style.top) }));
      const table = scene.items.find((i) => i.role === 'table');
      const textsOf = (item) => (item.kind === 'text' ? [item] : item.items ? item.items.flatMap(textsOf) : []);
      const refused = await window.output.toPdf(window.output.paginate(scene)).then(() => null, (e) => [e.name, e.code]);
      return {
        ...eval(SCREEN)(from),
        scene: [...window.barsOf(scene.items)],
        direction: scene.direction,
        width: scene.width,
        start: scene.repeat.start,
        labels: axis.map((row) => row.items.map((t) => ({ text: label(t).text, x: label(t).x }))),
        rowH: scene.repeat.top / axis.length,
        cells,
        // In an RTL scene a start-anchored text's x is its right edge, an end-anchored one's its left edge.
        gridLeft: Math.min(...textsOf(table).map((t) => (t.anchor === 'middle' ? t.x - t.width / 2 : t.anchor === 'start' ? t.x - t.width : t.x))),
        refused,
      };
    },
    { SCREEN: SCREEN.toString(), DAY_START: DAY_START.toString() },
  );
  assert.equal(got.direction, 'rtl');
  const T = got.width - got.start;
  assert.ok(got.gridLeft >= T, `the task grid sits right of the timeline: ${got.gridLeft} >= ${T}`);
  const scene = new Map(got.scene);
  // Screen x runs from the screen's own origin; the scene's from its own `from` at the timeline's right edge.
  const at = (x) => T - (got.origin - x);
  let checked = 0;
  for (const b of got.bars) {
    if (b.kind === 'milestone' || b.single) continue;
    const [s] = scene.get(b.name);
    assert.ok(Math.abs(s.x + s.width - at(b.left + b.width)) <= 1, `"${b.name}" start edge (right) x ${s.x + s.width}, screen ${at(b.left + b.width)}`);
    assert.ok(Math.abs(s.x - at(b.left)) <= 1, `"${b.name}" end edge (left) x ${s.x}, screen ${at(b.left)}`);
    checked++;
  }
  assert.ok(checked > 20, `bars compared with the screen: ${checked}`);
  let labels = 0;
  for (const c of got.cells) {
    const row = got.labels[Math.round(c.top / got.rowH)];
    const right = at(c.left + c.width);
    if (!c.text || right > T || at(c.left) < 0) continue;
    assert.ok(row.some((l) => l.text === c.text && Math.abs(l.x - (right - 5)) <= 1), `axis label "${c.text}" at the screen cell's start (right) edge ${right}`);
    labels++;
  }
  assert.ok(labels > 10, `axis labels compared with the screen: ${labels}`);
  assert.equal(got.refused, null, 'the PDF writer lays out the RTL scene');
  await context.close();
});

test('axis labels and lines stay inside the timeline head', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=20&zoom=week', 'tasks=20', 'tasks=20&zoom=week&rtl', 'tasks=20&rtl']) {
    const { tab, context } = await open(query);
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const rtl = scene.direction === 'rtl';
      const T = scene.width - scene.repeat.start;
      const x0 = rtl ? 0 : scene.repeat.start;
      const head = scene.repeat.top;
      const shown = [];
      const hidden = [];
      let cut = 0;
      /** Each head text's and line's x extent where its clips let it show, and the texts that show nowhere. */
      const walk = (items, lo, hi) => {
        for (const i of items) {
          if (i.kind === 'clip') walk(i.items, Math.max(lo, i.x), Math.min(hi, i.x + i.width));
          else if (i.kind === 'group') walk(i.items, lo, hi);
          else if (i.kind === 'text' || i.kind === 'line') {
            if ((i.kind === 'text' ? i.y : Math.max(i.y1, i.y2)) > head) continue;
            const [a, b] =
              i.kind === 'text'
                ? rtl === (i.anchor === 'start')
                  ? [i.x - i.width, i.x]
                  : [i.x, i.x + i.width]
                : [Math.min(i.x1, i.x2) - i.strokeWidth / 2, Math.max(i.x1, i.x2) + i.strokeWidth / 2];
            if (a < x0 || b > x0 + T) cut++;
            const [p, q] = [Math.max(a, lo), Math.min(b, hi)];
            if (q > p) shown.push({ kind: i.kind, text: i.text, from: p, to: q });
            else if (i.kind === 'text') hidden.push(`${i.text} at ${a}..${b}`);
          }
        }
      };
      // The Gantt's own backdrop and its timeline figure; the task grid's items between them draw the grid header.
      walk([scene.items[0], scene.items.at(-1)], -Infinity, Infinity);
      return { x0, T, shown, hidden, cut };
    });
    assert.ok(got.cut > 0, `${query}: a head cell reaches past the timeline, so the case is drawn: ${got.cut}`);
    assert.ok(got.shown.some((i) => i.kind === 'text'), `${query}: axis labels show`);
    for (const i of got.shown)
      assert.ok(i.from >= got.x0 - 1e-6 && i.to <= got.x0 + got.T + 1e-6, `${query}: ${i.kind} ${i.text ?? ''} shows at ${i.from}..${i.to}, outside the timeline ${got.x0}..${got.x0 + got.T}`);
    assert.deepEqual(got.hidden, [], `${query}: no axis label sits wholly where its clips hide it, so the PDF text leaves it out`);
    await context.close();
  }
});

test('a head cell that starts before the view keeps its label at the view start, on screen and in the scene', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=20', 'tasks=20&rtl']) {
    // Narrow enough that the timeline scrolls.
    const { tab, context } = await open(query, { width: 1280, height: 720 });
    const got = await tab.evaluate(async (DAY_START) => {
      const from = eval(DAY_START)();
      const right = document.querySelector('.fs-gantt-right');
      const rtl = getComputedStyle(right).direction === 'rtl';
      const textBox = (el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect();
      };
      // At the scale's start, every head label begins inside its cell, and every cell inside the scale. A cell at either
      // end of the scale shows its whole label or none of it (a label left out is not drawn).
      const scale = right.querySelector('.fs-gantt-scale').getBoundingClientRect();
      const outside = [...right.querySelectorAll('.fs-gantt-scale .fs-gantt-cell')].filter((c) => {
        const [cell, label] = [c.getBoundingClientRect(), textBox(c)];
        const atEnd = cell.left < scale.left + 0.5 || cell.right > scale.right - 0.5;
        const part = label.top < cell.bottom - 1 && (label.left < cell.left || label.right > cell.right);
        return c.textContent && label.width > 0 && ((rtl ? label.right > cell.right || cell.right > scale.right + 0.5 : label.left < cell.left || cell.left < scale.left - 0.5) || (atEnd && part));
      }).map((c) => c.textContent);
      // The view starts at `from`, inside the month the top row's first cell shows, as the scene's timeline does.
      right.scrollLeft = rtl ? window.gantt.xOf(from) - right.scrollWidth : window.gantt.xOf(from);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const p = right.getBoundingClientRect();
      const [lo, hi] = [p.left + right.clientLeft, p.left + right.clientLeft + right.clientWidth];
      const top = [...right.querySelectorAll('.fs-gantt-scale .fs-gantt-cell')].filter((c) => parseFloat(c.style.top) === 0);
      const cell = top.find((c) => { const r = c.getBoundingClientRect(); return rtl ? r.right > hi + 1 && r.left < hi - 100 : r.left < lo - 1 && r.right > lo + 100; });
      const label = textBox(cell);
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts, time: { from, to: from + 60 * 1440 } });
      const T = scene.width - scene.repeat.start;
      const x0 = rtl ? 0 : scene.repeat.start;
      const texts = (i) => (i.kind === 'text' ? [i] : i.items ? i.items.flatMap(texts) : []);
      const t = texts(scene.items.at(-1)).find((i) => i.text === cell.textContent && i.y < scene.repeat.top);
      return { outside, text: cell.textContent, screen: rtl ? hi - label.right : label.left - lo, scene: t && (rtl ? x0 + T - t.x : t.x - x0) };
    }, DAY_START.toString());
    assert.deepEqual(got.outside, [], `${query}: head labels and cells start inside the scale`);
    assert.ok(got.scene !== undefined, `${query}: the scene draws "${got.text}"`);
    assert.ok(Math.abs(got.screen - 5) <= 0.5, `${query}: the screen label "${got.text}" sits 5px past the view start: ${got.screen}`);
    assert.ok(Math.abs(got.scene - got.screen) <= 0.5, `${query}: the scene label sits where the screen label does: ${got.scene} vs ${got.screen}`);
    await context.close();
  }
});

/** The numbers of a path's `d`, as flat x, y pairs. */
const pointsOf = (d) => d.match(/[-\d.e]+/g).map(Number);

test('dependency lines crossing a page boundary continue on another page, in both directions', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=80', 'tasks=80&rtl']) {
    const { tab, context } = await open(query);
    const got = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const pages = window.output.paginate(scene, { orientation: 'landscape' });
      const paths = (items, out = []) => {
        for (const i of items) {
          if (i.kind === 'path' && i.arrow) out.push(i.d);
          if (i.items) paths(i.items, out);
        }
        return out;
      };
      const all = paths(scene.items).length;
      // Each page's last clip is its body strip.
      return { all, pages: pages.map((p) => ({ clip: (({ x, y, width, height }) => ({ x, y, width, height }))(p.items.at(-1)), paths: paths([p.items.at(-1)]) })) };
    });
    assert.ok(got.all > 40, `${query}: the scene draws the dependency lines: ${got.all}`);
    assert.ok(got.pages.length > 2, `${query}: the scene takes several pages: ${got.pages.length}`);
    const pages = got.pages.map((p) => ({ ...p, paths: p.paths.map(pointsOf) }));
    const crossed = { left: 0, right: 0, bottom: 0 };
    for (const [i, a] of pages.entries()) {
      const left = a.clip.x;
      const right = a.clip.x + a.clip.width;
      const bottom = a.clip.y + a.clip.height;
      for (const p of a.paths) {
        const xs = p.filter((_, k) => k % 2 === 0);
        const ys = p.filter((_, k) => k % 2 === 1);
        const sides = [
          ['left', Math.min(...xs) < left - 0.01],
          ['right', Math.max(...xs) > right + 0.01],
          ['bottom', Math.max(...ys) > bottom + 0.01],
        ];
        for (const [side, out] of sides) {
          if (!out) continue;
          // The page across or down shows the same line moved by the distance between the two page cuts.
          const next = pages.find((b, j) => {
            if (j === i) return false;
            const [dx, dy] = side === 'right' ? [b.clip.x - right, 0] : side === 'left' ? [b.clip.x + b.clip.width - left, 0] : [0, b.clip.y - bottom];
            return b.paths.some((q) => q.length === p.length && q.every((v, k) => Math.abs(v - p[k] - (k % 2 ? dy : dx)) < 0.01));
          });
          assert.ok(next, `${query}: a line past page ${i + 1}'s ${side} edge continues on another page: ${p.join(' ')}`);
          crossed[side]++;
        }
      }
    }
    const later = query.includes('rtl') ? 'left' : 'right';
    assert.ok(crossed[later] > 0 && crossed.bottom > 0, `${query}: lines cross a time cut and a row cut: ${JSON.stringify(crossed)}`);
    await context.close();
  }
});

test('a link keeps its run x on screen, in the whole scene, and in every row cut of it: runs are spread over the whole chart once', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=40', 'tasks=40&rtl']) {
    const { tab, context } = await open(query, { width: 1600, height: 700 });
    // A later scroll shows other links on screen; runs spread over only those would move.
    await tab.evaluate(() => {
      document.querySelector('.fs-gantt-right').scrollTop = 300;
    });
    await tab.waitForFunction(() => document.querySelectorAll('.fs-gantt-links path[data-id]').length > 3);
    const got = await tab.evaluate(() => {
      const arrows = (scene) => {
        const out = [];
        const walk = (items) => {
          for (const i of items) {
            if (i.kind === 'path' && i.arrow) out.push(i.d);
            if (i.items) walk(i.items);
          }
        };
        walk([scene.items.at(-1).items.at(-1)]);
        return out;
      };
      const full = window.output.ganttScene(window.gantt, { fonts: window.fonts });
      const cuts = [{ from: 0, to: 9 }, { from: 9, to: 21 }, { from: 21, to: 1000 }].map((rows) => arrows(window.output.ganttScene(window.gantt, { fonts: window.fonts, rows })));
      const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
      const bar = document.querySelector('.fs-gantt-bar[aria-label]');
      const svg = document.querySelector('.fs-gantt-links svg').getBoundingClientRect();
      return {
        full: arrows(full),
        cuts,
        dx: window.barsOf(full.items).get(bar.getAttribute('aria-label'))[0].x - (bar.getBoundingClientRect().left - body.left),
        screen: [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => p.getAttribute('d').match(/[-\d.e]+/g).map((n, k) => (k % 2 ? null : +n + svg.left - body.left)).filter((v) => v !== null)),
      };
    });
    const xsOf = (p) => p.filter((_, k) => k % 2 === 0);
    const full = got.full.map(pointsOf);
    // Runs hanging on different bar ends that overlap in y are 8 px (LINK_SEP_PX) apart, or on one x where the spread has
    // no room (bars too close for a step): never a smeared pair a few px apart. A run off the source stub and into the
    // target stub hangs on both ends: a fan out of one end or into one end is one trunk.
    const runs = full.flatMap((p) => {
      const out = [];
      for (let k = 2; k + 4 < p.length; k += 2) {
        if (p[k] !== p[k + 2]) continue;
        const ends = [k === 2 && `s${p[0]},${p[1]}`, k + 4 === p.length - 2 && `t${p.at(-2)},${p.at(-1)}`].filter(Boolean);
        if (ends.length) out.push({ x: p[k], y0: Math.min(p[k + 1], p[k + 3]), y1: Math.max(p[k + 1], p[k + 3]), ends });
      }
      return out;
    });
    const bundled = runs.flatMap((a, i) => runs.slice(i + 1).filter((b) => !a.ends.some((e) => b.ends.includes(e)) && Math.abs(a.x - b.x) > 0.01 && Math.abs(a.x - b.x) < 8 && a.y0 < b.y1 && b.y0 < a.y1).map((b) => `${a.x}/${b.x}`));
    assert.deepEqual(bundled, [], `${query}: runs of different bar ends a few px apart`);
    for (const [i, cut] of got.cuts.entries()) {
      assert.ok(cut.length > 0, `${query}: row cut ${i} draws links`);
      for (const p of cut.map(pointsOf)) {
        const same = full.some((q) => q.length === p.length && q.every((v, k) => (k % 2 ? Math.abs(v - q[1] - (p[k] - p[1])) < 0.01 : Math.abs(v - p[k]) < 0.01)));
        assert.ok(same, `${query}: row cut ${i} link ${p.join(' ')} is the whole scene's, moved up only`);
      }
    }
    for (const xs of got.screen) {
      const want = xs.map((x) => x + got.dx);
      assert.ok(full.some((q) => xsOf(q).length === want.length && xsOf(q).every((v, k) => Math.abs(v - want[k]) <= 1)), `${query}: screen link x ${want.map(Math.round).join(' ')} is a scene link's`);
    }
    await context.close();
  }
});

/**
 * The timeline of a `theme: 'default'` scene of `time`: its decorative rects with their fill, its arrowed paths, and its
 * named figures with the box of their first shape and the label of a marker; and the screen's timeline marks in content
 * px. Scene x of screen content x `x` is `base + x - origin`; scene y of content y `y` is `head + y`.
 */
const MARKS = (time) => {
  const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts, theme: 'default', time });
  const start = scene.repeat.start;
  const T = scene.width - start;
  const rtl = scene.direction === 'rtl';
  const timeline = scene.items.at(-1).items.at(-1);
  const rects = [];
  const paths = [];
  const figures = [];
  const boxOf = (s) => (s.stroke ? { x: s.x - 0.5, y: s.y - 0.5, width: s.width + 1, height: s.height + 1 } : { x: s.x, y: s.y, width: s.width, height: s.height });
  const walk = (items, art) => {
    for (const i of items) {
      if (i.kind === 'rect' && art) rects.push({ fill: i.fill, ...boxOf(i) });
      if (i.kind === 'path' && i.arrow) paths.push(i.d);
      if (i.kind === 'group' && i.role === 'figure' && i.name) {
        const label = i.items.find((s) => s.kind === 'rect' && s.radius === 2 && s.height === 16);
        figures.push({ name: i.name, first: boxOf(i.items[0]), label: label && boxOf(label) });
      }
      if (i.items) walk(i.items, i.kind === 'group' ? i.role === 'artifact' : art);
    }
  };
  walk(timeline.items, false);

  const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
  const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - body.left, y: r.top - body.top, width: r.width, height: r.height };
  };
  const all = (sel) => [...document.querySelectorAll(sel)].map((el) => ({ name: el.getAttribute('aria-label'), ...box(el) }));
  const svg = box(document.querySelector('.fs-gantt-links svg'));
  const screen = {
    segments: all('.fs-gantt-segment'),
    split: all('.fs-gantt-bar[data-split]'),
    baselines: all('.fs-gantt-baseline'),
    slacks: all('.fs-gantt-slack'),
    deadlines: all('.fs-gantt-deadline'),
    today: all('.fs-gantt-today'),
    shades: all('.fs-gantt-shade'),
    markers: [...document.querySelectorAll('.fs-gantt-marker')].map((el) => {
      const [label, desc] = el.children;
      return { name: [label.textContent, desc.textContent].filter(Boolean).join(' '), ...box(el), label: label.hidden ? null : box(label) };
    }),
    links: [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) =>
      p
        .getAttribute('d')
        .match(/[-\d.e]+/g)
        .map((n, k) => +n + (k % 2 ? svg.y : svg.x)),
    ),
  };
  return {
    rtl,
    rects,
    paths,
    figures,
    screen,
    base: rtl ? T : start,
    origin: window.gantt.xOf(time.from),
    head: scene.repeat.top,
    timeline: { x0: timeline.x, x1: timeline.x + timeline.width },
    visible: { x0: pane.left - body.left, x1: pane.right - body.left },
  };
};

/** `got`'s screen box `b` in scene px, or null when the scene's time range leaves part of it out. */
const placer = (got) => (b) => {
  const s = { ...b, x: got.base + b.x - got.origin, y: got.head + b.y };
  return s.x >= got.timeline.x0 - 1 && s.x + (s.width ?? 0) <= got.timeline.x1 + 1 ? s : null;
};
const near = (a, b, keys = ['x', 'y', 'width', 'height']) => keys.every((k) => Math.abs(a[k] - b[k]) <= 1);
/** The today line and markers span the rows the screen draws, the scene's all its rows: their tops and x edges are compared. */
const TOP = ['x', 'y', 'width'];

test('non-working shading matches the screen calendar', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=80', 'tasks=80&rtl']) {
    const { tab, context } = await open(query);
    const got = await tab.evaluate(
      ({ MARKS, DAY_START }) => {
        const from = eval(DAY_START)();
        return eval(MARKS)({ from, to: from + 120 * 1440 });
      },
      { MARKS: MARKS.toString(), DAY_START: DAY_START.toString() },
    );
    const place = placer(got);
    const shades = got.rects.filter((r) => r.fill === '#f4f4f5');
    // A run the screen cuts at its drawn window is left out; runs wholly inside the visible pane are whole on both sides.
    const inView = (x, w) => x > got.visible.x0 + 1 && x + w < got.visible.x1 - 1;
    let checked = 0;
    for (const b of got.screen.shades) {
      const s = place(b);
      if (!s || !inView(b.x, b.width)) continue;
      assert.ok(
        shades.some((r) => Math.abs(r.x - s.x) <= 1 && Math.abs(r.width - s.width) <= 1),
        `${query}: screen shade at ${s.x} width ${s.width} is in the scene`,
      );
      checked++;
    }
    for (const r of shades) {
      const x = r.x - got.base + got.origin;
      if (!inView(x, r.width)) continue;
      assert.ok(
        got.screen.shades.some((b) => Math.abs(b.x - x) <= 1 && Math.abs(b.width - r.width) <= 1),
        `${query}: scene shade at ${r.x} is on screen at ${x}`,
      );
      assert.ok(Math.abs(r.y - got.head) < 1e-6, `${query}: the shade starts under the axis`);
    }
    assert.ok(checked >= 4, `${query}: shades compared with the screen: ${checked}`);
    await context.close();
  }
});

// `?baselines=3` draws three baselines a row, of two heights and three tops, so the stack is compared box by box too.
test('split, baseline, and marker positions are within 1 px of the screen', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=80&split&markers&slack', 'tasks=80&split&markers&slack&rtl', 'tasks=80&split&markers&slack&baselines=3', 'tasks=80&split&markers&slack&baselines=3&rtl']) {
    const { tab, context } = await open(query);
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-slack'));
    const got = await tab.evaluate(
      ({ MARKS, DAY_START }) => {
        const from = eval(DAY_START)() - 21 * 1440;
        return eval(MARKS)({ from, to: from + 141 * 1440 });
      },
      { MARKS: MARKS.toString(), DAY_START: DAY_START.toString() },
    );
    const place = placer(got);
    const counts = {};
    const check = (kind, list, match) => {
      counts[kind] = 0;
      for (const b of list) {
        const s = place(b);
        if (!s) continue;
        assert.ok(match(s, b), `${query}: ${kind} ${JSON.stringify(b)} at scene ${JSON.stringify(s)}`);
        counts[kind]++;
      }
    };
    const figure = (name, box) => got.figures.some((f) => f.name === name && near(f.first, box));
    check('segment', got.screen.segments, (s) => figure(s.name, s));
    // The whole split bar draws a 2 px line through the middle of its padding box.
    check('split line', got.screen.split, (s) => figure(s.name, { x: s.x + 1, y: s.y + (s.height - 2) / 2, width: s.width - 2, height: 2 }));
    for (const [kind, fill] of [['baselines', '#f59e0b'], ['slacks', '#64748b'], ['deadlines', '#b91c1c'], ['today', '#ea580c']]) {
      check(kind, got.screen[kind], (s) => got.rects.some((r) => r.fill === fill && near(r, s, kind === 'today' ? TOP : undefined)));
    }
    check('marker', got.screen.markers, (s, b) => {
      const f = got.figures.find((m) => m.name === b.name && near(m.first, s, TOP));
      if (!f || !b.label) return !!f;
      // The label's start edge; its width follows the font.
      const label = place({ ...b.label, width: 0 });
      return Math.abs((got.rtl ? f.label.x + f.label.width : f.label.x) - (got.rtl ? label.x + b.label.width : label.x)) <= 1 && Math.abs(f.label.y - label.y) <= 1;
    });
    const paths = got.paths.map(pointsOf);
    counts.links = 0;
    for (const p of got.screen.links) {
      const q = p.map((v, k) => (k % 2 ? got.head + v : got.base + v - got.origin));
      assert.ok(
        paths.some((r) => r.length === q.length && r.every((v, k) => Math.abs(v - q[k]) <= 1)),
        `${query}: link ${q.join(' ')} is in the scene`,
      );
      counts.links++;
    }
    for (const [kind, n] of Object.entries(counts)) assert.ok(n > 0, `${query}: ${kind} compared with the screen: ${JSON.stringify(counts)}`);
    await context.close();
  }
});

test('PNG and print helpers take the paged scene', { skip, timeout: 180_000 }, async (t) => {
  const { tab, context } = await open('tasks=80');
  const has = await tab.evaluate(() => typeof window.output.toPng === 'function' && typeof window.output.printPages === 'function');
  if (!has) {
    t.skip('@flowact/dom has no toPng and printPages yet');
    await context.close();
    return;
  }
  const got = await tab.evaluate(async () => {
    const pages = window.output.paginate(window.output.ganttScene(window.gantt, { fonts: window.fonts }));
    const blob = await window.output.toPng(pages[0], { scale: 1 });
    const bitmap = await createImageBitmap(blob);
    let printed = 0;
    window.print = () => {
      printed++;
      dispatchEvent(new Event('beforeprint'));
      setTimeout(() => dispatchEvent(new Event('afterprint')));
    };
    await window.output.printPages(pages);
    return { type: blob.type, width: bitmap.width, height: bitmap.height, page: [pages[0].width, pages[0].height], printed };
  });
  assert.equal(got.type, 'image/png');
  assert.deepEqual([got.width, got.height], got.page.map(Math.round), 'PNG is the page size at scale 1');
  assert.equal(got.printed, 1, 'printPages prints once');
  await context.close();
});

test('the load panel is under the rows as on screen: names, buckets, their fill and the over-allocated ones; `load: false` leaves it out', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=200&resources=5', 'tasks=200&resources=5&rtl']) {
    const { tab, context } = await open(query);
    const got = await tab.evaluate(() => {
      const { ganttScene } = window.output;
      const root = document.querySelector('.fs-gantt');
      const body = document.querySelector('.fs-gantt-loadbody').getBoundingClientRect();
      const names = [...document.querySelectorAll('.fs-gantt-name')].map((e) => e.textContent);
      const screen = [...document.querySelectorAll('.fs-gantt-bucket')].map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left - body.left, y: r.top - body.top, width: r.width, over: e.dataset.over !== undefined, share: e.style.getPropertyValue('--fs-load') };
      });
      const whole = ganttScene(window.gantt, { fonts: window.fonts });
      const plain = ganttScene(window.gantt, { fonts: window.fonts, load: false });
      const seen = ganttScene(window.gantt, { fonts: window.fonts, visible: true });
      const panel = seen.items.at(-1);
      const [{ items: [clip] }] = panel.items;
      const texts = panel.items.filter((i) => i.kind === 'text').map((t) => t.text);
      // A bucket is a flat rect when over-allocated, and else its room with the load over it from the bottom.
      const rects = clip.items.filter((i) => i.kind === 'rect');
      const buckets = [];
      for (const r of rects) {
        const last = buckets.at(-1);
        if (last && last.x === r.x && r.y >= last.y && r.y < last.y + last.height) last.load = r.height / last.height;
        else buckets.push({ x: r.x, y: r.y, width: r.width, height: r.height, fill: r.fill, load: 0 });
      }
      const pane = document.querySelector('.fs-gantt-load').getBoundingClientRect();
      const inPane = screen.filter((s) => s.x + body.left >= pane.left - 0.5 && s.x + s.width + body.left <= pane.right + 0.5);
      return {
        names, texts, role: [panel.role, panel.name], label: document.querySelector('.fs-gantt-load').getAttribute('aria-label'),
        screen: inPane.map((s) => ({ x: s.x + body.left - pane.left, y: s.y, width: s.width, over: s.over, share: s.over ? null : parseFloat(s.share) })),
        scene: buckets.map((b) => ({ x: b.x - clip.x, y: b.y - clip.y, width: b.width, fill: b.fill, share: b.load * 100 })),
        heights: [whole.height - plain.height, whole.bands.rows.at(-1) - whole.height, plain.items.length - whole.items.length],
        rtl: getComputedStyle(root).direction === 'rtl',
      };
    });
    assert.deepEqual(got.role, ['figure', got.label]);
    assert.deepEqual(got.texts, got.names.slice(0, got.texts.length), `${query}: the names on screen, in order`);
    assert.ok(got.texts.length > 1);
    assert.deepEqual([got.heights[1], got.heights[2]], [0, -1], 'the last cut is the foot, and one group more');
    assert.ok(got.heights[0] > 0 && got.heights[0] % got.texts.length === 0, 'one row height per resource');
    const fills = { over: new Set(), within: new Set() };
    for (const s of got.screen) {
      const near = got.scene.find((b) => Math.abs(b.y - s.y) < 1 && Math.abs(b.x - (s.x + (got.rtl ? 0 : 1))) < 1.5);
      assert.ok(near, `${query}: a bucket at ${s.x}, ${s.y}`);
      assert.ok(Math.abs(near.width - (s.width - 1)) < 1.5, 'its width');
      fills[s.over ? 'over' : 'within'].add(near.fill);
      if (!s.over) assert.ok(Math.abs(near.share - s.share) < 0.6, `${query}: its fill, ${near.share} for ${s.share}`);
    }
    assert.ok(got.screen.length > 10, `${got.screen.length} buckets compared`);
    assert.deepEqual([fills.over.size, fills.within.size, fills.over.isDisjointFrom(fills.within)], [1, 1, true], 'an over-allocated bucket has a fill of its own');
    await context.close();
  }
});

test('every page of a day plan names its month', { skip, timeout: 180_000 }, async () => {
  for (const query of ['tasks=80', 'tasks=80&rtl']) {
    const { tab, context } = await open(query);
    const months = await tab.evaluate(() => {
      const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? texts(i.items) : []));
      const pages = window.output.paginate(window.output.ganttScene(window.gantt, { fonts: window.fonts, zoom: 'day' }), { orientation: 'landscape' });
      // The region over the body: the corner and the axis are the first two.
      return pages.map((p) => texts([p.items[1]]).filter((t) => /^\d{4}-\d\d$/.test(t)));
    });
    assert.ok(months.length > 3, `${query}: ${months.length} pages`);
    for (const [i, names] of months.entries()) assert.ok(names.length > 0, `${query}: page ${i + 1} names no month`);
    await context.close();
  }
});
