// Gantt on test/gantt-fixture: small scenarios the 10,000-task page has no option for. A Gantt scheduled back from
// the project end with date-only deadlines, constraints other than SNET with a conflict refusal, predecessors read
// through a function, predecessors in a nested field read and written through an accessor, links of all four types,
// an empty Gantt, and tasks on resources with shift calendars.
// The oracle is the same scenario module in Node: its store,
// under its own autoSchedule, with the same edit applied. Real keyboard and pointer input. Builds the fixture into a
// temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DEFAULT_MESSAGES } from '../../../packages/gantt/src/index.ts';
import { icsFields, readIcs } from '../../../packages/icalendar/src/index.ts';
import { resourceLoad, taskCalendars } from '../../../packages/scheduling/src/index.ts';
import { routeLink } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { at, scenario } from './gantt-fixture/scenario.js';
import { onRoute } from './link-route.mjs';

const skip = browserSkip();
const fmt = (m) => new Date(m * 60_000).toISOString().slice(0, 16).replace('T', ' ');

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-fixture', { config: true });
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}${search}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.errors = errors;
  return tab;
}

const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const all = (store) => store.ids().map((id) => store.get(id));
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = async (tab) => (await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', '');
/** Each drawn bar: its id, accessible name, and its edges and height in timeline content px, with where its stored dates fall. */
const bars = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-gantt-bar')].map((b) => {
        const r = window.store.get(b.dataset.id);
        const left = parseFloat(b.style.left);
        return [b.dataset.id, { label: b.getAttribute('aria-label'), left, right: left + parseFloat(b.style.width), height: parseFloat(b.style.height), x0: window.gantt.xOf(r.start), x1: window.gantt.xOf(r.end) }];
      }),
    ),
  );
const xOf = (tab, m) => tab.evaluate((m) => window.gantt.xOf(m), m);
const near = (a, b) => Math.abs(a - b) < 0.01;
/** Every bar on screen spans its record's stored dates; returns the bars. */
async function assertAtStored(tab, why) {
  const drawn = await bars(tab);
  for (const [id, b] of Object.entries(drawn)) assert.ok(near(b.left, b.x0) && near(b.right, b.x1), `${why}: bar ${id} spans ${b.left}..${b.right}, stored ${b.x0}..${b.x1}`);
  return drawn;
}
/** The scenario's store in Node with `write` applied as one user transaction, under its own autoSchedule. */
function oracle(name, write) {
  const { store } = scenario(name);
  if (write) store.transact(write);
  return all(store);
}

test('scheduled back from the project end: bars sit at the backward schedule, and moving the last task a day earlier pulls its predecessors with it', { skip }, async () => {
  const tab = await open('?case=backward');
  const want = oracle('backward');
  assert.deepEqual(await records(tab), want, 'the page holds the backward schedule');
  const drawn = await assertAtStored(tab, 'first render');
  assert.ok(near(drawn.C.right, await xOf(tab, at(13, 17))) && near(drawn.D.right, drawn.C.right), 'C and D end at the project end');
  assert.ok(drawn.A.right <= drawn.B.left && drawn.B.right <= drawn.C.left, 'A, B, C run in link order up to the end');
  assert.equal(drawn.A.height, 20, 'without baselines a bar is 0.625 of the 32 px row');
  // A date-only deadline is the end of its day: D, ending at 17:00 on its deadline day, is not late.
  assert.match(drawn.D.label, /, deadline 2026-11-14 00:00(,|$)/);
  assert.doesNotMatch(drawn.D.label, /, late/);
  assert.match(drawn.C.label, /, deadline 2026-11-13 00:00, late/);
  const late = await tab.$$eval('.fs-gantt-bar[data-late]', (bs) => bs.map((b) => b.dataset.id));
  assert.deepEqual(late, ['C']);
  const mark = await tab.$eval('.fs-gantt-deadline[data-id="D"]', (e) => parseFloat(e.style.left));
  assert.ok(near(mark, await xOf(tab, at(14, 0))), 'the deadline mark of D sits at midnight after its day');
  await tab.evaluate(() => window.gantt.focusBar('C'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  const start = at(12, 8);
  const end = at(12, 17);
  assert.deepEqual(await records(tab), oracle('backward', (d) => d.update('C', { start, end, duration: 480 })));
  assert.equal((await records(tab)).find((r) => r.id === 'A').start, at(9, 8), 'A pulled a day earlier');
  assert.equal(await live(tab), `Saved Task C, start ${fmt(start)}, end ${fmt(end)}, 2 other tasks moved`);
  await frames(tab);
  await assertAtStored(tab, 'after the move');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), want, 'one undo restores every task');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a deadline moved past every bar, later or earlier, widens the scale so its mark can be scrolled to and drawn', { skip }, async () => {
  const tab = await open('?case=backward');
  const markAt = async (id, m) => {
    await tab.evaluate((m) => {
      const right = document.querySelector('.fs-gantt-right');
      right.scrollLeft = window.gantt.xOf(m) - right.clientWidth / 2;
    }, m);
    await frames(tab);
    const left = await tab.$eval(`.fs-gantt-deadline[data-id="${id}"]`, (e) => parseFloat(e.style.left)).catch(() => undefined);
    assert.ok(left !== undefined && near(left, await xOf(tab, m)), `the deadline mark of ${id} is drawn at its time, got ${left}`);
  };
  await tab.evaluate(() => window.store.transact((d) => d.update('D', { due: '2026-11-27' })));
  await frames(tab);
  await markAt('D', at(28, 0));
  assert.match((await bars(tab)).D.label, /, deadline 2026-11-28 00:00(,|$)/);
  await tab.evaluate(() => window.store.transact((d) => d.update('D', { due: '2026-10-21' })));
  await frames(tab);
  await markAt('D', at(1, 0) - 10 * 1440);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('MSO, FNLT, and ALAP tasks are drawn where the engine places them; a move that pushes C past its FNLT is refused with a conflict badge', { skip }, async () => {
  const tab = await open('?case=constraints');
  const want = oracle('constraints');
  assert.deepEqual(await records(tab), want);
  const drawn = await assertAtStored(tab, 'first render');
  assert.ok(near(drawn.D.left, await xOf(tab, at(6, 8))), 'D starts on its MSO date');
  assert.ok(near(drawn.E.left, await xOf(tab, at(6, 8))), 'E, ALAP after A, starts as late as the project allows, not the day after A');
  assert.ok(near(drawn.C.right, await xOf(tab, at(4, 17))), 'C ends before its FNLT');
  const version = await tab.evaluate(() => window.store.version);
  await tab.evaluate(() => window.gantt.focusBar('A'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const badge = tab.locator('.fs-gantt-badge:not([hidden])');
  assert.equal(await badge.textContent(), 'Not saved: conflicts with Task C');
  assert.equal(await badge.getAttribute('data-refused'), '', 'the badge shows as a refusal');
  assert.equal(await live(tab), 'Not saved: conflicts with Task C');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.deepEqual(await records(tab), want);
  await frames(tab);
  await assertAtStored(tab, 'after the refusal');
  // One day later C still finishes on Thursday, by its FNLT.
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await records(tab), oracle('constraints', (d) => d.update('A', { start: at(3, 8), end: at(3, 17), duration: 480 })));
  assert.equal(await tab.locator('.fs-gantt-badge:not([hidden])').count(), 0, 'the badge is gone after a save');
  await tab.close();
});

test('predecessors read through a function are drawn, but a hovered bar shows no link handle and L starts no link', { skip }, async () => {
  const handlesShown = async (tab) => {
    const b = await tab.locator('.fs-gantt-bar[data-id="A"]').boundingBox();
    await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await frames(tab);
    return tab.locator('.fs-gantt-handle:not([hidden])').count();
  };
  let tab = await open('?case=constraints');
  assert.equal(await handlesShown(tab), 2, 'with a predecessors key a hovered bar shows both handles');
  await tab.close();
  tab = await open('?case=fnpreds');
  assert.deepEqual(await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id).sort()), ['B:0', 'C:0', 'E:0'], 'every link drawn');
  assert.equal(await handlesShown(tab), 0);
  await tab.evaluate(() => window.gantt.focusBar('A'));
  const version = await tab.evaluate(() => window.store.version);
  await tab.keyboard.press('l');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.doesNotMatch(await live(tab), /^Link/);
  assert.equal(await tab.locator('.fs-gantt-draft[d]:not([d=""])').count(), 0, 'no draft line');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  await tab.close();
});

test('predecessors in a nested field are drawn, and a keyboard link writes there, leaving the other keys as they were', { skip }, async () => {
  const tab = await open('?case=nestedpreds');
  const dep = (id) => tab.evaluate((id) => window.store.get(id).dep, id);
  assert.deepEqual(
    await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id).sort()),
    ['B:0', 'C:0', 'D:0', 'E:0', 'F:0', 'F:1', 'G:0', 'G:1'],
    'every nested link is drawn',
  );
  const box = await tab.locator('.fs-gantt-bar[data-id="A"]').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-handle:not([hidden])').count(), 2, 'an accessor is writable, so a hovered bar shows both handles');
  const before = await tab.evaluate(() => window.store.ids().map((id) => ({ ...window.store.get(id), dep: undefined, start: undefined, end: undefined })));
  await tab.evaluate(() => window.gantt.focusBar('A'));
  await tab.keyboard.press('l');
  for (let k = 0; k < 3; k++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.match(await live(tab), /^Link/, 'the link was saved');
  assert.deepEqual(await dep('D'), { tag: 'd', blocks: [{ source: 'B', type: 'FF' }, { source: 'A', type: 'FS' }] }, 'the new link joins the nested list, beside the key of its own');
  assert.deepEqual(
    await tab.evaluate(() => window.store.ids().map((id) => ({ ...window.store.get(id), dep: undefined, start: undefined, end: undefined }))),
    before,
    'no key outside the nested field and the dates the schedule writes changed',
  );
  assert.ok((await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id))).includes('D:1'), 'the new link is drawn');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await dep('D'), { tag: 'd', blocks: [{ source: 'B', type: 'FF' }] }, 'one undo takes the link back and leaves the nested field as it was');
  assert.deepEqual(await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id).sort()), ['B:0', 'C:0', 'D:0', 'E:0', 'F:0', 'F:1', 'G:0', 'G:1']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('each link type draws one path per link of that type, leaving and entering its bars on the sides the type names', { skip }, async () => {
  const ROW = 32;
  const { store } = scenario('links');
  const pred = (id) => store.get(id.split(':')[0]).preds[Number(id.split(':')[1])];
  const typeOf = (id) => pred(id).type ?? 'FS';
  const byType = (ids) => Object.fromEntries(['FS', 'SS', 'FF', 'SF'].map((t) => [t, ids.filter((id) => typeOf(id) === t).sort()]));
  const want = byType(store.ids().flatMap((id) => (store.get(id).preds ?? []).map((_, k) => `${id}:${k}`)));
  assert.deepEqual(Object.values(want).map((ids) => ids.length), [3, 2, 2, 1], 'the scenario links three FS, two SS, two FF, one SF');
  const tab = await open('?case=links');
  assert.equal(await tab.locator('.fs-gantt-bar').count(), store.ids().length, 'every row is in the rendered window');
  const { paths, ends } = await tab.evaluate((ROW) => {
    const svg = document.querySelector('.fs-gantt-links svg');
    const [ox, oy] = [parseFloat(svg.style.left), parseFloat(svg.style.top)];
    const paths = [...svg.querySelectorAll('path[data-id]')].map((p) => ({
      id: p.dataset.id,
      points: p.getAttribute('d').slice(1).split('L').flatMap((pt) => pt.split(',').map(Number)).map((v, k) => v + (k % 2 ? oy : ox)),
    }));
    const ends = Object.fromEntries(
      window.store.ids().map((id, row) => {
        const r = window.store.get(id);
        const x = window.gantt.xOf(r.start);
        return [id, { x, width: window.gantt.xOf(r.end) - x, rowTop: row * ROW, rowHeight: ROW }];
      }),
    );
    return { paths, ends };
  }, ROW);
  assert.deepEqual(byType(paths.map((p) => p.id)), want, 'drawn links per type');
  const side = (end, letter) => (letter === 'F' ? end.x + end.width : end.x);
  const outward = (letter) => (letter === 'F' ? 1 : -1);
  for (const { id, points: g } of paths) {
    const type = typeOf(id);
    const from = ends[pred(id).source];
    const to = ends[id.split(':')[0]];
    const n = g.length;
    assert.ok(near(g[0], side(from, type[0])) && near(g[1], from.rowTop + ROW / 2), `${id} ${type}: leaves the source ${type[0] === 'F' ? 'end' : 'start'} at its row middle`);
    assert.ok(near(g[n - 2], side(to, type[1])) && near(g[n - 1], to.rowTop + ROW / 2), `${id} ${type}: reaches the target ${type[1] === 'F' ? 'end' : 'start'} at its row middle`);
    assert.equal(Math.sign(g[2] - g[0]), outward(type[0]), `${id} ${type}: first run points away from the source bar`);
    assert.equal(Math.sign(g[n - 4] - g[n - 2]), outward(type[1]), `${id} ${type}: last run comes from outside the target bar`);
    const route = routeLink(type, from, to);
    assert.ok(onRoute(g, route, near), `${id} ${type}: drawn ${g} on route ${route}, its runs spread`);
  }
  await tab.close();
});

test('without a bar to tab to, the timeline pane is the tab stop after the splitter; with bars it is not', { skip }, async () => {
  for (const [name, stop] of [['empty', true], ['backward', false]]) {
    const tab = await open(`?case=${name}`);
    assert.equal(await tab.$eval('.fs-gantt-right', (r) => r.tabIndex), stop ? 0 : -1, name);
    await tab.focus('.fs-gantt-split');
    await tab.keyboard.press('Tab');
    const at = await tab.evaluate(() => (document.activeElement.classList.contains('fs-gantt-right') ? 'pane' : document.activeElement.classList.contains('fs-gantt-bar') ? 'bar' : document.activeElement.className));
    assert.equal(at, stop ? 'pane' : 'bar', `${name}: Tab from the splitter`);
    await tab.close();
  }
});

/** The resolved calendar of each task in the crew scenario, as autoSchedule intersects it. */
function crewCalendars() {
  const s = scenario('crew');
  const cals = taskCalendars(s.calendar, s.calendars, s.resources);
  return (r) => cals.calendars.get(cals.key(r.calendar, r.assigned ?? [])) ?? s.calendar;
}

test('resource calendars: bars span the shift where their resources meet, the load panel counts shift hours, and a reassignment re-spans the bar', { skip }, async () => {
  const tab = await open('?case=crew');
  const want = oracle('crew');
  assert.deepEqual(await records(tab), want);
  let drawn = await assertAtStored(tab, 'first render');
  const c = want.find((r) => r.id === 'C');
  assert.deepEqual([c.start, c.end], [at(2, 12), at(5, 14)], 'C works 12:00-14:00, where the early and late shifts meet');
  assert.match(drawn.C.label, /, duration 1d(,|$)/, 'the name counts work on the shared shift, not on the office calendar');

  const calendarOf = crewCalendars();
  const names = { ann: 'Ann', bob: 'Bob', cat: 'Cat', dan: 'Dan' };
  const checkLoad = async (why) => {
    const records = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
    const buckets = await tab.$$eval('.fs-gantt-bucket', (bs) => bs.map((b) => ({ resource: b.dataset.resource, start: Number(b.dataset.start), label: b.getAttribute('aria-label') })));
    assert.ok(buckets.length > 10, `${why}: ${buckets.length} buckets`);
    const s = scenario('crew');
    for (const b of buckets) {
      const items = records.flatMap((r) => (r.assigned ?? []).filter((a) => a.resource === b.resource).map((a) => ({ units: a.units ?? 1, start: r.start, end: r.end, calendar: calendarOf(r) })));
      const own = s.calendars.get(s.resources.calendar(s.resources.records.get(b.resource))) ?? s.calendar;
      const [{ load, available }] = resourceLoad(items, [{ start: b.start, end: b.start + 1440 }], own, 1);
      assert.equal(b.label, DEFAULT_MESSAGES.load({ resource: names[b.resource], start: b.start, end: b.start + 1440, load, available, over: load > available }), `${why}: ${b.resource} on ${fmt(b.start)}`);
    }
    return buckets;
  };
  const buckets = await checkLoad('first render');
  const saturday = buckets.find((b) => b.resource === 'ann' && b.start === at(7, 0));
  assert.equal(saturday?.label, 'Ann, 2026-11-07 00:00, 0m of 1d', "Ann's early shift works Saturdays");
  assert.ok(!buckets.some((b) => b.resource === 'dan' && b.start === at(7, 0)), 'Dan, on the office calendar, has no Saturday bucket');

  const cell = (task) => tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${task}")) [aria-colindex="2"]`);
  await cell('Task A').click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid select').selectOption({ label: 'Bob' });
  await tab.keyboard.press('Enter');
  const moved = oracle('crew', (d) => d.update('A', { assigned: [{ resource: 'bob' }] }));
  assert.deepEqual(await records(tab), moved, 'A moves to the late shift');
  assert.deepEqual(['start', 'end'].map((k) => moved.find((r) => r.id === 'A')[k]), [at(2, 12), at(2, 20)]);
  await frames(tab);
  drawn = await assertAtStored(tab, 'after the reassignment');
  assert.ok(near(drawn.A.left, await xOf(tab, at(2, 12))), 'A redrawn from 12:00');
  assert.equal(await cell('Task A').textContent(), 'Bob');
  await checkLoad('after the reassignment');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await records(tab), want, 'one undo restores A and its shift');
  await assertAtStored(tab, 'after undo');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a keyboard step moves a task on a shared shift one day: C at 12:00, the middle of its day cell, does not skip a day', { skip }, async () => {
  const tab = await open('?case=crew');
  const step = async (key) => {
    await tab.evaluate(() => window.gantt.focusBar('C'));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press(key);
    await tab.keyboard.press('Enter');
  };
  const onTuesday = oracle('crew', (d) => d.update('C', { start: at(3, 12), end: at(6, 14), duration: 480 }));
  await step('ArrowRight');
  assert.deepEqual(await records(tab), onTuesday, 'ArrowRight moves C from Monday 2026-11-02 to Tuesday 11-03, not Wednesday 11-04');
  // C ends last, so each step also moves the project finish.
  const finish = (rs) => fmt(Math.max(...rs.map((r) => r.end)));
  assert.equal(await live(tab), `Saved Task C, start ${fmt(at(3, 12))}, end ${fmt(at(6, 14))}, project finish from ${finish(oracle('crew'))} to ${finish(onTuesday)}`);
  // autoSchedule puts C back on Monday, the project start, if it moves earlier. So the left step starts from Tuesday.
  await step('ArrowLeft');
  assert.deepEqual(await records(tab), oracle('crew'), 'ArrowLeft moves C back one day, to Monday');
  assert.equal(await live(tab), `Saved Task C, start ${fmt(at(2, 12))}, end ${fmt(at(5, 14))}, project finish from ${finish(onTuesday)} to ${finish(oracle('crew'))}`);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), onTuesday, 'one undo takes back only the ArrowLeft move');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a task dragged a day earlier exports through icsTasks, timed and as whole days, and reads back with its moved start and end, with no request', { skip }, async () => {
  const tab = await open('?case=backward');
  const from = await tab.evaluate(() => {
    const b = document.querySelector('.fs-gantt-bar[data-id="D"]').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, day: window.gantt.xOf(1440) - window.gantt.xOf(0) };
  });
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x - (from.day * k) / 10, from.y);
  await tab.mouse.up();
  await frames(tab);
  const tasks = await records(tab);
  assert.deepEqual(tasks, oracle('backward', (d) => d.update('D', { start: at(12), end: at(12, 17), duration: 480 })), 'D moved to Thursday');
  const requests = [];
  tab.on('request', (r) => requests.push(r.url()));
  const [timed, days] = await tab.evaluate(() => [window.exportIcs(), window.exportIcs(true)]);
  assert.deepEqual(requests, [], 'the export sends nothing');
  const day = (m) => Math.floor(m / 1440) * 86_400_000;
  for (const [text, dateOnly] of [[timed, false], [days, true]]) {
    const back = readIcs(text).records;
    assert.deepEqual(back.map((r) => r.id), tasks.map((t) => `${t.id}@gantt.example`));
    tasks.forEach((t, i) => {
      const want = dateOnly ? [day(t.start), day(t.end - 1)] : [t.start * 60_000, t.end * 60_000];
      assert.deepEqual([icsFields.start.read(back[i], 'UTC'), icsFields.end.read(back[i], 'UTC')], want.map((wall) => ({ wall, dateOnly })), `${t.id}${dateOnly ? ' days' : ''}`);
    });
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const [search, text] of [['', DEFAULT_MESSAGES.refused({ kind: 'no-working-time', tasks: ['C'] }, () => 'Task C')], ['&refused=custom', 'custom no-working-time']])
test(`a reassignment that leaves a task no working time is refused in the grid editor with messages.refused${search && ' replaced'}, store unchanged`, { skip }, async () => {
  const tab = await open(`?case=crew${search}`);
  const version = await tab.evaluate(() => window.store.version);
  // C keeps Bob (12:00-20:00); Cat works 20:00-24:00, so the two share no hour.
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Task C")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  const select = tab.locator('.fs-grid select');
  await select.selectOption({ label: 'Cat' });
  await tab.keyboard.press('Enter');
  assert.equal(await select.getAttribute('aria-invalid'), 'true', 'the editor stays open, marked invalid');
  const message = await tab.evaluate(() => document.getElementById(document.querySelector('.fs-grid select').getAttribute('aria-describedby'))?.textContent);
  assert.equal(message, text);
  assert.equal((await tab.locator('.fs-grid-live').textContent()).replaceAll('\u200B', ''), text);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.deepEqual(await records(tab), oracle('crew'));
  await tab.keyboard.press('Escape');
  assert.equal(await tab.locator('.fs-grid select').count(), 0, 'Escape closes the editor');
  await tab.close();
});

for (const [search, text] of [['', DEFAULT_MESSAGES.refused({ kind: 'no-working-time', tasks: ['C'] }, () => 'Task C')], ['&refused=custom', 'custom no-working-time']])
test(`a pasted reassignment the scheduler refuses announces messages.refused${search && ' replaced'} in the grid, store unchanged, no page error`, { skip }, async () => {
  const tab = await open(`?case=crew${search}`);
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const version = await tab.evaluate(() => window.store.version);
  await tab.evaluate(() => navigator.clipboard.writeText('cat'));
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Task C")) [aria-colindex="2"]').click();
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal((await tab.locator('.fs-grid-live').textContent()).replaceAll('\u200B', ''), text);
  assert.deepEqual(tab.errors, []);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'no undo step');
  assert.deepEqual(await records(tab), oracle('crew'));
  await tab.close();
});

// Ctrl/Cmd+D fills Task C's resource cell from Task B's above, Ctrl/Cmd+R from its own name cell on the left. Each
// setup gives that source cell Cat, whose night shift shares no hour with Bob, Task C's second resource.
for (const [key, name, setup] of [
  ['d', 'Task C', ['B', { assigned: [{ resource: 'cat' }] }]],
  ['r', 'cat', ['C', { name: 'cat' }]],
])
test(`a Ctrl/Cmd+${key.toUpperCase()} fill that leaves a task no working time announces messages.refused in the grid, store unchanged, no page error`, { skip }, async () => {
  const tab = await open('?case=crew');
  await tab.evaluate(([id, patch]) => window.store.transact((d) => d.update(id, patch)), setup);
  const want = oracle('crew', (d) => d.update(...setup));
  assert.deepEqual(await records(tab), want, 'the setup is saved');
  const version = await tab.evaluate(() => window.store.version);
  await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${name}")) [aria-colindex="2"]`).click();
  await tab.keyboard.press(`ControlOrMeta+${key}`);
  assert.equal((await tab.locator('.fs-grid-live').textContent()).replaceAll('\u200B', ''), DEFAULT_MESSAGES.refused({ kind: 'no-working-time', tasks: ['C'] }, () => name));
  assert.deepEqual(tab.errors, []);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.deepEqual(await records(tab), want);
  await tab.close();
});

test('a click in the crew grid pane selects the clicked row and its bar alone, and every row shows its own task, also sorted and after edits', { skip }, async () => {
  const tab = await open('?case=crew');
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const names = { ann: 'Ann', bob: 'Bob', cat: 'Cat', dan: 'Dan' };
  const shown = (r) => [r.name, r.assigned.length ? `${names[r.assigned[0].resource]}${r.assigned.length > 1 ? ` +${r.assigned.length - 1}` : ''}` : ''];
  const view = () =>
    tab.evaluate(() => {
      const mid = (el) => {
        const b = el.getBoundingClientRect();
        return (b.top + b.bottom) / 2;
      };
      const bars = [...document.querySelectorAll('.fs-gantt-bar')].map((b) => ({ id: b.dataset.id, mid: mid(b), selected: b.hasAttribute('data-selected') }));
      return [...document.querySelectorAll('.fs-grid-body [role=row]')].map((row) => {
        const bar = bars.find((b) => b.mid > row.getBoundingClientRect().top && b.mid < row.getBoundingClientRect().bottom);
        return {
          id: bar?.id,
          barSelected: bar?.selected,
          selected: row.getAttribute('aria-selected') === 'true',
          cells: [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent),
          focused: [...row.querySelectorAll('[role=gridcell]')].findIndex((c) => c.contains(document.activeElement)) + 1,
        };
      });
    });
  const check = async (why) => {
    const byId = new Map((await records(tab)).map((r) => [r.id, r]));
    for (const name of ['Task A', 'Task B', 'Task C'])
      for (const col of [1, 2]) {
        await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${name}")) [aria-colindex="${col}"]`).click();
        const clicked = `${why}, ${name} column ${col}`;
        for (const row of await view()) {
          const hit = row.cells[0] === name;
          assert.deepEqual(row.cells, shown(byId.get(row.id)), `${clicked}: the row level with bar ${row.id} shows that task`);
          assert.deepEqual([row.selected, row.barSelected, row.focused], hit ? [true, true, col] : [false, false, 0], `${clicked}: row ${row.cells[0]}`);
        }
      }
  };
  await check('first render');
  await tab.locator('.fs-grid [role=columnheader]:has-text("Task")').first().click();
  await tab.locator('.fs-grid [role=columnheader]:has-text("Task")').first().click();
  assert.deepEqual((await view()).map((r) => r.cells[0]), ['Task C', 'Task B', 'Task A'], 'sorted by name, descending');
  await check('sorted');
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Task A")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid select').selectOption({ label: 'Bob' });
  await tab.keyboard.press('Enter');
  await check('after a reassignment');
  await tab.evaluate(() => navigator.clipboard.writeText('cat'));
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Task C")) [aria-colindex="2"]').click();
  await tab.keyboard.press('ControlOrMeta+v');
  assert.match((await tab.locator('.fs-grid-live').textContent()).replaceAll('\u200B', ''), /^Not saved: /, 'the paste is refused');
  await check('after a refused paste');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('grouped by first resource: group rows read gridMessages.groupRow and their span; a resource edit moves a task to its new group in one transaction', { skip }, async () => {
  const tab = await open('?case=crew&group');
  const groups = () => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group')].map((g) => g.title));
  const want = (rs) => {
    const by = new Map();
    for (const r of rs) {
      const key = r.assigned[0]?.resource ?? 'nobody';
      const g = by.get(key) ?? { n: 0, start: Infinity, end: -Infinity };
      by.set(key, { n: g.n + 1, start: Math.min(g.start, r.start), end: Math.max(g.end, r.end) });
    }
    return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, g]) => `Crew ${key} (${g.n}) · ${DEFAULT_MESSAGES.groupDates(g.start, g.end)}`);
  };
  assert.deepEqual(await groups(), want(await records(tab)), 'the custom label, then the span the Gantt adds');
  assert.deepEqual((await groups()).map((g) => g.split(' · ')[0]), ['Crew ann (2)', 'Crew nobody (1)']);
  const version = await tab.evaluate(() => window.store.version);
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("Task B")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid select').selectOption({ label: 'Bob' });
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await records(tab);
  assert.deepEqual(now.find((r) => r.id === 'B').assigned, [{ resource: 'bob' }]);
  assert.equal(await tab.evaluate(() => window.store.version), version + 1, 'one transaction');
  assert.deepEqual(await groups(), want(now), 'B under Bob, the empty group gone, the spans from the new dates');
  assert.deepEqual((await groups()).map((g) => g.split(' · ')[0]), ['Crew ann (2)', 'Crew bob (1)']);
  const bands = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-group[data-group]')].map((b) => JSON.parse(b.dataset.group)[0]).sort());
  assert.deepEqual(bands, ['ann', 'bob'], 'the bands follow in the same frame');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

// In the Gantt the snap is the bottom scale cell, so at a 15-minute zoom one visible cell is one
// snap step. A drag measures visible time; a keyboard step is a snap step over working time either way.
const quarterDrag = async (search, cells) => {
  const tab = await open(`?case=constraints&quarter${search}`);
  await tab.evaluate(() => {
    document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(window.store.get('A').start) - 100;
  });
  await frames(tab);
  const box = await tab.locator('.fs-gantt-bar[data-id="A"]').boundingBox();
  const from = { x: box.x + 60, y: box.y + box.height / 2 };
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + (cells * 20 * k) / 10, from.y);
  await tab.mouse.up();
  await frames(tab);
  const start = await tab.evaluate(() => window.store.get('A').start);
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return fmt(start);
};

test('15-minute zoom, hidden time: a bar dragged by 17 visible cells starts 17 quarter hours of visible time later', { skip }, async () => {
  assert.equal(await quarterDrag('&hide', 17), '2026-11-02 13:15', 'sixteen cells to the lunch fold, one past it');
  assert.equal(await quarterDrag('', 17), '2026-11-02 13:00', 'without hiding the 17th cell is 12:15, in lunch, so 13:00');
});

test('15-minute zoom: a keyboard move steps the same with hidden time on and off', { skip }, async () => {
  const moved = async (search) => {
    const tab = await open(`?case=constraints&quarter${search}`);
    await tab.evaluate(() => window.gantt.focusBar('A'));
    await tab.keyboard.press('Enter');
    for (let k = 0; k < 17; k++) await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    const start = await tab.evaluate(() => window.store.get('A').start);
    assert.deepEqual(tab.errors, []);
    await tab.close();
    return fmt(start);
  };
  const on = await moved('&hide');
  assert.equal(on, await moved(''));
  assert.equal(on, '2026-11-02 13:15', 'seventeen working quarter hours from 08:00, over lunch');
});
