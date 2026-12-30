// `itemContent` and `lanes.columns` on timeline-view.html, the four wrapper pages and timeline-view-output.html:
// the app's own line must replace the item's title while the item keeps the view's accessible name, a box that leaves
// the window must have its content view destroyed, the four wrappers must draw the same line through their own slot,
// snippet, template and render prop, the lane header columns must sit beside the lane name with the name still the
// row's `rowheader`, and the export scene must read the same item lines and the same column texts as the screen.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…', '·'];
const FONT = [...testFont({ widths: Object.fromEntries(CHARS.map((c) => [c, 560])) })];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const SCENARIO = 'tasks=8&people=3&calendar=0&zone=UTC';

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

async function open(page, search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  tab.setDefaultTimeout(15_000);
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}?${SCENARIO}&${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-item'), null, { timeout: 60_000 });
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

/** Each drawn item: the text seen in its box, its accessible name, and whether every child of the box is hidden from readers. */
const items = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-item')].map((e) => ({
      text: e.textContent,
      label: e.getAttribute('aria-label'),
      hidden: [...e.children].every((c) => c.getAttribute('aria-hidden') === 'true'),
    })),
  );

test('an item box shows the app content and keeps the view accessible name', { skip }, async () => {
  const plain = await open('timeline-view.html', '');
  const own = await open('timeline-view.html', 'itemContent');
  const [was, now] = [await items(plain), await items(own)];
  assert.ok(now.length > 0 && now.length === was.length, `${now.length} items drawn, ${was.length} without the option`);
  // The app's line, not the title, is what the box shows; the name the view reads out is the same either way.
  assert.deepEqual(
    now.map((i) => i.label),
    was.map((i) => i.label),
  );
  for (const [k, item] of now.entries()) {
    assert.notEqual(item.text, was[k].text);
    assert.match(item.text, / · \d+$/);
    assert.ok(item.label.startsWith(was[k].text), `name ${item.label} must still start with the title ${was[k].text}`);
    assert.ok(item.hidden, 'the drawn content is out of the accessibility tree');
  }
  await close(plain);
  await close(own);
});

test('a box that leaves the drawn window destroys its content view', { skip }, async () => {
  const tab = await open('timeline-view.html', 'itemContent');
  const before = await tab.evaluate(() => ({ ...window.itemContentLog }));
  assert.equal(before.destroyed, 0);
  assert.ok(before.made > 0);
  await tab.evaluate(() => window.timeline.next());
  await tab.evaluate(() => window.timeline.next());
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const moved = await tab.evaluate(() => ({ ...window.itemContentLog }));
  assert.ok(moved.destroyed > 0, `boxes left the window without a destroy: ${JSON.stringify(moved)}`);
  // A box drawn again is updated, not remade: one view per box, however often the view redraws.
  await tab.evaluate(() => {
    window.timeline.previous();
    window.timeline.previous();
  });
  const back = await tab.evaluate(() => ({ ...window.itemContentLog }));
  await tab.evaluate(() => window.timeline.update());
  const again = await tab.evaluate(() => ({ ...window.itemContentLog }));
  assert.deepEqual({ made: again.made, destroyed: again.destroyed }, { made: back.made, destroyed: back.destroyed }, 'a redraw must reuse the views it has');
  assert.equal(again.updates - back.updates, before.made, 'every box drawn again gets one update');
  await tab.evaluate(() => window.demo.unmount());
  const gone = await tab.evaluate(() => ({ ...window.itemContentLog }));
  assert.equal(gone.destroyed, gone.made, 'destroy leaves no content view behind');
  await close(tab);
});

test('a draw while the view is out of the document leaves no drawn box empty', { skip }, async () => {
  const tab = await open('timeline-view.html', 'itemContent');
  const seen = await tab.evaluate(async () => {
    const read = () => [...document.querySelectorAll('.fs-tl-item')].map((e) => e.textContent);
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const root = document.querySelector('.fs-tl');
    const [parent, next] = [root.parentNode, root.nextSibling];
    const before = read();
    root.remove();
    window.timeline.update();
    await frames();
    parent.insertBefore(root, next);
    // Out of the document the view has no size, so it draws fewer boxes until it is measured again.
    const back = read();
    await frames();
    return { before, back, after: read() };
  });
  assert.ok(seen.back.length > 0 && seen.back.every((t) => seen.before.includes(t)), `a drawn box lost its content: ${JSON.stringify(seen.back)}`);
  assert.deepEqual(seen.after, seen.before, 'measured again, every box is back');
  await close(tab);
});

test('the four wrappers draw the same item content', { skip }, async () => {
  const vanilla = await open('timeline-view.html', 'itemContent');
  const want = (await items(vanilla)).map((i) => i.text);
  await close(vanilla);
  for (const fw of WRAPPERS) {
    const tab = await open(`timeline-view-${fw}.html`, 'itemContent');
    const got = await items(tab);
    assert.deepEqual(
      got.map((i) => i.text),
      want,
      `${fw} draws other content`,
    );
    assert.ok(
      got.every((i) => i.hidden),
      `${fw} leaves its content in the accessibility tree`,
    );
    await close(tab);
  }
});

test('lane header columns sit beside the lane name, which stays the row header', { skip }, async () => {
  const tab = await open('timeline-view.html', 'columns');
  const head = await tab.evaluate(() => ({
    colcount: document.querySelector('.fs-tl-grid').getAttribute('aria-colcount'),
    heads: [...document.querySelectorAll('.fs-tl-head > :is(.fs-tl-name,.fs-tl-col)')].map((e) => [e.getAttribute('role'), e.textContent, Math.round(e.getBoundingClientRect().width)]),
    rows: [...document.querySelectorAll('.fs-tl-lanes > .fs-tl-row')].slice(0, 3).map((r) => [...r.children].map((c) => [c.getAttribute('role'), c.className, c.textContent.slice(0, 12)])),
    laneLeft: Math.round(document.querySelector('.fs-tl-lanes > .fs-tl-row > .fs-tl-lane').getBoundingClientRect().left - document.querySelector('.fs-tl-grid').getBoundingClientRect().left),
  }));
  assert.equal(head.colcount, '4');
  assert.deepEqual(head.heads, [
    ['columnheader', 'Lane', 160],
    ['columnheader', 'Role', 90],
    ['columnheader', 'Tasks', 60],
  ]);
  // The name is the row header and each column is a cell, so a reader hears the lane name first.
  assert.deepEqual(
    head.rows[0].map(([role, cls]) => [role, cls]),
    [
      ['rowheader', 'fs-tl-name'],
      ['gridcell', 'fs-tl-col'],
      ['gridcell', 'fs-tl-col'],
      ['gridcell', 'fs-tl-lane'],
    ],
  );
  // Row 0 is the "None" lane, whose columns stay empty; the lanes under it read their own records.
  assert.deepEqual(head.rows[0].slice(0, 3).map(([, , text]) => text), ['None', '', '']);
  assert.deepEqual(head.rows[1].slice(0, 3).map(([, , text]) => text), ['Hana Seo', 'Engineer', '3']);
  assert.equal(head.laneLeft, 310, 'the time axis starts past the name cell and both columns');
  await close(tab);
});

test('the scene reads the same item lines and column texts as the screen', { skip }, async () => {
  const tab = await open('timeline-view-output.html', 'itemContent&columns');
  const out = await tab.evaluate(async (font) => {
    const { scene } = await window.output.draw(new Uint8Array(font));
    const rows = scene.items.find((i) => i.role === 'table').items;
    const lines = (group) => group.items.filter((i) => i.kind === 'text').map((i) => i.text);
    return {
      width: scene.width,
      start: scene.repeat.start,
      head: rows[0].items.flatMap(lines),
      lanes: rows.slice(1).map((r) => r.items.slice(0, -1).flatMap(lines)),
      figures: rows.slice(2).reduce((n, r) => n + r.items.at(-1).items.filter((i) => i.role === 'figure').length, 0),
      // The lane rows only: rows[0] is the head and rows[1] the band row, whose figures are period groups.
      items: rows.slice(2).flatMap((r) =>
        r.items
          .at(-1)
          .items.filter((i) => i.role === 'figure')
          .flatMap((f) => f.items.flatMap((i) => (i.kind === 'clip' ? i.items.filter((t) => t.kind === 'text').map((t) => t.text) : []))),
      ),
      // The boxes whose content the screen shows: not a milestone, not one too narrow for a word.
      screen: [...document.querySelectorAll('.fs-tl-item > .fs-tl-c')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent),
      screenCols: [...document.querySelectorAll('.fs-tl-lanes > .fs-tl-row')].map((r) => [...r.children].slice(0, -1).map((c) => c.textContent)),
    };
  }, FONT);
  assert.equal(out.start, 310, 'a repeated page column covers the name cell and both lane columns');
  assert.deepEqual(out.head, ['Lane', 'Role', 'Tasks']);
  // The band row has no lane columns of its own; every lane row reads what the screen reads, an empty cell drawing nothing.
  assert.deepEqual(
    out.lanes.slice(1),
    out.screenCols.map((texts) => texts.filter(Boolean)),
  );
  // The scene cuts a line to its box, as CSS does on screen, so what it draws is that line from its start.
  assert.ok(out.screen.length > 0 && out.items.length >= out.screen.length, `${out.items.length} lines drawn for ${out.screen.length} items`);
  for (const text of out.screen) {
    assert.ok(
      out.items.some((drawn) => drawn.length > 0 && text.startsWith(drawn.replace(/…$/, ''))),
      `no scene line for the item ${text}`,
    );
  }
  assert.ok(out.items.includes(out.screen[0]), 'a box wide enough shows the whole line');
  // A milestone and a box too narrow for a word show no title, so neither draws the app content, on screen or in the scene.
  const hidden = await tab.evaluate(() => document.querySelectorAll('.fs-tl-item:is([data-narrow],[data-shape=milestone]) > .fs-tl-c').length);
  assert.ok(hidden > 0, 'the scenario must hold a narrow box or a milestone');
  assert.ok(out.items.length < out.figures, `${out.figures} item figures drew ${out.items.length} lines: the hidden ones must draw none`);
  await close(tab);
});
