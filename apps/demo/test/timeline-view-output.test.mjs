// Timeline view output on timeline-view-output.html: `timelineViewScene` of the view must put every item, band
// and "+K" button the screen draws at the screen's box within 1 px, as a figure of the same accessible name, with its
// text from the same inline start; the time axis head cells and their texts, the shaded and free time, and the
// dependency lines where the screen draws them; in Workload mode every load cell at its box with its bar as tall as
// the screen's fill and the status pattern over the cells the screen patterns; in each preset, lane field and locale, and in an rtl host, whose scene mirrors as the screen does
// and which `toPdf` refuses. The page passes a test font made by packages/export/test/test-font.ts. Builds the demo
// into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…'];
const FONT = [...testFont({ widths: Object.fromEntries(CHARS.map((c) => [c, 560])) })];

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

/**
 * The screen and the scene of timeline-view-output.html with `search`, both in scene px from the head's top left:
 * the named boxes (items, bands, "+K", load cells) with their text start and load bar, the head cells, the shaded and
 * free runs, and the dependency lines' points.
 */
async function draw(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
  try {
    await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/timeline-view-output.html?${search}`);
    await tab.waitForFunction(() => window.output && document.querySelector('.fs-tl-lane'), null, { timeout: 60_000 });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const out = await tab.evaluate(async (font) => {
      const { scene, pages, pdf } = await window.output.draw(new Uint8Array(font));
      const o = document.querySelector('.fs-tl-head').getBoundingClientRect();
      const box = (r) => [r.left - o.left, r.top - o.top, r.width, r.height];
      // The edge the text lines up at: its text-align side, or, when it overflows, the start of its own direction
      // (dir=auto), where CSS starts a line too long for its box.
      const start = (e) => {
        const t = e.firstChild;
        if (t?.nodeType !== Node.TEXT_NODE) return null;
        const range = document.createRange();
        range.selectNodeContents(t);
        const r = range.getBoundingClientRect();
        const s = getComputedStyle(e);
        const right = e.scrollWidth > e.clientWidth ? s.direction === 'rtl' : s.textAlign === 'right';
        return (right ? r.right : r.left) - o.left;
      };
      const screen = [...document.querySelectorAll('.fs-tl-item, .fs-tl-band, .fs-tl-more, .fs-tl-cell')].map((e) => {
        const fill = e.classList.contains('fs-tl-cell') && !e.hasAttribute('data-over') && !e.dataset.sum ? Number(e.style.getPropertyValue('--fs-tl-fill')) : null;
        const milestone = e.dataset.shape === 'milestone';
        return { name: e.getAttribute('aria-label') ?? e.textContent, cell: e.classList.contains('fs-tl-cell'), patterned: /repeating-linear-gradient/.test(getComputedStyle(e).backgroundImage), box: box(e.getBoundingClientRect()), text: milestone ? null : e.dataset.sum ?? (e.classList.contains('fs-tl-cell') ? null : e.firstChild?.textContent ?? null), start: e.classList.contains('fs-tl-item') && !milestone ? start(e) : null, fill, milestone };
      });
      const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? texts(i.items) : []));
      const figures = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'group' && i.role === 'figure') {
            const [r] = i.items;
            const t = texts(i.items)[0];
            const bars = i.items.filter((x) => x.kind === 'rect');
            if (r.kind === 'path') {
              const n = r.d.match(/-?[\d.]+/g).map(Number);
              const xs = n.filter((_, k) => k % 2 === 0);
              const ys = n.filter((_, k) => k % 2 === 1);
              figures.push({ name: i.name, center: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], text: null });
            } else {
              const sw = r.strokeWidth ?? 0;
              figures.push({ name: i.name, box: [r.x - sw / 2, r.y - sw / 2, r.width + sw, r.height + sw], text: t?.text ?? null, start: t?.x ?? null, bar: bars.length === 2 ? bars[1].height / r.height : null, stripes: i.items.some((x) => x.kind === 'clip') });
            }
          } else if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      const [decor, table, links] = scene.items;
      const ticks = table.items[0].items[1].items.map((c) => ({ box: [c.x, c.y, c.width, c.height], text: c.items[0]?.text ?? null }));
      const screenTicks = [...document.querySelectorAll('.fs-tl-up, .fs-tl-tick')].map((e) => ({ box: box(e.getBoundingClientRect()), text: e.textContent }));
      const runs = (cls, fill) => ({
        screen: [...document.querySelectorAll(`.fs-tl-lanes .${cls}`)].map((e) => box(e.getBoundingClientRect())),
        scene: decor.items.filter((i) => i.kind === 'rect' && i.fill === fill).map((i) => [i.x, i.y, i.width, i.height]),
      });
      const svg = document.querySelector('.fs-tl-links');
      const pts = (d) => d.match(/-?[\d.]+/g).map(Number);
      let screenLinks = [];
      if (svg) {
        const s = svg.getBoundingClientRect();
        const [vx, vy] = svg.getAttribute('viewBox').split(' ').map(Number);
        screenLinks = [...svg.querySelectorAll('g path')].map((p) => pts(p.getAttribute('d')).map((n, k) => (k % 2 ? n - vy + s.top - o.top : n - vx + s.left - o.left)));
      }
      return {
        direction: scene.direction,
        width: scene.width,
        headWidth: o.width,
        title: scene.title,
        rootName: document.querySelector('.fs-tl').getAttribute('aria-label'),
        tableName: table.name,
        heading: document.querySelector('.fs-tl-bar h2').textContent,
        screen,
        figures,
        ticks,
        screenTicks,
        shade: runs('fs-tl-shade', 'rgba(87,96,106,.12)'),
        // The success token at 12 % (1f), or the stylesheet default where no token is set.
        free: runs('fs-tl-free', ((t) => (t ? `${t}1f` : 'rgba(22,163,74,.12)'))(getComputedStyle(document.querySelector('.fs-tl')).getPropertyValue('--fs-success').trim())),
        links: links ? links.items[0].items.map((p) => pts(p.d)) : [],
        linkClip: links && [links.items[0].x, links.items[0].y, links.items[0].width, links.items[0].height],
        screenClip: svg && box(document.querySelector('.fs-tl-lanes').getBoundingClientRect()),
        screenLinks,
        pages,
        pdf,
      };
    }, FONT);
    assert.deepEqual(errors, [], `${search}: page errors`);
    return out;
  } finally {
    await tab.close();
  }
}

const near = (a, b, d = 1) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= d);
const fmt = (b) => b.map((v) => v.toFixed(1)).join(',');

/** Each screen box has one scene figure of its name within 1 px, its text from the same start; and no other figure. */
function matchScene(c, label) {
  assert.ok(c.screen.length > 0, `${label}: the screen draws boxes`);
  assert.equal(c.figures.length, c.screen.length, `${label}: one figure per drawn item, band, "+K" and load cell`);
  for (const e of c.screen) {
    const same = c.figures.filter((f) => f.name === e.name);
    const f = e.milestone
      ? same.find((x) => x.center && near(x.center, [e.box[0] + e.box[2] / 2, e.box[1] + e.box[3] / 2]))
      : same.find((x) => x.box && near(x.box, e.box));
    assert.ok(f, `${label}: ${e.name} at ${fmt(e.box)}, scene ${same.map((x) => fmt(x.box ?? x.center)).join(' | ') || 'none'}`);
    if (e.text !== null && f.text !== null) assert.ok(e.text.startsWith(f.text.replace(/…$/, '')), `${label}: ${e.name} text "${f.text}" of "${e.text}"`);
    if (e.start !== null && f.start !== null) assert.ok(Math.abs(e.start - f.start) <= 1, `${label}: ${e.name} text starts at ${e.start}, scene ${f.start}`);
    if (e.fill !== null) assert.ok(Math.abs((f.bar ?? 0) - e.fill) < 0.01, `${label}: ${e.name} load bar ${f.bar} of the cell, screen ${e.fill}`);
  }
}

/** The head cells, shaded and free runs and dependency lines are the screen's, at its places. */
function matchDecor(c, label) {
  assert.equal(c.ticks.length, c.screenTicks.length, `${label}: head cells`);
  c.screenTicks.forEach((t, i) => {
    assert.ok(near(c.ticks[i].box, t.box), `${label}: head cell ${i} at ${fmt(t.box)}, scene ${fmt(c.ticks[i].box)}`);
    assert.equal(c.ticks[i].text, t.text, `${label}: head cell ${i} text`);
  });
  for (const k of ['shade', 'free']) {
    const { screen, scene } = c[k];
    for (const b of screen) assert.ok(scene.some((s) => near(s, b)), `${label}: ${k} run at ${fmt(b)}`);
  }
  assert.equal(c.links.length, c.screenLinks.length, `${label}: dependency lines`);
  for (const l of c.screenLinks) assert.ok(c.links.some((s) => near(s, l, 0.01)), `${label}: dependency line ${fmt(l)}`);
  // The screen's line layer is clipped to the time part of the lane area.
  if (c.linkClip) assert.ok(near(c.linkClip, [c.direction === 'rtl' ? 0 : 160, c.screenClip[1], c.screenClip[2] - 160, c.screenClip[3]]), `${label}: lines cut to the lane area ${fmt(c.linkClip)}`);
}

/** The scene is the screen's width and direction, named as the view, and written to PDF. */
function matchScenePage(c, label, rtl) {
  assert.equal(c.direction, rtl ? 'rtl' : 'ltr', label);
  assert.ok(Math.abs(c.width - c.headWidth) <= 1, `${label}: scene width ${c.width}, screen ${c.headWidth}`);
  assert.equal(c.title, c.rootName, `${label}: title is the view's accessible name`);
  assert.equal(c.tableName, c.heading, `${label}: the table is named as the grid`);
  assert.ok(c.pages >= 1, `${label}: ${c.pages} A4 pages`);
  assert.ok(c.pdf > 0, `${label}: a ${c.pdf} B PDF`);
}

const VIEWS = [
  ['month by person, bands and links', ''],
  ['week', 'preset=week&date=2026-03-09'],
  ['day of hours', 'preset=day&date=2026-03-11'],
  ['quarter', 'preset=quarter'],
  ['lanes by status', 'lanes=status'],
  ['non-working time hidden', 'hide'],
  ['de-DE, h12', 'preset=day&date=2026-03-11&locale=de-DE&hourCycle=h12'],
];

test('item positions equal the screen', { skip }, async () => {
  for (const [what, search] of VIEWS) {
    for (const dir of ['', '&dir=rtl']) {
      const label = `${what}${dir}`;
      const c = await draw(search + dir);
      matchScene(c, label);
      matchDecor(c, label);
      matchScenePage(c, label, dir !== '');
      // Month and quarter heads have an upper row over the cells, day and week one row.
      const rows = ['day', 'week'].includes(/preset=(\w+)/.exec(search)?.[1]) ? 1 : 2;
      assert.equal(new Set(c.ticks.map((t) => Math.round(t.box[1]))).size, rows, `${label}: ${rows} head rows`);
    }
  }
});

test('load mode bars sit where the screen draws them', { skip }, async () => {
  for (const [what, search] of [
    ['load', 'load=1'],
    ['load with free time', 'load=1&slots=1'],
    ['sums', 'load=1&sum=1'],
    ['load by week', 'load=1&preset=week&date=2026-03-09'],
  ]) {
    for (const dir of ['', '&dir=rtl']) {
      const label = `${what}${dir}`;
      const c = await draw(search + dir);
      assert.ok(c.screen.filter((e) => e.cell).length > 10, `${label}: load cells drawn`);
      matchScene(c, label);
      matchDecor(c, label);
      matchScenePage(c, label, dir !== '');
    }
  }
});

test('the scene marks an over-allocated load cell with the status pattern, as the screen does', { skip }, async () => {
  // The pattern is a theme token, so the page takes a preset; by default `a11y.patterns` is on and writes it.
  const c = await draw('load=1&theme=default');
  const cells = c.screen.filter((e) => e.cell);
  assert.ok(cells.some((e) => e.patterned), 'the screen patterns an over-allocated cell');
  assert.ok(cells.some((e) => !e.patterned), 'and leaves one within capacity plain');
  for (const e of cells) for (const f of c.figures.filter((f) => f.name === e.name)) assert.equal(f.stripes, e.patterned, `${e.name}: the scene stripes the cell the screen stripes`);
});

test('the rtl scene mirrors the ltr one', { skip }, async () => {
  const [a, b] = [await draw(''), await draw('dir=rtl')];
  assert.equal(b.width, a.width);
  for (const e of a.figures.filter((f) => f.box)) {
    const m = b.figures.find((f) => f.name === e.name && f.box && near(f.box, [a.width - e.box[0] - e.box[2], e.box[1], e.box[2], e.box[3]]));
    assert.ok(m, `${e.name} mirrored`);
  }
});

test('`now` places the today line, which the scene draws where the screen does, and the Today button goes there', { skip }, async () => {
  for (const search of ['now=2026-03-11T12:00', 'now=2026-03-11T12:00&dir=rtl', 'now=2026-03-14T12:00&hide=1', 'now=2026-03-11T09:30&preset=day&date=2026-03-11']) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await tab.goto(`${base}/timeline-view-output.html?${search}`);
    await tab.waitForFunction(() => window.output && document.querySelector('.fs-tl-lane'));
    const got = await tab.evaluate(async (font) => {
      const head = document.querySelector('.fs-tl-head').getBoundingClientRect();
      const at = (s) => ((r) => [r.left - head.left, r.top - head.top, r.width, r.height])(document.querySelector(s).getBoundingClientRect());
      const { scene } = await window.output.draw(new Uint8Array(font));
      const fill = getComputedStyle(document.querySelector('.fs-tl')).getPropertyValue('--fs-time-today').trim() || '#dc2626';
      const drawn = scene.items[0].items.filter((i) => i.fill === fill).map((i) => [i.x, i.y, i.width, i.height]);
      const screen = [at('.fs-tl-today'), at('.fs-tl-today-dot')];
      window.timeline.next();
      const away = [document.querySelector('.fs-tl-today').hidden, (await window.output.draw(new Uint8Array(font))).scene.items[0].items.some((i) => i.fill === fill)];
      return { screen, drawn, away, range: window.timeline.getRange().from };
    }, FONT);
    assert.equal(got.drawn.length, 2, `${search}: the line and its dot`);
    got.screen.forEach((box, i) => assert.ok(near(got.drawn[i], box), `${search}: ${fmt(box)}, scene ${fmt(got.drawn[i])}`));
    assert.deepEqual(got.away, [true, false], `${search}: neither in the next range`);
    await tab.getByRole('button', { name: 'Today' }).click();
    const [from, to] = await tab.evaluate(() => [window.timeline.getRange().from, window.timeline.getRange().to]);
    const now = Date.parse(`${/now=([^&]+)/.exec(search)[1]}Z`);
    assert.ok(from <= now && now < to && from !== got.range, `${search}: Today shows the range of now`);
    await tab.close();
  }
});

test('the today theme tokens: the band tints the day of now over the shades, and a 0 px width leaves no line and no dot, on screen and in the scene', { skip }, async () => {
  // The cells the day of now covers: the day cell labelled 11 under the month preset, every hour cell under the day one.
  for (const [search, label] of [['now=2026-03-11T12:00', '11'], ['now=2026-03-11T12:00&dir=rtl', '11'], ['now=2026-03-11T09:30&preset=day&date=2026-03-11', null]]) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await tab.goto(`${base}/timeline-view-output.html?${search}`);
    await tab.waitForFunction(() => window.output && document.querySelector('.fs-tl-lane'));
    const got = await tab.evaluate(
      async ([font, tint, day]) => {
        const read = async () => {
          const head = document.querySelector('.fs-tl-head').getBoundingClientRect();
          const at = (s) => ((r) => [r.left - head.left, r.top - head.top, r.width, r.height])(document.querySelector(s).getBoundingClientRect());
          const paint = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
          const { scene } = await window.output.draw(new Uint8Array(font));
          const today = getComputedStyle(document.querySelector('.fs-tl')).getPropertyValue('--fs-time-today').trim() || '#dc2626';
          const boxes = (fill) => scene.items[0].items.filter((i) => i.fill === fill).map((i) => [i.x, i.y, i.width, i.height]);
          return { band: at('.fs-tl-today-band'), line: at('.fs-tl-today'), dot: at('.fs-tl-today-dot'), tint: paint('.fs-tl-today-band'), drawn: boxes(today), tinted: boxes(tint) };
        };
        const set = (name, value) => document.documentElement.style.setProperty(name, value);
        const plain = await read();
        set('--fs-time-today-band', tint);
        const banded = await read();
        set('--fs-time-today-width', '0px');
        const none = await read();
        // The header cells of the day of now, as the band should cover them.
        const head = document.querySelector('.fs-tl-head').getBoundingClientRect();
        const cells = [...document.querySelectorAll('.fs-tl-tick')].filter((t) => day === null || t.textContent === day).map((t) => t.getBoundingClientRect());
        return { plain, banded, none, day: [Math.min(...cells.map((c) => c.left)) - head.left, Math.max(...cells.map((c) => c.right)) - head.left] };
      },
      [FONT, '#ffe08a', label],
    );
    assert.ok(near([got.plain.band[0], got.plain.band[0] + got.plain.band[2]], got.day, 2), `${search}: the band covers the day of now: ${fmt(got.plain.band)} against ${fmt(got.day)}`);
    assert.equal(got.plain.tint, 'rgba(0, 0, 0, 0)', `${search}: no tint without the token`);
    assert.deepEqual(got.plain.tinted, [], `${search}: the scene draws no band without the token`);
    assert.equal(got.banded.tint, 'rgb(255, 224, 138)', `${search}: the token tints the band`);
    assert.equal(got.banded.tinted.length, 1, `${search}: one band in the scene`);
    assert.ok(near(got.banded.tinted[0], got.banded.band), `${search}: the scene's band at the screen's: ${fmt(got.banded.band)}, scene ${fmt(got.banded.tinted[0])}`);
    assert.equal(got.banded.drawn.length, 2, `${search}: the line and its dot are still drawn`);
    assert.deepEqual([got.none.line[2], got.none.dot[2], got.none.dot[3]], [0, 0, 0], `${search}: a 0 px width leaves no line and no dot on screen`);
    assert.deepEqual(got.none.drawn, [], `${search}: and none in the scene`);
    assert.equal(got.none.tinted.length, 1, `${search}: the band stays, as it is its own token`);
    await tab.close();
  }
});
