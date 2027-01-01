// The Gantt's task detail dialog on test/gantt-fixture (`?editor`): F2 on a bar, a double click on one and
// `openEditor(id)` open the name, dates, length, progress, constraint and predecessors of one task in a modal
// dialog, and typing there writes them with no drag at all (WCAG 2.5.7). Save goes through the same path as a drop,
// so one transaction and one undo step cover the task and everything the scheduler moved with it, and `readOnly`,
// `canDrop` and the column's own refusals hold. `fill` on an input stands for typing it, as the other editor checks
// do: the native control takes a different key sequence in each browser. Builds the fixture into a temp dir. Needs
// Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

async function open(query = '', page = 'case=constraints&ids&editor', context = undefined) {
  const tab = await (context ?? browser).newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  // The tab the keys go to: without this a page made after another closed can stay behind, and `focus()` does nothing.
  await tab.bringToFront();
  await tab.goto(`${base}?${page}${query}`);
  await tab.waitForFunction(() => { const w = window.shadow ?? document; return window.gantt && w.querySelector('.fs-gantt') && !w.querySelector('.fs-gantt-right[aria-busy]'); });
  await tab.evaluate(() => {
    window.txs = [];
    const changed = (c) => Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort();
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: changed(c) }))));
  });
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const dialog = (tab) =>
  tab.evaluate(() => {
    // Inside a shadow root the dialog is in the root, and `document.activeElement` answers the host, not the control.
    const where = window.shadow ?? document;
    const d = where.querySelector('dialog[open]');
    if (!d) return null;
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return {
      modal: d.matches(':modal'),
      heading: d.querySelector('h2')?.textContent,
      named: d.querySelector('h2')?.id === d.getAttribute('aria-labelledby'),
      // The label element wraps its control, so a select's own option text is in its `textContent`: read the caption.
      fields: [...d.querySelectorAll('input,select')].map((c) => [c.getAttribute('aria-label') ?? c.labels?.[0]?.querySelector('.fs-label')?.textContent, c.value]),
      buttons: [...d.querySelectorAll('button')].filter((b) => b.textContent).map((b) => b.textContent),
      error: d.querySelector('[role=alert]').textContent,
      inside: d.contains(active),
    };
  });
/** In the dialog alone: the task grid's own column headers carry the same names. */
const field = (tab, name) => tab.locator('dialog[open]').getByLabel(name, { exact: true });
const save = (tab) => tab.locator('dialog[open]').getByRole('button', { name: 'Save', exact: true }).click();
/** Gone from the page, not only closed: the Gantt takes its dialog away as it ends the edit. */
const gone = (tab) => tab.waitForSelector('dialog.fs-gantt-editor', { state: 'detached' });
const bar = (tab, id) => tab.locator(`.fs-gantt-bar[data-id="${id}"]`);
const state = (tab, id) => tab.evaluate((i) => ({ txs: window.txs, record: window.store.get(i), live: (window.shadow ?? document).querySelector('.fs-gantt-live').textContent }), id);

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

test('a double click on a bar opens every field the Gantt maps, and a name and a length save in one transaction', { skip }, async () => {
  const tab = await open();
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  assert.deepEqual(await dialog(tab), {
    modal: true,
    heading: 'Edit Task A',
    named: true,
    fields: [
      ['Name', 'Task A'],
      ['Dates start', '2026-11-02T08:00'],
      ['Dates end', '2026-11-02T17:00'],
      ['Duration', '1d'],
      ['Progress (%)', ''],
      ['Constraint', ''],
      ['Predecessors', ''],
    ],
    buttons: ['Cancel', 'Save'],
    error: '',
    inside: true,
  });
  assert.deepEqual(await axe(tab), [], 'axe with the dialog open');

  await field(tab, 'Name').fill('Survey');
  await field(tab, 'Duration').fill('2d');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'A');
  // One transaction: the task and the successors `autoSchedule` moved with it, so one undo puts them all back.
  assert.equal(s.txs.length, 1, 'one transaction');
  assert.deepEqual(s.txs[0][0], { id: 'A', keys: ['duration', 'end', 'name'] }, 'the task took both typed fields');
  assert.deepEqual([s.record.name, s.record.duration], ['Survey', 960]);
  assert.ok(s.txs[0].length > 1, 'the successors moved in the same transaction');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), s.txs[0].length, 'one undo step');
  assert.equal((await state(tab, 'A')).record.name, 'Task A');
  await close(tab);
});

test('the constraint and predecessor fields write through the same path, and a refused link keeps the dialog open', { skip }, async () => {
  const tab = await open();
  await bar(tab, 'B').dblclick();
  await tab.waitForSelector('dialog[open]');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelector('dialog[open] select').options].map((o) => o.textContent), []), [
    'None',
    'as soon as possible',
    'as late as possible',
    'start no earlier than',
    'start no later than',
    'finish no earlier than',
    'finish no later than',
    'must start on',
    'must finish on',
  ]);
  assert.equal(await field(tab, 'Predecessors').inputValue(), 'A', 'the column text, not a second way of naming tasks');

  // A link to the task itself is the column's own refusal: the dialog shows it and stays open with what was typed.
  await field(tab, 'Predecessors').fill('B');
  await save(tab);
  assert.deepEqual([(await dialog(tab)).error, await tab.evaluate(() => window.txs.length)], ['Not saved: a task cannot link to itself', 0]);

  // A dated constraint: the type brings its own date field, which is empty until it is typed.
  await field(tab, 'Predecessors').fill('A');
  await tab.locator('dialog[open] select').selectOption('SNET');
  await field(tab, 'Constraint date').fill('2026-11-04T08:00');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'B');
  assert.deepEqual(s.record.constraint, { type: 'SNET', date: await tab.evaluate(() => window.store.get('B').start) }, 'held at the date it was given');
  assert.equal(s.txs.length, 1, 'one transaction');
  await close(tab);
});

test('the second constraint is edited beside the first, and a save that leaves it alone keeps it', { skip }, async () => {
  const tab = await open('&second');
  const show = async () => (await bar(tab, 'B').dblclick(), await tab.waitForSelector('dialog[open]'));
  await show();
  const second = tab.locator('dialog[open] select[name=secondConstraint]');
  assert.deepEqual(await second.locator('option').allTextContents(), ['None', 'start no earlier than', 'start no later than', 'finish no earlier than', 'finish no later than', 'must start on', 'must finish on']);
  await tab.locator('dialog[open] select[name=constraint]').selectOption('SNET');
  await field(tab, 'Constraint date').fill('2026-11-04T08:00');
  await second.selectOption('FNLT');
  await field(tab, 'Second constraint date').fill('2026-11-27T17:00');
  await save(tab);
  await gone(tab);
  let s = await state(tab, 'B');
  assert.deepEqual([s.record.constraint.type, s.record.limit.type, new Date(s.record.limit.date * 60000).toISOString()], ['SNET', 'FNLT', '2026-11-27T17:00:00.000Z']);
  assert.equal(s.txs.length, 1, 'one transaction holds both');

  await show();
  await field(tab, 'Name').fill('Renamed');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'B');
  assert.deepEqual(s.txs[1], [{ id: 'B', keys: ['name'] }]);

  await show();
  await second.selectOption('');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'B');
  assert.deepEqual(['limit' in s.record, s.record.constraint.type], [false, 'SNET']);
  await close(tab);
});

test('F2 opens the dialog, Escape closes it with no write, and focus goes back to the bar', { skip }, async () => {
  const tab = await open();
  await bar(tab, 'A').focus();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  assert.equal((await dialog(tab)).heading, 'Edit Task A');
  await tab.keyboard.press('Escape');
  await gone(tab);
  assert.deepEqual(await tab.evaluate(() => [window.txs.length, document.activeElement?.dataset.id]), [0, 'A'], 'nothing written, focus back on the bar');

  // The whole edit by keys alone: F2, type, Tab to Save, Enter.
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Name').fill('Dig');
  await tab.locator('dialog[open]').getByRole('button', { name: 'Save', exact: true }).press('Enter');
  await gone(tab);
  assert.deepEqual([(await state(tab, 'A')).record.name, await tab.evaluate(() => window.txs.length)], ['Dig', 1]);

  // Opened and saved with nothing touched: no write at all, and the dialog closes.
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  await save(tab);
  await gone(tab);
  assert.equal(await tab.evaluate(() => window.txs.length), 1, 'the untouched save wrote nothing');
  await close(tab);
});

test('a locked task opens none and F2 says why, and a save canDrop refuses stays open with the reason', { skip }, async () => {
  const locked = await open('&lock=A');
  await bar(locked, 'A').dblclick();
  assert.equal(await dialog(locked), null, 'no dialog on a locked task');
  await bar(locked, 'A').focus();
  await locked.keyboard.press('F2');
  assert.deepEqual([await dialog(locked), (await state(locked, 'A')).live], [null, 'Task A is read only'], 'F2 says why');
  await close(locked);

  // `?block=<wall minute>`: every range starting at or after Thursday is refused.
  const start = await (async () => {
    const t = await open();
    const m = await t.evaluate(() => window.store.get('D').start);
    await t.close();
    return m;
  })();
  const blocked = await open(`&block=${start}`);
  await bar(blocked, 'A').dblclick();
  await blocked.waitForSelector('dialog[open]');
  await field(blocked, 'Dates start').fill('2026-11-06T08:00');
  await field(blocked, 'Dates end').fill('2026-11-06T17:00');
  await save(blocked);
  assert.deepEqual([(await dialog(blocked)).error, await blocked.evaluate(() => window.txs.length)], ['Task A cannot go here', 0], 'open with the reason, nothing written');
  // The same dialog still saves a place `canDrop` allows.
  await field(blocked, 'Dates start').fill('2026-11-03T08:00');
  await field(blocked, 'Dates end').fill('2026-11-03T17:00');
  await save(blocked);
  await gone(blocked);
  assert.equal(await blocked.evaluate(() => window.txs.length), 1);
  await close(blocked);
});

test('openEditor dates a task that has no bar, and the length a drop would give it comes with the start', { skip }, async () => {
  const tab = await open('', 'case=unscheduled&ids&editor&defaultDuration=480');
  assert.equal(await bar(tab, 'N').count(), 0, 'no dates, so no bar to double click');
  assert.equal(await tab.evaluate(() => window.gantt.openEditor('N')), true);
  await tab.waitForSelector('dialog[open]');
  const shown = await dialog(tab);
  assert.deepEqual([shown.heading, shown.fields.map(([name]) => name)], ['Edit Task N', ['Name', 'Dates start', 'Dates end', 'Duration', 'Progress (%)', 'Constraint', 'Predecessors']]);
  assert.deepEqual(shown.fields.slice(1, 4).map(([, v]) => v), ['', '', ''], 'nothing to show for a task with no dates');

  await field(tab, 'Dates start').fill('2026-11-04T08:00');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'N');
  assert.equal(s.record.duration, 480, 'the default length, as a drop onto the chart gives');
  assert.equal(await bar(tab, 'N').count(), 1, 'drawn now');
  assert.equal(s.txs.length, 1, 'one transaction');
  await close(tab);
});

test('an app editor replaces the body of the dialog and keeps its title, buttons and save', { skip }, async () => {
  const tab = await open('', 'case=constraints&ids&editor=app');
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  assert.deepEqual(await dialog(tab), {
    modal: true,
    heading: 'Edit Task A',
    named: true,
    fields: [['Task name', 'Task A']],
    buttons: ['Cancel', 'Save'],
    error: '',
    inside: true,
  });
  await field(tab, 'Task name').fill('Scope');
  await save(tab);
  await gone(tab);
  assert.deepEqual([(await state(tab, 'A')).record.name, await tab.evaluate(() => window.txs.length)], ['Scope', 1]);
  await close(tab);
});

test('the dialog opens, saves and gives the focus back inside a shadow root and in a right-to-left box', { skip }, async (t) => {
  for (const [where, query] of [['a shadow root', '&shadow'], ['right to left', '&rtl']]) {
    const tab = await open(query);
    await bar(tab, 'A').focus();
    await tab.keyboard.press('F2');
    await tab.waitForSelector('dialog[open]');
    const shown = await dialog(tab);
    assert.deepEqual([shown.heading, shown.inside, shown.fields[0]], ['Edit Task A', true, ['Name', 'Task A']], where);
    await field(tab, 'Name').fill('Pour');
    await save(tab);
    await gone(tab);
    const s = await state(tab, 'A');
    assert.deepEqual([s.record.name, s.txs.length], ['Pour', 1], where);
    assert.equal(await tab.evaluate(() => (window.shadow ?? document).activeElement?.dataset.id), 'A', `${where}: focus back on the bar`);
    await close(tab);
  }
});

test('a double tap opens the dialog on a touch screen', { skip: skip || browserName() !== 'chromium' }, async () => {
  // Chrome alone, through its own touch emulation, as the other finger checks are (grid-touch.test.mjs): Playwright's
  // Firefox emulates no touch, and its WebKit never raises a tap's `detail` past 1, so two taps fire no `dblclick`.
  const tab = await open();
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const box = await bar(tab, 'A').boundingBox();
  // Near the top edge: on a finger screen the progress grip is 24 px and covers the middle of a day-wide bar, as it
  // does for the split a double tap makes there. Pointing at the bar itself is what the gesture needs.
  const at = { x: box.x + box.width / 2, y: box.y + 2 };
  for (let i = 0; i < 2; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await tab.waitForSelector('dialog[open]');
  assert.equal((await dialog(tab)).heading, 'Edit Task A');
  await tab.keyboard.press('Escape');
  await gone(tab);
  await close(tab);
});

/** Writes `patch` on `id` straight to the store and forgets the transaction, so a check starts from a known record. */
const seed = async (tab, id, patch) => {
  await tab.evaluate(([i, p]) => window.store.transact((d) => d.update(i, (r) => ({ ...r, ...p }))), [id, patch]);
  await tab.evaluate(() => void (window.txs = []));
};

test('a save with nothing typed writes nothing, whatever the fields round off to show', { skip }, async () => {
  // A third done: the field shows 33, and reading 33 back would write 0.33 over a value nobody touched. The length
  // is checked beside it, as the only other field whose text is shorter than its value.
  const tab = await open('&manual');
  await seed(tab, 'A', { progress: 1 / 3, duration: 158 });
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  const shown = await dialog(tab);
  assert.deepEqual([shown.fields[3], shown.fields[4]], [['Duration', '2h 38m'], ['Progress (%)', '33']], 'rounded to show');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'A');
  assert.deepEqual([s.txs, s.record.progress, s.record.duration], [[], 1 / 3, 158], 'nothing written, the value whole');

  // Typing the same text again is still no change; typing another writes that one.
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Progress (%)').fill('33');
  await save(tab);
  await gone(tab);
  assert.deepEqual((await state(tab, 'A')).txs, [], 'the same text wrote nothing');
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Progress (%)').fill('50');
  await save(tab);
  await gone(tab);
  assert.deepEqual((await state(tab, 'A')).txs, [[{ id: 'A', keys: ['progress'] }]], 'a new text wrote the progress');
  await close(tab);
});

test('a summary has no date, length or progress field, and a rename writes its name alone', { skip }, async () => {
  // Without `autoSchedule` a summary's bar is rolled up from its children (`summaryDates: 'rollup'`), and those dates
  // are not its record's. A drag does not write them either: it moves the children.
  const tab = await open('', 'case=tree&ids&editor&manual');
  // The child moved, so the summary's bar is a week past the dates its own record holds.
  const held = await tab.evaluate(() => window.store.get('P'));
  await seed(tab, 'X', { start: held.start + 7 * 1440, end: held.end + 7 * 1440 });
  await bar(tab, 'P').dblclick();
  await tab.waitForSelector('dialog[open]');
  const shown = await dialog(tab);
  assert.deepEqual([shown.heading, shown.fields.map(([name]) => name)], ['Edit Project P', ['Name', 'Predecessors']]);
  await save(tab);
  await gone(tab);
  assert.deepEqual((await state(tab, 'P')).txs, [], 'an untouched summary wrote nothing');
  assert.deepEqual(await tab.evaluate(() => [window.store.get('P').start, window.store.get('P').end]), [held.start, held.end], 'the rolled-up dates stayed out of the record');

  await bar(tab, 'P').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Name').fill('Phase one');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'P');
  assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 'P', keys: ['name'] }]], held.start, held.end], 'the name alone');
  await close(tab);
});

test('without autoSchedule the dialog writes the fields that were typed, as the grid cells of the same fields do', { skip }, async () => {
  // `durationColumn.set` writes the length field alone and a time column writes its own date; the scheduler, where
  // there is one, moves the rest. The dialog takes the same rule, so a cell edit and a dialog edit agree.
  const tab = await open('&manual');
  const was = await tab.evaluate(() => window.store.get('A'));

  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Duration').fill('2d');
  await save(tab);
  await gone(tab);
  let s = await state(tab, 'A');
  assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 'A', keys: ['duration'] }]], was.start, was.end], 'the length alone');

  await seed(tab, 'A', was);
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Dates end').fill('2026-11-03T17:00');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'A');
  assert.deepEqual([s.txs, s.record.start, s.record.duration], [[[{ id: 'A', keys: ['end'] }]], was.start, was.duration], 'the end alone');

  // Both in one save: both are written, and the end wins where the bar is drawn (readSpans reads the stored end).
  await seed(tab, 'A', was);
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Dates end').fill('2026-11-04T17:00');
  await field(tab, 'Duration').fill('3d');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'A');
  assert.deepEqual([s.txs, s.record.duration], [[[{ id: 'A', keys: ['duration', 'end'] }]], 1440], 'both as typed');
  await close(tab);
});

test('a store change while the dialog is open keeps every field the user did not type', { skip }, async () => {
  const tab = await open('&manual');
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  // A remote edit lands on the task being edited: the dialog's times are the ones it opened on.
  const moved = await tab.evaluate(() => {
    window.store.transact((d) => d.update('A', (r) => ({ ...r, end: r.end + 1440, progress: 0.5 })));
    window.txs = [];
    return window.store.get('A').end;
  });
  await field(tab, 'Name').fill('Survey');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'A');
  assert.deepEqual([s.txs, s.record.end, s.record.progress, s.record.name], [[[{ id: 'A', keys: ['name'] }]], moved, 0.5, 'Survey'], 'the name alone, the remote edit kept');
  await close(tab);
});

/** Whether the record still holds `key` at all, which a cleared field must not. */
const holds = (tab, id, key) => tab.evaluate(([i, k]) => Object.hasOwn(window.store.get(i), k), [id, key]);

test('a cleared field leaves the record without that key, as the same grid cell edit leaves it', { skip }, async () => {
  const tab = await open('&manual');
  // A constraint taken off. The dialog used to close as if it had saved, because a write that clears removes the key
  // and the draft was spread over the record, which put the old value straight back.
  await bar(tab, 'C').dblclick();
  await tab.waitForSelector('dialog[open]');
  await tab.locator('dialog[open] select').selectOption({ label: 'None' });
  await save(tab);
  await gone(tab);
  let s = await state(tab, 'C');
  assert.deepEqual([s.txs, await holds(tab, 'C', 'constraint')], [[[{ id: 'C', keys: ['constraint'] }]], false], 'the constraint key is gone');

  // The same for a progress emptied, a value the record holds as a number.
  await seed(tab, 'A', { progress: 0.5 });
  await bar(tab, 'A').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Progress (%)').fill('');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'A');
  assert.deepEqual([s.txs, await holds(tab, 'A', 'progress')], [[[{ id: 'A', keys: ['progress'] }]], false], 'the progress key is gone');
  await close(tab);
});

test('a field read through an accessor pair writes its own key and keeps what else that key holds', { skip }, async () => {
  // `nestedpreds` keeps the links at `dep.blocks`, beside a `dep.tag` the app owns.
  const tab = await open('', 'case=nestedpreds&ids&editor&manual');
  await bar(tab, 'B').dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Predecessors').fill('');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'B');
  assert.deepEqual([s.txs, s.record.dep], [[[{ id: 'B', keys: ['dep'] }]], { tag: 'b', blocks: [] }], 'the links went, the tag stayed');
  await close(tab);
});

test('a constraint type change keeps the date on screen when the task holds dates alone', { skip }, async () => {
  // A date-only field shows an inclusive finish date a day before the minute it stands for. Reading the field back
  // the way a start type reads it stepped the date back a day on every change to a finish type.
  const tab = await open('', 'case=segmentdays&ids&editor&manual');
  await tab.locator('.fs-gantt-bar[data-id=P]').focus();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  await tab.locator('dialog[open] select').selectOption('SNET');
  await field(tab, 'Constraint date').fill('2026-11-16');
  for (const type of ['FNET', 'FNLT', 'MSO', 'MFO', 'SNLT']) {
    await tab.locator('dialog[open] select').selectOption(type);
    assert.equal(await field(tab, 'Constraint date').inputValue(), '2026-11-16', `${type} keeps the date`);
  }
  await tab.locator('dialog[open] select').selectOption('MFO');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'P');
  // A finish on the 16th is the end of that day, the minute after the last of it.
  assert.equal(s.record.constraint.type, 'MFO');
  assert.equal(await tab.evaluate((m) => new Date(m * 60000).toISOString(), s.record.constraint.date), '2026-11-17T00:00:00.000Z');
  await close(tab);
});
