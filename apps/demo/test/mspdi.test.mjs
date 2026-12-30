/**
 * mspdi.html puts an MSPDI contract fixture (fixtures/contracts/mspdi) into a Gantt through `mspdiFields`, with
 * no autoSchedule. The expected rows are written by hand.
 * A file picked in the page's file input shows in the Gantt, the Grid and the Timeline view with the values
 * `mspdiFields` reads from it here, and Export MSPDI saves it back. Real Chrome.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { mspdiFields, mspdiText, readMspdi } from '@flowact/mspdi';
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

async function open(file) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/mspdi.html?file=${file}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  return tab;
}

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Grid rows top to bottom: tree level, name, Start, Finish and Constraint cells. */
const rows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('#gantt .fs-grid-body [role=row]')].map((r) => [Number(r.getAttribute('aria-level')), ...[...r.querySelectorAll('[role=gridcell]')].map((c) => c.textContent.replace(/^▾/, ''))]),
  );
/** Each bar's accessible name and description, by task id. */
const bars = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('.fs-gantt-bar[data-id]')].map((b) => [b.dataset.id, [b.getAttribute('aria-label').replace(/, duration .*/, ''), document.getElementById(b.getAttribute('aria-describedby'))?.textContent ?? '']])),
  );
const unwritten = (tab) => tab.evaluate(() => ({ version: window.store.version, canUndo: window.store.canUndo }));

test('Gantt shows MSPDI fixture dates, hierarchy and links without autoSchedule', { skip }, async () => {
  const tab = await open('hierarchy.xml');
  assert.deepEqual(await rows(tab), [
    [1, 'Hierarchy contract', '2026-11-02 08:00:00', '2026-11-11 17:00:00', ''],
    [2, 'Design', '2026-11-02 08:00:00', '2026-11-05 17:00:00', ''],
    [3, 'Draft spec', '2026-11-02 08:00:00', '2026-11-03 17:00:00', ''],
    [3, 'Review spec', '2026-11-04 08:00:00', '2026-11-04 17:00:00', ''],
    [3, 'Sign-off & freeze', '2026-11-05 17:00:00', '2026-11-05 17:00:00', ''],
    [2, 'Build', '2026-11-03 08:00:00', '2026-11-11 17:00:00', ''],
    [3, 'Prepare environment', '2026-11-03 08:00:00', '2026-11-04 17:00:00', ''],
    [3, 'Implement', '2026-11-04 13:00:00', '2026-11-11 17:00:00', ''],
    [4, 'Code', '2026-11-04 13:00:00', '2026-11-10 12:00:00', ''],
    [4, 'Test', '2026-11-11 13:00:00', '2026-11-11 17:00:00', ''],
    [3, 'Handover notes', '2026-11-05 08:00:00', '2026-11-05 17:00:00', ''],
  ], 'the project summary task (UID 0) is the root, and outline levels make the tree');
  // LinkLag 4800 in work days is 1d, -2400 in work hours is -4h; the elapsed-day lag of Test's link (LagFormat 8) is
  // no work lag, and Handover notes' cross-project link to UID 42 is not drawn.
  assert.deepEqual(await bars(tab), {
    0: ['Hierarchy contract, summary, start 2026-11-02 08:00, end 2026-11-11 17:00', ''],
    1: ['Design, summary, start 2026-11-02 08:00, end 2026-11-05 17:00', ''],
    2: ['Draft spec, start 2026-11-02 08:00, end 2026-11-03 17:00', 'Followed by Review spec (finish to start), Prepare environment (start to start, lag 1d).'],
    5: ['Review spec, start 2026-11-04 08:00, end 2026-11-04 17:00', 'Depends on Draft spec (finish to start). Followed by Sign-off & freeze (finish to finish, lag 1d).'],
    3: ['Sign-off & freeze, milestone, 2026-11-05 17:00', 'Depends on Review spec (finish to finish, lag 1d). Followed by Handover notes (start to finish).'],
    4: ['Build, summary, start 2026-11-03 08:00, end 2026-11-11 17:00', ''],
    6: ['Prepare environment, start 2026-11-03 08:00, end 2026-11-04 17:00', 'Depends on Draft spec (start to start, lag 1d). Followed by Code (finish to start, lag -4h).'],
    7: ['Implement, summary, start 2026-11-04 13:00, end 2026-11-11 17:00', ''],
    8: ['Code, start 2026-11-04 13:00, end 2026-11-10 12:00', 'Depends on Prepare environment (finish to start, lag -4h). Followed by Test (finish to start, lag 1d elapsed).'],
    9: ['Test, start 2026-11-11 13:00, end 2026-11-11 17:00', 'Depends on Code (finish to start, lag 1d elapsed).'],
    10: ['Handover notes, start 2026-11-05 08:00, end 2026-11-05 17:00', 'Depends on Sign-off & freeze (start to finish).'],
  });
  assert.deepEqual((await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id))).sort(), ['10:0', '3:0', '5:0', '6:0', '8:0', '9:0'], 'one line per link');
  assert.deepEqual(await unwritten(tab), { version: 0, canUndo: false }, 'showing the file writes no record');
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();

  const c = await open('constraints.xml');
  assert.deepEqual(await rows(c), [
    [1, 'As soon as possible', '2026-11-02 08:00:00', '2026-11-02 17:00:00', 'ASAP'],
    [1, 'As late as possible', '2026-11-05 08:00:00', '2026-11-05 17:00:00', 'ALAP'],
    [1, 'Must start on', '2026-11-03 08:00:00', '2026-11-03 17:00:00', 'MSO 2026-11-03 08:00'],
    [1, 'Must finish on', '2026-11-04 08:00:00', '2026-11-04 17:00:00', 'MFO 2026-11-04 17:00'],
    [1, 'Start no earlier than', '2026-11-03 13:00:00', '2026-11-04 12:00:00', 'SNET 2026-11-03 13:00'],
    [1, 'Start no later than', '2026-11-02 08:00:00', '2026-11-02 17:00:00', 'SNLT 2026-11-05 08:00'],
    [1, 'Finish no earlier than', '2026-11-05 08:00:00', '2026-11-05 17:00:00', 'FNET 2026-11-05 17:00'],
    [1, 'Finish no later than', '2026-11-02 08:00:00', '2026-11-02 17:00:00', 'FNLT 2026-11-06 17:00'],
  ]);
  const shown = await bars(c);
  assert.equal(shown[2][0], 'As late as possible, start 2026-11-05 08:00, end 2026-11-05 17:00', 'the ALAP task stays on the date the file gives');
  assert.equal(shown[5][0], 'Start no earlier than, start 2026-11-03 13:00, end 2026-11-04 12:00');
  assert.deepEqual(await unwritten(c), { version: 0, canUndo: false });
  assert.deepEqual(await axe(c), []);
  assert.deepEqual(c.errors, []);
  await c.close();
});

test("Gantt shades the file calendar's non-working days and counts durations on each task's calendar", { skip }, async () => {
  const tab = await open('calendar.xml');
  // Durations per the fixture table: 2 days across the 11-26 holiday and the 11-27 old-form exception, 12 hours through
  // the 11-06 half day and the 11-07 Saturday, 2 days on task calendar 2 whose Wednesday is off.
  assert.deepEqual(
    await tab.$$eval('.fs-gantt-bar[data-id]', (bs) => bs.map((b) => b.getAttribute('aria-label'))),
    [
      'Across the holiday, start 2026-11-25 08:00, end 2026-11-30 17:00, duration 2d',
      'Through the half day and Saturday, start 2026-11-06 08:00, end 2026-11-09 12:00, duration 1d 4h',
      'On the task calendar, start 2026-11-03 08:00, end 2026-11-05 17:00, duration 2d',
    ],
  );
  const days = [
    ['2026-11-01', true],
    ['2026-11-02', false],
    ['2026-11-04', false],
    ['2026-11-06', false],
    ['2026-11-07', false],
    ['2026-11-08', true],
    ['2026-11-25', false],
    ['2026-11-26', true],
    ['2026-11-27', true],
    ['2026-11-28', true],
    ['2026-11-30', false],
  ];
  const shaded = await tab.evaluate((noons) => {
    const runs = [...document.querySelectorAll('.fs-gantt-shade')].map((s) => [parseFloat(s.style.left), parseFloat(s.style.left) + parseFloat(s.style.width)]);
    return noons.map((m) => runs.some(([l, r]) => l <= window.gantt.xOf(m) && window.gantt.xOf(m) < r));
  }, days.map(([d]) => Date.parse(`${d}T12:00Z`) / 60_000));
  assert.deepEqual(Object.fromEntries(days.map(([d], i) => [d, shaded[i]])), Object.fromEntries(days), 'weekends and the two holidays are shaded; the half day and the working Saturday are not');
  assert.deepEqual(await unwritten(tab), { version: 0, canUndo: false });
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const fixture = (name) => fileURLToPath(new URL(`../../../fixtures/contracts/mspdi/${name}`, import.meta.url));
const minute = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

/** Each task of the file as `mspdiFields` reads it in UTC: name, start and end ms, and its lanes (resource names). */
function want(name) {
  const file = readMspdi(readFileSync(fixture(name)));
  const f = mspdiFields(file);
  const resource = new Map(file.resources.map((r) => [r.id, mspdiText(r, 'Name')]));
  return file.tasks.map((t) => {
    const lanes = [...new Set(f.assignments.read(t).map((a) => resource.get(a.resource)))];
    return { id: t.id, name: f.name.read(t), start: f.start.read(t, 'UTC').wall, end: f.end.read(t, 'UTC').wall, lanes: lanes.length ? lanes.sort() : ['Unassigned'] };
  });
}

/** The three views: Gantt bars and Grid rows in screen order, Timeline items with their lanes by task id. */
const views = (tab) =>
  tab.evaluate(() => {
    const rows = [...document.querySelectorAll('#grid .fs-grid-body > .fs-grid-row:not([hidden])')].sort((a, b) => a.ariaRowIndex - b.ariaRowIndex);
    const items = {};
    for (const i of document.querySelectorAll('#timeline .fs-tl-item')) (items[i.dataset.key] ??= []).push([i.getAttribute('aria-label'), i.closest('.fs-tl-row').querySelector('[role=rowheader]').textContent]);
    return {
      gantt: [...document.querySelectorAll('#gantt .fs-gantt-bar[data-id]')].map((b) => b.getAttribute('aria-label')),
      grid: rows.map((r) => [...r.querySelectorAll('[aria-colindex]')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((c) => (c.querySelector('.fs-grid-toggle')?.nextElementSibling ?? c).textContent)),
      timeline: items,
    };
  });

/** What the Timeline view names a span, `Intl` of the browser under test in UTC. */
const when = (tab, spans) =>
  tab.evaluate((spans) => {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return spans.map(([from, to]) => (from === to ? f.format(from) : f.formatRange(from, to)));
  }, spans);

async function sameInViews(tab, name) {
  const tasks = want(name);
  const seen = await views(tab);
  const bar = (t) => (t.start === t.end ? `milestone, ${minute(t.start)}` : `start ${minute(t.start)}, end ${minute(t.end)}`);
  assert.deepEqual(
    seen.gantt.map((l) => l.replace(/, (summary, )?/, ', ').replace(/, duration .*/, '')),
    tasks.map((t) => `${t.name}, ${bar(t)}`),
    `${name}: Gantt bars`,
  );
  assert.deepEqual(seen.grid, tasks.map((t) => [t.name, `${minute(t.start)}:00`, `${minute(t.end)}:00`]), `${name}: Grid rows`);
  const whens = await when(tab, tasks.map((t) => [t.start, t.end]));
  assert.deepEqual(
    Object.fromEntries(Object.entries(seen.timeline).map(([id, xs]) => [id, xs.map(([label, lane]) => label.replace(/\s/g, ' ') + ` | ${lane}`).sort()])),
    Object.fromEntries(tasks.map((t, i) => [t.id, t.lanes.map((lane) => `${t.name}, ${whens[i].replace(/\s/g, ' ')}, ${lane} | ${lane}`)])),
    `${name}: Timeline items in their resource lanes`,
  );
}

test('imported MSPDI shows the same values in Gantt, Grid and Timeline view', { skip }, async () => {
  const tab = await open('hierarchy.xml');
  await sameInViews(tab, 'hierarchy.xml');
  await tab.setInputFiles('#import', fixture('assignments.xml'));
  await tab.waitForFunction(() => document.getElementById('file-status').textContent === 'assignments.xml imported');
  await sameInViews(tab, 'assignments.xml');
  assert.equal(await tab.$eval('#gantt [role=grid], #gantt [role=treegrid]', (g) => g.getAttribute('aria-label')), 'Tasks of assignments.xml');
  assert.deepEqual(await axe(tab), []);

  await tab.setInputFiles('#import', { name: 'notes.xml', mimeType: 'text/xml', buffer: Buffer.from('<notes/>') });
  await tab.waitForFunction(() => document.getElementById('file-status').textContent.startsWith('notes.xml is not read: '));
  await sameInViews(tab, 'assignments.xml');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The accessible names of the Gantt, the Grid and the Timeline view. */
const labels = (tab) =>
  tab.evaluate(() => ['#gantt [role=grid], #gantt [role=treegrid]', '#grid [role=grid], #grid [role=treegrid]', '#timeline > [aria-label]'].map((q) => document.querySelector(q)?.getAttribute('aria-label')));

test('an empty MSPDI file shows no tasks and no error', { skip }, async () => {
  const tab = await open('hierarchy.xml');
  await tab.setInputFiles('#import', { name: 'empty-project.xml', mimeType: 'text/xml', buffer: Buffer.from('<Project/>') });
  await tab.waitForFunction(() => document.getElementById('file-status').textContent === 'empty-project.xml imported', undefined, { timeout: 5000 });
  assert.deepEqual(await views(tab), { gantt: [], grid: [], timeline: {} });
  assert.deepEqual(await labels(tab), ['Tasks of empty-project.xml', 'Task table of empty-project.xml', 'Tasks of empty-project.xml by resource']);
  const [download] = await Promise.all([tab.waitForEvent('download'), tab.click('#export')]);
  assert.equal(download.suggestedFilename(), 'empty-project.xml');
  assert.equal(readFileSync(await download.path(), 'utf8'), '<Project/>', 'Export MSPDI saves the empty file, not the one shown before it');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('every fixture link on the page opens without page errors', { skip }, async () => {
  const tab = await open('hierarchy.xml');
  const hrefs = await tab.$$eval('#files a', (as) => as.map((a) => a.href));
  assert.ok(hrefs.some((h) => h.endsWith('?file=empty.xml')), 'the page links the empty fixture');
  for (const href of hrefs) {
    const name = new URL(href).searchParams.get('file');
    await tab.goto(href);
    assert.deepEqual(tab.errors, [], name);
    assert.deepEqual(await labels(tab), [`Tasks of ${name}`, `Task table of ${name}`, `Tasks of ${name} by resource`], name);
  }
  await tab.close();
});

test('keyboard path: Enter on the file input picks a file, Tab reaches Export MSPDI and Enter saves the unedited file byte for byte', { skip }, async () => {
  const tab = await open('hierarchy.xml');
  await tab.focus('#import');
  const [chooser] = await Promise.all([tab.waitForEvent('filechooser'), tab.keyboard.press('Enter')]);
  await chooser.setFiles(fixture('dst.xml'));
  await tab.waitForFunction(() => document.getElementById('file-status').textContent === 'dst.xml imported');
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Export MSPDI');
  const [download] = await Promise.all([tab.waitForEvent('download'), tab.keyboard.press('Enter')]);
  assert.equal(download.suggestedFilename(), 'dst.xml');
  assert.deepEqual(readFileSync(await download.path()), readFileSync(fixture('dst.xml')));
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a file that saves its plans draws them under the bars, and a Baseline with one date draws none', { skip }, async () => {
  const tab = await open('baselines.xml');
  const got = await tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-gantt-bar[data-id]')].map((b) => [
        b.dataset.id,
        {
          keys: [...document.querySelectorAll(`.fs-gantt-baseline[data-id="${b.dataset.id}"]`)].map((e) => e.dataset.key),
          name: b.getAttribute('aria-label').replace(/^.*?(?=, baseline|$)/, ''),
        },
      ]),
    ),
  );
  assert.deepEqual(
    Object.fromEntries(Object.entries(got).map(([id, x]) => [id, x.keys])),
    { 1: ['0', '1'], 2: [], 3: ['2'], 4: [] },
    'both plans of task 1, none of the one-date plan, the Interim plan of task 3',
  );
  // `Number` 0 is the first option entry, so it keeps the wording the single baseline always had.
  assert.equal(got['1'].name, ', baseline 2026-11-02 08:00 to 2026-11-04 17:00, baseline Baseline 1 2026-11-03 08:00 to 2026-11-06 17:00');
  assert.equal(got['3'].name, ', baseline Baseline 2 2026-11-10 08:00 to 2026-11-11 17:00', 'a task without the active plan names the one it has');
  assert.deepEqual(await unwritten(tab), { version: 0, canUndo: false }, 'drawing them writes nothing');
  assert.deepEqual(tab.errors, []);
  assert.deepEqual(await axe(tab), []);
  await tab.close();
});
