// Links between scheduler events (`SchedulerOptions.links`): drawn in the resource timelines and the day timeline and in
// no other view, made by pointer, touch and keys, chosen, deleted, and refused, each edit one undo step; drawn mirrored
// right to left and in the scene. The page is the package source bundled by esbuild (vite's). Row 1 is Ana, row 2 Ben.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const touchSkip = skip || (browserName() !== 'chromium' && 'touch comes through the devtools protocol');
const FONT = Array.from(testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 500])), name: 'TestSans' }));
const DAY0 = Date.UTC(2026, 2, 2);

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { createScheduler, schedulerLinks, schedulerScene } from './packages/scheduler/src/index.ts';", "export { createStore } from './packages/data/src/index.ts';", "export { readFont } from './packages/export/src/index.ts';", "export { assignmentField } from './packages/scheduling/src/index.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

/** `a` 9:00 and `c` 15:00 for Ana, `b` 12:00 for Ben, `b` waiting for `a` unless `links` says else. */
async function open({ links = { b: ['a'] }, dir = 'ltr', view = 'resource-day', locked = [], noLink = [], off = false, touch = false, more = [] } = {}) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 600 }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setContent(`<div id="c" dir="${dir}" style="height:560px;font:14px sans-serif"></div>`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(
    ({ links, view, locked, noLink, off, more, DAY0 }) => {
      const { createScheduler, createStore, assignmentField, schedulerLinks } = globalThis.FS;
      const H = 3_600_000;
      const ev = (id, hour, who, rest) => ({ id, title: id.toUpperCase(), start: DAY0 + hour * H, end: DAY0 + (hour + 1) * H, assignees: [{ resource: who }], ...(links[id] && { predecessors: links[id].map((source) => ({ source })) }), ...rest });
      const store = createStore({ getId: (r) => r.id, records: [ev('a', 9, 'ana'), ev('b', 12, 'ben'), ev('c', 15, 'ana'), ...more.map(([id, hour, who, rest]) => ev(id, hour, who, rest))] });
      globalThis.said = [];
      globalThis.picked = [];
      globalThis.store = store;
      globalThis.scheduler = createScheduler(document.getElementById('c'), {
        store,
        fields: { start: (r) => r.start, end: (r) => r.end, rrule: (r) => r.rrule, predecessors: 'predecessors' },
        writer: { times: (r, start, end) => ({ ...r, start, end }) },
        title: (r) => r.title,
        create: () => null,
        locale: 'en-US',
        zone: 'UTC',
        view,
        date: DAY0,
        scrollHour: 8,
        now: () => DAY0,
        resources: { records: createStore({ getId: (p) => p.id, records: [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }] }), assignments: assignmentField('assignees'), name: (p) => p.name },
        readOnly: (r) => locked.includes(r.id),
        ...(!off && { links: schedulerLinks }),
        canLink: ({ target }) => !noLink.includes(target.id),
        onLinkSelectionChange: ({ ids }) => globalThis.picked.push(ids),
      });
      const live = document.body;
      new MutationObserver(() => document.querySelectorAll('[aria-live],[role=status]').forEach((e) => e.textContent && globalThis.said.push(e.textContent))).observe(live, { childList: true, characterData: true, subtree: true });
    },
    { links, view, locked, noLink, off, more, DAY0 },
  );
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const ev = (page, id) => page.locator(`.fs-sched-ev[data-key^="${id}@"]`).first();
const preds = (page, id) => page.evaluate((id) => (globalThis.store.get(id).predecessors ?? []).map((p) => `${p.source} ${p.type ?? 'FS'}`), id);
/** The live text, once the scheduler has written it. */
const heard = async (page, text) => page.waitForFunction((t) => globalThis.said.some((s) => s.includes(t)), text);
/** Client points of the first and the last end of link `id`'s line, over the rows it is drawn in. */
const line = (page, id) =>
  page.evaluate((id) => {
    const p = document.querySelector(`.fs-sched-lrow:not([hidden]) .fs-sched-links path[data-link="${id}"]`);
    const m = p.getScreenCTM();
    const at = (l) => { const q = p.getPointAtLength(l).matrixTransform(m); return [q.x, q.y]; };
    return [at(0), at(p.getTotalLength())];
  }, id);
const near = (a, b, tolerance = 2) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= tolerance, `${a} is not at ${b}`);
const drag = async (page, from, to) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(...to, { steps: 4 });
};
const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];
const handle = async (page, id, side = 'end') => {
  await ev(page, id).hover();
  return mid(await page.locator(`.fs-sched-linkend[data-side=${side}]`).boundingBox());
};

for (const dir of ['ltr', 'rtl'])
  test(`a line joins the end of one event to the start of the next, ${dir}`, { skip }, async () => {
    const page = await open({ dir });
    const [from, to] = await line(page, 'b:0');
    const [a, b] = [await ev(page, 'a').boundingBox(), await ev(page, 'b').boundingBox()];
    near(from, [dir === 'ltr' ? a.x + a.width : a.x, a.y + a.height / 2]);
    near(to, [dir === 'ltr' ? b.x : b.x + b.width, b.y + b.height / 2]);
    assert.match(await ev(page, 'b').locator('.fs-sched-sr').textContent(), /depends on A/);
    const paths = await page.evaluate((font) => {
      const found = [];
      const walk = (i) => (i.items ? i.items.forEach(walk) : i.arrow && found.push(i.d));
      globalThis.FS.schedulerScene(globalThis.scheduler, { fonts: [globalThis.FS.readFont(new Uint8Array(font))] }).items.forEach(walk);
      return found;
    }, FONT);
    assert.equal(paths.length, 1, 'the scene draws it');
    await done(page);
  });

test('no line without the option, in a view with no time across, or to an event that is not drawn', { skip }, async () => {
  const off = await open({ off: true });
  assert.equal(await off.locator('.fs-sched-links').count(), 0);
  await ev(off, 'a').hover();
  assert.equal(await off.locator('.fs-sched-linkend').count(), 0);
  await done(off);
  const page = await open({ links: { b: ['a'], c: ['gone'] } });
  assert.equal(await page.locator('[data-link="c:0"]').count(), 0);
  await page.evaluate(() => globalThis.scheduler.setView('week'));
  assert.equal(await page.locator('.fs-sched-links').count(), 0);
  await page.evaluate(() => globalThis.scheduler.setView('day-timeline'));
  assert.ok((await page.locator('path[data-link="b:0"]').count()) > 0);
  await done(page);
});

test('a drag from an end makes a link in one undo step, and a refused one writes nothing', { skip }, async () => {
  const page = await open({ links: {}, noLink: ['c'], locked: ['d'], more: [['d', 18, 'ben']] });
  await drag(page, await handle(page, 'a'), mid(await ev(page, 'b').boundingBox()).map((v, i) => v - (i ? 0 : 15)));
  assert.equal(await page.locator('.fs-sched-linkdraft').count(), 1);
  await page.mouse.up();
  assert.deepEqual(await preds(page, 'b'), ['a FS']);
  await heard(page, 'Linked A to B, finish to start');
  await page.evaluate(() => globalThis.store.undo());
  assert.deepEqual(await preds(page, 'b'), []);
  assert.equal(await page.locator('.fs-sched-links').count(), 0);

  await drag(page, await handle(page, 'a'), mid(await ev(page, 'c').boundingBox()));
  assert.equal(await page.locator('.fs-sched-linkdraft[data-refused]').count(), 1);
  await page.mouse.up();
  await heard(page, 'Not linked: A cannot link to C');
  await drag(page, await handle(page, 'a'), mid(await ev(page, 'd').boundingBox()));
  await page.mouse.up();
  await heard(page, 'D is read only');
  await drag(page, await handle(page, 'a'), mid(await ev(page, 'b').boundingBox()));
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual([await preds(page, 'b'), await preds(page, 'c'), await preds(page, 'd')], [[], [], []]);
  assert.equal(await page.locator('.fs-sched-linkdraft').count(), 0);
  await done(page);
});

test('keys make, choose, and delete a link', { skip }, async () => {
  const page = await open({ links: {} });
  const before = await page.evaluate(() => globalThis.store.version);
  await ev(page, 'a').focus();
  await page.keyboard.press('l');
  await heard(page, 'Linking from A');
  await page.keyboard.press('ArrowDown');
  await heard(page, 'A to C, finish to start');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('ArrowRight');
  await heard(page, 'A to B, start to start');
  await page.keyboard.press('Enter');
  assert.deepEqual(await preds(page, 'b'), ['a SS']);
  assert.equal(await page.evaluate(() => globalThis.store.version), before + 1, 'one write');

  await page.keyboard.press('l');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('Enter');
  await heard(page, 'the links would close a loop: A, B');
  assert.deepEqual(await preds(page, 'a'), []);

  await ev(page, 'b').focus();
  await page.keyboard.press('k');
  await heard(page, 'Link A to B, start to start. Delete removes it');
  assert.deepEqual(await page.evaluate(() => globalThis.scheduler.getLinkSelection()), ['b:0']);
  await page.keyboard.press('Delete');
  assert.deepEqual(await preds(page, 'b'), []);
  assert.ok(await page.evaluate(() => globalThis.store.get('b') !== undefined), 'the event stays');
  await heard(page, 'Deleted link A to B');
  assert.deepEqual(await page.evaluate(() => globalThis.picked), [['b:0'], []]);
  await page.evaluate(() => globalThis.store.undo());
  assert.deepEqual(await preds(page, 'b'), ['a SS']);
  await done(page);
});

test('a click chooses a line, and its button deletes it', { skip }, async () => {
  const page = await open();
  const [x, y] = await page.evaluate(() => {
    const p = document.querySelector('.fs-sched-lrow:not([hidden]) path[data-link="b:0"]');
    const q = p.getPointAtLength(6).matrixTransform(p.getScreenCTM());
    return [q.x, q.y];
  });
  await page.mouse.click(x, y);
  assert.deepEqual(await page.evaluate(() => globalThis.picked), [['b:0']]);
  assert.ok((await page.locator('path[data-selected]').count()) > 0);
  await page.locator('.fs-sched-unlink').click();
  assert.deepEqual(await preds(page, 'b'), []);
  assert.equal(await page.locator('.fs-sched-unlink').count(), 0);
  await done(page);
});

test('a long press on a handle of the selected event links by touch', { skip: touchSkip }, async () => {
  const page = await open({ links: {}, touch: true });
  await ev(page, 'a').tap();
  await page.keyboard.press('Escape');
  const grip = mid(await page.locator('.fs-sched-linkend[data-side=end]').boundingBox());
  const to = mid(await ev(page, 'b').boundingBox());
  const cdp = await page.context().newCDPSession(page);
  const send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send('touchStart', grip);
  await page.waitForTimeout(700);
  for (const k of [0.3, 0.6, 1]) await send('touchMove', [grip[0] + (to[0] - 12 - grip[0]) * k, grip[1] + (to[1] - grip[1]) * k]);
  await send('touchEnd');
  await page.waitForFunction(() => globalThis.store.get('b').predecessors?.length === 1);
  assert.deepEqual(await preds(page, 'b'), ['a FS']);
  await done(page);
});
