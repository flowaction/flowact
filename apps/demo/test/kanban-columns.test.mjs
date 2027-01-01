// Columns moved and renamed by hand (`KanbanOptions.columnEdit`): by mouse, touch and keys, left to right and right to
// left, on a board with lanes, a limit, a collapsed column, cards as tall as their content and more columns than fit.
// The app hears of each change once and may refuse it, and no card changes. The page is the package source bundled by
// esbuild (vite's).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const touchSkip = skip || (browserName() !== 'chromium' && 'touch comes through the devtools protocol');

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { createKanban, kanbanColumnEdit } from './packages/kanban/src/index.ts';", "export { createStore } from './packages/data/src/index.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

/** Six columns `c0` to `c5` named A to F with four cards each in two lanes, `c2` collapsed, on a board three columns wide. */
async function open({ dir = 'ltr', touch = false, off = false, readOnly = false, keep = false, late = false, cardHeight = 'auto' } = {}) {
  const context = await browser.newContext({ viewport: { width: 860, height: 620 }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setContent(`<div id="c" dir="${dir}" style="height:580px;font:14px sans-serif"></div>`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(
    ({ off, readOnly, keep, late, cardHeight }) => {
      const { createKanban, createStore, kanbanColumnEdit } = globalThis.FS;
      const store = createStore({ getId: (r) => r.id, records: Array.from({ length: 24 }, (_, i) => ({ id: i, title: `Card ${i}`, status: `c${i % 6}`, team: i % 4 < 2 ? 'x' : 'y', order: `a${i % 10}` })) });
      globalThis.said = [];
      globalThis.changes = [];
      globalThis.store = store;
      globalThis.kanban = createKanban(document.getElementById('c'), {
        store,
        column: 'status',
        columns: [...'ABCDEF'].map((label, i) => ({ id: `c${i}`, label, ...(i === 1 && { limit: { max: 9 } }) })),
        lane: 'team',
        lanes: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }],
        rank: 'order',
        cardHeight,
        collapsed: { columns: ['c2'] },
        card: (el) => ({ update: (r) => void (el.textContent = r.title), destroy() {} }),
        readOnly,
        ...(!off && { columnEdit: kanbanColumnEdit }),
        canChangeColumn: ({ kind, columns }) => (kind === 'rename' ? columns.every((c) => c.label !== 'Taken') || 'That name is taken' : columns.at(-1).id === 'c5'),
        onColumnChange: (change) => {
          globalThis.changes.push({ kind: change.kind, id: change.id, labels: change.columns.map((c) => c.label).join('') });
          if (keep) return;
          if (late) setTimeout(() => globalThis.kanban.setColumns(change.columns), 30);
          else globalThis.kanban.setColumns(change.columns);
        },
      });
      const live = document.querySelector('.fs-kb [role=status]');
      new MutationObserver(() => live.textContent && globalThis.said.push(live.textContent)).observe(live, { childList: true });
    },
    { off, readOnly, keep, late, cardHeight },
  );
  page.version = await page.evaluate(() => globalThis.store.version);
  return page;
}
const done = async (page) => {
  assert.equal(await page.evaluate(() => globalThis.store.version), page.version, 'no card was written');
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const labels = (page) => page.evaluate(() => [...document.querySelectorAll('.fs-kb-colhead')].sort((a, b) => a.style.gridColumnStart - b.style.gridColumnStart).map((h) => h.querySelector('.fs-kb-label').textContent).join(''));
const head = (page, label) => page.locator('.fs-kb-colhead').filter({ has: page.locator(`.fs-kb-label:text-is("${label}")`) });
const toggle = (page, label) => head(page, label).locator('.fs-kb-toggle');
const changes = (page) => page.evaluate(() => globalThis.changes);
const heard = (page, text) => page.waitForFunction((t) => globalThis.said.some((s) => s.includes(t)), text);
const middle = (b) => [b.x + b.width / 2, b.y + b.height / 2];

for (const dir of ['ltr', 'rtl'])
  test(`a header is dragged to another place, ${dir}`, { skip }, async () => {
    const page = await open({ dir });
    const to = await head(page, 'B').boundingBox();
    await page.mouse.move(...middle(await head(page, 'A').boundingBox()));
    await page.mouse.down();
    // Past the middle of B, on the far side of it.
    await page.mouse.move(dir === 'ltr' ? to.x + to.width * 0.8 : to.x + to.width * 0.2, to.y + 20, { steps: 8 });
    assert.ok(await page.locator('.fs-kb-colline').isVisible());
    assert.ok(await page.locator('.fs-kb-ghost').isVisible());
    await page.mouse.up();
    assert.equal(await labels(page), 'BACDEF');
    assert.deepEqual(await changes(page), [{ kind: 'move', id: 'c0', labels: 'BACDEF' }]);
    await heard(page, 'Moved column A, 2 of 6');
    assert.equal(await page.evaluate(() => document.querySelector('.fs-kb').scrollLeft), 0, 'the board stays where it was');
    assert.equal(await page.locator('.fs-kb-colline, .fs-kb-ghost').count(), 0);
    assert.match(await head(page, 'B').textContent(), /4 \/ 9/, 'the limit goes along');
    await done(page);
  });

test('a collapsed column is dragged by its button, which that does not press, and Escape ends a drag', { skip }, async () => {
  const page = await open({ cardHeight: 56 });
  const [x, y] = middle(await toggle(page, 'C').boundingBox());
  const a = await head(page, 'A').boundingBox();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(a.x + 20, y, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await labels(page), 'ABCDEF');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(a.x + 20, y, { steps: 6 });
  await page.mouse.up();
  assert.equal(await labels(page), 'CABDEF');
  assert.deepEqual(await page.evaluate(() => globalThis.kanban.getCollapsed().columns), ['c2']);
  await done(page);
});

test('a drag at the edge scrolls the board to a column that was out of view', { skip }, async () => {
  const page = await open();
  await page.mouse.move(...middle(await head(page, 'A').boundingBox()));
  await page.mouse.down();
  await page.mouse.move(830, 30, { steps: 8 });
  await page.waitForFunction(() => { const r = document.querySelector('.fs-kb'); return r.scrollLeft + r.clientWidth >= r.scrollWidth - 1; });
  const e = await head(page, 'E').boundingBox();
  await page.mouse.move(e.x + e.width - 10, 30, { steps: 4 });
  await page.mouse.up();
  assert.equal(await labels(page), 'BCDEAF');
  await done(page);
});

test('keys move a column, keep the focus on it, and bring it into view', { skip }, async () => {
  const page = await open({ late: true });
  await toggle(page, 'A').focus();
  for (const [want, at] of [['BACDEF', 2], ['BCADEF', 3], ['BCDAEF', 4]]) {
    await page.keyboard.press('Control+Shift+ArrowRight');
    await heard(page, `Moved column A, ${at} of 6`);
    assert.equal(await labels(page), want);
  }
  assert.ok(await toggle(page, 'A').evaluate((e) => e === document.activeElement));
  const box = await head(page, 'A').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 860, 'in view');
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await page.waitForFunction(() => globalThis.changes.length === 4);
  await done(page);
  const rtl = await open({ dir: 'rtl' });
  await toggle(rtl, 'A').focus();
  await rtl.keyboard.press('Control+Shift+ArrowLeft');
  assert.equal(await labels(rtl), 'BACDEF');
  await done(rtl);
});

test('F2 and a double click rename a column in place', { skip }, async () => {
  const page = await open();
  await toggle(page, 'C').focus();
  await page.keyboard.press('F2');
  const field = page.getByRole('textbox', { name: 'Name of column C' });
  await field.fill('Taken');
  await page.keyboard.press('Enter');
  await heard(page, 'That name is taken');
  assert.equal(await field.getAttribute('aria-invalid'), 'true');
  // Safari sends the Enter and the Escape that end a composition after it, with only the key code to mark them.
  await field.fill('Chec');
  await field.evaluate((el) => ['Enter', 'Escape'].forEach((key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, keyCode: 229, bubbles: true, cancelable: true }))));
  assert.equal(await field.inputValue(), 'Chec');
  await field.fill('Check');
  await page.keyboard.press('Enter');
  await heard(page, 'Renamed column C to Check');
  assert.equal(await labels(page), 'ABCheckDEF');
  assert.ok(await toggle(page, 'Check').evaluate((e) => e === document.activeElement));

  await head(page, 'B').locator('.fs-kb-label').dblclick();
  await page.keyboard.type('Now');
  await page.keyboard.press('Escape');
  assert.equal(await labels(page), 'ABCheckDEF');
  await head(page, 'B').locator('.fs-kb-label').dblclick();
  await page.keyboard.type('Now');
  await page.mouse.click(400, 300);
  await page.waitForFunction(() => globalThis.changes.length === 2);
  assert.equal(await labels(page), 'ANowCheckDEF');
  assert.match(await head(page, 'Now').textContent(), /4 \/ 9/);
  await done(page);
});

test('the app refuses a place, or leaves the board as it is, and read only takes it all away', { skip }, async () => {
  const page = await open({ keep: true });
  await toggle(page, 'E').focus();
  await page.keyboard.press('Control+Shift+ArrowRight');
  await heard(page, 'Column E cannot change that way');
  assert.ok(await page.locator('.fs-kb-notice').isVisible());
  assert.deepEqual(await changes(page), []);
  await page.keyboard.press('Control+Shift+ArrowLeft');
  assert.equal((await changes(page)).length, 1);
  assert.equal(await labels(page), 'ABCDEF');
  await done(page);
  for (const options of [{ readOnly: true }, { off: true }]) {
    const fixed = await open(options);
    await toggle(fixed, 'A').focus();
    await fixed.keyboard.press('Control+Shift+ArrowRight');
    await fixed.keyboard.press('F2');
    assert.equal(await fixed.locator('.fs-kb-colname, [data-movable], .fs-kb-toggle[aria-describedby]').count(), 0);
    assert.deepEqual(await changes(fixed), []);
    await done(fixed);
  }
});

test('a long press moves a column by touch, and renames it when lifted in place', { skip: touchSkip }, async () => {
  const page = await open({ touch: true });
  const cdp = await page.context().newCDPSession(page);
  const send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const a = middle(await head(page, 'A').boundingBox());
  const b = await head(page, 'B').boundingBox();
  await send('touchStart', a);
  await page.waitForTimeout(700);
  for (const k of [0.4, 0.8, 1]) await send('touchMove', [a[0] + (b.x + b.width * 0.8 - a[0]) * k, a[1]]);
  await send('touchEnd');
  await page.waitForFunction(() => globalThis.changes.length === 1);
  assert.equal(await labels(page), 'BACDEF');
  await send('touchStart', middle(await head(page, 'B').boundingBox()));
  await page.waitForTimeout(700);
  await send('touchEnd');
  await page.getByRole('textbox', { name: 'Name of column B' }).fill('Start');
  await page.keyboard.press('Enter');
  assert.equal(await labels(page), 'StartACDEF');
  await done(page);
});
