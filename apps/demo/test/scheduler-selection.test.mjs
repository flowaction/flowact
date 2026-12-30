// The scheduler's selecting and opening on the scheduler page: the shared rules of selection-open.mjs run on its one
// part, the drawn event box, and two rules they do not reach follow. One record is drawn once per occurrence, so a
// series carries the mark on every box and still reports one id, and a "+N more" entry opens with `part` `more`. The
// scheduler's own action a `preventDefault` has to stop is the event editor a double click opens. Real mouse and
// keyboard input on `?events=60`, whose anchor week holds a handful of events in known slots. Builds the demo first.
// Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}/scheduler.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/**
 * `query` is what the shared rules ask for; `page` the scenario, the sparse anchor week unless a check names another.
 * `?events=60` leaves the week with about twenty boxes, so every one of them is clickable on its own. The rules read
 * it read-only, where the scheduler's own double click is refused: the editor it opens otherwise is a modal dialog
 * that would hold the focus for the rest of a check. `builtIn` and the two checks below open the writable page.
 */
async function open(query = '', page = 'events=60&readonly') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.scheduler && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The record ids drawn as selected now, each once: one record is drawn once per occurrence. */
const marked = (tab) => tab.evaluate(() => [...new Set([...document.querySelectorAll('[data-selected]')].map((e) => e.dataset.key.split('@')[0]))]);

selectionAndOpen({
  test,
  skip,
  open,
  view: {
    name: 'Scheduler',
    engine: 'scheduler',
    // Two events of the anchor Tuesday, each alone in its slot, so each is drawn as one full-width box.
    ids: { a: 'e6', b: 'e4', missing: 'none-of-these' },
    parts: [
      {
        part: 'item',
        at: (id) => `.fs-sched-ev[data-key^="${id}@"]`,
        pick: 'Space',
        // One record is drawn once per occurrence, so the ids repeat; the rule counts records.
        shown: () => [...new Set([...document.querySelectorAll('.fs-sched-ev[data-selected],.fs-sched-agenda-row[data-selected]')].map((e) => e.dataset.key.split('@')[0]))],
      },
    ],
    builtIn: [
      {
        why: 'a double click on an event opens the event editor',
        page: 'events=60',
        at: '.fs-sched-ev[data-key^="e6@"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('.fs-sched-editor').length,
        without: 1,
        prevented: 0,
      },
    ],
  },
});

test('Scheduler selection: a series is one id on every box it is drawn as, and the mark survives a scroll', { skip }, async () => {
  // e40 repeats daily, so the anchor week draws it as seven boxes in seven day columns. The writable page, where a
  // press also arms a drag of the box, which must not swallow the pick.
  const tab = await open('', 'events=60');
  await tab.locator('.fs-sched-ev[data-key^="e40@"]').first().click();
  await frames(tab);
  const drawn = await tab.evaluate(() => document.querySelectorAll('.fs-sched-ev[data-key^="e40@"]').length);
  assert.ok(drawn > 1, `the series is drawn as several boxes, got ${drawn}`);
  assert.deepEqual((await tab.evaluate(() => window.selections)).at(-1), ['e40'], 'a press on one box reports the record once');
  assert.deepEqual(await tab.evaluate(() => window.scheduler.getSelection()), ['e40'], 'and the scheduler holds the record, not the occurrence');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ev[data-selected]').length), drawn, 'every box of it carries the mark');
  assert.ok(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ev[data-selected]')].every((b) => b.querySelector('.fs-sched-sr').textContent.endsWith(', selected'))), 'and says so in its name');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  // The agenda draws one virtualized row per occurrence, so its rows for the series scroll out and back.
  const list = await open('', 'events=60&view=agenda');
  await list.evaluate(() => window.scheduler.setSelection(['e40']));
  await frames(list);
  /** The series' rows drawn now, each with whether it carries the mark; the list mounts them in no fixed order. */
  const rows = () =>
    list.evaluate(() =>
      [...document.querySelectorAll('.fs-sched-agenda-row:not([hidden])')]
        .filter((r) => (r.dataset.key ?? '').startsWith('e40@'))
        .map((r) => `${r.dataset.key} ${r.hasAttribute('data-selected')}`)
        .sort(),
    );
  const scrollTo = (top) =>
    list.evaluate((t) => {
      const el = document.querySelector('.fs-sched-main [role=list]');
      el.scrollTop = t < 0 ? el.scrollHeight : t;
      el.dispatchEvent(new Event('scroll'));
    }, top);
  assert.deepEqual(await marked(list), ['e40'], 'the setter marks the series in the agenda');
  const before = await rows();
  assert.ok(before.length > 1 && before.every((r) => r.endsWith(' true')), `several rows of the series are drawn and marked, got ${before.join(', ')}`);
  await scrollTo(-1);
  await frames(list);
  assert.notDeepEqual(await rows(), before, 'the list recycled rows of the series out of sight');
  await scrollTo(0);
  await frames(list);
  assert.deepEqual(await rows(), before, 'a row scrolled out and back keeps the mark');
  assert.deepEqual(list.errors, []);
  await list.close();
});

test('Scheduler open: an entry of a "+N more" list opens with part more and the occurrence it stands for', { skip }, async () => {
  // The month view of the full scenario overflows its cells, so each holds a "+N more" listing the events it hid.
  const tab = await open('?open', 'view=month');
  await tab.locator('.fs-sched-more').first().click();
  await tab.waitForSelector('.fs-sched-pop:popover-open button');
  const entry = tab.locator('.fs-sched-pop button').first();
  const key = await entry.getAttribute('data-key');
  const [id, start] = key.split('@');
  await entry.focus();
  await tab.keyboard.press('ControlOrMeta+Enter');
  await frames(tab);
  const opens = await tab.evaluate(() => window.opens);
  assert.equal(opens.length, 1, 'one open per gesture');
  assert.deepEqual({ ...opens[0], name: typeof opens[0].name }, { id, part: 'more', type: 'keydown', start: Number(start) / 60_000, name: 'string' }, 'the entry opens the event it stands for');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
