// Scheduler period mode on scheduler-period.html, which uses
// scheduler-period-setup.ts. The period requests
// the page's provider receives are the behavior under test: the shown range in the scheduler's zone, then one view
// length on each side, and only parts not yet received after navigation. Also the busy state, removal of an event the
// server deleted, an edit that outlives a later answer, and an error with a retry. On the React, Vue, Angular, and Svelte pages a new `connection` prop recreates the
// scheduler on it. Builds the demo into a temp dir.
// Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const ZONE = 'Asia/Seoul';
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'scheduler-period.html' : `scheduler-period-${fw}.html`);
const TRIP = '.fs-sched-ev[data-key^="trip@"]';

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(fw, search) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const log = (tab) => tab.evaluate(() => window.server.log());
const periods = (tab, from = 0) => log(tab).then((l) => l.slice(from).map((c) => c.period));
const settled = (tab) => tab.waitForFunction(() => window.server.settled());
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The busy flag of the view and the text of the load status in the header. */
const status = (tab) => tab.evaluate(() => ({ busy: document.querySelector('.fs-sched-main').getAttribute('aria-busy'), text: document.querySelector('.fs-sched-load').textContent }));
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
const drawn = (tab, selector = '.fs-sched-ev') => tab.$$eval(selector, (els) => els.length);
const IDLE = { busy: null, text: '' };

for (const fw of FRAMEWORKS) {
  test(`${fw}: asks for the shown range, then one view length on each side, then only parts not received`, { skip }, async () => {
    const tab = await open(fw, '?delay=300');
    assert.deepEqual(await status(tab), { busy: 'true', text: 'Loading events…' }, 'busy while the shown week loads');
    await settled(tab);
    assert.deepEqual(await periods(tab), ['2026-03-16..2026-03-23', '2026-03-09..2026-03-16', '2026-03-23..2026-03-30'], 'the week, then the weeks before and after');
    assert.ok((await log(tab)).every((c) => c.zone === ZONE), 'in the scheduler zone');
    assert.deepEqual(await status(tab), IDLE, 'idle once the week arrived');
    assert.ok((await drawn(tab)) > 20, 'the week shows the events that arrived');

    await tab.click('.fs-sched-bar button[aria-label="Next week"]');
    await settled(tab);
    assert.deepEqual(await periods(tab, 3), ['2026-03-30..2026-04-06'], 'next week was received; only the week after it is asked for');

    await tab.click('.fs-sched-bar button[data-view=month]');
    await settled(tab);
    assert.deepEqual(await periods(tab, 4), ['2026-02-23..2026-03-09', '2026-01-26..2026-02-23', '2026-04-06..2026-05-04'], 'the month grid gap, then the gaps of the months around it');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${fw}: an event deleted on the server leaves when a period that overlaps it arrives without it`, { skip }, async () => {
    const tab = await open(fw, '?delay=50');
    await settled(tab);
    assert.equal(await drawn(tab, TRIP), 1, 'the trip shows');
    await tab.evaluate(() => window.server.remove('trip'));
    await frames(tab);
    assert.equal(await drawn(tab, TRIP), 1, 'a received week is not asked for again');
    await tab.click('.fs-sched-bar button[aria-label="Next week"]');
    await settled(tab);
    const last = (await log(tab)).at(-1);
    assert.equal(last.period, '2026-03-30..2026-04-06');
    assert.ok(!last.ids.includes('trip'), 'the answer lacks the trip');
    assert.equal(await tab.evaluate(() => window.store.get('trip')), undefined, 'removed from the store');
    assert.equal(await drawn(tab, TRIP), 0, 'no longer drawn');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${fw}: an edit made while a period request is in flight outlives its answer`, { skip }, async () => {
    const tab = await open(fw, '?delay=50');
    await settled(tab);
    await tab.evaluate(() => window.server.pause());
    await tab.click('.fs-sched-bar button[aria-label="Next week"]');
    await tab.waitForFunction(() => window.server.calls.length === 4);
    await tab.focus(TRIP);
    await tab.keyboard.press('F2');
    await tab.fill('.fs-sched-editor [name=title]', 'Field trip, moved');
    await tab.keyboard.press('Enter');
    await tab.waitForFunction(() => window.connection.pending === 0);
    await tab.evaluate(() => window.server.resume());
    await settled(tab);
    const answered = await tab.evaluate(() => window.server.calls.at(-1).answer.find((e) => e.id === 'trip')?.title);
    assert.equal(answered, 'Field trip', 'the answer carries the title from before the edit');
    assert.equal(await tab.evaluate(() => window.store.get('trip').title), 'Field trip, moved', 'the store keeps the edit');
    assert.match(await tab.$eval(TRIP, (e) => e.textContent), /^Field trip, moved/, 'the drawn event keeps the edit');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${fw}: a failed period shows its error, and Retry asks for it again`, { skip }, async () => {
    const tab = await open(fw, '?delay=300&fail=1');
    await settled(tab);
    await frames(tab);
    assert.deepEqual(await status(tab), { busy: null, text: 'Events did not load: Server unavailable Retry' });
    assert.equal(await live(tab), 'Events did not load: Server unavailable', 'the live region says why');
    assert.equal(await drawn(tab), 0);
    await tab.click('.fs-sched-load button:text-is("Retry")');
    assert.equal((await status(tab)).busy, 'true', 'busy again');
    await settled(tab);
    assert.deepEqual(await periods(tab), ['2026-03-16..2026-03-23', '2026-03-16..2026-03-23', '2026-03-09..2026-03-16', '2026-03-23..2026-03-30'], 'the failed week again, then the weeks around it');
    assert.deepEqual(await status(tab), IDLE);
    assert.ok((await drawn(tab)) > 20);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

for (const fw of WRAPPERS) {
  test(`${fw}: a new connection prop recreates the scheduler on it`, { skip }, async () => {
    const tab = await open(fw, '?delay=50');
    await settled(tab);
    const n = (await log(tab)).length;
    await tab.evaluate(() => window.demo.reconnect());
    await tab.waitForFunction((n) => window.server.calls.length > n, n);
    await settled(tab);
    assert.deepEqual(await periods(tab, n), ['2026-03-16..2026-03-23', '2026-03-09..2026-03-16', '2026-03-23..2026-03-30'], 'the new connection asks for the week again');
    assert.equal(await tab.$$eval('.fs-sched', (s) => s.length), 1, 'one scheduler');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}
