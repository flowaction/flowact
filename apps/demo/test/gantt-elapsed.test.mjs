// Elapsed task lengths on gantt.html?elapsed: the Duration column shows and takes Microsoft Project's elapsed
// notation (1ed, 24eh), a typed elapsed length writes the unit field with the length and a typed work length writes it
// back, one undo returns both, copy and the csv export carry the text the cell shows, and with no unit field mapped
// (?elapsed=noUnit) the column refuses the elapsed length and writes nothing. A bar's accessible name says the clock
// length rather than three 8-hour days, and under ?hide it says how much of the task's own time the axis folds away.
// Builds the demo first. Runs in Chrome, Firefox and WebKit.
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
  await tab.goto(`${base}/gantt.html?tasks=200&scheduler=0&elapsed${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** The focused grid row: its record, and the text of the last column's cell. */
const rowAt = (tab) =>
  tab.evaluate(() => {
    const cell = document.activeElement?.closest('[role=gridcell]');
    if (!cell) return null;
    const row = cell.closest('[role=row]');
    const byCol = [...row.querySelectorAll('[role=gridcell]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const name = byCol[0]?.querySelector('.fs-grid-toggle + span')?.textContent ?? byCol[0]?.textContent;
    const id = window.store.ids().find((i) => window.store.get(i).name === name);
    return {
      id,
      record: id === undefined ? null : window.store.get(id),
      header: document.querySelector(`[role=columnheader][aria-colindex="${cell.getAttribute('aria-colindex')}"]`)?.querySelector('.fs-grid-label')?.textContent,
      text: cell.textContent,
    };
  });

/** Walks the task grid down to the first row `wanted` accepts, then to the last column. */
async function reach(tab, wanted) {
  for (let k = 0; k < 10 && !(await tab.evaluate(() => !!document.activeElement?.closest('.fs-grid'))); k++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Control+Home');
  for (let k = 0; k < 60; k++) {
    const at = await rowAt(tab);
    if (at?.record && wanted(at.record)) {
      await tab.keyboard.press('End');
      return rowAt(tab);
    }
    await tab.keyboard.press('ArrowDown');
  }
  return null;
}

const isElapsed = (r) => r.kind === 'task' && r.durationUnit === 'elapsed';
const isWork = (r) => r.kind === 'task' && r.durationUnit === undefined && r.duration !== undefined;

/** The open cell editor: its text, invalid state and the texts of its description. */
const editor = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    if (!el) return null;
    const described = (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '');
    return { value: el.value, invalid: el.getAttribute('aria-invalid'), message: described.join(' ').trim() };
  });

async function type(tab, text) {
  await tab.keyboard.type(text);
  await tab.keyboard.press('Enter');
  await frames(tab);
}

test('the duration column shows the unit the task keeps its length in', { skip }, async () => {
  const tab = await open();
  const elapsed = await reach(tab, isElapsed);
  assert.ok(elapsed, 'an elapsed task is in the first rows');
  assert.equal(elapsed.header, 'Duration', 'the last column is the duration column');
  assert.equal(elapsed.record.duration, 1440, 'the cure is 1,440 clock minutes');
  // 1,440 work minutes of an 8-hour day would read 3d; the unit makes it one elapsed day.
  assert.equal(elapsed.text, '1ed');
  const work = await reach(tab, isWork);
  assert.ok(work, 'a work task is in the first rows');
  assert.equal(work.text, `${work.record.duration / 480}d`, `a work length stays in work units: ${work.text}`);
  assert.deepEqual(tab.errors, []);
});

test('a typed elapsed length writes the unit with it, a work length writes it back, and one undo returns both', { skip }, async () => {
  const tab = await open();
  const work = await reach(tab, isWork);
  const version = await tab.evaluate(() => window.store.version);
  await type(tab, '24eh');
  assert.equal(await editor(tab), null, 'Enter commits and closes the editor');
  assert.deepEqual(
    await tab.evaluate((id) => ({ duration: window.store.get(id).duration, unit: window.store.get(id).durationUnit }), work.id),
    { duration: 1440, unit: 'elapsed' },
    '24 elapsed hours are 1,440 clock minutes and the unit says so',
  );
  assert.equal((await reach(tab, (r) => r.id === work.id)).text, '1ed', 'the cell shows the length it stored');

  // Typing a plain length puts the task back on its calendar in the same cell.
  await type(tab, '2d');
  assert.deepEqual(
    await tab.evaluate((id) => ({ duration: window.store.get(id).duration, unit: window.store.get(id).durationUnit }), work.id),
    { duration: 960, unit: 'work' },
    'a work length is work minutes of the column work day',
  );

  // Two commits, two store versions: each wrote the length and the unit in one transaction.
  assert.equal(await tab.evaluate(() => window.store.version), version + 2, 'each commit is one write');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(
    await tab.evaluate((id) => ({ duration: window.store.get(id).duration, unit: window.store.get(id).durationUnit }), work.id),
    { duration: 1440, unit: 'elapsed' },
    'one undo returns the length and the unit together',
  );
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(
    await tab.evaluate((id) => ({ duration: window.store.get(id).duration, unit: window.store.get(id).durationUnit }), work.id),
    { duration: work.record.duration, unit: undefined },
    'the second undo returns the record as it was read',
  );
  assert.deepEqual(tab.errors, []);
});

test('the csv export holds the text the cell shows', { skip }, async () => {
  const tab = await open();
  const sheet = await tab.evaluate(() => {
    const s = window.ganttSheet(window.gantt, { format: 'csv' });
    const value = (c) => (c !== null && typeof c === 'object' ? c.value : c);
    const col = s.rows[0].map(value).indexOf('Duration');
    return { col, cells: s.rows.slice(1, 16).map((r) => value(r.cells[col])) };
  });
  assert.ok(sheet.col >= 0, 'the sheet holds the Duration column');
  assert.ok(sheet.cells.includes('1ed'), `the csv cell holds the elapsed text: ${JSON.stringify(sheet.cells)}`);
  assert.ok(sheet.cells.some((c) => /^\d+d$/.test(String(c))), `a work row keeps its work text: ${JSON.stringify(sheet.cells)}`);
  assert.deepEqual(tab.errors, []);
});

test('copy writes the shown text and a paste of it stores the length and the unit', { skip }, async () => {
  const tab = await open();
  try {
    await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  } catch {
    // Firefox has no clipboard permission to grant; its pages read and write the pasteboard anyway.
  }
  const from = await reach(tab, isElapsed);
  assert.ok(from);
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal(await tab.evaluate(() => navigator.clipboard.readText()), '1ed', 'copy writes the cell text, unit and all');

  const to = await reach(tab, isWork);
  assert.ok(to && to.id !== from.id);
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.deepEqual(
    await tab.evaluate((id) => ({ duration: window.store.get(id).duration, unit: window.store.get(id).durationUnit }), to.id),
    { duration: 1440, unit: 'elapsed' },
    'the pasted text stores what it says',
  );
  assert.deepEqual(tab.errors, []);
});

test('with no unit field the column refuses an elapsed length and writes nothing', { skip }, async () => {
  const tab = await open('=noUnit');
  const at = await reach(tab, (r) => r.kind === 'task' && r.duration !== undefined);
  assert.ok(at, 'a task row is in the first rows');
  const version = await tab.evaluate(() => window.store.version);
  await type(tab, '24eh');
  const open1 = await editor(tab);
  assert.equal(open1?.invalid, 'true', 'the editor stays open on the refused length');
  assert.equal(open1.message, '24eh is elapsed time, which this task cannot hold');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'the refused length wrote nothing');
  await tab.keyboard.press('Escape');
  await frames(tab);
  // A work length in the same cell still writes, so the column is not read-only there.
  await type(tab, '2d');
  assert.equal(await tab.evaluate((id) => window.store.get(id).duration, at.id), 960);
  assert.deepEqual(tab.errors, []);
});

test('a bar names the clock length of an elapsed task, not three 8-hour days', { skip }, async () => {
  const tab = await open();
  const names = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')]
      .filter((b) => window.store.get(b.dataset.id)?.durationUnit === 'elapsed')
      .map((b) => b.getAttribute('aria-label')),
  );
  assert.ok(names.length > 0, 'an elapsed bar is drawn');
  for (const name of names) {
    assert.match(name, /duration 1d elapsed/, name);
    assert.doesNotMatch(name, /duration 3d/, name);
  }
  assert.deepEqual(tab.errors, []);
});

test('hideNonWorking shortens an elapsed bar, and the bar says how much of its time is not shown', { skip }, async () => {
  // One task, two pages: the same 24-hour cure through a Saturday, with the weekend cells shown and folded away.
  const pick = (tab) =>
    tab.evaluate(async () => {
      const weekend = (start, end) => {
        let n = 0;
        for (let t = Math.floor(start / 1440) * 1440; t < end; t += 1440) {
          const dow = new Date(t * 60_000).getUTCDay();
          if (dow === 0 || dow === 6) n += Math.min(end, t + 1440) - Math.max(start, t);
        }
        return Math.max(0, n);
      };
      const id = window.store.ids().find((i) => {
        const r = window.store.get(i);
        return r.durationUnit === 'elapsed' && r.start !== undefined && weekend(r.start, r.end) > 0;
      });
      if (id === undefined) return null;
      window.gantt.focusBar(id);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const el = document.querySelector(`.fs-gantt-bar[data-id="${CSS.escape(String(id))}"]`);
      const r = window.store.get(id);
      return { id, hidden: weekend(r.start, r.end), width: el && Math.round(el.getBoundingClientRect().width * 100) / 100, label: el?.getAttribute('aria-label') };
    });
  const shownTab = await open('&zoom=day');
  const shown = await pick(shownTab);
  assert.ok(shown?.width, 'an elapsed task runs through a weekend and its bar is drawn');
  assert.equal(shown.hidden, 480, 'eight of its 24 hours fall on the Saturday');
  assert.doesNotMatch(shown.label, /not shown/, `nothing is folded away without the option: ${shown.label}`);

  const hiddenTab = await open('&zoom=day&hide');
  const folded = await pick(hiddenTab);
  assert.equal(folded.id, shown.id, 'the same task');
  // The axis drops the Saturday cell, so the bar covers the 16 hours it can show and says the rest.
  assert.ok(folded.width < shown.width * 0.8, `the bar is shorter: ${folded.width}px of ${shown.width}px`);
  assert.match(folded.label, /duration 1d elapsed, 8h not shown/, folded.label);

  // A task that rests over the folded cells loses none of its own time, so its name says nothing about them.
  const work = await hiddenTab.evaluate(() =>
    [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')]
      .filter((b) => window.store.get(b.dataset.id)?.durationUnit !== 'elapsed')
      .map((b) => b.getAttribute('aria-label')),
  );
  assert.ok(work.length > 3, 'work bars are drawn');
  for (const name of work) assert.doesNotMatch(name, /not shown/, name);
  assert.deepEqual(shownTab.errors, []);
  assert.deepEqual(hiddenTab.errors, []);
});
