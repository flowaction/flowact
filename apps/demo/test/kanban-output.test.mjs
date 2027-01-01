// kanbanScene against the board drawn in the browser: every column header, shown cell and mounted card is a
// scene item of the same accessible name, cells and cards at the screen's box within 1 px and in the PDF of that scene
// at the same box; each cell holds as many cards as the store gives it, in rank order, also past what the screen's cell
// shows; a card without a template draws the text its card view writes, with its relation count and date, an overdue
// date in the overdue color with the mark named in the card name; and an RTL
// host gives an RTL scene mirrored as the screen is, which the PDF writer refuses. The pages run the package source
// bundled by esbuild (vite's); the last test opens the demo build's kanban-output.html.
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
const MARGIN = 48;
/** Printable ASCII at 500 units, space and the spaces `Intl` and the relation marker put in text at 250, and the marks. */
const WIDTHS = { ...Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), i ? 500 : 250])), ' ': 250, ' ': 250, ' ': 250, '·': 500, '…': 1000, '⇄': 800 };
const FONT = Array.from(testFont({ widths: WIDTHS, name: 'TestSans' }));
const COLUMNS = ['todo', 'doing', 'review', 'done'];
const LANES = ['a', 'b'];
/** Cards per cell, `[column][lane]`. Doing is at its blocking limit of 3, review over its per-lane limit of 1 in lane a. */
const FITS = [
  [3, 2],
  [2, 1],
  [2, 0],
  [4, 2],
];
/** Lane a's To do holds more cards than its cell shows. */
const MANY = [
  [9, 2],
  [2, 1],
  [2, 0],
  [4, 2],
];

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = [
    "export { createKanban, evenKeys, kanbanScene } from './packages/kanban/src/index.ts';",
    "export { createStore } from './packages/data/src/index.ts';",
    "export { isoLocalDateTime, keyField } from './packages/time/src/index.ts';",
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
 * Draws the board of `s.counts` and returns the screen's headers, shown cells and mounted cards and the scene's, boxes
 * in scene px from the grid's top start corner. With `pdf`, also the one-page PDF of the scene.
 */
async function draw(s) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const external = await offOrigin(page);
  try {
    await page.setContent(`<style>${s.css ?? ''}</style><div id="c" dir="${s.dir ?? 'ltr'}" style="height:960px;font:14px sans-serif"></div>`);
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate(
      async ({ s, columns, lanes, font, margin }) => {
        const { createKanban, createStore, evenKeys, isoLocalDateTime, keyField, kanbanScene, paginate, readFont, toPdf, toSvg } = globalThis.FS;
        const records = [];
        columns.forEach((status, ci) =>
          lanes.forEach((team, li) => {
            for (const order of evenKeys(s.counts[ci][li])) {
              const id = records.length + 1;
              records.push({ id, title: `Card ${id}`, status, team, order, points: (id * 7) % 13, ...(id % 3 === 0 && { start: `2026-03-${String(id).padStart(2, '0')}T09:30` }), ...(s.range && id % 6 === 0 && { end: `2026-03-${String(id + 1).padStart(2, '0')}T17:00` }), ...(id === 1 && { links: [{ source: 2 }, { source: 5 }] }) });
            }
          }),
        );
        let destroyOnFlush = false;
        const card = (el) => {
          const title = document.createElement('div');
          const info = document.createElement('div');
          el.append(title, info);
          return {
            update(r) {
              title.textContent = r.title;
              info.textContent = `#${r.id} · ${r.points} pts`;
            },
            flush() {
              if (destroyOnFlush) kanban.destroy();
            },
            destroy() {},
          };
        };
        const kanban = createKanban(document.getElementById('c'), {
          store: createStore({ getId: (r) => r.id, records }),
          card,
          column: 'status',
          columns: [
            { id: 'todo', label: 'To do' },
            { id: 'doing', label: 'Doing', limit: { max: 3, policy: 'block' } },
            { id: 'review', label: 'Review', limit: { perLane: new Map([['a', 1]]) } },
            { id: 'done', label: 'Done' },
          ],
          lane: 'team',
          lanes: [
            { id: 'a', label: 'Team A' },
            { id: 'b', label: 'Team B' },
          ],
          rank: 'order',
          cardHeight: 72,
          laneHeight: 5 * 80 + 8,
          label: 'Work',
          cardDate: keyField('start', isoLocalDateTime),
          locale: 'en-US',
          relations: 'links',
          ...(s.range && { cardEnd: keyField('end', isoLocalDateTime), overdue: (r) => r.status !== 'done', now: () => Date.parse('2026-03-14T00:00Z') }),
        });
        for (const [kind, id] of s.collapse ?? []) kanban.setCollapsed(kind, id, true);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const fonts = [readFont(Uint8Array.from(font))];
        if (s.hide || s.visible) {
          const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? texts(i.items) : []));
          const host = document.getElementById('c');
          const shown = texts(kanbanScene(kanban, { fonts }).items);
          if (s.hide === 'none') host.style.display = 'none';
          if (s.hide === 'detach') host.remove();
          if (s.hide === 'visibility') host.style.visibility = 'hidden';
          if (s.hide === 'content-visibility') host.style.contentVisibility = 'hidden';
          if (s.hide === 'until-found') host.hidden = 'until-found';
          if (s.hide === 'details') document.body.appendChild(document.createElement('details')).append(host);
          if (s.hide === 'contents') document.querySelector('.fs-kb').style.display = 'contents';
          if (s.hide === 'recreate') destroyOnFlush = true;
          try {
            return { shown, texts: texts(kanbanScene(kanban, { fonts, ...(s.visible && { visible: true }) }).items) };
          } catch (e) {
            return { shown, error: e.name };
          }
        }
        const scene = kanbanScene(kanban, { fonts, ...(s.template && { card: ({ box }) => [{ kind: 'rect', x: box.x, y: box.y, width: 4, height: 4, fill: '#000000' }] }) });

        const grid = document.querySelector('.fs-kb-grid').getBoundingClientRect();
        const ox = s.dir === 'rtl' ? grid.right - scene.width : grid.left;
        const box = (e) => {
          const r = e.getBoundingClientRect();
          return [r.left - ox, r.top - grid.top, r.width, r.height];
        };
        const screen = {
          heads: [...document.querySelectorAll('.fs-kb-colhead .fs-kb-title')].map((t) => t.getAttribute('aria-label')),
          lanes: [...document.querySelectorAll('.fs-kb-lanehead .fs-kb-title')].map((t) => t.getAttribute('aria-label')),
          cells: [...document.querySelectorAll('.fs-kb-cell')].filter((c) => !c.hidden).map((c) => ({ name: c.getAttribute('aria-label'), box: box(c) })),
          cards: [...document.querySelectorAll('.fs-kb-canvas > .fs-kb-card')].map((c) => ({
            // The overdue icon has no text: its name goes before the date, the last line.
            name: ((t, said) => (said ? [...t.slice(0, -1), said, ...t.slice(-1)] : t))(c.innerText.trim().split(/\s*\n\s*/), c.querySelector('.fs-kb-late')?.getAttribute('aria-label')).join(', '),
            late: c.hasAttribute('data-overdue'),
            lines: [...c.children].filter((e) => !e.matches('.fs-kb-rel, .fs-kb-date')).map((e) => e.textContent),
            date: c.querySelector('.fs-kb-date')?.textContent ?? '',
            color: ((d) => d && `#${getComputedStyle(d).color.match(/\d+/g).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`)(c.querySelector('.fs-kb-date')),
            rel: c.querySelector('.fs-kb-rel')?.dataset.count ?? '',
            box: box(c),
          })),
        };
        const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? texts(i.items) : []));
        const board = scene.items[1];
        const cells = board.items
          .filter((g) => g.role === 'figure')
          .map((c) => {
            const r = c.items[0];
            return {
              name: c.name,
              box: [r.x, r.y, r.width, r.height],
              cards: c.items
                .filter((i) => i.kind === 'group')
                .map((g) => {
                  const [rect, clip] = g.items;
                  return { name: g.name, box: [rect.x, rect.y, rect.width, rect.height], fill: rect.fill, texts: texts(clip.items), last: clip.items.filter((i) => i.kind === 'text').at(-1)?.fill, own: clip.items.filter((i) => i.kind === 'rect').map((i) => [i.x, i.y, i.fill]) };
                }),
            };
          });
        const pdf = s.pdf ? Array.from(await toPdf(paginate(scene, { size: { width: scene.width + 2 * margin, height: scene.height + 2 * margin }, margin }))) : null;
        const refused = s.dir === 'rtl' ? await toPdf([scene]).then(() => null, (e) => e.code) : null;
        return {
          scene: { width: scene.width, height: scene.height, direction: scene.direction, title: scene.title, repeat: scene.repeat },
          heads: board.items.filter((g) => g.role === 'paragraph').map((g) => g.name),
          cells,
          screen,
          board: kanban.getBoard().cells.map((row) => row.map((c) => c.ids.map((id) => records.find((r) => r.id === id).title))),
          svg: toSvg(scene),
          pdf,
          refused,
        };
      },
      { s, columns: COLUMNS, lanes: LANES, font: FONT, margin: MARGIN },
    );
    assert.deepEqual(external, [], 'the page requests nothing off 127.0.0.1');
    return out;
  } finally {
    await page.close();
  }
}

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
const fmt = (b) => b.map((v) => v.toFixed(1)).join(',');

/** Each screen cell and card has a scene item of its name within 1 px, and the scene draws no other card. */
function matchScreen(out, label) {
  for (const c of out.screen.cells) {
    const same = out.cells.filter((x) => x.name === c.name);
    assert.ok(same.some((x) => near(x.box, c.box)), `${label}: cell ${c.name} at ${fmt(c.box)}, scene ${same.map((x) => fmt(x.box)).join(' | ') || 'none'}`);
  }
  const cards = out.cells.flatMap((c) => c.cards);
  assert.equal(cards.length, out.screen.cards.length, `${label}: one scene card per screen card`);
  return out.screen.cards.map((e) => {
    const same = cards.filter((x) => x.name === e.name);
    const f = same.find((x) => near(x.box, e.box));
    assert.ok(f, `${label}: card ${e.name} at ${fmt(e.box)}, scene ${same.map((x) => fmt(x.box)).join(' | ') || 'none'}`);
    return f;
  });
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

test('card count and column order equal the store', { skip }, async () => {
  const out = await draw({ counts: FITS, pdf: true });
  assert.deepEqual(out.heads, [...out.screen.heads, ...out.screen.lanes], 'column and lane headers in screen order, with the same names');
  assert.deepEqual(
    out.heads.map((h) => h.split(',')[0]),
    ['To do', 'Doing', 'Review', 'Done', 'Team A', 'Team B'],
  );
  matchScreen(out, 'fits');
  const cards = filledBoxes(out.pdf, [253 / 255, 253 / 255, 253 / 255]); // the ui-css --fs-bg card fill
  for (const e of out.screen.cards) {
    const want = [e.box[0] + MARGIN, e.box[1] + MARGIN, e.box[2], e.box[3]];
    assert.ok(cards.some((b) => near(b, want)), `PDF: ${e.name} at ${fmt(want)}`);
  }

  // A cell taller than the screen's lane: the scene draws all its cards, in rank order, and the lane below moves down.
  const many = await draw({ counts: MANY });
  assert.ok(many.screen.cards.length < MANY.flat().reduce((a, n) => a + n, 0), 'the screen mounts only the cards in view');
  LANES.forEach((_, li) =>
    COLUMNS.forEach((_, ci) => {
      const cell = many.cells[li * COLUMNS.length + ci];
      assert.equal(cell.cards.length, MANY[ci][li], `${cell.name}: as many cards as the store gives the cell`);
      assert.deepEqual(
        cell.cards.map((c) => c.name.split(',')[0]),
        many.board[li][ci],
        `${cell.name}: in rank order`,
      );
    }),
  );
  const todoA = many.cells[0];
  assert.equal(todoA.box[3], 9 * 80 + 8, 'the cell grows to hold its nine cards');
  assert.ok(many.cells[COLUMNS.length].box[1] >= todoA.box[1] + todoA.box[3] + 36, 'lane b starts below the grown cell');

  // A collapsed column keeps its narrow cell without cards; a collapsed lane keeps only its header.
  const shut = await draw({ counts: FITS, collapse: [['column', 'review'], ['lane', 'b']] });
  matchScreen(shut, 'collapsed');
  assert.equal(shut.cells.length, COLUMNS.length, 'lane b draws no cells');
  assert.equal(shut.cells[2].box[2], 48);
  assert.equal(shut.cells[2].cards.length, 0, 'a collapsed column draws no cards');
});

test('a card without a template draws its text', { skip }, async () => {
  const out = await draw({ counts: FITS });
  const figures = matchScreen(out, 'text');
  out.screen.cards.forEach((e, i) => {
    const want = [...e.lines, ...(e.rel ? [`⇄ ${e.rel}`] : []), ...(e.date ? [e.date] : [])];
    assert.deepEqual(figures[i].texts, want, e.name);
  });
  assert.ok(out.screen.cards.some((e) => e.date), 'some cards show a date');
  assert.ok(out.screen.cards.some((e) => e.rel), 'a card shows its relation count');

  const own = await draw({ counts: FITS, template: true });
  for (const c of matchScreen(own, 'template')) {
    assert.deepEqual(c.own, [[c.box[0], c.box[1], '#000000']], `${c.name}: the template draws in the card box`);
    assert.ok(!c.texts.some((t) => t.startsWith('Card ')), `${c.name}: in place of the card view's text`);
  }
});

test('cardEnd and overdue: the scene writes the range text the screen shows, each date in the color the screen draws it, and names the mark', { skip }, async () => {
  // Unthemed, then a page that sets the shared danger text token.
  for (const css of ['', ':root{--fs-on-danger-subtle:#7a1f3d}']) {
    const out = await draw({ counts: FITS, range: true, css });
    const figures = matchScreen(out, 'range');
    const late = out.screen.cards.filter((e) => e.late);
    assert.deepEqual(late.map((e) => e.name.split(',')[0]), ['Card 3', 'Card 6', 'Card 9'], 'cards not done whose last date is before now');
    for (const e of late) assert.ok(e.name.endsWith(`, Overdue, ${e.date}`), `${e.name}: the mark's name comes before the date`);
    assert.match(late[1].date, /^Mar 6, .*\s–\sMar 7, /, 'card 6 shows its start and end as one range');
    assert.ok(late.every((e) => e.color === (css ? '#7a1f3d' : '#b81422')), `${css}: the overdue date reads the danger text token`);
    out.screen.cards.forEach((e, i) => {
      assert.deepEqual(figures[i].texts, [...e.lines, ...(e.rel ? [`⇄ ${e.rel}`] : []), ...(e.date ? [e.date] : [])], e.name);
      if (e.date) assert.equal(figures[i].last, e.color, `${e.name}: the scene date in the screen date color`);
    });
    assert.ok(out.screen.cards.some((e) => e.date.includes('Mar 12') && !e.late), 'a done card past its end is left out by the overdue function');
  }
});

test('the RTL scene mirrors like the screen', { skip }, async () => {
  const ltr = await draw({ counts: FITS });
  const rtl = await draw({ counts: FITS, dir: 'rtl' });
  assert.equal(rtl.scene.direction, 'rtl');
  assert.match(rtl.svg, /direction="rtl"/);
  assert.equal(rtl.refused, null, 'the PDF writer lays out an RTL scene');
  assert.deepEqual(rtl.heads, ltr.heads, 'the same headers in the same reading order');
  const shown = matchScreen(rtl, 'rtl');
  const w = rtl.scene.width;
  assert.equal(w, ltr.scene.width);
  for (const f of matchScreen(ltr, 'ltr')) {
    const m = shown.find((g) => g.name === f.name);
    assert.ok(m && Math.abs(m.box[0] - (w - f.box[0] - f.box[2])) <= 1 && Math.abs(m.box[1] - f.box[1]) <= 1, `${f.name} mirrors`);
  }
  const first = rtl.cells[0];
  assert.ok(first.box[0] > rtl.cells[1].box[0], 'the first column is at the right');
});

/**
 * A one-card board 100 px wide whose column label is `text` and whose card date is in `locale`, the screen set in the
 * scene's test font. Returns, for the column label and the card date, the edge the screen text lines up at (its
 * text-align side or, when it overflows, the start of its own direction, where its dir=auto box starts a line too long
 * for it) and the scene text's anchor x, in scene px.
 */
async function cutEdges(dir, text, locale) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const external = await offOrigin(page);
  try {
    await page.setContent(`<style>.fs-kb{font-family:TestSans}</style><div id="c" dir="${dir}" style="height:560px"></div>`);
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate(
      async ({ dir, text, locale, font }) => {
        const { createKanban, createStore, evenKeys, isoLocalDateTime, keyField, kanbanScene, readFont } = globalThis.FS;
        document.fonts.add(await new FontFace('TestSans', Uint8Array.from(font)).load());
        const kanban = createKanban(document.getElementById('c'), {
          store: createStore({ getId: (r) => r.id, records: [{ id: 1, title: 'Card 1', status: 'todo', order: evenKeys(1)[0], start: '2026-03-03T09:30' }] }),
          card: (el) => ({ update: (r) => void (el.textContent = r.title), destroy() {} }),
          column: 'status',
          columns: [{ id: 'todo', label: text }],
          rank: 'order',
          columnWidth: 100,
          cardDate: keyField('start', isoLocalDateTime),
          locale,
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const scene = kanbanScene(kanban, { fonts: [readFont(Uint8Array.from(font))] });
        const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? texts(i.items) : []));
        const grid = document.querySelector('.fs-kb-grid').getBoundingClientRect();
        const ox = dir === 'rtl' ? grid.right - scene.width : grid.left;
        return ['.fs-kb-label', '.fs-kb-date'].map((sel) => {
          const e = document.querySelector(sel);
          const range = document.createRange();
          range.selectNodeContents(e.firstChild);
          const r = range.getBoundingClientRect();
          const s = getComputedStyle(e);
          const overflow = e.scrollWidth > e.clientWidth;
          const right = overflow ? s.direction === 'rtl' : s.textAlign === 'right';
          // The label beside the count badge can keep only a letter or two before its ellipsis.
          const t = texts(scene.items).find((x) => x.text.length > 1 && e.textContent.startsWith(x.text.replace(/…$/, '')));
          return { sel, overflow, cut: t.text.endsWith('…'), screen: (right ? r.right : r.left) - ox, scene: t.x };
        });
      },
      { dir, text, locale, font: FONT },
    );
    assert.deepEqual(external, []);
    return out;
  } finally {
    await page.close();
  }
}

test('a column label and card date cut with an ellipsis start at the start of their own direction like the screen', { skip }, async () => {
  const cases = [
    ['rtl', 'Quarterly planning review with every regional team lead', 'en-US'],
    ['ltr', 'סקירת תכנון רבעונית עם כל ראשי הצוותים האזוריים', 'he-IL'],
  ];
  const got = [];
  for (const [dir, text, locale] of cases) got.push(...(await cutEdges(dir, text, locale)).map((g) => ({ ...g, dir })));
  for (const g of got) assert.ok(g.overflow && g.cut, `${g.dir} ${g.sel}: the screen and the scene both cut the text: ${JSON.stringify(g)}`);
  assert.deepEqual(
    got.map((g) => `${g.dir} ${g.sel}: ${Math.abs(g.scene - g.screen) <= 1 ? 'same edge' : `scene ${g.scene}, screen ${g.screen}`}`),
    got.map((g) => `${g.dir} ${g.sel}: same edge`),
  );
});

test('a hidden board gives the screen scene or a typed error', { skip }, async () => {
  for (const hide of ['none', 'detach']) {
    const out = await draw({ counts: FITS, hide });
    if (out.error) assert.equal(out.error, 'RangeError', hide);
    else assert.deepEqual(out.texts, out.shown, `${hide}: the scene of the shown board`);
  }
});

test('a board shown on screen with no rendered card text is a RangeError; a display:contents root is drawn', { skip }, async () => {
  for (const hide of ['visibility', 'content-visibility', 'until-found', 'details']) assert.equal((await draw({ counts: FITS, hide })).error, 'RangeError', hide);
  const out = await draw({ counts: FITS, hide: 'contents' });
  assert.equal(out.error, undefined, 'contents');
  assert.deepEqual(out.texts, out.shown, 'contents: the scene of the shown board');
});

test('a card view flush that recreates the board is a RangeError, not a scene of unrendered text', { skip }, async () => {
  assert.equal((await draw({ counts: FITS, hide: 'recreate' })).error, 'RangeError');
});

test('visible is a RangeError: the scene is always the whole board', { skip }, async () => {
  assert.equal((await draw({ counts: FITS, visible: true })).error, 'RangeError');
});

test("theme 'screen' reads the board's CSS variables", { skip }, async () => {
  const plain = await draw({ counts: FITS });
  assert.ok(plain.cells.flatMap((c) => c.cards).every((c) => c.fill === '#fdfdfd'), 'the default card fill, the ui-css --fs-bg written out');
  const themed = await draw({ counts: FITS, css: '#c .fs-kb{--fs-kb-card:#ffeeaa}' });
  assert.ok(themed.cells.flatMap((c) => c.cards).every((c) => c.fill === '#ffeeaa'), 'the page fill');
  assert.equal(plain.scene.title, 'Work', 'the title is the board name');
  assert.equal(plain.scene.repeat.top, 40, 'column headers repeat on every page');
});

test('the demo page writes the board as SVG', { skip }, async () => {
  const server = await serve(demoDist());
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const external = await offOrigin(page);
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/kanban-output.html?rows=48`);
    await page.evaluate((font) => window.useFont(Uint8Array.from(font)), FONT);
    await page.getByRole('button', { name: 'Show SVG' }).click();
    const { cards, cells, figures } = await page.evaluate(() => ({
      cards: window.kanban.getBoard().cells.flat().reduce((a, c) => a + c.ids.length, 0),
      cells: window.kanban.getBoard().cells.flat().length,
      figures: document.querySelectorAll('#preview svg g[role="img"]').length,
    }));
    assert.equal(cards, 48);
    assert.equal(figures, 1 + cells + cards, 'the board, each cell and each card');
    assert.deepEqual(external, [], 'the page and its SVG request nothing off 127.0.0.1');
  } finally {
    await page.close();
    server.close();
  }
});
