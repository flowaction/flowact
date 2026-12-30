// A summary bar's progress on gantt.html, counted from the summaries a redraw draws rather than from every record.
// The oracle is a second Gantt built on the same store with cold caches: every value the page shows must equal the
// one that Gantt draws, after a progress edit, a date edit, a move to another parent, a delete, an undo, a filter, a
// calendar change, and a scroll to summaries the page had not drawn. Builds the demo first. Runs in Chrome, Firefox
// and WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(extra = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  // No scheduling engine, so the oracle Gantt below writes nothing to the store it shares.
  await tab.goto(`${base}/gantt.html?tasks=400&scheduler=0${extra}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/**
 * The progress of every summary bar the page draws, against a second Gantt on the same store that counts from cold.
 * `scroll` puts both at the same row, so they draw the same summaries.
 */
const compare = (tab, scroll = 0) =>
  tab.evaluate(async (top) => {
    const read = (root) =>
      Object.fromEntries(
        [...root.querySelectorAll('.fs-gantt-bar[data-kind=summary]')].map((e) => [e.dataset.id, e.querySelector('.fs-gantt-progress')?.style.width ?? '']),
      );
    const twice = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.querySelector('.fs-gantt-right').scrollTop = top;
    await twice();
    const shown = read(document.querySelector('#root'));
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-10000px;top:0;width:1200px;height:600px';
    document.body.append(host);
    const cold = window.createGantt(host, { ...window.ganttOptions, ...(window.__calendars ?? {}) });
    host.querySelector('.fs-gantt-right').scrollTop = top;
    await twice();
    const fresh = read(host);
    cold.destroy();
    host.remove();
    return { shown, fresh };
  }, scroll);

/** Fails naming the summaries whose shown progress is not what a Gantt counting from cold draws. */
function agrees(got, what) {
  const ids = Object.keys(got.shown).filter((id) => id in got.fresh);
  assert.ok(ids.length > 0, `${what}: summary bars are drawn`);
  assert.deepEqual(
    Object.fromEntries(ids.map((id) => [id, got.shown[id]])),
    Object.fromEntries(ids.map((id) => [id, got.fresh[id]])),
    what,
  );
  return ids;
}

/** A leaf task with a progress value, and the summary over it. */
const leafOf = (tab) =>
  tab.evaluate(() => {
    const s = window.store;
    const id = s.ids().find((i) => {
      const r = s.get(i);
      return r.kind === 'task' && typeof r.progress === 'number' && r.parent !== undefined && typeof r.start === 'number';
    });
    return { id, parent: s.get(id).parent, progress: s.get(id).progress };
  });

test('a progress edit and a date edit reach the summaries on screen', { skip }, async () => {
  const tab = await open();
  const ids = agrees(await compare(tab), 'as drawn');
  assert.ok(ids.includes('p0'), `the root summary is drawn: ${ids.join(' ')}`);
  const leaf = await leafOf(tab);

  await tab.evaluate((id) => window.store.transact((d) => d.update(id, { progress: 0.07 })), leaf.id);
  await frames(tab);
  const after1 = await compare(tab);
  agrees(after1, 'after a progress edit');
  // The edit moved the number it was meant to move, so the agreement above is not two stale reads.
  const before = (await compare(tab)).fresh[leaf.parent];
  await tab.evaluate((id) => window.store.transact((d) => d.update(id, { progress: 0.93 })), leaf.id);
  await frames(tab);
  const after2 = await compare(tab);
  agrees(after2, 'after a second progress edit');
  assert.notEqual(after2.shown[leaf.parent], before, 'the summary over the task moved');

  // A date edit changes the task's work minutes, so it changes the weights the summary is a mean of.
  await tab.evaluate((id) => window.store.transact((d) => d.update(id, (r) => ({ ...r, end: r.end + 4 * 1440 }))), leaf.id);
  await frames(tab);
  agrees(await compare(tab), 'after a date edit');
  assert.deepEqual(tab.errors, []);
});

test('a move to another parent, a delete and their undo reach the summaries on screen', { skip }, async () => {
  const tab = await open();
  // A summary the page draws, and a task from a project it does not: nothing the drawn summaries held reaches that
  // task before the move, so a count that trusted a stale tree would miss it.
  const target = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-kind=summary]')].map((e) => e.dataset.id).find((i) => window.store.get(i)?.parent !== undefined));
  const leaf = await tab.evaluate((to) => {
    const s = window.store;
    const root = (id) => { let r = s.get(id); while (r?.parent !== undefined) r = s.get(r.parent); return r?.id; };
    const home = root(to);
    const id = s.ids().find((i) => { const r = s.get(i); return r.kind === 'task' && typeof r.progress === 'number' && typeof r.start === 'number' && r.parent !== undefined && root(i) !== home; });
    return { id, parent: s.get(id).parent, progress: s.get(id).progress };
  }, target);
  assert.ok(target && leaf.id, 'a drawn summary and a task from another project');

  const was = await compare(tab);
  await tab.evaluate(([id, parent]) => window.store.transact((d) => d.update(id, { parent })), [leaf.id, target]);
  await frames(tab);
  const moved = await compare(tab);
  agrees(moved, 'after a move to another parent');
  assert.notEqual(moved.shown[target], was.shown[target], `${target} counts the task that joined it`);

  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  agrees(await compare(tab), 'after undoing the move');

  await tab.evaluate((id) => window.store.transact((d) => d.remove(id)), leaf.id);
  await frames(tab);
  agrees(await compare(tab), 'after a delete');

  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  agrees(await compare(tab), 'after undoing the delete');
  assert.deepEqual(tab.errors, []);
});

test('a filter and a calendar change reach the summaries on screen', { skip }, async () => {
  const tab = await open();
  // A filter hides rows; a summary counts every task under it, hidden rows included, so the values must not move.
  const was = await compare(tab);
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'e' } } }));
  await frames(tab);
  const filtered = await compare(tab);
  const ids = agrees(filtered, 'under a filter');
  for (const id of ids) if (id in was.shown) assert.equal(filtered.shown[id], was.shown[id], `${id} counts the rows the filter hides`);

  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: {} }));
  await frames(tab);
  agrees(await compare(tab), 'with the filter taken off');

  // A calendar that stops working on Wednesdays. Shortening every day alike would leave the percentages where they
  // are, a weighted mean being blind to a common factor; taking one weekday out moves the weights apart. The oracle
  // takes the same calendar, so the two differ only in what they counted and when.
  const moved = await tab.evaluate(() => {
    const was = window.ganttOptions.calendar;
    const spec = JSON.parse(JSON.stringify(was.spec));
    spec.week[3] = [];
    const calendar = new was.constructor(spec);
    window.__calendars = { calendar };
    window.gantt.setCalendars({ calendar, calendars: window.ganttOptions.calendars });
    return true;
  });
  assert.ok(moved);
  await frames(tab);
  const shorter = await compare(tab);
  agrees(shorter, 'after a calendar change');
  assert.notDeepEqual(shorter.shown, was.shown, 'a shorter working day moves the weights');
  assert.deepEqual(tab.errors, []);
});

test('scrolling to summaries the page had not drawn counts those too', { skip }, async () => {
  const tab = await open();
  const first = Object.keys((await compare(tab)).shown);
  const far = await compare(tab, 6000);
  const ids = agrees(far, 'after scrolling');
  assert.ok(ids.some((id) => !first.includes(id)), `summaries the first paint did not draw: ${ids.join(' ')}`);
  // Back to the top: the values counted before are still the ones drawn.
  agrees(await compare(tab, 0), 'back at the top');
  assert.deepEqual(tab.errors, []);
});
