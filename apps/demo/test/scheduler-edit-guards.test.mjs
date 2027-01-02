// The scheduler's `readOnly` and `canDrop`: the shared rules of edit-guards.mjs on the scheduler page, then the rules
// only this view has. Real mouse and keyboard input on `?events=60`, whose anchor week holds a handful of events in
// known slots: `e6` (Kickoff) and `e4` (Monthly demo) each sit alone, so each is drawn as one full-width box.
// `?block=` counts wall-clock minutes, as `DropPlace` does; the value below is one minute past `e4`'s own start, so
// its own place stays allowed and anything later is refused. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { editGuards } from './edit-guards.mjs';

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

async function open(query = '', page = 'events=60') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const box = (id) => `.fs-sched-ev[data-key^="${id}@"]`;

editGuards({
  test,
  skip,
  open,
  view: {
    name: 'Scheduler',
    engine: 'scheduler',
    ids: { locked: 'e6', free: 'e4' },
    at: box,
    // The two resize edges, which the lock turns off with one CSS rule rather than a guard at each of the six places
    // a handle is appended. They are in the box from the start, so nothing has to be done to bring them out.
    handles: (id) => {
      const el = document.querySelector(`.fs-sched-ev[data-key^="${id}@"]`);
      if (!el) return -1;
      return [...el.querySelectorAll('.fs-sched-rs')].filter((h) => getComputedStyle(h).display !== 'none').length;
    },
    // Up the column is earlier, which `?block` leaves allowed; down is later, which it refuses.
    drag: { dx: 0, dy: -60 },
    keys: { start: 'Enter', step: 'ArrowDown', commit: 'Enter' },
    live: '.fs-sched-sr[role=status]',
    says: { locked: /Kickoff is read only/, blocked: /Monthly demo cannot go here/ },
    // The preview of a move is one ghost box, dashed when the place is refused, as a blocked span already drew it.
    refused: () => document.querySelector('.fs-sched-ghost[data-refused]') !== null,
    block: { query: 'block=29562436', drag: { dx: 0, dy: 60 } },
  },
});

test('Scheduler read-only: the option and a read-only group both lock, and the option alone leaves the group list out', { skip }, async () => {
  const tab = await open('?lock=e6');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-groups').length), 0, 'no group list: the lock came from the option');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-ev[data-key^="e6@"]').dataset.readOnly), '', 'the locked event is marked');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-ev[data-key^="e4@"]').dataset.readOnly), undefined, 'the free one is not');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Scheduler read-only: a locked event is selectable, reports its open, and is not disabled to a screen reader', { skip }, async () => {
  const tab = await open('?lock=e6', 'events=60&open');
  const b = tab.locator(box('e6')).first();
  assert.equal(await b.getAttribute('aria-disabled'), null, 'not announced as disabled');
  assert.equal(await b.getAttribute('disabled'), null, 'and not a disabled button');
  await b.focus();
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.scheduler.getSelection()), ['e6'], 'Space still selects it');
  await b.dblclick();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.opens.map((o) => o.id)), ['e6'], 'and the open is reported to the app');
  // The scheduler's own editor is an edit surface, so the lock keeps it shut, as a read-only group always has. An
  // app that wants a locked record readable draws its own from `onOpen`, which is reported either way.
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-editor').length), 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Scheduler read-only: `readOnly: true` makes no new event either', { skip }, async () => {
  const at = () => ({ start: window.store.get('e4').start, end: window.store.get('e4').end, allDay: false });
  const locked = await open('?lock=all');
  assert.equal(await locked.evaluate(() => window.scheduler.createEvent({ start: window.store.get('e4').start, end: window.store.get('e4').end, allDay: false })), false, 'createEvent is refused');
  assert.equal(await locked.evaluate(() => document.querySelectorAll('.fs-sched-editor').length), 0, 'and no editor for a new event opened');

  // The same call with nothing locked opens the new event's editor, so the refusal is the lock's doing and not a
  // missing `create`: a locked whole view has no record to ask a function about, so `true` alone decides this one.
  const free = await open('');
  assert.equal(await free.evaluate(() => window.scheduler.createEvent({ start: window.store.get('e4').start, end: window.store.get('e4').end, allDay: false })), true);
  assert.equal(await free.evaluate(() => document.querySelectorAll('.fs-sched-editor').length), 1);
  assert.deepEqual(locked.errors, []);
  assert.deepEqual(free.errors, []);
  void at;
  await locked.close();
  await free.close();
});

test('Scheduler read-only: `readOnly: true` offers no new event, by button or key', { skip }, async () => {
  const offers = async (query) => {
    const tab = await open(query);
    const buttons = await tab.getByRole('button', { name: 'New event' }).count();
    const help = await tab.evaluate(() => document.querySelector('[id^="fs-sched-help"]').textContent);
    await tab.focus('.fs-sched-slot');
    await tab.keyboard.press('Enter');
    await frames(tab);
    const said = await tab.locator('.fs-sched-sr[role=status]').textContent();
    await tab.keyboard.press('Escape');
    assert.deepEqual(tab.errors, []);
    await tab.close();
    return { buttons, creates: /new event|create/i.test(help), started: /new event/i.test(said) };
  };
  assert.deepEqual(await offers('?lock=all'), { buttons: 0, creates: false, started: false });
  assert.deepEqual(await offers('?lock=e6'), { buttons: 1, creates: true, started: true }, 'a lock on records leaves it');
});
