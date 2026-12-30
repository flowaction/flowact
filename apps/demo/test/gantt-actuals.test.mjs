// What a task has done, drawn on test/gantt-fixture (`?actuals`, `?status=<ISO>`): a band along the bottom of each
// bar from its actual start to where the work reaches, and a line at the status date. The same values the scheduler
// reads (`fields.actualStart`, `actualEnd`, `remaining`), read and never written. A finished bar does not move and
// one under way moves only by its end, which is what the engine refuses anyway. Builds the fixture into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const STATUS = '2026-11-04T12:00Z';
/** `ganttScene` draws nothing without a font. */
const FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+%/#'].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'ActualsSceneTest' })];

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-fixture', { config: true }));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** The fixture with the actual fields mapped and the status date drawn, and A finished, B under way. */
async function open(query = `&status=${STATUS}`) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.bringToFront();
  await tab.goto(`${base}?case=constraints&ids&manual&actuals${query}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  await tab.evaluate(() => {
    window.txs = [];
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => c.id)));
  });
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
/** Writes what happened on `id` and waits for the frame that draws it. */
const happened = async (tab, id, actual) => {
  await tab.evaluate(([i, a]) => window.store.transact((d) => d.update(i, (r) => ({ ...r, ...a }))), [id, actual]);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const band = (tab, id) => tab.locator(`.fs-gantt-actual[data-id=${id}]`);
const box = async (locator) => {
  const b = await locator.boundingBox();
  return b && { x: Math.round(b.x), width: Math.round(b.width) };
};
const name = (tab, id) => tab.locator(`.fs-gantt-bar[data-id=${id}]`).getAttribute('aria-label');

test('a started task bands the work it has done and a finished one its actual dates', { skip }, async () => {
  const tab = await open();
  assert.equal(await band(tab, 'A').count(), 0, 'no band before anything has happened');

  // Finished: the band runs between the actual dates, which are not the planned ones, and is cut off at a slant.
  const times = await tab.evaluate(() => ({ a: window.store.get('A'), b: window.store.get('B') }));
  await happened(tab, 'A', { actualStart: times.a.start - 480, actualEnd: times.a.end });
  await happened(tab, 'B', { actualStart: times.b.start, remaining: 240 });
  assert.deepEqual(
    [await band(tab, 'A').getAttribute('data-actual'), await band(tab, 'B').getAttribute('data-actual')],
    ['finished', 'started'],
    'each band says which it is',
  );
  // The work done is the length less what is left, so half a day of a one-day task is half the bar.
  const [whole, half] = [await box(tab.locator('.fs-gantt-bar[data-id=B]')), await box(band(tab, 'B'))];
  assert.ok(half.width > 0 && half.width < whole.width, `${half.width} is part of ${whole.width}`);

  // The band starts before the bar where the work did, and the record is never written.
  const started = await box(band(tab, 'A'));
  const bar = await box(tab.locator('.fs-gantt-bar[data-id=A]'));
  assert.ok(started.x < bar.x, `${started.x} before ${bar.x}`);
  assert.deepEqual(await tab.evaluate(() => window.txs.flat()), ['A', 'B'], 'only the two writes the test made');
  await close(tab);
});

test('the name of a bar says what has happened, with the work left where it is known', { skip }, async () => {
  const tab = await open();
  const times = await tab.evaluate(() => ({ a: window.store.get('A'), b: window.store.get('B') }));
  await happened(tab, 'A', { actualStart: times.a.start, actualEnd: times.a.end });
  await happened(tab, 'B', { actualStart: times.b.start, remaining: 240 });
  assert.match(await name(tab, 'A'), /, started .*, finished /, 'both dates');
  assert.match(await name(tab, 'B'), /, started .*, 4h remaining/, 'the start and what is left');
  assert.doesNotMatch(await name(tab, 'C'), /started|finished|remaining/, 'nothing on a task that has not begun');
  await close(tab);
});

test('the status date draws one line, named for a screen reader, and setStatusDate moves it', { skip }, async () => {
  const tab = await open();
  const line = tab.locator('.fs-gantt-status');
  assert.equal(await line.count(), 1, 'one line');
  assert.equal(await line.locator('.fs-gantt-marker-desc').textContent(), 'Status date 2026-11-04 12:00');
  const was = (await box(line)).x;

  await tab.evaluate(() => window.gantt.setStatusDate(Date.parse('2026-11-06T12:00Z') / 60_000));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.ok((await box(line)).x > was, 'the line moved later');
  assert.equal(await line.locator('.fs-gantt-marker-desc').textContent(), 'Status date 2026-11-06 12:00');

  await tab.evaluate(() => window.gantt.setStatusDate(null));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await line.count(), 0, 'null takes it away');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'the status date writes nothing');
  await close(tab);
});

test('with no count of the work left, a started task bands up to the status date', { skip }, async () => {
  const tab = await open();
  const b = await tab.evaluate(() => window.store.get('B'));
  await happened(tab, 'B', { actualStart: b.start });
  // Inside the task's own span, so what it has done is the stretch up to the line and not the whole bar.
  await tab.evaluate((at) => window.gantt.setStatusDate(at), Math.round((b.start + b.end) / 2));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const line = (await box(tab.locator('.fs-gantt-status'))).x;
  const done = await box(band(tab, 'B'));
  const whole = await box(tab.locator('.fs-gantt-bar[data-id=B]'));
  assert.ok(Math.abs(done.x + done.width - line) <= 2, `${done.x + done.width} reaches the line at ${line}`);
  assert.ok(done.width < whole.width, `${done.width} is short of the whole ${whole.width}`);
  await close(tab);
});

test('a finished bar does not move and one under way moves only by its end', { skip }, async () => {
  const tab = await open();
  const times = await tab.evaluate(() => ({ a: window.store.get('A'), b: window.store.get('B') }));
  await happened(tab, 'A', { actualStart: times.a.start, actualEnd: times.a.end });
  await happened(tab, 'B', { actualStart: times.b.start, remaining: 240 });
  await tab.evaluate(() => void (window.txs = []));

  // A drag from the middle of a finished bar: the gesture never starts and the live region says why.
  const bar = await tab.locator('.fs-gantt-bar[data-id=A]').boundingBox();
  await tab.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(bar.x + bar.width / 2 + 200, bar.y + bar.height / 2, { steps: 6 });
  await tab.mouse.up();
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'nothing written');
  assert.match(await tab.evaluate(() => document.querySelector('.fs-gantt-live').textContent), /has already started or finished/);

  // Enter on it does not start the keyboard move either.
  await tab.locator('.fs-gantt-bar[data-id=A]').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'nothing written by key');

  // The one under way keeps its end handle: Shift+Arrow steps the end and saves.
  await tab.locator('.fs-gantt-bar[data-id=B]').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.evaluate(() => window.txs.flat()), ['B'], 'the end moved');
  await close(tab);
});

test('the exported scene draws the band and the status line', { skip }, async () => {
  const tab = await open();
  const b = await tab.evaluate(() => window.store.get('B'));
  await happened(tab, 'B', { actualStart: b.start, remaining: 240 });
  const scene = await tab.evaluate((font) => JSON.stringify(window.ganttScene(window.gantt, { fonts: [window.readFont(new Uint8Array(font))] }).items), FONT);
  assert.match(scene, /Status date 2026-11-04 12:00/, 'the line is named in the scene');
  const items = JSON.parse(scene);
  const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? [x, ...flat(Object.values(x))] : []);
  const fills = flat(items).filter((i) => i.kind === 'rect' || i.kind === 'path');
  assert.ok(fills.some((i) => i.kind === 'rect' && i.height === 4), 'a band of the running shape');
  await close(tab);
});

test('a started task says only where it began when nothing says how far it has got', { skip }, async () => {
  // No count of the work left and no status date: a band over the whole bar would read as all of it done.
  const tab = await open('');
  const b = await tab.evaluate(() => window.store.get('B'));
  await happened(tab, 'B', { actualStart: b.start });
  const mark = await box(band(tab, 'B'));
  const whole = await box(tab.locator('.fs-gantt-bar[data-id=B]'));
  assert.equal(await band(tab, 'B').getAttribute('data-actual'), 'unknown');
  assert.ok(mark.width <= 4 && mark.width > 0, `${mark.width} is a mark, not the bar's ${whole.width}`);

  // A status date tells it how far, and then the band runs to the line.
  await tab.evaluate((at) => window.gantt.setStatusDate(at), Math.round((b.start + b.end) / 2));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await band(tab, 'B').getAttribute('data-actual'), 'started');
  assert.ok((await box(band(tab, 'B'))).width > mark.width, 'the band grew to the line');
  await close(tab);
});

test('a right-to-left Gantt cuts the finished band at its own end, on screen and in the scene', { skip }, async () => {
  const tab = await open(`&status=${STATUS}&rtl`);
  const a = await tab.evaluate(() => window.store.get('A'));
  await happened(tab, 'A', { actualStart: a.start, actualEnd: a.end });
  // The clip is on the left, the end of the band where time runs leftward.
  // The last vertex carries the cut: at the left edge here, at the right edge the other way round.
  const clip = await band(tab, 'A').evaluate((el) => getComputedStyle(el).clipPath);
  assert.match(clip, /4px \d/, `cut at the left edge, got ${clip}`);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt').getAttribute('dir')), 'rtl');

  const paths = await tab.evaluate((font) => {
    const out = [];
    const walk = (x) => (Array.isArray(x) ? x.forEach(walk) : x && typeof x === 'object' ? (x.kind === 'path' && x.d?.startsWith('M') && out.push(x.d), Object.values(x).forEach(walk)) : undefined);
    walk(window.ganttScene(window.gantt, { fonts: [window.readFont(new Uint8Array(font))] }).items);
    return out;
  }, FONT);
  // `M<l> <top>H<r>V<top+4>H<l+cut>Z` is the mirrored shape; the other way round ends in `L`.
  assert.ok(
    paths.some((d) => /^M[\d.]+ [\d.]+H[\d.]+V[\d.]+H[\d.]+Z$/.test(d)),
    `a band cut at its left edge, got ${JSON.stringify(paths.slice(0, 4))}`,
  );
  await close(tab);
});

test('the status line in the scene is as wide as the style says, as it is on screen', { skip }, async () => {
  const tab = await open(`&status=${STATUS}`);
  await tab.evaluate(() => document.querySelector('.fs-gantt').style.setProperty('--fs-gantt-status-width', '6px'));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal((await box(tab.locator('.fs-gantt-status'))).width, 6, 'the screen reads it');
  const widths = await tab.evaluate((font) => {
    const out = [];
    const walk = (x) => (Array.isArray(x) ? x.forEach(walk) : x && typeof x === 'object' ? (x.label?.startsWith('Status date') && walk(x.items), x.kind === 'rect' && out.push(x.width), Object.values(x).forEach(walk)) : undefined);
    const scene = window.ganttScene(window.gantt, { fonts: [window.readFont(new Uint8Array(font))] });
    const find = (items) => items.flatMap((i) => (i.kind === 'group' && i.name?.startsWith('Status date') ? i.items : i.items ? find(i.items) : []));
    find(scene.items).forEach((i) => i.kind === 'rect' && out.push(i.width));
    return out;
  }, FONT);
  assert.ok(widths.includes(6), `the scene reads it too, got ${JSON.stringify(widths)}`);
  await close(tab);
});
