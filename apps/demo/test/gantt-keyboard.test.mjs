// Gantt keyboard paths that pointer users have on gantt.html: a link between two bars, a resize of the start edge, a
// progress change, and the baseline in a bar's accessible name. Real keyboard input in Chrome. Each saved edit is
// checked against the same edit applied in Node to a fresh store with its own autoSchedule, and against one undo.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { formatMinute } from '../../../packages/gantt/src/index.ts';
import { autoSchedule } from '../../../packages/scheduling/src/index.ts';
import { roundTo } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { calendar, fields, makeTasks, PROJECT_START } from '../src/gantt-scenario.ts';

const skip = browserSkip();

const PX_PER_DAY = 40;
const DAY = { unit: 'day' };
const tasks = makeTasks(10_000);
const byId = new Map(tasks.map((t) => [t.id, t]));
const LINK_WORDS = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };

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

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}

const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
function oracle(...writes) {
  const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  for (const w of writes) store.transact(w);
  return store.ids().map((id) => store.get(id));
}
const datesPatch = (start, end) => ({ start, end, duration: calendar.workBetween(start, end) });
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const live = (tab) => tab.locator('.fs-gantt-live').textContent();
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? null);
/** A bar's accessible name and the text of its description, as drawn. */
const named = (tab, id) =>
  tab.evaluate((id) => {
    const b = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    return { label: b.getAttribute('aria-label'), desc: document.getElementById(b.getAttribute('aria-describedby')).textContent };
  }, id);
const linkPath = (tab, id) => tab.evaluate((id) => document.querySelector(`.fs-gantt-links path[data-id="${id}"]`)?.getAttribute('d') ?? null, id);

test('keyboard link: L on a bar, ArrowUp to another bar, arrows for the type, Enter saves a drawn link; undo removes it', { skip }, async () => {
  const tab = await open();
  const source = byId.get('t14');
  const target = byId.get('t10');
  const id = `t10:${target.preds.length}`;
  const version = await tab.evaluate(() => window.store.version);
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.keyboard.press('l');
  assert.match(await live(tab), /^Linking from Renew the depot lease\. ArrowUp and ArrowDown/);
  // t13, the Plan summary, and t11 sit between t14 and t10.
  for (let k = 0; k < 4; k++) await tab.keyboard.press('ArrowUp');
  assert.equal(await focused(tab), 't10', 'focus follows the chosen bar');
  assert.equal(await live(tab), `${source.name} to ${target.name}, finish to start`);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written while choosing');
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-gantt-draft').getAttribute('d')), 'a draft line joins the two bars');
  for (const [k, type] of ['FS', 'SS', 'FF', 'SF'].entries()) {
    if (k) {
      await tab.evaluate(() => window.gantt.focusBar('t14'));
      await tab.keyboard.press('l');
      for (let j = 0; j < 4; j++) await tab.keyboard.press('ArrowUp');
      for (let j = 0; j < k; j++) await tab.keyboard.press('ArrowRight');
      assert.equal(await live(tab), `${source.name} to ${target.name}, ${LINK_WORDS[type]}`);
    }
    await tab.keyboard.press('Enter');
    const preds = [...target.preds, { source: 't14', type }];
    assert.deepEqual(await records(tab), oracle((d) => d.update('t10', { preds })), `${type} link t14 -> t10`);
    assert.equal(await live(tab), `Linked ${source.name} to ${target.name}, ${LINK_WORDS[type]}`);
    await frames(tab);
    assert.ok(await linkPath(tab, id), `link path ${id} drawn`);
    assert.ok((await named(tab, 't10')).desc.includes(`${source.name} (${LINK_WORDS[type]})`), 'the target bar describes its new predecessor');
    assert.ok((await named(tab, 't14')).desc.includes(`Followed by`) && (await named(tab, 't14')).desc.includes(`${target.name} (${LINK_WORDS[type]})`), 'the source bar describes its new successor');
    await tab.keyboard.press('ControlOrMeta+z');
    assert.deepEqual(await records(tab), tasks, 'one undo removes the link');
    await frames(tab);
    assert.equal(await linkPath(tab, id), null, 'link path gone after undo');
  }
  // ArrowLeft from finish to start wraps to start to finish.
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.keyboard.press('l');
  for (let j = 0; j < 4; j++) await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await live(tab), `${source.name} to ${target.name}, start to finish`);
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), `Cancelled, ${source.name} unchanged`);
  assert.equal(await focused(tab), 't14', 'Escape returns focus to the source bar');
  assert.deepEqual(await records(tab), tasks);
  await tab.close();
});

test('keyboard link: an existing link and a link to the task itself are refused with a reason, store unchanged', { skip }, async () => {
  const tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  // t11 -> t14 is FS already.
  await tab.evaluate(() => window.gantt.focusBar('t11'));
  await tab.keyboard.press('l');
  for (let j = 0; j < 3; j++) await tab.keyboard.press('ArrowDown');
  assert.equal(await focused(tab), 't14');
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Not saved: the link exists');
  await tab.keyboard.press('l');
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Not saved: a task cannot link to itself');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  await tab.close();
});

test('keyboard start resize: Alt+ArrowRight saves what a one-day pointer drag of the start saves, end kept; undo restores', { skip }, async () => {
  const t = byId.get('t14');
  const pointerTab = await open();
  await pointerTab.evaluate(() => window.gantt.focusBar('t14'));
  const b = await pointerTab.locator('.fs-gantt-bar[data-id="t14"]').boundingBox();
  await pointerTab.mouse.move(b.x + 2, b.y + b.height / 2);
  await pointerTab.mouse.down();
  for (let k = 1; k <= 10; k++) await pointerTab.mouse.move(b.x + 2 + (PX_PER_DAY * k) / 10, b.y + b.height / 2);
  await pointerTab.mouse.up();
  const byPointer = await records(pointerTab);
  await pointerTab.close();

  const tab = await open();
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /Alt with arrow keys changes the start/);
  await tab.keyboard.press('Alt+ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await records(tab), byPointer, 'one Alt+ArrowRight saves what a one-day pointer drag of the start saves');
  const once = calendar.next(roundTo(DAY, t.start + 1440));
  assert.deepEqual(byPointer, oracle((d) => d.update('t14', datesPatch(once, t.end))));
  assert.match(await live(tab), /^Saved Renew the depot lease, start /);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'undo restores the start');
  await tab.close();
});

test('moving a critical task announces the new project finish', { skip }, async () => {
  // t9797 ends last with t9799, which starts with it (SS); moving t9797 a day moves both and the project finish.
  const finish = (rs) => Math.max(...rs.filter((r) => r.kind !== 'summary' && r.end !== undefined).map((r) => r.end));
  const before = finish(tasks);
  assert.equal(byId.get('t9797').end, before);
  const tab = await open();
  await tab.evaluate(() => window.gantt.focusBar('t9797'));
  assert.match((await named(tab, 't9797')).label, /, critical/);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.waitForFunction(() => /project finish/.test(document.querySelector('.fs-gantt-live').textContent));
  const step = await live(tab);
  await tab.keyboard.press('Enter');
  const after = finish(await records(tab));
  assert.ok(after > before, 'the move pushed the finish');
  const moved = `, project finish from ${formatMinute(before)} to ${formatMinute(after)}`;
  assert.ok(step.endsWith(moved), `step: ${step}`);
  assert.match(await live(tab), new RegExp(`^Saved Release gate 210, .*${moved}$`));
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'undo restores the dates');
  await tab.close();
});

test('keyboard start resize without a scheduler: Alt+ArrowLeft extends the start over the weekend, the end stays; undo restores', { skip }, async () => {
  // t14 starts on a Tuesday after its predecessor finishes; autoSchedule would push an earlier start back.
  const t = byId.get('t14');
  const tab = await open('?scheduler=0');
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.keyboard.press('Enter');
  let start = t.start;
  for (let k = 0; k < 3; k++) {
    await tab.keyboard.press('Alt+ArrowLeft');
    let edge = roundTo(DAY, start);
    let next = start;
    while (next === start) next = calendar.next((edge -= 1440));
    start = next;
  }
  assert.equal(await live(tab), `start ${formatMinute(start)}, duration ${calendar.workBetween(start, t.end) / 480}d`, 'a start resize names the start');
  assert.equal(new Date(start * 60_000).getUTCDay(), 4, 'three working days before a Tuesday is the Thursday before, over the weekend');
  assert.equal(calendar.next(start), start, 'the start is a working minute');
  await tab.keyboard.press('Enter');
  const got = (await records(tab)).find((r) => r.id === 't14');
  assert.equal(got.end, t.end, 'end unchanged');
  const { end, ...rest } = t;
  assert.deepEqual(got, { ...rest, start, end, duration: calendar.workBetween(start, t.end) });
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'undo restores the start');
  assert.equal(await focused(tab), 't14', 'focus stays on the bar');
  await tab.close();
});

test('keyboard progress: P on a task bar, arrows step it, Enter stores it, Escape cancels; undo restores', { skip }, async () => {
  const tab = await open();
  const t = byId.get('t6');
  const version = await tab.evaluate(() => window.store.version);
  await tab.evaluate(() => window.gantt.focusBar('t6'));
  await tab.keyboard.press('p');
  assert.match(await live(tab), new RegExp(`^Changing progress of Pour foundation, ${Math.round(t.progress * 100)}%\\. Arrow keys`));
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Shift+ArrowLeft');
  const want = Math.round((t.progress + 0.29) * 100) / 100;
  assert.equal(await live(tab), `${Math.round(want * 100)}%`);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-id="t6"] .fs-gantt-progress').style.width), `${want * 100}%`, 'the bar shows the progress being set');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written before Enter');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await records(tab), oracle((d) => d.update('t6', { progress: want })));
  assert.equal(await live(tab), `Saved Pour foundation, progress ${Math.round(want * 100)}%`);
  assert.equal(await focused(tab), 't6', 'focus stays on the bar');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'undo restores the progress');

  await tab.keyboard.press('p');
  for (let k = 0; k < 12; k++) await tab.keyboard.press('ArrowRight');
  assert.equal(await live(tab), '100%', 'stops at 100%');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Cancelled, Pour foundation unchanged');
  assert.deepEqual(await records(tab), tasks);
  await tab.close();
});

test('a bar with a baseline names the baseline dates; one without names none', { skip }, async () => {
  const tab = await open();
  const withBase = byId.get('t13');
  const without = byId.get('t11');
  await tab.evaluate(() => window.gantt.focusBar('t13'));
  await frames(tab);
  const { label } = await named(tab, 't13');
  assert.ok(label.includes(`, baseline ${formatMinute(withBase.baseStart)} to ${formatMinute(withBase.baseEnd)}`), label);
  assert.ok(!(await named(tab, 't11')).label.includes('baseline'), `t11 has no baseline: ${without.baseStart}`);
  await tab.evaluate(() => window.store.transact((d) => d.update('t13', (r) => ({ ...r, baseStart: r.baseStart - 1440 }))));
  await frames(tab);
  assert.ok((await named(tab, 't13')).label.includes(`, baseline ${formatMinute(withBase.baseStart - 1440)} to `), 'the name follows a baseline edit');
  await tab.close();
});

test('keyboard: a move that breaks an SNLT asks on Cancel; Escape writes nothing; a choice still refused is off; Remove saves in one undo', { skip }, async () => {
  const tab = await open('?conflictChoices');
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: r.start } })), { origin: 'load' }));
  const loaded = await records(tab);
  const version = await tab.evaluate(() => window.store.version);
  const dialog = tab.locator('[role=alertdialog]');
  const move = async () => {
    await tab.evaluate(() => window.gantt.focusBar('t4'));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    await dialog.waitFor();
  };
  await move();
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Cancel', 'Cancel, the choice that writes nothing, has the focus');
  assert.equal(await tab.locator('.fs-gantt-badge:not([hidden])').textContent(), 'Not saved: conflicts with Pour foundation');
  await tab.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await tab.evaluate(() => window.store.version), version, 'Escape writes nothing');
  assert.equal(await focused(tab), 't4', 'focus is back on the bar');

  // A scheduler that refuses any write moving t6's constraint: that choice is off, and Tab skips it.
  await tab.evaluate(() => {
    const scheduler = window.ganttOptions.scheduler;
    const preview = scheduler.preview.bind(scheduler);
    const date = window.store.get('t6').constraint.date;
    scheduler.preview = (write) => {
      let moved = false;
      const result = preview((d) =>
        write({
          get: d.get,
          update(id, patch) {
            d.update(id, patch);
            if (d.get('t6').constraint && d.get('t6').constraint.date !== date) moved = true;
          },
        }),
      );
      return moved ? { ok: false, refusal: { kind: 'conflict', conflicts: [{ task: 't6', violated: { kind: 'constraint' }, by: { kind: 'link', link: 't6:0' } }] } } : result;
    };
  });
  await move();
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].map((b) => [b.textContent, b.disabled])), [
    ['Remove the constraint', false],
    ['Move the constraint to the new date', true],
    ['Cancel', false],
  ]);
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Remove the constraint');
  await tab.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
  const got = await records(tab);
  const t4 = got.find((r) => r.id === 't4');
  assert.ok(t4.start > byId.get('t4').start, 't4 moved');
  const store = createStore({ getId: (r) => r.id, records: loaded });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact((d) => {
    d.update('t4', datesPatch(t4.start, t4.end));
    d.update('t6', ({ constraint, ...r }) => r);
  });
  assert.deepEqual(got, store.ids().map((id) => store.get(id)), 'the move and the removed constraint, scheduled');
  assert.equal(await focused(tab), 't4', 'focus is back on the bar');
  assert.match(await live(tab), /^Saved Order glazing panels, /);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), loaded, 'one undo reverts both');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false);
  await tab.close();
});

/** Loads an SNLT on t6 at its own start (not undoable): any push of t6 breaks it. */
const pinT6 = (tab) => tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: r.start } })), { origin: 'load' }));
/** A store holding `loaded`, under the page's autoSchedule, with `write` applied as one user transaction. */
const scheduled = (loaded, write) => {
  const store = createStore({ getId: (r) => r.id, records: loaded });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact(write);
  return store.ids().map((id) => store.get(id));
};

test('keyboard link: a link that pushes a task past its SNLT asks with conflictChoices; Remove saves the link and the removal in one undo', { skip }, async () => {
  const tab = await open('?conflictChoices');
  await pinT6(tab);
  const loaded = await records(tab);
  // t7 ends after t6 starts: t7 -> t6 finish to start pushes t6 past its SNLT.
  await tab.evaluate(() => window.gantt.focusBar('t7'));
  await tab.keyboard.press('l');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focused(tab), 't6');
  await tab.keyboard.press('Enter');
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  assert.equal(await live(tab), 'Not saved: conflicts with Pour foundation');
  await dialog.getByRole('button', { name: 'Remove the constraint' }).click();
  await dialog.waitFor({ state: 'detached' });
  const preds = [...byId.get('t6').preds, { source: 't7', type: 'FS' }];
  assert.deepEqual(await records(tab), scheduled(loaded, (d) => d.update('t6', ({ constraint, ...r }) => ({ ...r, preds }))), 'the link and the removed constraint, scheduled');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), loaded, 'one undo reverts both');
  await tab.close();
});

test('grid date cell: a start typed past the SNLT asks with conflictChoices; Move saves the start and the constraint in one undo', { skip }, async () => {
  // ?create edits Start through the time editor.
  const tab = await open('?create&conflictChoices');
  await pinT6(tab);
  const loaded = await records(tab);
  const version = await tab.evaluate(() => window.store.version);
  const t = byId.get('t6');
  const start = calendar.next(t.start + 4 * 1440);
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Pour foundation")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid-editor input').fill(new Date(start * 60_000).toISOString().slice(0, 16));
  await tab.keyboard.press('Enter');
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written while asking');
  assert.equal(await tab.locator('.fs-grid-edit-msg').textContent(), 'Not saved: conflicts with Pour foundation', 'the cell says why');
  await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await records(tab), scheduled(loaded, (d) => d.update('t6', (r) => ({ ...r, start, constraint: { type: 'SNLT', date: start } }))), 'the typed start and the moved constraint, scheduled');
  assert.match(await live(tab), /^Saved Pour foundation, start /);
  await tab.keyboard.press('Escape');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), loaded, 'one undo reverts both');
  await tab.close();
});

test('a keyboard move of a childless dated summary, which schedules as a task, announces the new project finish', { skip }, async () => {
  const finish = Math.max(...tasks.filter((r) => r.kind !== 'summary').map((r) => r.end));
  const tab = await open();
  // Ends a day after every task: the project finish is its end.
  const end = calendar.add(finish, 480);
  await tab.evaluate(([start, end]) => window.store.transact((d) => d.add({ id: 'closeout', name: 'Closeout', kind: 'summary', start, end }), { origin: 'load' }), [calendar.add(end, -480), end]);
  await tab.evaluate(() => window.gantt.focusBar('closeout'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.waitForFunction(() => /project finish/.test(document.querySelector('.fs-gantt-live').textContent));
  await tab.keyboard.press('Enter');
  const after = (await records(tab)).find((r) => r.id === 'closeout').end;
  assert.ok(after > end, 'the summary moved');
  assert.match(await live(tab), new RegExp(`^Saved Closeout, .*, project finish from ${formatMinute(end)} to ${formatMinute(after)}$`));
  await tab.close();
});

test('grid date cell: Cancel keeps the editor and its note; Move closes it on the saved start', { skip }, async () => {
  const tab = await open('?create&conflictChoices');
  await pinT6(tab);
  const start = calendar.next(byId.get('t6').start + 4 * 1440);
  const cell = tab.locator('.fs-grid-body [role=row]:has(span:text-is("Pour foundation")) [aria-colindex="2"]');
  const was = await cell.textContent();
  await cell.click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid-editor input').fill(new Date(start * 60_000).toISOString().slice(0, 16));
  await tab.keyboard.press('Enter');
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await tab.locator('.fs-grid-edit-msg').textContent(), 'Not saved: conflicts with Pour foundation', 'Cancel keeps the note');
  assert.equal(await tab.locator('.fs-grid-editor').count(), 1, 'and the editor');
  await tab.keyboard.press('Enter');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal((await records(tab)).find((r) => r.id === 't6').start, start, 'saved');
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0, 'the editor closed');
  assert.notEqual(await cell.textContent(), was, 'the cell shows the saved start');
  await tab.close();
});

test('grid date cell: a choice the store refuses keeps the editor', { skip }, async () => {
  const tab = await open('?create&conflictChoices');
  await pinT6(tab);
  const t = byId.get('t6');
  const start = calendar.next(t.start + 4 * 1440);
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Pour foundation")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid-editor input').fill(new Date(start * 60_000).toISOString().slice(0, 16));
  await tab.keyboard.press('Enter');
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  // While it asks, a load adds a successor of t6 held at t6's end by an MSO: any later t6 now pushes it off its date.
  const at = calendar.next(t.end);
  await tab.evaluate(([start, end]) => window.store.transact((d) => d.add({ id: 'hold', name: 'Hold', kind: 'task', start, end, duration: 480, preds: [{ source: 't6', type: 'FS' }], constraint: { type: 'MSO', date: start } }), { origin: 'load' }), [at, calendar.add(at, 480)]);
  const loaded = await records(tab);
  await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).click();
  assert.match(await live(tab), /^Not saved: conflicts with /);
  assert.deepEqual(await records(tab), loaded, 'nothing written');
  assert.equal(await tab.locator('.fs-grid-editor').count(), 1, 'the editor stays');
  await tab.close();
});
