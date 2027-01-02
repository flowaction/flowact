// The task dialog in sections (`taskSections`) and the grid of planned hours (`workGrid`) on work-plan.html, where a
// Gantt, a Grid and a Scheduler show one store: every section writes, in one undo step, what the schedule then agrees
// with; what a save would do elsewhere is said before it, and why it is refused at the field; typed, pasted and filled
// hours move the bars and the events beside them. The wrapper pages pass the same options. `fill` on an input stands
// for typing it, as in gantt-editor.test.mjs. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS
// default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

/** Monday 2026-11-02 and the days after it, at `hour`, as epoch minutes. */
const at = (day, hour) => Date.UTC(2026, 10, 2 + day, hour) / 60_000;

async function open(query = '', { page = 'work-plan', width = 1280 } = {}) {
  const tab = await browser.newPage({ viewport: { width, height: 1040 }, locale: 'en-US' });
  // Every test here runs under a strict CSP: no eval, no inline style element, no style attribute.
  await tab.route('**/*', async (r) => {
    if (new URL(r.request().url()).hostname !== '127.0.0.1') return r.abort();
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    return r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': "default-src 'self'; style-src 'self'; script-src 'self'" } });
  });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.exposeFunction('violated', (what) => void tab.errors.push(what));
  await tab.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.violated(`CSP ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}`)));
  await tab.bringToFront();
  await tab.goto(`${base}/${page}.html${query}`);
  await tab.waitForFunction(() => window.gantt && window.grid && window.scheduler && document.querySelector('.fs-gantt-bar') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  await tab.evaluate(() => {
    window.txs = [];
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => c.id).sort()));
  });
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
async function axe(tab, where) {
  await tab.evaluate(axeSource);
  const r = await tab.evaluate((w) => window.axe.run(w ?? document, { resultTypes: ['violations'] }), where);
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`);
}

const DIALOG = 'dialog.fs-gantt-editor[open]';
const edit = async (tab, id) => {
  await tab.evaluate((i) => void window.gantt.openEditor(i), id);
  await tab.waitForSelector(DIALOG);
};
/** Opens the section titled `title` and answers it. */
const section = async (tab, title) => {
  const box = tab.locator(`${DIALOG} details`).filter({ has: tab.locator('summary .fs-label', { hasText: new RegExp(`^${title}$`) }) });
  if (!(await box.evaluate((d) => d.open))) await box.locator('summary').click();
  return box;
};
const save = (tab) => tab.locator(DIALOG).getByRole('button', { name: 'Save', exact: true }).click();
const gone = (tab) => tab.waitForSelector(DIALOG, { state: 'detached' });
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
const undo = (tab) => tab.evaluate(() => void window.store.undo());
const says = (box, text) => box.locator('[role=status]').filter({ hasText: text }).waitFor();

/** The hours the grid's cells show over `n` days, for the row of `task`, or of `who` under it. */
const hours = (tab, task, who, n = 5, from = 0) =>
  tab.evaluate(([t, w, count, first]) => {
    const row = window.plan.source.get(w ? JSON.stringify([t, w]) : t);
    return window.plan.columns(window.periods('day')).slice(2 + first, 2 + first + count).map((c) => c.value(row));
  }, [task, who, n, from]);
/** Puts the focus on the cell of `task`, or of `who` under it, `col` columns past the name (1 the total, 2 the first day). */
const cell = async (tab, task, who, col) => {
  await tab.evaluate(([t, w, c]) => {
    const id = w ? JSON.stringify([t, w]) : t;
    window.grid.focusCell(window.plan.source.ids().indexOf(id), c);
  }, [task, who, col]);
};
const type = async (tab, text, end = 'Enter') => {
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type(text);
  await tab.keyboard.press(end);
};
/** What the three views draw of `task`: the bar's width in days of the Gantt, and the events by person. */
const drawn = (tab, task) =>
  tab.evaluate(async (id) => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const name = window.store.get(id).name;
    const events = [...document.querySelectorAll('.fs-sched .fs-sched-ev')].filter((e) => e.textContent.includes(name) && e.getClientRects().length);
    return { bar: Math.round(document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getBoundingClientRect().width), events: new Set(events.map((e) => Math.round(e.getBoundingClientRect().top))).size, load: [...document.querySelectorAll('.fs-gantt-load [aria-label], .fs-gantt-load [title]')].length };
  }, task);

test('the dialog has a section for each part the fields map, the first open, and every control has a name', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'wire');
  assert.deepEqual(
    await tab.evaluate((d) => [...document.querySelectorAll(`${d} details`)].map((s) => [s.querySelector('.fs-label').textContent, s.querySelector('.fs-gantt-held').textContent, s.open]), DIALOG),
    [['General', '', true], ['Assignments', 'Cy, Ann', false], ['Dependencies', 'Draft the floor plan, Get the permit', false], ['Calendar and constraints', '', false]],
  );
  for (const title of ['Assignments', 'Dependencies', 'Calendar and constraints']) await section(tab, title);
  assert.deepEqual(await axe(tab, DIALOG), []);
  await tab.keyboard.press('Escape');
  await gone(tab);
  // A milestone has nobody on it and no length, and a summary neither: what is left out has no empty section.
  await edit(tab, 'open');
  assert.deepEqual(await tab.locator(`${DIALOG} summary .fs-label`).allTextContents(), ['General', 'Dependencies', 'Calendar and constraints']);
  await close(tab);
});

test('assignments by key alone: units, work, one more person, one less, and one undo step', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'wire');
  const box = tab.locator(`${DIALOG} details`).nth(1);
  await box.locator('summary').focus();
  await tab.keyboard.press('Enter');
  const cy = box.getByRole('group', { name: 'Cy', exact: true });
  await tab.keyboard.press('Tab');
  assert.equal(await cy.getByRole('combobox', { name: 'Resource', exact: true }).evaluate((e) => e === document.activeElement), true, 'the first control of the section');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('50%');
  assert.equal(await cy.getByLabel('Work', { exact: true }).inputValue(), '2d', 'the work follows the units');
  const ann = box.getByRole('group', { name: 'Ann', exact: true });
  await ann.getByLabel('Work', { exact: true }).fill('2d');
  assert.equal(await ann.getByLabel(/^Units/).inputValue(), '50', 'and the units the work');
  await box.getByRole('button', { name: 'Add resource' }).focus();
  await tab.keyboard.press('Enter');
  const bo = box.getByRole('group', { name: 'Bo', exact: true });
  assert.equal(await bo.getByRole('combobox', { name: 'Resource', exact: true }).evaluate((e) => e === document.activeElement), true, 'the focus goes to the new row, which has who was free');
  await ann.getByRole('button', { name: 'Remove Ann' }).focus();
  await tab.keyboard.press('Enter');
  assert.equal(await bo.getByRole('combobox', { name: 'Resource', exact: true }).evaluate((e) => e === document.activeElement), true, 'and to the row after one that went');
  assert.equal(await box.locator('.fs-gantt-held').textContent(), 'Cy, Bo');
  // Firefox opens the list of a select with Enter, so it is pressed in the field after it.
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  await gone(tab);
  const r = await record(tab, 'wire');
  assert.deepEqual(r.team, [{ resource: 'cy', units: 0.5 }, { resource: 'bo' }]);
  assert.equal(r.work, 1.5 * 4 * 480);
  assert.equal((await tab.evaluate(() => window.txs)).length, 1);
  assert.deepEqual(await hours(tab, 'wire', 'bo', 2, 3), [8, 8]);
  await undo(tab);
  assert.deepEqual((await record(tab, 'wire')).team, [{ resource: 'cy' }, { resource: 'ann', units: 0.75 }]);
  await close(tab);
});

test('a value typed by way of 0 keeps the hours planned for each period', { skip }, async () => {
  const tab = await open();
  const id = await tab.evaluate(() => {
    const t = window.store.ids().map((i) => window.store.get(i)).find((r) => r.team?.length && !r.fixed && !r.locked);
    const half = (t.start + t.end) / 2;
    window.store.transact((d) => d.update(t.id, (r) => ({ ...r, team: [{ resource: r.team[0].resource, units: 1, phases: [{ start: r.start, end: half, units: 1 }, { start: half, end: r.end, units: 0.5 }] }] })));
    return t.id;
  });
  const before = (await record(tab, id)).team;
  await edit(tab, id);
  const box = await section(tab, 'Assignments');
  const units = box.locator('[name=units]').first();
  for (const text of ['0', '0.', '50']) await units.fill(text);
  const work = box.locator('[name=work]').first();
  const shown = await work.inputValue();
  for (const text of ['0', shown]) await work.fill(text);
  await save(tab);
  await gone(tab);
  const after = (await record(tab, id)).team;
  assert.deepEqual(after[0].phases?.map((p) => [p.start, p.end]), before[0].phases.map((p) => [p.start, p.end]));
  assert.deepEqual(after[0].phases.map((p) => Math.round(p.units * 1000) / 1000), [0.5, 0.25]);
  await close(tab);
});

test('a task that keeps its work: fewer units give a later end, said before the save, and so does its total work', { skip }, async () => {
  const tab = await open('?fixed=work');
  await edit(tab, 'wire');
  let box = await section(tab, 'Assignments');
  await box.getByLabel(/^Units/).first().fill('50');
  assert.equal(await box.getByLabel('Work', { exact: true }).first().inputValue(), '4d', 'the work stands');
  await says(box, /Saving gives start 2026-11-05 08:00, end 2026-11-12 13:48\./);
  await save(tab);
  await gone(tab);
  let r = await record(tab, 'wire');
  assert.deepEqual([r.work, r.duration, r.team[0].units, r.end], [56 * 60, 2688, 0.5, at(10, 13) + 48]);
  await edit(tab, 'wire');
  box = await section(tab, 'Assignments');
  await box.getByLabel('Total work', { exact: true }).fill('28h');
  await save(tab);
  await gone(tab);
  r = await record(tab, 'wire');
  assert.deepEqual([r.work, r.duration, r.team[0].units], [28 * 60, 1344, 0.5]);
  await close(tab);
});

test('wrong units are said at their field, which takes the focus, and nothing is written', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'wire');
  let box = await section(tab, 'Assignments');
  const units = box.getByLabel(/^Units/).first();
  await units.fill('lots');
  await box.locator('summary').click();
  await save(tab);
  assert.equal(await box.evaluate((d) => d.open), true, 'the section opens on what is wrong in it');
  assert.equal(await units.evaluate((e) => e === document.activeElement && e.getAttribute('aria-invalid')), 'true');
  const note = box.locator('[role=alert]');
  assert.equal(await note.textContent(), 'lots is not units such as 50%');
  assert.equal(await units.getAttribute('aria-describedby'), await note.getAttribute('id'));
  assert.deepEqual(await axe(tab, DIALOG), []);
  await units.fill('25');
  assert.equal(await note.count(), 0, 'typing takes the text away');
  assert.equal(await units.getAttribute('aria-invalid'), null);
  await save(tab);
  await gone(tab);
  assert.equal((await tab.evaluate(() => window.txs)).length, 1);
  await close(tab);
});

test('links both ways: what would move is said first, a successor is written with the task, one undo takes both back', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'order');
  const box = await section(tab, 'Dependencies');
  const into = box.getByRole('group', { name: 'Predecessors' });
  const out = box.getByRole('group', { name: 'Successors' });
  await into.getByLabel('Lag', { exact: true }).fill('2d');
  await says(box, /Saving gives start 2026-11-09 08:00, end 2026-11-10 17:00\./);
  await box.getByRole('button', { name: 'Add successor' }).click();
  await out.locator('[name=linkTask]').nth(1).fill('Get the permit');
  await out.getByRole('combobox', { name: 'Type', exact: true }).nth(1).selectOption('SS');
  await out.getByLabel('Lag', { exact: true }).nth(1).fill('3d');
  await says(box, /Moves Get the permit, Carry the boxes, Opening day\. Moves the project finish from .* to .*\. Changes the links of Get the permit\./);
  await save(tab);
  await gone(tab);
  assert.deepEqual((await record(tab, 'order')).preds, [{ source: 'draft', type: 'FS', lag: 960 }]);
  assert.deepEqual((await record(tab, 'permit')).preds, [{ source: 'wire' }, { source: 'order', type: 'SS', lag: 1440 }]);
  assert.equal((await record(tab, 'permit')).start, at(10, 8));
  assert.equal((await tab.evaluate(() => window.txs)).length, 1);
  await undo(tab);
  assert.deepEqual([(await record(tab, 'permit')).preds, (await record(tab, 'order')).preds], [[{ source: 'wire' }], [{ source: 'draft' }]]);
  await close(tab);
});

test('a cycle, a repeated link, an unknown task and a wrong lag are refused at the field', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'wire');
  const box = await section(tab, 'Dependencies');
  await box.getByRole('button', { name: 'Add predecessor' }).click();
  const into = box.getByRole('group', { name: 'Predecessors' });
  const task = into.locator('[name=linkTask]').nth(1);
  const note = box.locator('[role=alert]');
  for (const [text, lag, said] of [
    ['Carry the boxes', '', /cycle/i],
    ['Draft the floor plan', '', /already|twice|exists/i],
    ['Nowhere', '', /Nowhere/],
  ]) {
    await task.fill(text);
    await into.getByLabel('Lag', { exact: true }).nth(1).fill(lag);
    await save(tab);
    assert.match(await note.textContent(), said);
    assert.equal(await task.evaluate((e) => e === document.activeElement), true);
  }
  await task.fill('Order furniture');
  await into.getByLabel('Lag', { exact: true }).nth(1).fill('soon');
  await save(tab);
  assert.match(await note.textContent(), /soon/);
  assert.deepEqual(await tab.evaluate(() => window.txs), []);
  await into.getByRole('button', { name: 'Remove Order furniture' }).click();
  await save(tab);
  await gone(tab);
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'back where it was: nothing to write');
  await close(tab);
});

test('a locked successor cannot be edited, and a save that would move it says so first and is refused', { skip }, async () => {
  const tab = await open('?locked');
  await edit(tab, 'wire');
  const links = await section(tab, 'Dependencies');
  const out = links.getByRole('group', { name: 'Successors' });
  assert.equal(await out.locator('[name=linkTask]').isDisabled(), true);
  assert.equal(await out.getByRole('button', { name: /^Remove/ }).isDisabled(), true);
  await links.getByRole('group', { name: 'Predecessors' }).getByLabel('Lag', { exact: true }).fill('1d');
  await says(links, /Get the permit is read.only/);
  await save(tab);
  assert.match(await tab.locator(`${DIALOG} > form > [role=alert], ${DIALOG} [role=alert]`).filter({ hasText: /read.only/ }).first().textContent(), /Get the permit/);
  assert.deepEqual(await tab.evaluate(() => window.txs), []);
  await close(tab);
});

test('calendar and constraint are written together', { skip }, async () => {
  const tab = await open();
  await edit(tab, 'order');
  const box = await section(tab, 'Calendar and constraints');
  await box.getByRole('combobox', { name: 'Calendar', exact: true }).selectOption({ label: 'early' });
  await box.getByRole('combobox', { name: 'Constraint', exact: true }).selectOption('ALAP');
  await save(tab);
  await gone(tab);
  const r = await record(tab, 'order');
  assert.deepEqual([r.calendar, r.constraint?.type], ['early', 'ALAP']);
  assert.equal((await tab.evaluate(() => window.txs)).length, 1);
  await close(tab);
});

test('a page leaves sections out and adds its own, whose refusal shows at its field', { skip }, async () => {
  const tab = await open('?editor=own');
  await edit(tab, 'order');
  assert.deepEqual(await tab.locator(`${DIALOG} summary .fs-label`).allTextContents(), ['Note', 'General']);
  const note = tab.locator(`${DIALOG} [name=note]`);
  await note.fill('far too long to be a note');
  await save(tab);
  assert.equal(await tab.locator(`${DIALOG} [role=alert]`).filter({ hasText: 'under 20' }).count(), 1);
  await note.fill('Call first');
  await save(tab);
  await gone(tab);
  assert.equal((await record(tab, 'order')).note, 'Call first');
  await close(tab);
});

test('at 390 px the dialog fits, with targets of 24 px and no sideways scroll', { skip }, async () => {
  const tab = await open('', { width: 390 });
  await edit(tab, 'wire');
  for (const title of ['Assignments', 'Dependencies', 'Calendar and constraints']) await section(tab, title);
  const size = await tab.evaluate((d) => {
    const el = document.querySelector(d);
    const r = el.getBoundingClientRect();
    const inside = [...el.querySelectorAll('input,select,button,summary')].filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect());
    return { left: r.left >= 0, right: r.right <= innerWidth, flat: el.scrollWidth <= el.clientWidth, kept: inside.every((c) => c.left >= r.left && c.right <= r.right), small: inside.filter((c) => c.height < 24).length };
  }, DIALOG);
  assert.deepEqual(size, { left: true, right: true, flat: true, kept: true, small: 0 });
  await close(tab);
});

test('typed hours: the cell, its sums, the load and the three views agree, and one undo takes them back', { skip }, async () => {
  const tab = await open();
  const before = await drawn(tab, 'wire');
  await cell(tab, 'wire', 'ann', 5);
  await type(tab, '3');
  assert.deepEqual(await hours(tab, 'wire', 'ann', 6, 3), [3, 6, null, null, 6, 6]);
  assert.deepEqual(await hours(tab, 'wire', undefined, 2, 3), [11, 14]);
  let r = await record(tab, 'wire');
  assert.equal(r.work, 53 * 60);
  assert.deepEqual([r.start, r.end], [at(3, 8), at(8, 17)]);
  assert.equal(await tab.evaluate(() => window.txs.length), 1);
  // Two days past the end: the task gets longer, the two after it move, and the events of both people with it.
  await cell(tab, 'wire', 'ann', 12);
  await type(tab, '4h');
  r = await record(tab, 'wire');
  assert.equal(r.end, at(10, 17));
  assert.equal((await record(tab, 'permit')).start, at(11, 8));
  assert.deepEqual(await hours(tab, 'wire', 'ann', 3, 8), [6, 0, 4]);
  const after = await drawn(tab, 'wire');
  assert.ok(after.bar > before.bar, 'the bar is longer');
  assert.equal(after.events, 2);
  await tab.evaluate(() => void window.scheduler.setDate(Date.UTC(2026, 10, 9)));
  assert.equal((await drawn(tab, 'wire')).events, 2, 'the events of both people reach into the next week');
  await undo(tab);
  await undo(tab);
  assert.deepEqual(await hours(tab, 'wire', 'ann', 2, 3), [6, 6]);
  assert.equal((await drawn(tab, 'wire')).bar, before.bar);
  // The other way: a bar made longer in the Gantt is hours in the grid.
  await tab.evaluate(() => void window.store.transact((d) => d.update('wire', (x) => ({ ...x, duration: 5 * 480, end: undefined }))));
  assert.deepEqual(await hours(tab, 'wire', 'ann', 2, 8), [6, 6]);
  await close(tab);
});

test('a pasted block and a filled range are one step each, and the total is spread over its days', { skip }, async () => {
  const tab = await open();
  await cell(tab, 'draft', 'ann', 2);
  await tab.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '2\t4\t6\n1\t1,5\t2h');
    document.activeElement.dispatchEvent(Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: data }));
  });
  await tab.waitForFunction(() => window.txs.length === 1);
  assert.deepEqual([await hours(tab, 'draft', 'ann', 3), await hours(tab, 'draft', 'bo', 3)], [[2, 4, 6], [1, 1.5, 2]]);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await hours(tab, 'draft', undefined, 3), [12, 12, 12]);

  await cell(tab, 'draft', 'ann', 2);
  await type(tab, '5');
  await cell(tab, 'draft', 'ann', 2);
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('ControlOrMeta+r');
  assert.deepEqual(await hours(tab, 'draft', 'ann', 3), [5, 5, 5]);

  await cell(tab, 'draft', undefined, 1);
  await type(tab, '54');
  assert.deepEqual([await hours(tab, 'draft', 'ann', 3), await hours(tab, 'draft', 'bo', 3)], [[10, 10, 10], [8, 8, 8]]);
  assert.equal((await record(tab, 'draft')).work, 54 * 60);
  await close(tab);
});

test('a wrong value is refused in the cell, and a booking over what a person has is marked in words', { skip }, async () => {
  const tab = await open();
  await cell(tab, 'draft', 'ann', 2);
  await type(tab, 'many');
  assert.match(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid')].at(-1).textContent), /many is not hours such as 4 or 4h 30m/);
  assert.deepEqual(await tab.evaluate(() => window.txs), []);
  await tab.keyboard.press('Escape');
  await cell(tab, 'draft', 'ann', 2);
  await type(tab, '10');
  const mark = tab.locator('.fs-grid').last().getByRole('img').first();
  assert.match(await mark.getAttribute('aria-label'), /^Ann/);
  assert.match(await mark.getAttribute('aria-label'), /10|over/i);
  assert.deepEqual(await axe(tab, '#root > :nth-child(2)'), []);
  await close(tab);
});

test('a locked task takes no hours, and hours that would push it are refused with its name', { skip }, async () => {
  const tab = await open('?locked');
  await cell(tab, 'permit', 'ann', 11);
  await tab.keyboard.press('F2');
  assert.equal(await tab.locator('.fs-grid [data-editing] input, .fs-grid-editor').count(), 0);
  await cell(tab, 'wire', 'cy', 12);
  await type(tab, '4');
  await tab.waitForFunction(() => /Get the permit is read.only/.test([...document.querySelectorAll('.fs-grid')].at(-1).textContent));
  assert.deepEqual(await tab.evaluate(() => window.txs), []);
  await close(tab);
});

test('by week, right to left: the arrows follow the page, and saved column widths come back', { skip }, async () => {
  const tab = await open('?unit=week&rtl');
  await cell(tab, 'wire', 'cy', 2);
  await tab.keyboard.press('ArrowLeft');
  await type(tab, '8');
  assert.deepEqual(await hours(tab, 'wire', 'cy', 6, 3), [8, 8, null, null, 4, 4]);
  const state = await tab.evaluate(() => {
    const s = window.grid.getColumnState();
    return JSON.stringify({ ...s, columns: s.columns.map((c) => (c.id === 'total' ? { ...c, width: 200 } : c)) });
  });
  await tab.evaluate((s) => void window.grid.setColumnState(JSON.parse(s)), state);
  assert.equal(await tab.evaluate(() => JSON.stringify(window.grid.getColumnState())), state);
  await tab.evaluate(() => void window.grid.setColumns(window.plan.columns(window.periods('month'))));
  assert.match(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid')].at(-1).querySelector('[role=row]').textContent), /Nov 2026/);
  await close(tab);
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrappers pass the sections and the hours`, { skip }, async () => {
    const tab = await open('', { page: `work-plan-${fw}` });
    await edit(tab, 'wire');
    assert.deepEqual(await tab.locator(`${DIALOG} summary .fs-label`).allTextContents(), ['General', 'Assignments', 'Dependencies', 'Calendar and constraints']);
    const box = await section(tab, 'Assignments');
    await box.getByLabel(/^Units/).first().fill('50');
    await save(tab);
    await gone(tab);
    assert.deepEqual(await hours(tab, 'wire', 'cy', 2, 3), [4, 4]);
    await cell(tab, 'wire', 'cy', 5);
    await type(tab, '6');
    assert.deepEqual(await hours(tab, 'wire', 'cy', 2, 3), [6, 4]);
    assert.equal(await tab.evaluate(() => window.txs.length), 2);
    assert.equal((await drawn(tab, 'wire')).events, 2);
    await close(tab);
  });
