// schedulerScene against the scheduler drawn in the browser, in the time-grid views (day, week,
// period, units), the timeline views (resource-day, resource-week, day-timeline), the day-cell views (month,
// week-agenda, year) and the list views (agenda, grid): every drawn event, agenda row, "+K" and marked year day is a
// scene figure of the same accessible name at the screen's box within 1 px, and in the PDF of that scene at the same
// box; the agenda and grid scenes list the screen's rows in its order, `visible` keeps the window the view's pane is
// scrolled to; the month draws every event of a day in place of its "+K", its
// week grown to hold them and later weeks moved down by as much; the daily series
// has as many occurrences as the screen draws, its DST-day occurrence keeps its 9:00 wall clock, a second zone moves
// the stored instants to that zone's wall clock, and an RTL host gives an RTL scene mirrored as the screen is. The
// scene's event text is the screen's. Fixture events are UTC instants shown in America/New_York, the week of
// 2026-03-02, whose Sunday 03-08 is the DST start. The pages run the package source bundled by esbuild (vite's); the
// last test opens the demo build's scheduler-output.html.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { content, pages, readPdf } from '../../../packages/export/test/pdf-read.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const ZONE = 'America/New_York';
const HH = 48;
const MARGIN = 48;
/** Printable ASCII at 500 units, space and the narrow spaces `Intl` puts in times at 250, the ellipsis and repeat mark. */
const WIDTHS = { ...Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), i ? 500 : 250])), '\u202f': 250, '\u2009': 250, '\u2013': 500, '\u2026': 1000, '\u21bb': 800 };
const FONT = Array.from(testFont({ widths: WIDTHS, name: 'TestSans' }));

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = [
    "export { createScheduler, schedulerGridView, schedulerScene } from './packages/scheduler/src/index.ts';",
    "export { createStore } from './packages/data/src/index.ts';",
    "export { WorkCalendar } from './packages/scheduling/src/index.ts';",
    "export { isoDateTime, keyField } from './packages/time/src/index.ts';",
    "export { paginate, readFont, toPdf, toSvg } from './packages/export/src/index.ts';",
  ].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

/** Aborts every request `page` makes off 127.0.0.1, as the other output tests do, and lists it in the returned array. */
async function offOrigin(page) {
  const external = [];
  await page.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1' || url.startsWith('blob:')) return r.continue();
    external.push(url);
    return r.abort();
  });
  return external;
}

/**
 * Draws the fixture in `s.view` and returns the screen's event, agenda row and "+K" boxes and the scene's figures, both
 * in scene px: time-grid boxes from the 0:00 row (scene `repeat.top`), lane boxes from the time axis header's top left,
 * agenda rows from the list's top, with the grid scrolled to its top so the sticky header sits in place. An RTL box is
 * placed from the start (right) edge. With `visible`, the scene of the pane scrolled `scroll` ([inline, block] px, else
 * where the screen put it) and the screen boxes in that pane's window, from its top start corner below its sticky
 * header. With `pdf`, also the one-page PDF of the scene.
 */
async function draw(s) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const external = await offOrigin(page);
  try {
    await page.setContent(`<style>${s.css ?? ''}</style><div id="c" dir="${s.dir ?? 'ltr'}" style="height:860px;font:14px sans-serif${s.hidden ? ';display:none' : ''}"></div>`);
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate(async ({ s, zone, font, margin }) => {
      const { createScheduler, createStore, isoDateTime, keyField, paginate, readFont, schedulerGridView, schedulerScene, toPdf, toSvg, WorkCalendar } = globalThis.FS;
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const at = (d, h, m = 0) => new Date(Date.UTC(2026, 2, d, h, m)).toISOString();
      const records = [
        { id: 'standup', title: 'Standup', start: at(1, 14), end: at(1, 14, 30), rrule: 'FREQ=DAILY', group: 'a', assignees: [{ resource: 'p1' }] },
        { id: 'offsite', title: 'Offsite', start: '2026-03-03', end: '2026-03-04', group: 'a', assignees: [{ resource: 'p2' }] },
        { id: 'review', title: 'Review', start: at(4, 15), end: at(4, 16, 30), group: 'a', assignees: [{ resource: 'p1' }] },
        { id: 'pair', title: 'Pair', start: at(4, 15, 30), end: at(4, 16), group: 'a', assignees: [{ resource: 'p2' }] },
        { id: 'late', title: 'Late', start: at(7, 3), end: at(7, 6), group: 'a' },
        { id: 'night', title: 'Night', start: at(8, 6), end: at(8, 8), group: 'a', assignees: [{ resource: 'p2' }] },
        { id: 'private', title: 'Private', start: at(4, 18), end: at(4, 19), group: 'b' },
        ...(s.allDayLanes !== undefined ? [{ id: 'holiday', title: 'Holiday', start: '2026-03-04', end: '2026-03-05', group: 'a', assignees: [{ resource: 'p1' }] }] : []),
        ...Array.from({ length: s.crowd ?? 0 }, (_, i) => ({ id: `crowd${i}`, title: `Crowd ${i}`, start: at(s.crowdDay ?? 5, s.crowdHour ?? 15), end: at(s.crowdDay ?? 5, (s.crowdHour ?? 15) + 1), group: 'a', assignees: [{ resource: 'p1' }] })),
      ];
      const time = (key) => keyField(key, { ...isoDateTime, parse: (raw, z) => (/T/.test(raw) ? isoDateTime.parse(raw, z) : { wall: Date.parse(`${raw}T00:00Z`), dateOnly: true }) });
      const scheduler = createScheduler(document.getElementById('c'), {
        store: createStore({ getId: (r) => r.id, records }),
        fields: { start: time('start'), end: time('end'), rrule: (r) => r.rrule },
        writer: { newId: () => 'n', write: (r) => r },
        title: (r) => r.title,
        zone: s.zone ?? zone,
        view: s.view,
        date: Date.UTC(2026, 2, 4),
        now: () => Date.UTC(2026, 2, 4, 10, 30),
        locale: 'en-US',
        ...(s.hide && { hiddenWeekdays: s.hide }),
        ...(s.hours && { hours: s.hours }),
        ...(s.allDayLanes !== undefined && { maxAllDayLanes: s.allDayLanes }),
        ...(s.calendar && { calendar: new WorkCalendar({ week: [[], ...Array(5).fill([[540, 750], [780, 1020]]), []] }) }),
        ...(s.blocked && { blocked: ({ from, to }) => Array.from({ length: Math.ceil((to - from) / 86_400_000) + 1 }, (_, i) => Math.floor(from / 86_400_000 + i) * 86_400_000).map((d) => ({ from: d + 14 * 3_600_000, to: d + 16 * 3_600_000 })) }),
        ...(s.cells && { resourcePeriod: { range: (d) => ({ from: d - 2 * 86_400_000, to: d + (s.cells.days - 2) * 86_400_000 }), step: s.cells.step } }),
        ...(s.columns && { unitsPeriod: { range: (d) => ({ from: d, to: d + 3 * 86_400_000 }), ...s.columns } }),
        ...(s.view === 'period' && { period: (d) => ({ from: d - 86_400_000, to: d + 2 * 86_400_000 }) }),
        groups: { field: { read: (r) => [r.group] }, list: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B', color: '#15803d' }], hidden: ['b'] },
        resources: { records: createStore({ getId: (p) => p.id, records: ['Ann', 'Bo', ...Array.from({ length: s.people ?? 0 }, (_, i) => `P${i}`)].map((name, i) => ({ id: `p${i + 1}`, name })) }), assignments: 'assignees', name: (p) => p.name, ...(s.fillDays && { fillDays: true }), ...(s.header && { minRowHeight: 50, columns: [{ header: 'Role', width: 90, text: (p) => `Role ${p.name}` }] }), ...(s.nest && { parent: (p) => (p.id === 'p2' ? 'p1' : null) }), ...(s.shade && { calendars: new Map([['office', new WorkCalendar({ week: [[], ...Array(5).fill([[540, 1020]]), []] })]]), calendar: (p) => (p.id === 'p1' ? 'office' : undefined) }) },
        ...(s.header && { resourceContent: (el, { resource }) => { const box = el.appendChild(document.createElement('i')); box.style.cssText = 'display:block;height:30px'; box.textContent = resource.name; return { update() {}, destroy() {} }; } }),
        ...(s.grid && { gridView: schedulerGridView() }),
        ...(s.filter && { filter: (r) => r.id !== 'review' }),
      });
      const fonts = [readFont(Uint8Array.from(font))];
      if (s.hidden) {
        const run = (visible) => Promise.resolve().then(() => schedulerScene(scheduler, { fonts, visible })).then((scene) => scene.width, (e) => e.name);
        return { error: await run(false), visible: await run(true) };
      }
      if (s.sort) {
        document.querySelector('.fs-sched-gridview [role=columnheader][aria-colindex="1"]').click();
        await frame();
      }
      const times = document.querySelector('.fs-sched-times');
      const pane = document.querySelector('.fs-sched-tg') ?? document.querySelector('.fs-sched-lhead')?.parentElement ?? document.querySelector('.fs-sched-gridview [role=grid], .fs-sched-main [role=list], .fs-sched-year, .fs-sched-month');
      if (s.scroll) {
        pane.scrollLeft = s.dir === 'rtl' ? -s.scroll[0] : s.scroll[0];
        pane.scrollTop = s.scroll[1];
        pane.dispatchEvent(new Event('scroll'));
      }
      if (s.scroll || s.visible) await frame();
      const bad = [];
      const scene = schedulerScene(scheduler, { fonts, ...(s.theme && { theme: s.theme }), ...(s.visible && { visible: true }), ...(s.header && { resource: ({ resource, box }) => [{ kind: 'rect', x: box.x, y: box.y, width: 4, height: box.height, fill: resource.id === 'p1' ? '#123456' : '#654321' }] }), ...(s.template && { event: ({ box, record }) => {
        if (![box.x, box.y, box.width, box.height].every(Number.isFinite)) bad.push(record.id);
        return [{ kind: 'rect', x: box.x, y: box.y, width: 4, height: 4, fill: record.group === 'a' ? '#000000' : '#ffffff' }];
      } }) });
      const grid = document.querySelector('.fs-sched-tg');
      if (grid && !s.visible) grid.scrollTop = 0;
      const o = (s.visible ? pane : (times ?? document.querySelector('.fs-sched-lhead, .fs-sched-month, .fs-sched-year, .fs-sched-main [role=list]') ?? document.querySelector('.fs-sched-main'))).getBoundingClientRect();
      // The pane's sticky header on screen and its window below it, in scene px.
      const head = s.visible ? (times ? times.offsetTop : scene.repeat.top) : 0;
      const rtl = s.dir === 'rtl';
      const view = s.visible && [rtl ? 0 : scene.repeat.start, scene.repeat.top, pane.clientWidth - (rtl ? scene.repeat.start : 0), scene.repeat.top + pane.clientHeight - head];
      const dy = s.visible ? scene.repeat.top - head : times ? scene.repeat.top : 0;
      // A day-cell row's boxes move to its scene row: the screen's row top, then the rows the scene grew above it.
      const weeks = [...document.querySelectorAll('.fs-sched-week')];
      const sceneTops = [scene.repeat.top, ...scene.bands.rows];
      const all = [...document.querySelectorAll('.fs-sched-main :is(.fs-sched-ev[data-key], .fs-sched-overflow, .fs-sched-ycell[data-count], .fs-sched-agenda-row[data-key])')]
        .filter((b) => !b.closest('[hidden]'))
        .map((b) => {
          const r = b.getBoundingClientRect();
          const named = !b.classList.contains('fs-sched-ev');
          const w = weeks.findIndex((x) => x.contains(b));
          const shift = w < 0 ? dy : sceneTops[w] - (weeks[w].getBoundingClientRect().top - o.top);
          const x = rtl ? scene.width - (o.right - r.left) : r.left - o.left;
          // Whether the time after a time-grid event's bold title starts on the title's last line.
          const strong = b.dataset.surface === 'time' && b.querySelector('strong');
          const range = strong && document.createRange();
          if (range) range.setStart(strong.nextSibling, 1), range.setEnd(strong.nextSibling, strong.nextSibling.length);
          const inline = range ? Math.abs(range.getClientRects()[0].top - [...strong.getClientRects()].at(-1).top) < 2 : null;
          // An event whose text the screen cuts: wider than its one line, taller than its box, or clamped to the lines its
          // box holds. Only a block text span clips its own text; an inline one has no client width. A bar too narrow for
          // text shows none.
          const t = b.firstElementChild;
          const cut = !named && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 || (t.clientWidth > 0 && (t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1)));
          const bare = 'bare' in b.dataset;
          const stuck = !!b.closest('.fs-sched-head, .fs-sched-lhead');
          return { name: named ? b.getAttribute('aria-label') : b.querySelector('.fs-sched-sr').textContent, text: bare ? '' : (named ? b.textContent : t.textContent).replace(/\s+/g, ' ').trim(), recurring: 'recurring' in b.dataset, inline, cut, stuck, box: [x, r.top - o.top + shift, r.width, r.height] };
        });
      // A box in the sticky header shows wherever the pane is scrolled to.
      const screen = all.filter((e) => !view || (e.box[0] < view[2] && e.box[0] + e.box[2] > view[0] && (e.stuck || (e.box[1] < view[3] && e.box[1] + e.box[3] > view[1]))));
      // The agenda's every row, scrolled through, and the grid view's rows, by row index.
      const list = document.querySelector('.fs-sched-main [role=list]');
      const listed = new Map();
      for (let top = 0; list && s.list; top += list.clientHeight) {
        list.scrollTop = top;
        list.dispatchEvent(new Event('scroll'));
        await frame();
        for (const row of list.querySelectorAll('.fs-sched-agenda-row[data-key]:not([hidden])')) listed.set(+row.getAttribute('aria-posinset'), row.getAttribute('aria-label'));
        if (top + list.clientHeight >= list.scrollHeight) break;
      }
      // With `visible`, the grid view's rows that show between its sticky column headers and its bottom.
      const band = s.grid && s.visible && [pane.querySelector('[role=columnheader]').getBoundingClientRect().bottom, pane.getBoundingClientRect().top + pane.clientTop + pane.clientHeight];
      const gridRows = [...document.querySelectorAll('.fs-sched-gridview [role=row]:has([role=gridcell])')]
        .filter((r) => !band || (r.getBoundingClientRect().bottom > band[0] + 0.5 && r.getBoundingClientRect().top < band[1] - 0.5))
        .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
        .map((r) => r.querySelector('[aria-colindex="1"]').textContent);
      const more = [...document.querySelectorAll('.fs-sched-more')].map((b) => b.textContent);
      // Non-working shading: the screen's shade boxes placed as its events are, and the scene's rects in the shade colour.
      const pen2 = document.createElement('canvas').getContext('2d');
      const norm = (v) => ((pen2.fillStyle = '#010203'), (pen2.fillStyle = v), pen2.fillStyle);
      const shadeEls = [...document.querySelectorAll('.fs-sched-main .fs-sched-shade')].filter((e) => !e.closest('[hidden]'));
      const shadeFill = shadeEls.length ? norm(getComputedStyle(shadeEls[0]).backgroundColor) : null;
      const sceneShades = [];
      const findShades = (items) => {
        for (const i of items) {
          if (i.kind === 'rect' && norm(i.fill) === shadeFill) sceneShades.push([i.x, i.y, i.width, i.height]);
          if (i.items) findShades(i.items);
        }
      };
      findShades(scene.items);
      const shades = {
        screen: shadeEls.map((e) => {
          const r = e.getBoundingClientRect();
          const w = weeks.findIndex((x) => x.contains(e));
          const shift = w < 0 ? dy : sceneTops[w] - (weeks[w].getBoundingClientRect().top - o.top);
          return [rtl ? scene.width - (o.right - r.left) : r.left - o.left, r.top - o.top + shift, r.width, r.height];
        }),
        scene: sceneShades,
      };
      // Blocked spans: the screen's hatch boxes, and the scene's clips that hold nothing but one path, stroked for a hatch
      // and filled for a day's corner mark.
      const blockEls = [...document.querySelectorAll('.fs-sched-main .fs-sched-blocked')].filter((e) => !e.closest('[hidden]'));
      const sceneBlocks = [];
      let solid = 0;
      const findBlocks = (items) => {
        for (const i of items) {
          if (i.kind === 'clip' && i.items.length === 1 && i.items[0].kind === 'path') {
            sceneBlocks.push([i.x, i.y, i.width, i.height]);
            if (i.items[0].fill) solid++;
          }
          else if (i.items) findBlocks(i.items);
        }
      };
      findBlocks(scene.items);
      const blocks = {
        screen: blockEls.map((e) => {
          const r = e.getBoundingClientRect();
          return [rtl ? scene.width - (o.right - r.left) : r.left - o.left, r.top - o.top + dy, r.width, r.height];
        }),
        scene: sceneBlocks,
        solid,
      };
      const screenHeight = (document.querySelector('.fs-sched-month') ?? document.body).getBoundingClientRect().height;
      const figures = [];
      const rows = [];
      const runs = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? runs(i.items) : []));
      const texts = (items) => runs(items).map((t) => t.text);
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'group' && i.role === 'figure') {
            // A stroked rect's box is its outer stroke edge, as a CSS border box is.
            const r = i.items[0];
            const p = r.stroke ? (r.strokeWidth ?? 1) / 2 : 0;
            const own = i.items.at(-1).items?.[0];
            const lines = runs(i.items);
            const bold = lines.filter((t) => t.weight === 700);
            const plain = lines.find((t) => t.weight !== 700);
            figures.push({ name: i.name, text: texts(i.items).join(' ').replace(/^\u21bb /, ''), fill: r.fill, box: [r.x - p, r.y - p, r.width + 2 * p, r.height + 2 * p], own: own && [own.x, own.y, own.fill], inline: bold.length && plain ? plain.y === bold.at(-1).y : null });
          } else if (i.kind === 'group' && i.role === 'row' && i.items[0]?.role === 'cell') {
            rows.push(texts(i.items[0].items).join(' '));
            walk(i.items);
          } else if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const timesName = document.querySelector('.fs-sched-times>.fs-sched-gutter>.fs-sched-sr')?.textContent;
      const headers = (items) => items.flatMap((i) => (i.kind === 'group' && i.role === 'header' && i.name === timesName ? [i] : i.items ? headers(i.items) : []));
      const hourTexts = timesName ? texts(headers(scene.items)[0]?.items ?? []).map((t) => t.replace(/\s/g, ' ')) : [];
      // Every colour the scene draws with, and every colour the screen's elements compute, as the pixel each paints: the
      // screen writes a mixed event surface as color(srgb ...), the scene as #rrggbb.
      const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      const css = (v) => {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = 'transparent';
        pen.fillStyle = v;
        pen.fillRect(0, 0, 1, 1);
        return pen.getImageData(0, 0, 1, 1).data.join();
      };
      const paints = (items) => items.flatMap((i) => [i.fill, i.stroke, ...(i.items ? paints(i.items) : [])].filter(Boolean));
      const colours = s.colours && {
        scene: [...new Set(paints(scene.items).map(css))],
        screen: new Set([...document.querySelectorAll('#c *')].flatMap((e) => ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor', 'outlineColor'].map((k) => css(getComputedStyle(e)[k])))),
      };
      const named = (items) => items.flatMap((i) => (i.kind === 'group' && i.role === 'figure' ? [i.name] : i.items ? named(i.items) : []));
      const printed = s.pages && paginate(scene, { size: { width: scene.width + 2 * margin, height: s.pages }, margin }).map((p) => named(p.items));
      const pdf = s.pdf ? Array.from(await toPdf(paginate(scene, { size: { width: scene.width + 2 * margin, height: scene.height + 2 * margin }, margin }))) : null;
      const heading = document.querySelector('.fs-sched-bar h2').textContent;
      const refused = s.dir === 'rtl' ? await toPdf([scene]).then(() => null, (e) => e.code) : null;
      const mounted = document.querySelectorAll('.fs-sched-gridview [role=row]:has([role=gridcell])').length;
      return { shades, blocks, hourTexts, mounted, scene: { width: scene.width, height: scene.height, direction: scene.direction, repeat: scene.repeat, bands: scene.bands, title: scene.title }, heading, screen, more, screenHeight, figures, bad, svg: toSvg(scene), pdf, refused, view, drawn: all.length, listed: [...listed.keys()].sort((a, b) => a - b).map((k) => listed.get(k)), gridRows, rows, printed, colours: colours && { scene: colours.scene, screen: [...colours.screen] } };
    }, { s, zone: ZONE, font: FONT, margin: MARGIN });
    assert.deepEqual(external, [], 'the page requests nothing off 127.0.0.1');
    return out;
  } finally {
    await page.close();
  }
}

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
const fmt = (b) => b.map((v) => v.toFixed(1)).join(',');

/**
 * Each screen box has a scene figure of its name within 1 px; returns those figures. The scene has no other figure,
 * unless `more`: a wide units view draws only the columns in its scroll window, a month only the lanes above its "+K".
 */
function matchScene(out, label, more = false) {
  assert.ok(out.screen.length > 0, `${label}: the screen draws events`);
  if (!more) assert.equal(out.figures.length, out.screen.length, `${label}: one figure per drawn event and "+K"`);
  return out.screen.map((e) => {
    const same = out.figures.filter((f) => f.name === e.name);
    const f = same.find((x) => near(x.box, e.box));
    assert.ok(f, `${label}: ${e.name} at ${fmt(e.box)}, scene ${same.map((x) => fmt(x.box)).join(' | ') || 'none'}`);
    return f;
  });
}

/** Each screen event box is a box of the event fill in the one-page PDF of the scene, `MARGIN` in. */
function matchPdf(out, label) {
  const boxes = filledBoxes(out.pdf, EVENT_FILL);
  for (const e of out.screen.filter((x) => !x.name.startsWith('+'))) {
    const want = [e.box[0] + MARGIN, e.box[1] + MARGIN, e.box[2], e.box[3]];
    assert.ok(boxes.some((b) => near(b, want)), `${label} PDF: ${e.name} at ${fmt(want)}`);
  }
}

/** Bounding boxes of the PDF's paths filled with `rgb`, in page px, from its one page's content stream. */
function filledBoxes(bytes, rgb) {
  const pdf = readPdf(Uint8Array.from(bytes));
  const [page] = pages(pdf);
  const tokens = content(pdf, page).split(/\s+/);
  const boxes = [];
  let fill = null;
  let points = [];
  let args = [];
  for (const t of tokens) {
    if (/^[-+.\d]/.test(t)) {
      args.push(Number(t));
      continue;
    }
    if (t === 'rg') fill = args;
    else if (t === 'm' || t === 'l' || t === 'c') for (let i = 0; i < args.length; i += 2) points.push([args[i], args[i + 1]]);
    else if (t === 're') points.push([args[0], args[1]], [args[0] + args[2], args[1] + args[3]]);
    else if (t === 'n' || t === 'S') points = [];
    else if (t === 'f' || t === 'B') {
      if (fill && fill.every((v, i) => Math.abs(v - rgb[i]) < 0.002)) {
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]);
      }
      points = [];
    }
    if (!/^[-+.\d]/.test(t)) args = [];
  }
  return boxes;
}
/** The event surface without a theme: the ui-css --fs-primary line mixed 16% into the --fs-bg background. */
const EVENT_FILL = [0xdb / 255, 0xe6 / 255, 0xf9 / 255];

const TIME_VIEWS = ['day', 'week', 'period', 'units'];
const LANE_VIEWS = ['resource-day', 'resource-week'];

test('event PDF position equals the screen in day, week, resource-day, resource-week and units views', { skip }, async () => {
  for (const s of [...[...TIME_VIEWS, ...LANE_VIEWS].map((view) => ({ view })), { view: 'units', people: 9 }]) {
    const { view } = s;
    const out = await draw({ ...s, pdf: true });
    const wide = s.people !== undefined;
    if (wide) assert.equal(out.scene.width, 56 + 12 * 120, 'units: twelve 120 px columns past the pane');
    matchScene(out, view, wide);
    matchPdf(out, view);
    assert.ok(!out.figures.some((f) => f.name.startsWith('Private')), `${view}: a hidden group is left out`);
  }
});

test('the longer resource timelines: events, shading, rows of their own heights and both header rows equal the screen', { skip }, async () => {
  const cells = (days, unit, step = 1) => ({ view: 'resource-period', cells: { days, step: { unit, step } } });
  for (const s of [{ view: 'resource-two-weeks' }, { view: 'resource-month', fillDays: true }, cells(6, 'hour', 6), cells(70, 'week'), cells(200, 'month')]) {
    const name = `${s.view} ${s.cells?.step.unit ?? ''}`;
    for (const dir of ['ltr', 'rtl']) {
      const out = await draw({ ...s, dir, nest: true, crowd: 2, shade: true, pdf: dir === 'ltr' });
      assert.ok(matchScene(out, `${name} ${dir}`).length > 0, name);
      if (out.pdf) matchPdf(out, name);
      assert.equal(out.shades.scene.length, out.shades.screen.length, `${name}: one scene shade per screen shade`);
    }
  }
});

test('resource headers: the scene has the columns, the heights of the screen, and what the app draws for a resource', { skip }, async () => {
  for (const s of [{ view: 'resource-week' }, { view: 'resource-week', nest: true }, { view: 'resource-month', dir: 'rtl' }, { view: 'units' }]) {
    const out = await draw({ ...s, header: true });
    matchScene(out, `${s.view} header`);
    assert.match(out.svg, /#123456/, 'Ann');
    assert.match(out.svg, /#654321/, 'Bo');
    if (s.view === 'units') continue;
    assert.equal(out.scene.repeat.start, 250);
    for (const text of ['Role Ann', 'Role Bo']) assert.ok(out.svg.includes(text), text);
  }
});

test('filter: the scene leaves out the events the screen does, as it leaves out a hidden group', { skip }, async () => {
  for (const view of ['week', 'resource-week']) {
    const out = await draw({ view, filter: true });
    matchScene(out, `${view} filtered`);
    assert.ok(!out.screen.some((e) => e.name.startsWith('Review')), `${view}: the screen leaves Review out`);
    assert.ok(!out.figures.some((f) => f.name.startsWith('Review')), `${view}: the scene leaves Review out`);
    assert.ok(out.figures.some((f) => f.name.startsWith('Pair')), `${view}: the events that pass are still drawn`);
  }
});

test('hours 7-20: the scene draws 13 hour rows and puts cut and outside events where the screen does', { skip }, async () => {
  for (const view of TIME_VIEWS) {
    const out = await draw({ view, hours: { from: 7, to: 20 }, shade: view === 'units' });
    const figures = matchScene(out, `${view} 7-20`);
    const top = out.scene.repeat.top;
    assert.equal(out.scene.height, top + 13 * HH, `${view}: 13 hour rows`);
    assert.equal(out.scene.bands.rows.length, 12);
    assert.deepEqual([out.hourTexts.length, out.hourTexts[0], out.hourTexts[12]], [13, '7:00 AM', '7:00 PM']);
    if (view !== 'week') continue;
    // Late is 22:00 Friday to 1:00 Saturday in New York: a part at the bottom edge, then one at the top edge.
    const late = figures.filter((f) => f.name.startsWith('Late')).map((f) => f.box);
    assert.equal(late.length, 2);
    assert.ok(late.some((b) => Math.abs(b[1] + b[3] - (top + 13 * HH)) <= 0.5) && late.some((b) => Math.abs(b[1] - top) <= 0.5), late.map(fmt).join(' | '));
  }
});

test('fillDays: the scene draws the week over whole days as the screen does, an event past midnight over two', { skip }, async () => {
  for (const dir of ['ltr', 'rtl']) {
    const figures = matchScene(await draw({ view: 'resource-week', fillDays: true, dir }), `fillDays ${dir}`);
    const width = (name) => figures.find((f) => f.name.startsWith(name)).box[2];
    assert.ok(Math.abs(width('Late') - 2 * width('Review')) <= 1, `${dir}: ${width('Late')} and ${width('Review')}`);
  }
});

test('resource groups: the scene draws rows of their own heights where the screen does', { skip }, async () => {
  for (const view of LANE_VIEWS) {
    assert.ok(matchScene(await draw({ view, nest: true, crowd: 2 }), `${view} nested`).length > 0);
  }
});

test('maxAllDayLanes: the scene draws the all-day row\'s "+N" where the screen does', { skip }, async () => {
  for (const view of TIME_VIEWS) {
    const out = await draw({ view, allDayLanes: 0 });
    const plus = matchScene(out, `${view} all-day 0`).filter((f) => / more events? on /.test(f.name));
    assert.ok(plus.some((f) => /^\d+ more events? on Wednesday, March 4/.test(f.name)), `${view}: ${plus.map((f) => f.name).join(' | ')}`);
    if (view === 'units') assert.deepEqual(plus.map((f) => f.name), ['1 more event on Wednesday, March 4, Ann', '1 more event on Wednesday, March 4, Bo']);
    for (const f of plus) assert.match(f.text, /^\+\d+$/, f.name);
    assert.ok(plus.every((f) => f.box[1] + f.box[3] <= out.scene.repeat.top), `${view}: the "+N" sits in the all-day row`);
  }
});

test('calendar: the scene shades the time-grid snap cells, units columns and off days where the screen does', { skip }, async () => {
  for (const view of [...TIME_VIEWS, 'month', 'week-agenda']) {
    const { shades } = await draw({ view, calendar: true });
    assert.ok(shades.screen.length > 0, `${view}: the screen shades`);
    assert.equal(shades.scene.length, shades.screen.length, `${view}: one scene shade per screen shade`);
    for (const b of shades.screen) assert.ok(shades.scene.some((x) => near(x, b)), `${view}: shade at ${fmt(b)}, scene ${shades.scene.map(fmt).join(' | ')}`);
  }
});

test('blocked: the scene hatches the blocked spans, and marks the month and year days holding one, where the screen does', { skip }, async () => {
  for (const view of [...TIME_VIEWS, 'resource-day', 'resource-week', 'day-timeline', 'month', 'year']) {
    const { blocks } = await draw({ view, blocked: true });
    assert.ok(blocks.screen.length > 0, `${view}: the screen hatches`);
    assert.equal(blocks.scene.length, blocks.screen.length, `${view}: one scene hatch per screen hatch`);
    for (const b of blocks.screen) assert.ok(blocks.scene.some((x) => near(x, b)), `${view}: hatch at ${fmt(b)}, scene ${blocks.scene.map(fmt).join(' | ')}`);
    assert.equal(blocks.solid, view === 'month' || view === 'year' ? blocks.scene.length : 0, `${view}: a day's mark is a solid corner, a span a hatch`);
  }
});

test('the daily series draws as many occurrences as the screen, its DST day at 9:00', { skip }, async () => {
  const out = await draw({ view: 'week' });
  const series = matchScene(out, 'week').filter((f) => f.name.startsWith('Standup'));
  assert.equal(series.length, out.screen.filter((e) => e.recurring).length);
  assert.equal(series.length, 7, 'Monday 03-02 to Sunday 03-08');
  const top = out.scene.repeat.top + 9 * HH;
  for (const f of series) assert.ok(Math.abs(f.box[1] - top) <= 0.5, `${f.name} at 9:00`);
  const dst = series.find((f) => f.name.includes('March 8'));
  assert.match(dst.name, /9:00\sAM to 9:30\sAM/);
});

test('a second zone shows the stored instants at its wall clock', { skip }, async () => {
  const out = await draw({ view: 'week', zone: 'Asia/Seoul' });
  const series = matchScene(out, 'week Asia/Seoul').filter((f) => f.name.startsWith('Standup'));
  for (const f of series) assert.ok(Math.abs(f.box[1] - (out.scene.repeat.top + 23 * HH)) <= 0.5, `${f.name} at 23:00 in Seoul`);
});

test('a full time-grid cluster is a "+K" figure like the screen', { skip }, async () => {
  const out = await draw({ view: 'week', crowd: 6, pdf: true });
  const plus = matchScene(out, 'week crowd').filter((f) => f.name.startsWith('+'));
  assert.ok(plus.length > 0, 'the screen and the scene show "+K" on Thursday');
  for (const f of plus) assert.match(f.text, /^\+\d+$/, f.name);
});

test('a "+K" control at midnight is not repeated in page headers', { skip }, async () => {
  const out = await draw({ view: 'week', crowd: 6, crowdHour: 5, pages: 400 });
  const plus = matchScene(out, 'week crowd at 0:00').filter((f) => f.name.startsWith('+'));
  assert.ok(plus.some((f) => Math.abs(f.box[1] - out.scene.repeat.top) <= 0.5), 'a "+K" starts at the 0:00 line, below the repeated header');
  assert.ok(out.printed.length > 1, `${out.printed.length} pages`);
  for (const f of plus) assert.equal(out.printed.flat().filter((n) => n === f.name).length, 1, `${f.name}: on one page only`);
});

test('month output lists every event of a day instead of +K', { skip }, async () => {
  const out = await draw({ view: 'month', crowd: 6, pdf: true });
  assert.ok(out.more.includes('+4 more'), `the screen hides four of Thursday's seven events: ${out.more}`);
  matchScene(out, 'month', true);
  assert.ok(!out.figures.some((f) => f.name.startsWith('+')), 'no "+K" in the scene');
  const day = out.figures.filter((f) => f.name.includes('March 5,') && !f.name.startsWith('Private'));
  assert.equal(day.length, 7, 'Standup and six Crowd events on Thursday March 5');
  const rows = [out.scene.repeat.top, ...out.scene.bands.rows, out.scene.height];
  const w = rows.findIndex((t, i) => day[0].box[1] >= t && day[0].box[1] < rows[i + 1]);
  const ys = day.map((f) => f.box[1]).sort((a, b) => a - b);
  ys.forEach((y, i) => i && assert.ok(y - ys[i - 1] >= 22 - 0.5, `lane ${i} below lane ${i - 1}`));
  assert.ok(ys.at(-1) + 20 <= rows[w + 1], 'the last lane inside its grown week');
  assert.ok(out.scene.height > out.screenHeight, `the grown week makes the scene (${out.scene.height}) taller than the screen (${out.screenHeight})`);
  const boxes = filledBoxes(out.pdf, EVENT_FILL);
  for (const f of day) assert.ok(boxes.some((b) => near(b, [f.box[0] + MARGIN, f.box[1] + MARGIN, f.box[2], f.box[3]])), `month PDF: ${f.name}`);
});

test('year and week-agenda event positions equal the screen', { skip }, async () => {
  for (const view of ['year', 'week-agenda']) {
    const out = await draw({ view, crowd: 6, pdf: true });
    matchScene(out, view);
    const fill = view === 'year' ? [0xdb / 255, 0xea / 255, 0xfe / 255] : EVENT_FILL;
    const boxes = filledBoxes(out.pdf, fill);
    for (const e of out.screen) assert.ok(boxes.some((b) => near(b, [e.box[0] + MARGIN, e.box[1] + MARGIN, e.box[2], e.box[3]])), `${view} PDF: ${e.name}`);
  }
  const year = await draw({ view: 'year' });
  assert.ok(year.screen.some((e) => e.name === 'Wednesday, March 4, 4 events'), 'a marked year day names its event count');
});

test('timeline event position equals the screen', { skip }, async () => {
  for (const s of [{ view: 'day-timeline' }, { view: 'day-timeline', crowd: 6, hide: [0, 6] }]) {
    const label = `${s.view}${s.hide ? ' without SA, SU' : ''}`;
    const out = await draw({ ...s, pdf: true });
    matchScene(out, label);
    matchPdf(out, label);
    assert.equal(out.scene.title, out.heading);
    const parts = out.figures.filter((f) => f.name.startsWith('Late'));
    assert.equal(parts.length, s.hide ? 1 : 2, `${label}: Late runs past midnight into Saturday, a part in each shown day's row`);
    assert.ok(parts.every((f) => f.name.includes('continues')), `${label}: each part names where it continues`);
  }
  assert.ok((await draw({ view: 'day-timeline', crowd: 6 })).figures.some((f) => f.name.startsWith('+')), 'a full day row ends in a "+K" figure like the screen');
});

test('agenda and grid outputs list the same occurrences as the screen', { skip }, async () => {
  const agenda = await draw({ view: 'agenda', crowd: 6, list: true });
  matchScene(agenda, 'agenda', true);
  assert.ok(agenda.listed.length > agenda.screen.length, `the list mounts ${agenda.screen.length} of its ${agenda.listed.length} event rows`);
  assert.deepEqual(agenda.figures.map((f) => f.name), agenda.listed, 'every event row in the screen order');
  assert.equal(agenda.scene.title, agenda.heading);
  const order = [];
  for (const sort of [false, true]) {
    const grid = await draw({ view: 'grid', grid: true, sort });
    assert.ok(grid.gridRows.length >= 6, `the grid view lists the month's records: ${grid.gridRows}`);
    assert.deepEqual(grid.rows, grid.gridRows, `${sort ? 'sorted ' : ''}grid rows in the screen order`);
    assert.equal(grid.scene.title, grid.heading);
    order.push(grid.rows.join());
  }
  assert.notEqual(order[0], order[1], 'sorting by title changes the order the scene follows');
});

test('visible keeps the window the view pane is scrolled to', { skip }, async () => {
  for (const s of [
    { view: 'week' },
    { view: 'units', people: 9, scroll: [300, 400] },
    { view: 'units', people: 9, scroll: [300, 400], dir: 'rtl' },
    { view: 'resource-week', people: 40, scroll: [0, 40] },
    { view: 'resource-day', people: 31, scroll: [450, 30], css: '#c{width:700px}' },
    { view: 'day-timeline', scroll: [200, 90], css: '#c{width:800px;height:350px!important}' },
    { view: 'year', scroll: [0, 60], css: '#c{height:500px!important}' },
    { view: 'agenda', crowd: 6, scroll: [0, 400] },
  ]) {
    const label = `${s.view}${s.dir ? ` ${s.dir}` : ''} visible`;
    const out = await draw({ ...s, visible: true });
    matchScene(out, label);
    assert.ok(out.screen.length < out.drawn, `${label}: ${out.screen.length} of the ${out.drawn} drawn boxes are in the window`);
    assert.equal(out.scene.height, out.view[3], `${label}: the scene ends at the pane's bottom`);
    if (s.people === 9) assert.equal(out.scene.width, out.view[2] + (s.dir ? 56 : 0), `${label}: the scene is the pane's width`);
  }
  const grid = await draw({ view: 'grid', grid: true, crowd: 20, scroll: [0, 300], css: '#c{height:500px!important}', visible: true });
  assert.ok(grid.gridRows.length > 0 && grid.gridRows.length < grid.mounted, `grid visible: ${grid.gridRows.length} of ${grid.mounted} mounted rows in the window`);
  assert.deepEqual(grid.rows, grid.gridRows, 'grid visible: the rows in the window, in the screen order');
  const [whole, shown] = [await draw({ view: 'month', crowd: 6 }), await draw({ view: 'month', crowd: 6, visible: true })];
  assert.deepEqual([shown.scene.width, shown.scene.height, shown.figures.length], [whole.scene.width, whole.scene.height, whole.figures.length], 'a month, which does not scroll, is drawn whole');
});

// The screen's font is wider than the test font, so where the screen breaks the time onto its own line the scene may
// not need to: only the time the screen keeps on the title's line is compared.
test('a time-grid event sets its time after its title like the screen', { skip }, async () => {
  let tall = 0;
  for (const view of ['day', 'week']) {
    const out = await draw({ view });
    const figures = matchScene(out, view);
    out.screen.forEach((e, i) => {
      if (!e.inline) return;
      assert.equal(figures[i].inline, true, `${view}: ${e.name}: the time on the title's last line`);
      if (e.box[3] >= 33) tall++;
    });
  }
  assert.ok(tall >= 3, `Review (day), Late and Night (week) are two lines or more with the time inline: ${tall}`);
});

test('colours the scene copies from the screen CSS are the colours the screen computes', { skip }, async () => {
  // Theme 'default' draws with the scene's own copy of the CSS variables' defaults; Ann's office hours shade the rest.
  for (const view of ['week', 'month', 'year', 'agenda', 'units', 'resource-week']) {
    for (const theme of ['screen', 'default']) {
      const out = await draw({ view, theme, shade: true, colours: true });
      for (const c of out.colours.scene) assert.ok(out.colours.screen.includes(c), `${view} ${theme}: scene colour ${c} is on screen`);
    }
  }
});

test('hidden weekdays are left out of the year and week agenda like the screen', { skip }, async () => {
  matchScene(await draw({ view: 'year', hide: [0, 6] }), 'year without SA, SU');
  const out = await draw({ view: 'week-agenda', hide: [0, 6], crowd: 40, crowdDay: 7, template: true });
  matchScene(out, 'week-agenda without SA, SU');
  assert.ok(Math.abs(out.scene.height - out.screenHeight) <= 1, `40 events on a hidden Saturday do not grow the box: scene ${out.scene.height}, screen ${out.screenHeight}`);
  assert.deepEqual(out.bad, [], 'no template call for a hidden day');
});

// A hidden instance draws its stored state where that is enough, else throws where it reads a 0 width.
test('a scheduler in a display:none host draws its stored layout or has no width to draw at', { skip }, async () => {
  for (const view of ['week', 'month', 'year', 'agenda', 'resource-day', 'day-timeline', 'grid']) {
    const out = await draw({ view, hidden: true, grid: true });
    const stored = view === 'resource-day' || view === 'day-timeline' || view === 'grid';
    if (stored) assert.ok(out.error > 0, `${view}: drawn from its stored layout, ${out.error} px wide`);
    else assert.equal(out.error, 'RangeError', view);
    assert.equal(out.visible, 'RangeError', `${view}: visible has no pane to cut to`);
  }
});

test('the RTL scene mirrors like the screen', { skip }, async () => {
  for (const s of [{ view: 'day' }, { view: 'week', crowd: 6 }, { view: 'period' }, { view: 'units' }, { view: 'units', people: 9 }, { view: 'resource-day' }, { view: 'resource-week' }, { view: 'day-timeline' }, { view: 'month', crowd: 6 }, { view: 'week-agenda' }, { view: 'year' }, { view: 'agenda' }]) {
    const { view } = s;
    const ltr = await draw(s);
    const rtl = await draw({ ...s, dir: 'rtl' });
    assert.equal(rtl.scene.direction, 'rtl');
    assert.match(rtl.svg, /direction="rtl"/);
    assert.equal(rtl.refused, null, 'the PDF writer lays out an RTL scene');
    // A month hides events behind "+K", a wide units view and the agenda list draw only their scroll window.
    const more = view === 'month' || view === 'agenda' || s.people !== undefined;
    const shown = matchScene(rtl, `${view} rtl`, more);
    const w = rtl.scene.width;
    for (const [i, f] of matchScene(ltr, view, more).entries()) {
      const m = shown.some((g) => g.name === f.name && Math.abs(g.box[1] - f.box[1]) <= 1 && Math.abs(g.box[0] - (w - f.box[0] - f.box[2])) <= 1);
      assert.ok(m, `${view}: ${f.name} mirrors (${i})`);
    }
  }
});

/**
 * In `view`, an all-day event titled `title` for the one resource named `name`, and in a week a 30-minute event, too
 * short for two lines, titled `title` less its first word. Returns, for the events' text and the resource name in their
 * dir=auto boxes on screen, the edge it lines up at (its text-align side or, when it overflows, the start of its own
 * direction, where the box starts a line too long for it) and the scene text's anchor x, in scene px.
 */
async function cutEdges(dir, view, title, name) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const external = await offOrigin(page);
  try {
    await page.setContent(`<div id="c" dir="${dir}" style="height:860px;font:14px sans-serif"></div>`);
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate(
      async ({ dir, view, title, name, zone, font }) => {
        const { createScheduler, createStore, isoDateTime, keyField, readFont, schedulerScene } = globalThis.FS;
        const time = (key) => keyField(key, { ...isoDateTime, parse: (raw, z) => (/T/.test(raw) ? isoDateTime.parse(raw, z) : { wall: Date.parse(`${raw}T00:00Z`), dateOnly: true }) });
        const short = title.slice(title.indexOf(' ') + 1);
        const scheduler = createScheduler(document.getElementById('c'), {
          store: createStore({
            getId: (r) => r.id,
            records: [
              { id: 'long', title, start: '2026-03-04', end: '2026-03-05', assignees: [{ resource: 'p1' }] },
              ...(view === 'week' ? [{ id: 'short', title: short, start: '2026-03-04T15:00:00Z', end: '2026-03-04T15:30:00Z', assignees: [{ resource: 'p1' }] }] : []),
            ],
          }),
          fields: { start: time('start'), end: time('end') },
          writer: { newId: () => 'n', write: (r) => r },
          title: (r) => r.title,
          zone,
          view,
          date: Date.UTC(2026, 2, 4),
          now: () => Date.UTC(2026, 2, 4, 10, 30),
          locale: 'en-US',
          resources: { records: createStore({ getId: (p) => p.id, records: [{ id: 'p1', name }] }), assignments: 'assignees', name: (p) => p.name },
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const scene = schedulerScene(scheduler, { fonts: [readFont(Uint8Array.from(font))] });
        const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? texts(i.items) : []));
        const o = (document.querySelector('.fs-sched-times') ?? document.querySelector('.fs-sched-lhead')).getBoundingClientRect();
        const ox = dir === 'rtl' ? o.right - scene.width : o.left;
        const shown = [...document.querySelectorAll('.fs-sched-ev > [dir=auto], .fs-sched-rname > [dir=auto]')].filter((e) => [title, short, name].some((t) => e.textContent.includes(t)));
        return shown.map((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          const r = range.getBoundingClientRect();
          const s = getComputedStyle(e);
          const overflow = e.scrollWidth > e.clientWidth;
          const right = overflow ? s.direction === 'rtl' : s.textAlign === 'right';
          const t = texts(scene.items).find((x) => x.text.startsWith(e.textContent.slice(0, 12)));
          return { box: `${e.parentElement.className} ${e.parentElement.dataset.surface ?? ''}`.trim(), overflow, cut: t.text.endsWith('…'), screen: (right ? r.right : r.left) - ox, scene: t.x };
        });
      },
      { dir, view, title, name, zone: ZONE, font: FONT },
    );
    assert.deepEqual(external, []);
    return out;
  } finally {
    await page.close();
  }
}

test('event text and resource names cut with an ellipsis start at the start of their own direction like the screen', { skip }, async () => {
  const words = { ltr: 'Quarterly planning review with every regional team lead ', rtl: 'סקירת תכנון רבעונית עם כל ראשי הצוותים האזוריים ' };
  const got = [];
  for (const [dir, lang] of [
    ['rtl', 'ltr'],
    ['ltr', 'rtl'],
  ]) {
    const title = words[lang].repeat(6).trim();
    const name = words[lang].split(' ').reverse().join(' ').trim();
    for (const view of ['week', 'resource-day']) got.push(...(await cutEdges(dir, view, title, name)).map((g) => ({ ...g, label: `${dir} ${view} ${g.box}` })));
  }
  assert.equal(got.length, 8, 'the two week events, and the resource-day event and resource name, in each direction');
  for (const g of got) assert.ok(g.overflow && g.cut, `${g.label}: the screen and the scene both cut the text: ${JSON.stringify(g)}`);
  assert.deepEqual(
    got.map((g) => `${g.label}: ${Math.abs(g.scene - g.screen) <= 1 ? 'same edge' : `scene ${g.scene}, screen ${g.screen}`}`),
    got.map((g) => `${g.label}: same edge`),
  );
});

test('scene event text is the screen text', { skip }, async () => {
  for (const view of ['day', 'week', 'resource-week']) {
    const out = await draw({ view });
    const figures = matchScene(out, view);
    out.screen.forEach((e, i) => {
      const text = figures[i].text.replace(/\s+/g, ' ');
      // The scene's font is not the screen's, so where the screen cuts a text the scene may cut it elsewhere or not at all.
      if (e.cut && text !== e.text) assert.ok(text.endsWith('\u2026') && e.text.startsWith(text.slice(0, -1)), `${view}: ${e.name}: scene "${text}" is a prefix of the cut "${e.text}"`);
      else assert.equal(text, e.text, `${view}: ${e.name}`);
    });
    assert.equal(out.scene.title, out.heading);
  }
});

test("theme 'screen' reads the scheduler's CSS variables", { skip }, async () => {
  const plain = await draw({ view: 'week' });
  // The event surface is its line colour (ui-css --fs-primary #276ee1) mixed 16% into --fs-sched-ev (the background
  // #fdfdfd without a theme), as the screen's color-mix(in srgb).
  assert.ok(plain.figures.every((f) => f.fill === '#dbe6f9'), 'the default event fill');
  const themed = await draw({ view: 'week', css: '#c .fs-sched{--fs-sched-ev:#ffeeaa}' });
  assert.ok(themed.figures.every((f) => f.fill === '#dcdab3'), 'the page fill under the line colour');
});

test('an event template draws in the event box in place of its text', { skip }, async () => {
  for (const f of (await draw({ view: 'week', template: true })).figures) {
    assert.equal(f.text, '', f.name);
    assert.deepEqual(f.own, [f.box[0], f.box[1], '#000000'], f.name);
  }
});

test('the demo page writes the shown view as SVG', { skip }, async () => {
  const server = await serve(demoDist());
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const external = await offOrigin(page);
  try {
    for (const view of ['week', 'day-timeline', 'agenda']) {
      await page.goto(`http://127.0.0.1:${server.address().port}/scheduler-output.html?view=${view}&events=40`);
      await page.evaluate((font) => window.useFont(Uint8Array.from(font)), FONT);
      await page.getByRole('button', { name: 'Show SVG' }).click();
      const { drawn, figures } = await page.evaluate(() => ({
        drawn: document.querySelectorAll('#root .fs-sched-main :is(.fs-sched-ev[data-key], .fs-sched-overflow, .fs-sched-agenda-row[data-key]:not([hidden]))').length,
        figures: document.querySelectorAll('#preview svg g[role="img"]').length,
      }));
      assert.ok(drawn > 0, view);
      // The agenda list mounts the rows in its window; the scene has every row.
      if (view === 'agenda') assert.ok(figures >= drawn, `${view}: ${figures} figures for ${drawn} mounted rows`);
      else assert.equal(figures, drawn, view);
    }
    assert.deepEqual(external, [], 'the page and its SVG request nothing off 127.0.0.1');
  } finally {
    await page.close();
    server.close();
  }
});

test('the scene of units-period has the columns, the header rows and the shades of the screen', { skip }, async () => {
  for (const [label, s] of [
    ['date', { columns: { order: 'date' } }],
    ['resource', { columns: { order: 'resource' }, shade: true }],
    ['rtl', { columns: { order: 'date' }, dir: 'rtl' }],
    ['groups', { columns: { order: 'date' }, nest: true, header: true }],
    ['hideEmpty', { columns: { order: 'resource', hideEmpty: true } }],
    ['wide', { columns: { minColumnWidth: 300 } }],
  ]) {
    const out = await draw({ view: 'units-period', ...s, pdf: label === 'date' });
    matchScene(out, label, label === 'wide');
    if (s.shade) assert.ok(out.shades.scene.length > 0 && out.shades.scene.length === out.shades.screen.length, `${label}: ${out.shades.scene.length} shades, screen ${out.shades.screen.length}`);
    if (label === 'wide') assert.equal(out.scene.width, 56 + 9 * 300);
    if (label === 'date') {
      matchPdf(out, label);
      for (const text of ['Wed, Mar 4', 'Thu, Mar 5', 'Ann', 'Unassigned']) assert.ok(out.svg.includes(text), text);
    }
  }
});
