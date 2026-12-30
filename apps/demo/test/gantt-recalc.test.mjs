// Full recalculation on gantt-server.html: the server-computed `link-violation` fixture under autoSchedule. Loading,
// drawing and scrolling change no record; the Recalculate button (`gantt.recalculate()`) writes exactly the records a
// full scheduling pass run in Node places elsewhere, at its dates, in one undoable transaction, and says how many.
// Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { asMinute, WorkCalendar } from '../../../packages/scheduling/src/index.ts';
import { isoDate, isoDateTime, keyField } from '../../../packages/time/src/index.ts';
import { readLinks, scheduleStore, taskReader } from '../../../packages/gantt/src/tasks.ts';
import { formatMinute } from '../../../packages/gantt/src/index.ts';
import { changed, either, extent, getId, HOLIDAYS, load, WORK_HOURS, ZONE } from '../../../fixtures/server-computed/harness.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAY_MS = 86_400_000;

const records = load('link-violation');
const calendar = new WorkCalendar({ week: [[], WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, WORK_HOURS, []], exceptions: HOLIDAYS.map((d) => [Date.parse(d) / DAY_MS, []]) });
const time = either(isoDate, isoDateTime);
const fields = { start: keyField('start', time), end: keyField('end', time), duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'predecessors', name: 'name' };
const reader = taskReader(fields, calendar, undefined, ZONE);
const oracleStore = createStore({ getId, records });
const oracle = scheduleStore(oracleStore, reader, readLinks(oracleStore, reader), { calendar, project: { start: asMinute(Math.floor(extent(records).from / 60_000)) } });
assert.ok(oracle?.ok);
/** Records whose stored start or end the full pass moves, and where it puts them. */
const expected = records.filter((r) => {
  const t = oracle.tasks.get(r.id);
  return reader.times.start(r) !== t.start || reader.times.end(r) !== t.end;
}).map(getId).sort();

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

async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt-server.html`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const storeNow = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));

test('records that disagree with the schedule change only through recalculate, which writes the full pass in one undo', { skip }, async () => {
  assert.ok(expected.length >= 50, `${expected.length} records the full pass moves`);
  const tab = await open();
  await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 4000));
  await frames(tab);
  let now = await storeNow(tab);
  assert.deepEqual(changed(records, (id) => now[id]), [], 'loading and drawing change nothing');
  const v0 = await tab.evaluate(() => window.store.version);

  await tab.getByRole('button', { name: 'Recalculate' }).click();
  now = await storeNow(tab);
  assert.deepEqual(changed(records, (id) => now[id]).sort(), expected, 'exactly the records the full pass moves');
  for (const id of expected) {
    const t = oracle.tasks.get(id);
    assert.deepEqual([reader.times.start(now[id]), reader.times.end(now[id])], [t.start, t.end], `${id} at the full pass dates`);
  }
  assert.equal(await tab.evaluate(() => window.store.version), v0 + 1, 'one transaction');
  // The pass moves the last tasks, so the project finish moves too.
  const leaves = records.filter((r) => r.kind !== 'summary');
  const [from, to] = [Math.max(...leaves.map((r) => reader.times.end(r))), Math.max(...leaves.map((r) => oracle.tasks.get(getId(r)).end))];
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), `Recalculated, ${expected.length} tasks changed, project finish from ${formatMinute(from)} to ${formatMinute(to)}`);

  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, 'a second pass finds nothing to change');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Recalculated, no task changed');

  await tab.locator('.fs-gantt-right').focus();
  await tab.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  now = await storeNow(tab);
  assert.deepEqual(records.map((r) => now[r.id]), records, 'one undo puts every record back as the server sent it');
  await tab.close();
});

test('recalculate returns how many records it changed, and a read-only Gantt writes nothing', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), expected.length);
  await tab.evaluate(() => window.store.undo());
  const n = await tab.evaluate(() => {
    const host = document.createElement('div');
    host.style.height = '300px';
    document.body.append(host);
    const g = window.createGantt(host, { ...window.ganttOptions, readOnly: true });
    const v = window.store.version;
    const count = g.recalculate();
    g.destroy();
    return [count, window.store.version - v];
  });
  assert.deepEqual(n, [0, 0]);
  await tab.close();
});
