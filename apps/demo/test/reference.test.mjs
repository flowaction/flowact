// Reference scenario on reference.html: per service, the contract fixture loaded through its adapter into one
// store shows the same record with the same values in the Grid, Gantt, Scheduler, Kanban, Timeline and Workload view, and an edit
// in one view shows in the others, written in the notation the record had. The expected screen comes from the service profile
// (src/reference-profiles.ts): every value is read once through the adapter, and each view's rule in SHOWS says how it
// draws that value. Cases come from the service's manifest.json (representations and edges in the files the page
// loads), so a new manifest entry adds a case or fails the mapping test until the profile says why no view shows it.
// The flow chart's weekly counts per board column are hand-counted from the fixtures (FLOW), and a board move must add
// to them through the page's change recorder. The bar plot's records per board column must be the last of those counts
// and follow a board move and its undo.
// The browser runs in Pacific/Kiritimati, away from every display zone, so a view that used the runtime zone would show
// other dates.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { mspdiFields, mspdiText, readMspdi } from '@flowact/mspdi';
import { changedPaths } from '@flowact/reference';
import { loadItems, MINUTES_PER_DAY, resourceLoad, WorkCalendar } from '@flowact/scheduling';
import { assignmentLanes } from '@flowact/timeline';
import { itemTimes } from '../../../packages/timeline-view/src/layout.ts';
import { readFixture } from '@flowact/reference/node';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { inBrowser } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';
import { PROFILES, SERVICES, SHOWS, shownText } from '../src/reference-profiles.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { content, dict, pages as pdfPages, readPdf, streamData, toUnicode } from '../../../packages/export/test/pdf-read.ts';

const skip = browserSkip();
const DAY = 86_400_000;
const ZONES = ['UTC', 'America/New_York', 'Asia/Seoul'];
const SPAN = ['start', 'end'];
/** Waiting relations to a record not in the fixture, per service. */
const OUTSIDE = { jira: 0, clickup: 0, monday: 1, asana: 1, icalendar: 0 };
/**
 * PERT edges, counted by hand in each manifest's `relations` list apart from the page's profile: Jira's 2 `is held up by`
 * entries; ClickUp's 3 `depends_on`; monday's 9 dependency entries less the 1 to 9180000999; Asana's 2 `dependencies`
 * less the 1 to 1208800000000199; iCalendar's RELATED-TO entries are hierarchy, no waiting.
 */
const PERT_EDGES = { jira: 2, clickup: 3, monday: 8, asana: 1, icalendar: 0 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/reference.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// The expected screen

/** The service's records as the page loads them, and each file's parsed tree by name. */
function load(service) {
  const p = PROFILES[service];
  const parsed = Object.fromEntries(p.files.map((f) => [f, p.parse(readFileSync(new URL(`../../../fixtures/contracts/${service}/${f}`, import.meta.url)))]));
  return { p, parsed, records: Object.values(parsed).flatMap((t) => p.records(t)) };
}

/** Each profile's Workload lanes, from its fixture as the page loads it. */
const WORK = new Map(SERVICES.map((s) => {
  const { p, parsed, records } = load(s);
  return [p, p.workload(records, Object.values(parsed))];
}));
/** The Workload view's lane for a record with no assignee (reference.ts). */
const UNASSIGNED = 'Unassigned';
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, MINUTES_PER_DAY]]) });
/** The names of the Workload lanes `r` sits in: its assignees, or Unassigned. */
function workLanes(p, r) {
  const w = WORK.get(p);
  const ids = [...new Set(w.field.read(r).map((a) => a.resource))];
  return ids.length ? ids.map((id) => w.resources.find((x) => x.id === id).name) : [UNASSIGNED];
}

/** The page's and the browser's Intl may space a range or an AM/PM differently. */
const spaced = (t) => t.replace(/\s/g, ' ');
/**
 * The span a Timeline item names (packages/timeline-view/README.md item shape), as [from, to, dateOnly]: a date-only end
 * covers its day; an end before the start, or one value alone, is a mark at that value, a day when date-only. Kind of
 * the start, or of the one value.
 */
function timelineSpan(s, e) {
  const end = e && e.wall + (e.dateOnly ? DAY : 0);
  const one = (v, at) => [at, at + (v.dateOnly ? DAY : 0), v.dateOnly];
  return s && e && end >= s.wall ? [s.wall, end, s.dateOnly] : s ? one(s, s.wall) : one(e, end - (e.dateOnly ? DAY : 0));
}
/** The dates each span names, written by the Intl of the browser under test: engines differ (WebKit's " at "). */
const timelineWhen = (spans) =>
  inBrowser(browser, (spans) => {
    const date = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
    const dateTime = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return spans.map((span) => {
      if (!span) return null;
      const [from, to, dateOnly] = span;
      if (!dateOnly) return to === from ? dateTime.format(from) : dateTime.formatRange(from, to);
      const last = Math.max(from, to - 86_400_000);
      return last === from ? date.format(from) : date.formatRange(from, last);
    });
  }, spans);

/** What each view should show of each record in `zone`, by record id. */
async function model(p, records, zone) {
  const label = (id) => p.column.columns.find((c) => c.id === id)?.label ?? String(id);
  const whens = await timelineWhen(
    records.map((r) => {
      const [s, e] = [p.times.start.field.read(r, zone), p.times.end.field.read(r, zone)];
      return s || e ? timelineSpan(s, e) : null;
    }),
  );
  return Object.fromEntries(
    records.map((r, i) => {
      const read = (k) => p.times[k].field.read(r, zone) ?? null;
      const s = read('start');
      const e = read('end');
      const one = s ?? e;
      const partial = (rule) => (s && e ? 'both' : s ? rule.startOnly : e ? rule.endOnly : 'hidden');
      const grid = {
        id: String(p.id(r)),
        title: p.title(r),
        column: label(p.column.read(r)),
        ...Object.fromEntries(Object.keys(p.times).map((k) => [k, shownText(read(k))])),
        ...Object.fromEntries(Object.entries(p.durations).map(([k, d]) => [k, String(d.field.read(r) ?? '')])),
      };
      const gantt = { both: { start: s && shownText(s), end: e && shownText(e) }, start: s && { start: shownText(s), end: null }, end: e && { start: null, end: shownText(e) }, hidden: null }[partial(SHOWS.gantt)];
      const scheduler = { both: { start: shownText(s), end: shownText(e) }, single: { start: shownText(one), end: shownText(one) }, hidden: null }[partial(SHOWS.scheduler)];
      const kanban = { column: label(p.column.read(r)), start: shownText(s), end: shownText(e) };
      // The lane is the board column (reference.ts); the item names its title, dates and lane.
      const timeline = s || e ? spaced(`${p.title(r)}, ${whens[i]}, ${label(p.column.read(r))}`) : SHOWS.timeline.none;
      // The Workload view draws the item in each assignee's lane, named as the Timeline view names it.
      const workload = s || e ? workLanes(p, r).map((l) => spaced(`${p.title(r)}, ${whens[i]}, ${l}`)).sort() : SHOWS.timeline.none;
      return [String(p.id(r)), { grid, gantt, scheduler, kanban, timeline, workload }];
    }),
  );
}

/** The months the Scheduler visits to see every record: the month of its first date in `zone`. */
const monthsOf = (p, records, zone) =>
  [...new Set(records.map((r) => p.times.start.field.read(r, zone) ?? p.times.end.field.read(r, zone)).filter(Boolean).map((v) => iso(v.wall).slice(0, 7)))].map((m) => Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1));

// Reading the screen

/** `now` fixes the page's clock (Date), where the local change recorder takes its times from. */
async function open(service, zone = 'UTC', now) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati' });
  if (now) await context.clock.setFixedTime(now);
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?service=${service}&zone=${encodeURIComponent(zone)}`);
  // A fixed clock also fakes `performance`, which then keeps no marks; the page sets `store` after its last mark anyway.
  await tab.waitForFunction((now) => window.store && (now || performance.getEntriesByName('fs:first-render').length > 0), Boolean(now));
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const stored = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));

/** "Friday, November 27" in `year`, or in the next year when its month comes before `afterMonth`. */
function dayOf(text, year, afterMonth) {
  const m = /^\w+, (\w+) (\d+)$/.exec(text);
  assert.ok(m, `day text ${text}`);
  const month = MONTHS.indexOf(m[1]);
  return iso(Date.UTC(month < afterMonth ? year + 1 : year, month, Number(m[2])));
}
/** "9:05 PM" as "21:05". */
function timeOf(text) {
  const m = /^(\d+):(\d\d) ([AP])M$/.exec(text);
  assert.ok(m, `time text ${text}`);
  return `${String((Number(m[1]) % 12) + (m[3] === 'P' ? 12 : 0)).padStart(2, '0')}:${m[2]}`;
}
/** The span an event's accessible name states, as `shownText` writes it. The name has no year; its start key has. */
function eventSpan(key, name, title) {
  const start = new Date(Number(key));
  const [y, mo] = [start.getUTCFullYear(), start.getUTCMonth()];
  // The event a drag picked stays selected, which its name says last.
  const when = name.slice(title.length + 2).replace(/, selected$/, '');
  let m = /^(\w+, \w+ \d+)(?: to (\w+, \w+ \d+))?, all day$/.exec(when);
  if (m) return { start: dayOf(m[1], y, mo), end: m[2] ? dayOf(m[2], y, mo) : dayOf(m[1], y, mo) };
  m = /^(\w+, \w+ \d+), (\d+:\d\d [AP]M)(?: to (?:(\w+, \w+ \d+), )?(\d+:\d\d [AP]M))?$/.exec(when);
  assert.ok(m, `event name ${name}`);
  const from = `${dayOf(m[1], y, mo)} ${timeOf(m[2])}`;
  if (!m[4]) return { start: from, end: from };
  // A timed event that ends at the next midnight names no end date (packages/scheduler/src/view.ts:542).
  const to = m[3] ? dayOf(m[3], y, mo) : timeOf(m[4]) === '00:00' ? iso(Date.parse(from.slice(0, 10)) + DAY) : from.slice(0, 10);
  return { start: from, end: `${to} ${timeOf(m[4])}` };
}

/** Every view's reading of `records` in `zone`, in the expected screen's shape. The Scheduler's month view visits each record's month. */
async function screen(tab, p, records, zone = 'UTC') {
  const raw = await tab.evaluate(async (months) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = { grid: [], gantt: [], scheduler: [], kanban: [], timeline: [], workload: [] };
    for (const row of document.querySelectorAll('#grid .fs-grid-body > .fs-grid-row:not([hidden])')) {
      // The tree column's toggle glyph is not part of the value.
      out.grid.push([...row.querySelectorAll('[aria-colindex]')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((c) => (c.querySelector('.fs-grid-toggle')?.nextElementSibling ?? c).textContent));
    }
    for (const b of document.querySelectorAll('#gantt [data-kind]')) out.gantt.push([b.dataset.id, b.getAttribute('aria-label')]);
    for (const m of months) {
      window.scheduler.setDate(m);
      await frame();
      for (const b of document.querySelectorAll('#scheduler .fs-sched-ev[data-key]')) out.scheduler.push([b.dataset.key, b.querySelector('.fs-sched-sr').textContent]);
      window.timeline.setDate(m);
      await frame();
      for (const b of document.querySelectorAll('#timeline .fs-tl-item')) out.timeline.push([b.dataset.key, b.getAttribute('aria-label'), b.closest('.fs-tl-row').querySelector('[role=rowheader]').textContent]);
      window.workload.setDate(m);
      await frame();
      for (const b of document.querySelectorAll('#workload .fs-tl-item')) out.workload.push([b.dataset.key, b.getAttribute('aria-label'), b.closest('.fs-tl-row').querySelector('[role=rowheader]').textContent]);
    }
    for (const b of document.querySelectorAll('#timeline .fs-tl-ud[data-undated]')) out.timeline.push([b.dataset.undated, null, null]);
    for (const b of document.querySelectorAll('#workload .fs-tl-ud[data-undated]')) out.workload.push([b.dataset.undated, null, null]);
    for (const c of document.querySelectorAll('#kanban [data-id]')) {
      out.kanban.push([c.dataset.id, c.closest('[role=list]').getAttribute('aria-label').split(', ')[0], c.querySelector('[data-field=start]').textContent, c.querySelector('[data-field=end]').textContent]);
    }
    return out;
  }, monthsOf(p, records, zone));
  const keys = ['id', 'title', 'column', ...Object.keys(p.times), ...Object.keys(p.durations)];
  const out = Object.fromEntries(records.map((r) => [String(p.id(r)), { grid: null, gantt: null, scheduler: null, kanban: null, timeline: null, workload: null }]));
  for (const cells of raw.grid) out[cells[0]].grid = Object.fromEntries(keys.map((k, i) => [k, cells[i].replace(/^(\d{4}-\d\d-\d\d \d\d:\d\d):\d\d$/, '$1')]));
  for (const [id, name] of raw.gantt) {
    const m = /^(.*?), (?:start (\S+(?: \d\d:\d\d)?), (?:end (\S+(?: \d\d:\d\d)?), |no end)|end (\S+(?: \d\d:\d\d)?), no start)/.exec(name);
    assert.ok(m, `bar name ${name}`);
    // The bar names the record the way the Grid titles it: the profile's Gantt name accessor, not a raw key.
    const title = out[id].grid?.title;
    if (title !== undefined) assert.equal(m[1], title, `bar ${id} named "${name}", Grid title "${title}"`);
    out[id].gantt = { start: m[2] ?? null, end: m[3] ?? m[4] ?? null };
  }
  for (const [key, name] of raw.scheduler) {
    // An iCalendar id holds `@` itself.
    const [id, start] = [key.slice(0, key.lastIndexOf('@')), key.slice(key.lastIndexOf('@') + 1)];
    out[id].scheduler ??= eventSpan(start, name, out[id].grid.title);
  }
  for (const [id, column, start, end] of raw.kanban) out[id].kanban = { column, start, end };
  for (const [id, name, lane] of raw.timeline) {
    if (name !== null) assert.ok(name.endsWith(`, ${lane}`), `item ${id} named "${name}" sits in lane ${lane}`);
    // A record seen in two months is named the same in both.
    const seen = name === null ? SHOWS.timeline.none : spaced(name);
    assert.ok(out[id].timeline === null || out[id].timeline === seen, `item ${id}: "${out[id].timeline}", then "${seen}"`);
    out[id].timeline = seen;
  }
  const lanes = {};
  for (const [id, name, lane] of raw.workload) {
    if (name === null) {
      out[id].workload = SHOWS.timeline.none;
      continue;
    }
    assert.ok(name.endsWith(`, ${lane}`), `workload item ${id} named "${name}" sits in lane ${lane}`);
    // A record seen in two months, or twice in one lane, is one item there.
    (lanes[id] ??= new Set()).add(spaced(name));
  }
  for (const [id, names] of Object.entries(lanes)) {
    assert.equal(out[id].workload, null, `${id} is dated and undated`);
    out[id].workload = [...names].sort();
  }
  return out;
}

/** The two views' readings of `fields` for one record: the Grid shows every field, the others the span only. */
function sameIn(seen, want, fields, what) {
  for (const f of fields) {
    assert.equal(seen.grid?.[f], want.grid[f], `${what} grid ${f}`);
    if (!SPAN.includes(f)) continue;
    for (const v of ['gantt', 'scheduler', 'kanban']) assert.equal(seen[v]?.[f] ?? null, want[v]?.[f] ?? null, `${what} ${v} ${f}`);
    assert.equal(seen.timeline, want.timeline, `${what} timeline`);
    assert.deepEqual(seen.workload, want.workload, `${what} workload`);
  }
}

/** Rows of the page Grid as [id, title, level] and of the Gantt's task list as [title, level], in screen order. */
const trees = (tab) =>
  tab.evaluate(() => {
    const rows = (sel) => [...document.querySelectorAll(`${sel} .fs-grid-body > .fs-grid-row:not([hidden])`)].sort((a, b) => a.ariaRowIndex - b.ariaRowIndex);
    const cells = (row) => [...row.querySelectorAll('[aria-colindex]')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((c) => (c.querySelector('.fs-grid-toggle')?.nextElementSibling ?? c).textContent);
    return {
      grid: rows('#grid').map((row) => [...cells(row).slice(0, 2), Number(row.ariaLevel)]),
      gantt: rows('#gantt').map((row) => [cells(row)[0], Number(row.ariaLevel)]),
    };
  });

/** The tree the profile's parent field makes: [id, title, level] in depth-first store order. A parent not in the store makes a root. */
function treeOf(p, records) {
  const byId = new Map(records.map((r) => [String(p.id(r)), r]));
  const kids = new Map();
  const roots = [];
  for (const r of records) {
    const parent = p.gantt.parent.read(r);
    if (parent !== undefined && byId.has(String(parent))) kids.set(String(parent), [...(kids.get(String(parent)) ?? []), r]);
    else roots.push(r);
  }
  const out = [];
  const walk = (r, level) => {
    out.push([String(p.id(r)), p.title(r), level]);
    for (const k of kids.get(String(p.id(r))) ?? []) walk(k, level + 1);
  };
  for (const r of roots) walk(r, 1);
  return out;
}

// Edits through real input

/** Drags `r`'s Gantt bar `days` days later at day zoom, where a drag snaps to whole days. */
async function dragInGantt(tab, p, r, days) {
  await tab.evaluate((id) => {
    document.getElementById('gantt').scrollIntoView();
    window.gantt.setZoom('day');
    window.gantt.focusBar(id);
  }, String(p.id(r)));
  await frames(tab);
  // focusBar scrolls the least it can, which can leave the bar at the timeline's edge, where a drag scrolls the timeline.
  await tab.evaluate((id) => {
    const pane = document.querySelector('#gantt .fs-gantt-right');
    const [p, b] = [pane, document.querySelector(`#gantt .fs-gantt-bar[data-id="${id}"]`)].map((e) => e.getBoundingClientRect());
    pane.scrollLeft += (b.left + b.right - p.left - p.right) / 2;
  }, String(p.id(r)));
  await frames(tab);
  const [from, to] = await tab.evaluate(
    ([id, days]) => {
      const b = document.querySelector(`#gantt .fs-gantt-bar[data-id="${id}"]`).getBoundingClientRect();
      const px = window.gantt.xOf(1440 * days) - window.gantt.xOf(0);
      const y = b.top + b.height / 2;
      // A long bar runs past the timeline's edges: press at the middle of the part that is on screen and is this bar.
      const on = [];
      for (let x = Math.ceil(b.left); x <= b.right; x++) if (document.elementFromPoint(x, y)?.closest('.fs-gantt-bar')?.dataset.id === id) on.push(x);
      const x = on[Math.floor(on.length / 2)];
      return [
        { x, y },
        { x: x + px, y },
      ];
    },
    [String(p.id(r)), days],
  );
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / 10, from.y);
  await tab.mouse.up();
  await frames(tab);
}

async function dragInScheduler(tab, p, r, days) {
  const start = p.times.start.field.read(r, 'UTC').wall;
  await tab.evaluate((m) => {
    window.scheduler.setDate(m);
    document.getElementById('scheduler').scrollIntoView();
  }, Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth(), 1));
  await frames(tab);
  const [from, to] = await tab.evaluate(
    ([id, day, days]) => {
      const cells = [...document.querySelectorAll('#scheduler .fs-sched-cell')];
      const at = (day - window.scheduler.getRange().from) / 86_400_000;
      const ev = document.querySelector(`#scheduler .fs-sched-ev[data-key^="${id}@"]`);
      ev.scrollIntoView({ block: 'center' });
      const bar = ev.getBoundingClientRect();
      const a = cells[at].getBoundingClientRect();
      const b = cells[at + days].getBoundingClientRect();
      const x = Math.max(bar.left, a.left) + 24 - a.left;
      const y = bar.top + bar.height / 2 - a.top;
      return [
        { x: a.left + x, y: a.top + y },
        { x: b.left + x, y: b.top + y },
      ];
    },
    [String(p.id(r)), Math.floor(start / DAY) * DAY, days],
  );
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
  await frames(tab);
}

async function editInGrid(tab, p, r, field, value) {
  const keys = ['id', 'title', 'column', ...Object.keys(p.times)];
  await tab.evaluate(([id, col]) => {
    document.getElementById('grid').scrollIntoView();
    window.grid.focusCell(window.grid.getRows().indexOf(id), col);
  }, [p.id(r), keys.indexOf(field)]);
  await frames(tab);
  await tab.keyboard.press('Enter');
  await tab.locator('#grid .fs-grid-editor input').fill(value);
  await tab.keyboard.press('Enter');
  await frames(tab);
}

/** Picks `r`'s Timeline item up by keyboard in the month of its first date, presses `keys`, and drops it. */
async function moveInTimeline(tab, p, r, keys) {
  const first = (p.times.start.field.read(r, 'UTC') ?? p.times.end.field.read(r, 'UTC')).wall;
  await tab.evaluate((m) => {
    window.timeline.setDate(m);
    document.getElementById('timeline').scrollIntoView();
  }, Date.UTC(new Date(first).getUTCFullYear(), new Date(first).getUTCMonth(), 1));
  await frames(tab);
  await tab.evaluate((id) => document.querySelector(`#timeline .fs-tl-item[data-key="${CSS.escape(id)}"]`).focus(), String(p.id(r)));
  for (const key of ['Enter', ...keys, 'Enter']) await tab.keyboard.press(key);
  await frames(tab);
}

/** Picks `r`'s Workload item in `lane` up by keyboard in the month of its first date, presses `keys`, and drops it. */
async function moveInWorkload(tab, p, r, lane, keys) {
  const first = (p.times.start.field.read(r, 'UTC') ?? p.times.end.field.read(r, 'UTC')).wall;
  await tab.evaluate((m) => {
    window.workload.setDate(m);
    document.getElementById('workload').scrollIntoView();
  }, Date.UTC(new Date(first).getUTCFullYear(), new Date(first).getUTCMonth(), 1));
  await frames(tab);
  await tab.evaluate(
    ([id, lane]) => [...document.querySelectorAll(`#workload .fs-tl-item[data-key="${CSS.escape(id)}"]`)].find((b) => b.closest('.fs-tl-row').querySelector('[role=rowheader]').textContent === lane).focus(),
    [String(p.id(r)), lane],
  );
  for (const key of ['Enter', ...keys, 'Enter']) await tab.keyboard.press(key);
  await frames(tab);
}

/** The Workload view's drawn load cells in each of `months`, with their lane. */
const workCells = (tab, months) =>
  tab.evaluate(async (months) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = [];
    for (const m of months) {
      window.workload.setDate(m);
      await frame();
      for (const row of document.querySelectorAll('#workload .fs-tl-row')) {
        const lane = row.querySelector('[role=rowheader]').textContent;
        for (const e of row.querySelectorAll('.fs-tl-cell')) out.push({ lane, start: Number(e.dataset.start), end: Number(e.dataset.end), load: Number(e.dataset.load), available: Number(e.dataset.available), over: e.hasAttribute('data-over') });
      }
    }
    return out;
  }, months);

/** `cells` as `resourceLoad` gives them: per lane, its resource's assignments on the dated `records`, on the profile's calendar, capacity 1. */
function wantCells(p, records, cells) {
  const w = WORK.get(p);
  const calendar = w.calendar ?? ALWAYS;
  const read = itemTimes({ start: p.times.start.field, end: p.times.end.field }, 'UTC');
  const items = new Map(
    w.resources.map((x) => [
      x.name,
      records.flatMap((r) => {
        const t = read(r);
        return t && t.end > t.start ? w.field.read(r).filter((a) => a.resource === x.id).flatMap((a) => loadItems(t, a, calendar)) : [];
      }),
    ]),
  );
  return cells.map((c) => {
    const [v] = resourceLoad(items.get(c.lane), [c], calendar, 1);
    return { ...c, load: v.load, available: v.available, over: v.load > v.available };
  });
}

async function moveOnBoard(tab, p, r, key) {
  await tab.evaluate((id) => document.querySelector(`#kanban [data-id="${id}"]`).focus(), String(p.id(r)));
  await tab.keyboard.press('Space');
  await tab.keyboard.press(key);
  await tab.keyboard.press('Space');
  await frames(tab);
}

/** Card ids per Kanban column, in screen order. */
const boardOrder = (tab) =>
  tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('#kanban [role=list]')].map((l) => [l.getAttribute('aria-label').split(', ')[0], [...l.querySelectorAll('[data-id]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((c) => c.dataset.id)])));

/** `v` moved by `days` whole days, as the Grid's date or datetime-local input takes it. */
const inputText = (v, days) => {
  const t = new Date(v.wall + days * DAY).toISOString();
  return v.dateOnly ? t.slice(0, 10) : t.slice(0, 16);
};
const pathsOf = (p, r, names) => [...new Set(names.flatMap((n) => (n === 'column' ? p.column : p.times[n]).paths(r)))].sort();
const diff = (p, before, after) => before.flatMap((r, i) => changedPaths(r, after[i]).map((path) => `${p.id(r)} ${path}`)).sort();

/** How a raw value is written: a string with its digits masked, a JSON object string by its keys, else its type. */
function notation(v) {
  if (typeof v === 'string') return v.startsWith('{') ? { json: notation(JSON.parse(v)) } : v.replace(/\d/g, '0');
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, notation(x)]));
  return v === null ? 'null' : typeof v;
}
/**
 * Every raw value an edit changed keeps its notation: a date stays a date, an epoch string a string, a JSON value its
 * keys. A key the record lacked is the adapter's pair field (ClickUp's time flag). `among`, when given, limits the check
 * to those paths: a column name is a new value, not a notation.
 */
function sameNotation(p, before, after, among) {
  const valueAt = (r, path) => path.split('.').reduce((v, k) => v?.[k], r);
  let seen = 0;
  before.forEach((r, i) => {
    for (const path of changedPaths(r, after[i])) {
      if (among && !among.includes(path)) continue;
      const [was, now] = [valueAt(r, path), valueAt(after[i], path)];
      if (was === undefined) continue;
      assert.deepEqual(notation(now), notation(was), `${p.id(r)} ${path}: ${JSON.stringify(was)} became ${JSON.stringify(now)}`);
      seen++;
    }
  });
  assert.ok(seen > 0, 'the edit rewrote a stored value');
}

// Cases

for (const service of SERVICES) {
  const { p, parsed, records } = load(service);
  const manifest = readFixture(service, 'manifest.json');
  const recordSet = new Set(records);
  // An entry that is no list (iCalendar's nullReason) explains an empty one.
  const refs = [...Object.entries(manifest.representations), ...Object.entries(manifest.edges)].flatMap(([kind, list]) => (Array.isArray(list) ? list : []).filter((ref) => p.files.includes(ref.file)).map((ref) => ({ kind, ...ref })));
  /** The deepest store record on the ref's path, the rest of the path inside it, and what the profile maps it to. */
  const located = refs.map((ref) => {
    let v = parsed[ref.file];
    let hit;
    ref.path.split('.').forEach((k, i, parts) => {
      v = v?.[k];
      if (recordSet.has(v)) hit = { record: v, rest: parts.slice(i + 1) };
    });
    const rest = hit && (ref.key === undefined ? hit.rest : [...hit.rest, ref.key]);
    return { ref, record: hit?.record, to: hit ? p.locate(rest, hit.record) : p.outside?.(ref.path) };
  });
  const shown = located.filter((l) => Array.isArray(l.to));
  const spanOf = (r) => SPAN.map((k) => p.times[k].field.read(r, 'UTC'));
  const both = records.find((r) => spanOf(r).every(Boolean));
  const endOnly = records.filter((r) => { const [s, e] = spanOf(r); return !s && e; });
  const none = records.filter((r) => spanOf(r).every((v) => !v));

  let base0;
  const baseline = async () => {
    if (!base0) {
      const tab = await open(service);
      base0 = await screen(tab, p, records);
      await tab.done();
    }
    return base0;
  };
  // Built in the tests, which have the browser.
  let want0;
  const want = async () => (want0 ??= await model(p, records, 'UTC'));

  test(`${service}: every manifest path in ${p.files.join(', ')} names a store record and a field, or says why no view shows it`, () => {
    for (const { ref, record, to } of located) {
      assert.ok(record || typeof to === 'string', `${ref.path} is inside no store record`);
      assert.ok(to !== undefined, `${ref.kind} ${ref.path}${ref.key ? ` ${ref.key}` : ''}: the profile does not map it`);
    }
    assert.ok(shown.length > 0, 'some manifest path is shown');
  });

  for (const { ref, record, to } of shown) {
    const id = String(p.id(record));
    test(`${service} manifest ${ref.kind} ${ref.path}${ref.key ? ` (no ${ref.key})` : ''}: ${to.join(', ')} of ${id} is the same in every view that shows it`, { skip }, async () => {
      sameIn((await baseline())[id], (await want())[id], to, `${ref.path}`);
    });
  }

  test(`${service}: every record shows the same values in the Grid, Gantt, Scheduler, Kanban, Timeline and Workload view`, { skip }, async () => {
    assert.deepEqual(await baseline(), await want());
  });

  test(`${service}: date-only values show as whole days and timed values with their time in every view`, { skip }, async () => {
    const seen = await baseline();
    let dated = 0;
    for (const r of records) {
      const id = String(p.id(r));
      for (const k of SPAN) {
        const v = p.times[k].field.read(r, 'UTC');
        if (!v) continue;
        dated++;
        const shape = v.dateOnly ? /^\d{4}-\d\d-\d\d$/ : /^\d{4}-\d\d-\d\d \d\d:\d\d$/;
        for (const view of ['grid', 'scheduler', 'kanban']) assert.match(seen[id][view][k], shape, `${id} ${view} ${k}`);
        if (seen[id].gantt) assert.match(seen[id].gantt[k], shape, `${id} gantt ${k}`);
      }
    }
    assert.ok(dated > 0);
  });

  if (none.length) {
    test(`${service}: a record with no dates is a Grid row, a Kanban card and a Timeline no-dates entry, with no Gantt bar and no Scheduler event (${none.map((r) => p.id(r)).join(', ')})`, { skip }, async () => {
      const seen = await baseline();
      for (const r of none) {
        const s = seen[String(p.id(r))];
        assert.deepEqual([s.grid.start, s.grid.end, s.kanban.start, s.kanban.end], ['', '', '', ''], `${p.id(r)} shows empty dates`);
        assert.deepEqual([s.gantt, s.scheduler], [null, null], `${p.id(r)}: ${SHOWS.gantt.why}; ${SHOWS.scheduler.why}`);
        assert.equal(s.timeline, SHOWS.timeline.none, `${p.id(r)}: ${SHOWS.timeline.why}`);
      }
    });
  }

  if (endOnly.length) {
    test(`${service}: a record with only a due date shows it in the Grid, Scheduler and Kanban, and as a Gantt marker ending at it with no start (${endOnly.map((r) => p.id(r)).join(', ')})`, { skip }, async () => {
      const seen = await baseline();
      const tab = await open(service);
      for (const r of endOnly) {
        const id = String(p.id(r));
        const e = p.times.end.field.read(r, 'UTC');
        const due = shownText(e);
        assert.deepEqual([seen[id].grid.start, seen[id].grid.end], ['', due]);
        assert.deepEqual(seen[id].scheduler, { start: due, end: due }, `${id}: a one-day or zero-length event on the due date`);
        assert.deepEqual([seen[id].kanban.start, seen[id].kanban.end], ['', due]);
        assert.deepEqual(seen[id].gantt, { start: null, end: shownText(e) }, `${id}: the Gantt names its end and no start`);
        const bar = await tab.evaluate(([id, end]) => {
          window.gantt.focusBar(id);
          const b = document.querySelector(`#gantt .fs-gantt-bar[data-id="${id}"]`);
          return { single: b.dataset.single, right: b.offsetLeft + b.offsetWidth, endX: window.gantt.xOf(Date.parse(`${end.replace(' ', 'T')}Z`) / 60_000) };
        }, [id, e.dateOnly ? `${iso(e.wall + DAY)} 00:00` : shownText(e)]);
        assert.equal(bar.single, 'end', `${id} is an end marker`);
        assert.ok(Math.abs(bar.right - bar.endX) <= 1, `${id}'s marker ends at its end: right ${bar.right}, end x ${bar.endX}`);
      }
      await tab.done();
    });

    const [first] = endOnly;
    const fid = String(p.id(first));
    test(`${service}: a Gantt drag of the end-only ${fid} two days later writes only its ${p.times.end.header.toLowerCase()}, in its stored notation, and shows in every view`, { skip }, async () => {
      const tab = await open(service);
      const before = await stored(tab);
      await dragInGantt(tab, p, first, 2);
      const after = await stored(tab);
      assert.deepEqual(diff(p, before, after), pathsOf(p, first, ['end']).map((x) => `${fid} ${x}`), 'only the end and its pair fields; no start is written');
      sameNotation(p, before, after);
      const moved = after.find((r) => String(p.id(r)) === fid);
      const [e0, e1] = [first, moved].map((r) => p.times.end.field.read(r, 'UTC'));
      assert.equal(p.times.start.field.read(moved, 'UTC') ?? null, null, 'still no start');
      assert.ok(e1.wall > e0.wall + DAY && e1.wall < e0.wall + 3 * DAY, `end about two days later: ${shownText(e0)} to ${shownText(e1)}`);
      await tab.evaluate(() => window.gantt.setZoom('week'));
      assert.deepEqual(await screen(tab, p, after), await model(p, after, 'UTC'));
      await tab.done();
    });
  }

  const id = String(p.id(both));
  /** The longest bar, so a press at its middle is a move and not a resize. */
  const longest = records.filter((r) => spanOf(r).every(Boolean)).sort((a, b) => spanOf(b)[1].wall - spanOf(b)[0].wall - (spanOf(a)[1].wall - spanOf(a)[0].wall))[0];
  const lid = String(p.id(longest));
  const tree = treeOf(p, records);

  if (tree.some(([, , level]) => level > 1)) {
    test(`${service}: the Grid tree and the Gantt tree show the hierarchy the service's parent field gives (${tree.filter(([, , l]) => l > 1).length} child rows)`, { skip }, async () => {
      const tab = await open(service);
      const seen = await trees(tab);
      assert.deepEqual(seen.grid, tree, 'Grid rows in tree order at their depth');
      assert.deepEqual(seen.gantt, tree.map(([, title, level]) => [title, level]), 'Gantt task list in the same order at the same depth');
      await tab.done();
    });
  }

  test(`${service}: a Gantt drag of ${lid} two days later shows in the Grid cell, Scheduler event, Kanban card and Timeline item, and writes only its span, in its stored notation`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    await dragInGantt(tab, p, longest, 2);
    const after = await stored(tab);
    assert.deepEqual(diff(p, before, after), pathsOf(p, longest, SPAN).map((x) => `${lid} ${x}`), 'only the span and its pair fields');
    sameNotation(p, before, after);
    const moved = after.find((r) => String(p.id(r)) === lid);
    const [s0, e0] = spanOf(longest);
    const [s1, e1] = SPAN.map((k) => p.times[k].field.read(moved, 'UTC'));
    assert.ok(s1.wall > s0.wall + DAY && s1.wall < s0.wall + 3 * DAY, `start about two days later: ${shownText(s0)} to ${shownText(s1)}`);
    assert.ok(e1.wall > e0.wall + DAY && e1.wall < e0.wall + 3 * DAY, `end about two days later: ${shownText(e0)} to ${shownText(e1)}`);
    await tab.evaluate(() => window.gantt.setZoom('week'));
    assert.deepEqual(await screen(tab, p, after), await model(p, after, 'UTC'));
    await tab.done();
  });

  test(`${service}: a Scheduler drag of ${id} two days later shows in the Grid cell, Gantt bar, Kanban card and Timeline item, and writes only its span, in its stored notation`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    await dragInScheduler(tab, p, both, 2);
    const after = await stored(tab);
    assert.deepEqual(diff(p, before, after), pathsOf(p, both, SPAN).map((x) => `${id} ${x}`), 'only the span and its pair fields');
    sameNotation(p, before, after);
    const moved = after.find((r) => String(p.id(r)) === id);
    for (const k of SPAN) assert.equal(p.times[k].field.read(moved, 'UTC').wall, p.times[k].field.read(both, 'UTC').wall + 2 * DAY, `${k} two days later`);
    assert.deepEqual(await screen(tab, p, after), await model(p, after, 'UTC'));
    await tab.done();
  });

  test(`${service}: keyboard moves of ${id}, Gantt Enter, ArrowRight twice, Enter and Scheduler Enter, ArrowRight, Enter, show in the other views and write only its span, in its stored notation`, { skip }, async () => {
    const tab = await open(service);
    const moved = async (before, keys) => {
      for (const key of ['Enter', ...keys, 'Enter']) await tab.keyboard.press(key);
      await frames(tab);
      const after = await stored(tab);
      assert.deepEqual(diff(p, before, after), pathsOf(p, both, SPAN).map((x) => `${id} ${x}`), 'only the span and its pair fields');
      sameNotation(p, before, after);
      // At week zoom the Gantt draws every bar, so the screen reads all of them.
      await tab.evaluate(() => window.gantt.setZoom('week'));
      assert.deepEqual(await screen(tab, p, after), await model(p, after, 'UTC'));
      const [from, to] = [before, after].map((rs) => spanOf(rs.find((r) => String(p.id(r)) === id)).map((v) => v.wall));
      return [to[0] - from[0], to[1] - from[1]];
    };
    const s0 = await stored(tab);
    await tab.evaluate((id) => {
      document.getElementById('gantt').scrollIntoView();
      window.gantt.setZoom('day');
      window.gantt.focusBar(id);
    }, id);
    const [ds, de] = await moved(s0, ['ArrowRight', 'ArrowRight']);
    // A step goes to the next day cell: a start inside a day moves to midnight two days on, less than two whole days.
    assert.ok(ds > DAY && ds <= 2 * DAY && de === ds, `Gantt: start ${ds / 3_600_000} h, end ${de / 3_600_000} h later`);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await stored(tab), s0, 'one undo takes the Gantt move back');
    const start = spanOf(both)[0].wall;
    await tab.evaluate(([id, m]) => {
      window.scheduler.setDate(m);
      document.getElementById('scheduler').scrollIntoView();
      document.querySelector(`#scheduler .fs-sched-ev[data-key^="${id}@"]`).focus();
    }, [id, Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth(), 1)]);
    assert.deepEqual(await moved(s0, ['ArrowRight']), [DAY, DAY], 'Scheduler: start and end a day later');
    await tab.done();
  });

  test(`${service}: a Grid edit of ${id}'s ${p.times.end.header.toLowerCase()} shows in the Scheduler, Gantt, Kanban and Timeline view, and writes only that field`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    const end = p.times.end.field.read(both, 'UTC');
    await editInGrid(tab, p, both, 'end', inputText(end, 3));
    const after = await stored(tab);
    assert.deepEqual(diff(p, before, after), pathsOf(p, both, ['end']).map((x) => `${id} ${x}`));
    const seen = await screen(tab, p, after);
    assert.equal(seen[id].scheduler.end, shownText({ ...end, wall: end.wall + 3 * DAY }), 'the Scheduler event ends three days later');
    assert.deepEqual(seen, await model(p, after, 'UTC'));
    await tab.done();
  });

  /** Per time field, the first record with a date-only value and the first with a timed one, if the field writes. */
  const editable = Object.entries(p.times).flatMap(([k, s]) =>
    [true, false].flatMap((dateOnly) => {
      const r = records.find((x) => s.field.read(x, 'UTC')?.dateOnly === dateOnly);
      if (!r) return [];
      const v = s.field.read(r, 'UTC');
      return s.field.write(r, { ...v, wall: v.wall + DAY }, 'UTC') === r ? [] : [{ k, r, v }];
    }),
  );
  test(`${service}: a Grid edit of each time field (${editable.map((e) => `${e.k} ${e.v.dateOnly ? 'date' : 'timed'}`).join(', ')}) writes that field in its stored notation and nothing else`, { skip }, async () => {
    const tab = await open(service);
    for (const { k, r, v } of editable) {
      const before = await stored(tab);
      const rid = String(p.id(r));
      // A day and an hour later, so a time-of-day field moves too.
      const text = inputText({ ...v, wall: v.wall + (v.dateOnly ? 0 : 3_600_000) }, 1);
      await editInGrid(tab, p, r, k, text);
      const after = await stored(tab);
      assert.deepEqual(diff(p, before, after), pathsOf(p, r, [k]).map((x) => `${rid} ${x}`), `${rid} ${k}: only the field and its pair`);
      sameNotation(p, before, after);
      const typed = { wall: Date.parse(v.dateOnly ? text : `${text}Z`), dateOnly: v.dateOnly };
      const want = p.times[k].field.read(p.times[k].field.write(r, typed, 'UTC'), 'UTC');
      const now = after.find((x) => String(p.id(x)) === rid);
      assert.equal(shownText(p.times[k].field.read(now, 'UTC')), shownText(want), `${rid} ${k} reads back the typed value`);
    }
    await tab.done();
  });

  test(`${service}: a Kanban move of ${id} to the next column shows in the Grid and as a Timeline lane move, and writes only the nested column value (${pathsOf(p, both, ['column']).join(', ')}) and any new rank`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    const at = p.column.columns.findIndex((c) => c.id === p.column.read(both));
    await moveOnBoard(tab, p, both, 'ArrowRight');
    const after = await stored(tab);
    // A rank already between the new neighbors is kept.
    const ranked = p.rank && p.rank.field.read(after.find((r) => String(p.id(r)) === id)) !== p.rank.field.read(both) ? p.rank.paths(both) : [];
    assert.deepEqual(diff(p, before, after), [...pathsOf(p, both, ['column']), ...ranked].map((x) => `${id} ${x}`).sort());
    const seen = await screen(tab, p, after);
    assert.equal(seen[id].grid.column, p.column.columns[at + 1].label, 'the Grid shows the new column');
    assert.deepEqual(seen, await model(p, after, 'UTC'));
    await tab.done();
  });

  const lanes = p.column.columns.filter((c) => c.id !== null);
  const toLane = lanes[lanes.findIndex((c) => c.id === p.column.read(both)) + 1];
  test(`${service}: a Timeline keyboard move of ${id} two days later and down to lane ${toLane.label} shows in the Grid, Gantt, Scheduler and Kanban, and writes only its span and column, in their stored notation`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    await moveInTimeline(tab, p, both, ['ArrowRight', 'ArrowRight', 'ArrowDown']);
    const after = await stored(tab);
    assert.deepEqual(diff(p, before, after), pathsOf(p, both, [...SPAN, 'column']).map((x) => `${id} ${x}`), 'only the span, the column and their pair fields, in one write');
    sameNotation(p, before, after, pathsOf(p, both, SPAN));
    const moved = after.find((r) => String(p.id(r)) === id);
    for (const k of SPAN) assert.equal(p.times[k].field.read(moved, 'UTC').wall, p.times[k].field.read(both, 'UTC').wall + 2 * DAY, `${k} two days later`);
    assert.equal(p.column.read(moved), toLane.id, 'the lane below is the new column');
    const seen = await screen(tab, p, after);
    assert.equal(seen[id].grid.column, toLane.label, 'the Grid shows the new column');
    assert.equal(seen[id].kanban.column, toLane.label, 'the card is in the new column');
    assert.deepEqual(seen, await model(p, after, 'UTC'));
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual(await stored(tab), before, 'one undo takes back the time and the lane');
    await tab.done();
  });

  if (p.rank) {
    const rankOf = (r) => p.rank.field.read(r);
    const label = (r) => p.column.columns.find((c) => c.id === p.column.read(r)).label;
    /** Ids per column label, ordered by the rank's numeric value, ties in store order. */
    const byValue = (rs) => {
      const out = Object.fromEntries(p.column.columns.map((c) => [c.label, []]));
      for (const r of [...rs].sort((a, b) => Number(rankOf(a)) - Number(rankOf(b)))) out[label(r)].push(String(p.id(r)));
      return out;
    };
    const column = p.column.columns.map((c) => records.filter((r) => p.column.read(r) === c.id)).sort((a, b) => b.length - a.length)[0];
    const rankPaths = (r) => p.rank.paths(r);

    test(`${service}: Kanban cards sit in ${rankPaths(both).join(', ')} order by value, mixed magnitudes and store order notwithstanding`, { skip }, async () => {
      const tab = await open(service);
      assert.deepEqual(await boardOrder(tab), byValue(records), 'fixture order');
      const MIXED = ['10.00', '2', '1.5', '1000.0', '0.25', '999.5', '20', '3.75'];
      const rewritten = column.map((r, i) => p.rank.field.write(r, MIXED[i]));
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach(([id, r]) => d.update(id, r))), rewritten.map((r) => [p.id(r), r]));
      await frames(tab);
      const now = await stored(tab);
      const want = byValue(now);
      assert.notDeepEqual(want[label(column[0])], column.map((r) => String(p.id(r))), 'value order differs from store order');
      assert.notDeepEqual([...MIXED].sort(), [...MIXED].sort((a, b) => a - b), 'value order differs from character order');
      assert.deepEqual(await boardOrder(tab), want);
      await tab.done();
    });

    test(`${service}: a Kanban move inside a column writes only ${rankPaths(both).join(', ')}, strictly between the new neighbors; Home and End write before the first and after the last`, { skip }, async () => {
      const tab = await open(service);
      const col = label(column[0]);
      const check = async (id, key, what) => {
        const before = await stored(tab);
        await moveOnBoard(tab, p, before.find((r) => String(p.id(r)) === id), key);
        const after = await stored(tab);
        const r = after.find((x) => String(p.id(x)) === id);
        assert.deepEqual(diff(p, before, after), rankPaths(r).map((x) => `${id} ${x}`), `${what}: only the rank changes`);
        const order = (await boardOrder(tab))[col];
        assert.deepEqual(order, byValue(after)[col], `${what}: the board shows value order`);
        const at = order.indexOf(id);
        const value = (k) => Number(rankOf(after.find((x) => String(p.id(x)) === order[k])));
        assert.match(rankOf(r), /^-?\d+\.\d+$/, `${what}: a decimal with a fraction, as the fixture writes it`);
        if (at > 0) assert.ok(value(at - 1) < value(at), `${what}: after ${order[at - 1]}`);
        if (at < order.length - 1) assert.ok(value(at) < value(at + 1), `${what}: before ${order[at + 1]}`);
        return at;
      };
      const ids = (await boardOrder(tab))[col];
      assert.ok(ids.length >= 3, `${col} has ${ids.length} cards`);
      assert.equal(await check(ids[0], 'ArrowDown', 'down one'), 1);
      assert.equal(await check(ids.at(-1), 'Home', 'to the top'), 0);
      assert.equal(await check(ids[1], 'End', 'to the bottom'), ids.length - 1);
      await tab.done();
    });
  }

  test(`${service}: undo after a Scheduler drag, a Grid edit, a Kanban move and a Timeline move restores all six views step by step`, { skip }, async () => {
    const tab = await open(service);
    const steps = [{ records: await stored(tab) }];
    steps[0].screen = await screen(tab, p, steps[0].records);
    const edits = [
      () => dragInScheduler(tab, p, both, 2),
      () => editInGrid(tab, p, both, 'end', inputText(p.times.end.field.read(steps.at(-1).records.find((r) => String(p.id(r)) === id), 'UTC'), 3)),
      () => moveOnBoard(tab, p, both, 'ArrowRight'),
      () => moveInTimeline(tab, p, both, ['ArrowRight']),
    ];
    for (const edit of edits) {
      await edit();
      const now = await stored(tab);
      steps.push({ records: now, screen: await screen(tab, p, now) });
    }
    assert.equal(new Set(steps.map((s) => JSON.stringify(s.records))).size, 5, 'each edit wrote');
    for (let i = steps.length - 2; i >= 0; i--) {
      await tab.evaluate(() => window.store.undo());
      await frames(tab);
      assert.deepEqual(await stored(tab), steps[i].records, `records after undo to step ${i}`);
      assert.deepEqual(await screen(tab, p, steps[i].records), steps[i].screen, `screen after undo to step ${i}`);
    }
    assert.deepEqual(steps[0].records, records.map((r) => JSON.parse(JSON.stringify(r))), 'back to the fixture');
    await tab.done();
  });

  test(`${service}: display zones ${ZONES.join(', ')} keep date-only values on their calendar date and move timed values with the zone`, { skip }, async () => {
    const seen = {};
    for (const zone of ZONES) {
      const tab = await open(service, zone);
      seen[zone] = await screen(tab, p, records, zone);
      assert.deepEqual(seen[zone], await model(p, records, zone), `every view in ${zone}`);
      await tab.done();
    }
    let dateOnly = 0;
    let moved = 0;
    for (const r of records) {
      const id = String(p.id(r));
      for (const [k, s] of Object.entries(p.times)) {
        const v = s.field.read(r, 'UTC');
        if (!v) continue;
        const texts = ZONES.map((z) => seen[z][id].grid[k]);
        if (v.dateOnly) {
          dateOnly++;
          assert.equal(new Set(texts).size, 1, `${id} ${k} keeps its date: ${texts}`);
          if (SPAN.includes(k)) for (const view of ['gantt', 'scheduler', 'kanban']) assert.equal(new Set(ZONES.map((z) => seen[z][id][view]?.[k])).size, 1, `${id} ${view} ${k}`);
        } else if (new Set(texts).size > 1) moved++;
      }
    }
    const hasDateOnly = records.some((r) => Object.values(p.times).some((s) => s.field.read(r, 'UTC')?.dateOnly));
    assert.equal(dateOnly > 0, hasDateOnly);
    assert.ok(moved > 0, 'some timed value moves with the zone');
  });

  // Workload. The lanes are the service's assignees (reference-profiles.ts `workload`).
  const w = WORK.get(p);
  test(`${service}: each Workload cell holds the resourceLoad of its lane's dated records on ${w.calendar ? "the fixture's work schedule" : 'an around-the-clock calendar'}`, { skip }, async () => {
    const tab = await open(service);
    const cells = await workCells(tab, monthsOf(p, records, 'UTC'));
    assert.ok(cells.some((c) => c.load > 0), 'some cell has load');
    assert.deepEqual(cells, wantCells(p, records, cells));
    await tab.done();
  });

  const order = [null, ...w.resources.map((x) => x.id)];
  const laneName = (id) => (id === null ? UNASSIGNED : w.resources.find((x) => x.id === id).name);
  const mover = records
    .filter((r) => spanOf(r).every(Boolean))
    .map((r) => ({ r, held: [...new Set(w.field.read(r).map((a) => a.resource))] }))
    .find(({ held }) => held.length <= 1 && order.indexOf(held[0] ?? null) + 1 < order.length);
  const from = mover.held[0] ?? null;
  const to = order[order.indexOf(from) + 1];
  const mid = String(p.id(mover.r));
  const reassigned = assignmentLanes(w.field).move(mover.r, from, to);
  const writes = reassigned !== mover.r;
  test(`${service}: a Workload keyboard move of ${mid} from ${laneName(from)} down to ${laneName(to)} ${writes ? 'writes only its assignee, as the adapter writes it' : 'writes nothing, as the adapter takes no such write'}; the item and the lane cells follow`, { skip }, async () => {
    const tab = await open(service);
    const before = await stored(tab);
    await moveInWorkload(tab, p, mover.r, laneName(from), ['ArrowDown']);
    const after = await stored(tab);
    if (writes) {
      assert.deepEqual(diff(p, before, after), changedPaths(mover.r, reassigned).map((x) => `${mid} ${x}`).sort(), 'only the assignee paths');
      assert.deepEqual(after.find((r) => String(p.id(r)) === mid), JSON.parse(JSON.stringify(reassigned)), "the adapter's notation");
      assert.ok(workLanes(p, reassigned).includes(laneName(to)), `${mid} is in ${laneName(to)}`);
    } else {
      assert.deepEqual(after, before, 'no write');
      assert.match(await tab.textContent('#workload [role=status]'), /^Not moved/);
    }
    assert.deepEqual(await screen(tab, p, after), await model(p, after, 'UTC'));
    const cells = await workCells(tab, monthsOf(p, records, 'UTC'));
    assert.deepEqual(cells, wantCells(p, after, cells), 'the cells follow the assignee');
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual(await stored(tab), before, 'one undo takes the reassignment back');
    await tab.done();
  });

  // Relations. The manifest's `relations` list names every link entry in the fixture records: the record holding it and
  // the record it points at. The expected screen comes from that list, not from the adapter.
  const ids = new Set(records.map((r) => String(p.id(r))));
  const links = manifest.relations
    .filter((e) => p.files.includes(e.file))
    .map((e) => {
      let v = parsed[e.file];
      let owner;
      for (const k of e.path.split('.')) if (recordSet.has((v = v?.[k]))) owner = v;
      return { ...e, owner };
    });
  /** Related card count per card id, both directions, without links to itself or to records not in the store. */
  const relatedCounts = (entries) => {
    const near = new Map();
    const link = (a, b) => near.set(a, new Set([...(near.get(a) ?? []), b]));
    for (const e of entries) {
      const at = String(p.id(e.owner));
      if (e.source !== at && ids.has(e.source)) (link(at, e.source), link(e.source, at));
    }
    return Object.fromEntries([...near].map(([id, set]) => [id, set.size]).sort());
  };
  const missing = links.find((e) => !ids.has(e.source));
  const byId = new Map(records.map((r) => [String(p.id(r)), r]));

  test(`${service}: the relation field reads the ${links.length} links of the manifest's relations list, record by record, one to a record not in the fixture`, () => {
    for (const r of records) assert.deepEqual((p.relations.read(r) ?? []).map((x) => x.source), links.filter((e) => e.owner === r).map((e) => e.source), String(p.id(r)));
    for (const e of links) assert.ok(e.owner, `${e.path} is inside a store record`);
    assert.ok(missing, 'a link to a record not in the fixture');
    for (const r of records) for (const { source } of p.predecessors(r)) assert.ok(p.relations.read(r).some((x) => x.source === source), `predecessor ${source} of ${p.id(r)} is a relation`);
  });

  test(`${service}: the Kanban shows each card's related card count and the Timeline view each item's predecessors as the relations list has them`, { skip }, async () => {
    const tab = await open(service);
    const seen = await tab.evaluate(async (months) => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const kanban = Object.fromEntries([...document.querySelectorAll('#kanban [data-id] > .fs-kb-rel')].map((m) => [m.parentElement.dataset.id, Number(m.dataset.count)]).sort());
      const timeline = {};
      for (const m of months) {
        window.timeline.setDate(m);
        await frame();
        for (const b of document.querySelectorAll('#timeline .fs-tl-item[aria-description]')) timeline[b.dataset.key] = b.getAttribute('aria-description');
      }
      return { kanban, timeline };
    }, monthsOf(p, records, 'UTC'));
    assert.deepEqual(seen.kanban, relatedCounts(links));
    // Drawn items only: an undated record is in the no-dates list.
    const drawn = await want();
    const after = records.flatMap((r) => {
      const titles = p.predecessors(r).filter(({ source }) => ids.has(String(source))).map(({ source }) => p.title(byId.get(String(source))));
      return titles.length && drawn[String(p.id(r))].timeline !== SHOWS.timeline.none ? [[String(p.id(r)), `After ${titles.join(', ')}`]] : [];
    });
    assert.deepEqual(seen.timeline, Object.fromEntries(after));
    await tab.done();
  });

  test(`${service}: a relation added by keyboard in the Kanban card editor writes only that link; the link to a record not in the fixture stays`, { skip }, async () => {
    const owner = missing.owner;
    const oid = String(p.id(owner));
    const was = p.relations.read(owner);
    const titles = records.map(p.title);
    // A record found by its own title only, so the first match is it.
    const target = records.find((r) => r !== owner && !was.some((x) => x.source === String(p.id(r))) && p.title(r) && titles.filter((t) => t.includes(p.title(r))).length === 1);
    const tab = await open(service);
    const before = await stored(tab);
    await tab.evaluate((id) => document.querySelector(`#kanban [data-id="${CSS.escape(id)}"]`).focus(), oid);
    await tab.keyboard.press('Enter');
    await tab.focus('dialog[open] [role=combobox]');
    await tab.keyboard.type(p.title(target));
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    assert.ok((await tab.$('dialog[open]')) === null, 'saved');
    const after = await stored(tab);
    const added = p.relations.write(owner, [...was, { source: String(p.id(target)) }]);
    assert.deepEqual(diff(p, before, after), changedPaths(owner, added).map((x) => `${oid} ${x}`).sort(), 'only the new link entry');
    const now = p.relations.read(after.find((r) => String(p.id(r)) === oid));
    assert.deepEqual(now.slice(0, was.length), was, 'every link kept, the one to the missing record included');
    assert.equal(now.at(-1).source, String(p.id(target)));
    const counts = relatedCounts([...links, { owner, source: String(p.id(target)) }]);
    assert.equal(await tab.getAttribute(`#kanban [data-id="${oid}"] > .fs-kb-rel`, 'data-count'), String(counts[oid]), 'the card counts the new relation, not the missing record');
    await tab.done();
  });

  // The PERT network reads `predecessors`, so a manifest relation is one of its edges when its owner's predecessors take
  // its source (a kind that makes the owner wait). One whose source is not in the fixture has no node to start from.
  const waiting = links.filter((e) => p.predecessors(e.owner).some((x) => String(x.source) === e.source));
  const outside = waiting.filter((e) => !ids.has(e.source));
  /** The Gantt link id PERT gives an edge: owner id and the index of the entry in the owner's predecessors. */
  const edgeId = (e) => `${String(p.id(e.owner))}:${p.predecessors(e.owner).findIndex((x) => String(x.source) === e.source)}`;
  const readNetwork = (tab) =>
    tab.evaluate(() => ({
      nodes: [...document.querySelectorAll('#network .fs-graph-node')].map((el) => el.dataset.id).sort(),
      edges: [...document.querySelectorAll('#network .fs-graph-edges path[data-id]')].map((el) => el.dataset.id).sort(),
      line: document.getElementById('network-outside').textContent,
    }));
  const countIn = (line) => Number(/^\d+ /.exec(line)?.[0]);

  test(`${service}: the manifest's relations list has ${OUTSIDE[service]} waiting relation(s) to a record not in the fixture`, () => {
    assert.equal(outside.length, OUTSIDE[service]);
  });

  test(`${service}: the PERT network draws every record and each waiting relation inside the fixture, and announces the ${OUTSIDE[service]} to records outside it, not drawn`, { skip }, async () => {
    const tab = await open(service);
    const seen = await readNetwork(tab);
    assert.deepEqual(seen.nodes, [...ids].sort(), 'a node per record');
    assert.deepEqual(seen.edges, waiting.filter((e) => ids.has(e.source)).map(edgeId).sort(), 'an edge per waiting relation inside the fixture');
    assert.equal(seen.edges.length, PERT_EDGES[service], 'as many edges as the hand count of the manifest');
    assert.equal(countIn(seen.line), outside.length, seen.line);
    const [toggle, line] = await tab.evaluate(() => ['#network .fs-graph-table summary', '#network-outside'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
    assert.ok(toggle.bottom <= line.top || line.bottom <= toggle.top, `the Data table toggle (${toggle.top} to ${toggle.bottom}) and the line under the network (${line.top} to ${line.bottom}) do not overlap`);
    if (outside.length) {
      const owner = outside[0].owner;
      const cut = p.relations.write(owner, p.relations.read(owner).filter((x) => x.source !== outside[0].source));
      await tab.evaluate(([id, r]) => window.store.transact((d) => d.update(id, r)), [p.id(owner), cut]);
      assert.equal(countIn((await readNetwork(tab)).line), outside.length - 1, 'the line follows a store change');
      await tab.evaluate(() => window.store.undo());
      assert.equal(countIn((await readNetwork(tab)).line), outside.length, 'and its undo');
    }
    await tab.done();
  });
}

// The flow chart

/** The page's clock in the flow tests: a Tuesday, so the week bucket of a recorded change starts Monday Nov 30. */
const NOW = new Date('2026-12-01T12:00:00Z');
/**
 * Hand count of the flow chart: records per board column at the end of each week (Monday start), counts top of the
 * stack first, in board column order. A service whose fixture keeps the column's history (Jira changelog.json, ClickUp
 * history.json) counts each record from its creation in the column its history starts from, else the one it holds
 * now. The others keep none, so the page's local recorder is their history: it starts at page load (NOW) with every
 * record in the column it holds, one bucket.
 *
 * Jira, created (issues.json) in UTC: ORB-6 Sep 28 To Do; ORB-5 Oct 2 Done; ORB-1 Oct 5 In Progress; ORB-2 Oct 6 01:01
 * To Do (its changelog's first status), ORB-8 Oct 6, ORB-3 and ORB-4 Oct 6 23:30 and 23:41, ORB-9 Oct 8, all To Do;
 * ORB-7 Nov 4 00:48 In Review; ORB-10 Nov 4 Done. ORB-2 moves to In Progress Nov 16 09:30. On the Honolulu wall clock
 * (UTC-10) ORB-6 and ORB-1 are created on Sundays, Sep 27 and Oct 4, and ORB-2 moves on Sunday Nov 15, a week earlier.
 * ClickUp: all ten tasks created Oct 20 08:12 UTC (tasks.json `date_created`): 6 to do, 2 in progress, 1 complete as
 * they are now, and k3p7a01 to do, the first status of its time in status; it moves to in progress Nov 16 09:30.
 * monday: Discovery 3 items, Build 4, Release 3, and the 3 subitems in no group. Asana: tasks.json's 101 and 103 in
 * Sourcing, 104 Install, 105 Done, and subtask 102 in no section. iCalendar: of 8 VEVENTs and 6 VTODOs, 4 VTODOs carry
 * STATUS (NEEDS-ACTION twice, IN-PROCESS, COMPLETED) and 10 records none.
 */
const FLOW = {
  jira: {
    legend: ['To Do', 'In Progress', 'In Review', 'Done'],
    weeks: [[1, 0, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 1, 2], [6, 1, 1, 2], [5, 2, 1, 2]],
    name: 'Records by status, Sep 28, 2026 to Nov 22, 2026, ending with To Do 5, In Progress 2, In Review 1, Done 2',
  },
  clickup: { legend: ['to do', 'in progress', 'complete'], weeks: [[7, 2, 1], [7, 2, 1], [7, 2, 1], [7, 2, 1], [6, 3, 1]] },
  monday: { legend: ['Discovery', 'Build', 'Release', 'Subitems'], weeks: [[3, 4, 3, 3]] },
  asana: { legend: ['Sourcing', 'Install', 'Done', 'No section'], weeks: [[2, 1, 1, 1]] },
  icalendar: { legend: ['No status', 'Tentative', 'Confirmed', 'Needs action', 'In process', 'Completed', 'Cancelled'], weeks: [[10, 0, 0, 2, 1, 1, 0]] },
};
const HONOLULU_WEEKS = [[1, 0, 0, 0], [1, 1, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 0, 1], [6, 1, 1, 2], [5, 2, 1, 2]];

/**
 * The flow chart's name, legend, and the count of each band at the middle of each of `n` equal buckets across the plot:
 * how many count steps up the stack the band's fill holds there, a step being the px between the base line and the
 * top gridline over its value.
 */
const readFlow = (tab, n) =>
  tab.evaluate((n) => {
    const svg = document.querySelector('#flow .fs-chart svg');
    const width = Number(svg.getAttribute('width'));
    const base = Number(svg.querySelector('.fs-chart-base').getAttribute('y1'));
    const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
    const step = (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent);
    const bands = [...svg.querySelectorAll('.fs-chart-band')];
    const weeks = Array.from({ length: n }, (_, i) =>
      bands.map((b) => {
        let k = 0;
        for (let y = base - step / 2; y > 0; y -= step) if (b.isPointInFill(new DOMPoint(((i + 0.5) * width) / n, y))) k++;
        return k;
      }),
    );
    return { name: svg.getAttribute('aria-label'), legend: [...document.querySelectorAll('#flow .fs-chart-legend li')].map((li) => li.textContent), weeks };
  }, n);

/**
 * The bar plot's band names, from its open table, and its records per band: each bar's height through the value axis,
 * 0 for a band with no bar.
 */
const readCounts = (tab) =>
  tab.evaluate(() => {
    const layout = window.counts.layout();
    const per = Math.abs(layout.y()(1) - layout.y()(0));
    const names = [...document.querySelectorAll('#counts details tbody th')].map((th) => th.textContent);
    const bands = names.map((n) => layout.x()(n));
    const counts = bands.map(() => 0);
    for (const r of document.querySelectorAll('#counts svg rect:not(.fs-chart-cursor)')) {
      const [x, w, h] = ['x', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      const i = bands.findIndex((m) => Math.abs(m - (x + w / 2)) < w / 2);
      if (i < 0) throw new Error(`a bar at ${x} in no band`);
      counts[i] = Math.round((h / per) * 1000) / 1000;
    }
    return { names, counts };
  });

for (const service of SERVICES) {
  const { p, records } = load(service);
  const flow = FLOW[service];

  test(`${service}: each reference page bar equals the hand count of its fixture, and a Kanban move and its undo move a record between bars`, { skip }, async () => {
    const tab = await open(service, 'UTC', NOW);
    await tab.click('#counts details summary');
    await frames(tab);
    // The hand count above, as the fixture holds the records now: the flow chart's last week.
    const now = flow.weeks.at(-1);
    assert.deepEqual(await readCounts(tab), { names: flow.legend, counts: now }, 'a bar per board column, in board order');
    const both = records.find((r) => SPAN.every((k) => p.times[k].field.read(r, 'UTC')));
    const from = p.column.columns.findIndex((c) => c.id === p.column.read(both));
    await moveOnBoard(tab, p, both, 'ArrowRight');
    assert.deepEqual((await readCounts(tab)).counts, now.map((n, i) => n - (i === from) + (i === from + 1)), `${String(p.id(both))} moved to ${p.column.columns[from + 1].label}`);
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual((await readCounts(tab)).counts, now, 'the undo');
    await tab.done();
  });
  const both = records.find((r) => SPAN.every((k) => p.times[k].field.read(r, 'UTC')));
  const from = p.column.columns.findIndex((c) => c.id === p.column.read(both));

  test(`${service}: the flow chart draws the hand-counted records per board column at the end of each week`, { skip }, async () => {
    const tab = await open(service, 'UTC', NOW);
    const seen = await readFlow(tab, flow.weeks.length);
    assert.deepEqual(seen.legend, flow.legend, 'the board columns, in board order');
    assert.deepEqual(seen.weeks, flow.weeks);
    if (flow.name) assert.equal(seen.name, flow.name);
    await tab.done();
  });

  test(`${service}: a Kanban move of ${String(p.id(both))} to ${p.column.columns[from + 1].label} adds a week bucket that counts it there, and undo counts it back`, { skip }, async () => {
    const tab = await open(service, 'UTC', NOW);
    const last = flow.weeks.at(-1);
    // History ends Nov 16; up to the recorded week of Nov 30 the counts hold.
    const held = flow.weeks.length > 1 ? [...flow.weeks, last] : [];
    const moved = last.map((n, i) => n - (i === from) + (i === from + 1));
    await moveOnBoard(tab, p, both, 'ArrowRight');
    assert.deepEqual((await readFlow(tab, held.length + 1)).weeks, [...held, moved], 'the move, recorded at NOW');
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual((await readFlow(tab, held.length + 1)).weeks, [...held, last], 'the undo, recorded at NOW');
    await tab.done();
  });
}

test('jira: in Pacific/Honolulu the flow chart counts on that wall clock, ORB-6, ORB-1 and the ORB-2 move a week earlier', { skip }, async () => {
  const tab = await open('jira', 'Pacific/Honolulu', NOW);
  assert.deepEqual((await readFlow(tab, HONOLULU_WEEKS.length)).weeks, HONOLULU_WEEKS);
  await tab.done();
});

test('asana: subtasks.json puts the timed 102 under the date-only 101 at depth 2 in the Grid and the Gantt, and a Gantt drag of 101 writes only its span', { skip }, async () => {
  const { p, records } = load('asana');
  const [parent, child] = ['1208800000000101', '1208800000000102'].map((gid) => records.find((r) => r.gid === gid));
  assert.ok(child, 'the page loads subtasks.json');
  assert.deepEqual([parent, child].map((r) => SPAN.map((k) => p.times[k].field.read(r, 'UTC').dateOnly)), [[true, true], [false, false]]);
  const tab = await open('asana');
  const { grid, gantt } = await trees(tab);
  assert.deepEqual(grid.slice(0, 2), [[parent.gid, parent.name, 1], [child.gid, child.name, 2]], 'Grid tree');
  assert.deepEqual(gantt.slice(0, 2), [[parent.name, 1], [child.name, 2]], 'Gantt task list');
  const before = await stored(tab);
  await dragInGantt(tab, p, parent, 2);
  const after = await stored(tab);
  assert.deepEqual(diff(p, before, after), pathsOf(p, parent, SPAN).map((x) => `${parent.gid} ${x}`), 'the parent span only; the subtask keeps its times');
  await tab.done();
});

test('icalendar: a Kanban move writes a STATUS the component takes (RFC 5545 3.8.1.11) and nothing for one it does not', () => {
  const { p, records } = load('icalendar');
  const event = records.find((r) => r.name === 'VEVENT');
  const todo = records.find((r) => r.name === 'VTODO' && p.column.read(r) !== null);
  assert.equal(p.column.write(event, 'NEEDS-ACTION'), event, 'a VEVENT takes no NEEDS-ACTION');
  assert.equal(p.column.write(todo, 'TENTATIVE'), todo, 'a VTODO takes no TENTATIVE');
  assert.equal(p.column.read(p.column.write(event, 'CONFIRMED')), 'CONFIRMED');
  const cleared = p.column.write(todo, null);
  assert.deepEqual(cleared.properties, todo.properties.filter((l) => !l.startsWith('STATUS')), 'the no-status column removes the STATUS line only');
});

test("monday: every Workload lane works the fixture's schedule: Monday to Thursday 9 hours, Friday 6, nothing on the weekend or the Dec 24 to 26 time off", { skip }, async () => {
  const tab = await open('monday');
  const cells = await workCells(tab, [Date.UTC(2026, 11, 1)]);
  const day = (c) => new Date(c.start * 60_000).getUTCDay();
  const minute = (d) => Date.UTC(2026, 11, d) / 60_000;
  assert.deepEqual([...new Set(cells.filter((c) => day(c) >= 1 && day(c) <= 4).map((c) => c.available))], [540], 'Monday to Thursday 09:00 to 18:00');
  assert.deepEqual([...new Set(cells.filter((c) => day(c) === 5).map((c) => c.available))], [360], 'Friday 09:00 to 15:00');
  assert.deepEqual(cells.filter((c) => day(c) === 0 || day(c) === 6 || [24, 25, 26].some((d) => c.start === minute(d))), [], 'no cell on the weekend or a time off day');
  assert.ok(cells.some((c) => c.start === minute(23)) && cells.some((c) => c.start === minute(28)), 'the days around the time off work');
  await tab.done();
});

test('monday: a Kanban move of a subitem to a group column writes nothing; the card stays in Subitems', { skip }, async () => {
  const { p, records } = load('monday');
  const sub = records.find((r) => r.parent_item);
  const tab = await open('monday');
  const before = await stored(tab);
  await moveOnBoard(tab, p, sub, 'ArrowLeft');
  const after = await stored(tab);
  assert.equal(after.find((r) => r.id === sub.id).group, undefined, 'the subitem has no group');
  assert.deepEqual(after, before);
  assert.ok((await boardOrder(tab)).Subitems.includes(sub.id), 'the card is in Subitems');
  await tab.done();
});

// A subitem has no `plan` column, so the Timeline view lists it as undated.
test('monday: a Timeline keyboard move of an undated subitem down to a group lane writes nothing; it stays undated', { skip }, async () => {
  const { p, records } = load('monday');
  const sub = records.find((r) => r.parent_item);
  assert.equal(p.times.start.field.read(sub, 'UTC') ?? p.times.end.field.read(sub, 'UTC'), null, 'no span');
  const tab = await open('monday');
  const before = await stored(tab);
  const listed = (id) => tab.$(`#timeline .fs-tl-ud[data-undated="${id}"]`);
  await tab.evaluate(() => document.getElementById('timeline').scrollIntoView());
  await (await listed(sub.id)).focus();
  await frames(tab);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.match(await tab.textContent('#timeline [role=status]'), /, Discovery$/, 'over the first group lane');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const after = await stored(tab);
  assert.equal(after.find((r) => r.id === sub.id).group, undefined, 'the subitem has no group');
  assert.deepEqual(after, before);
  assert.equal(await tab.textContent('#timeline [role=status]'), 'Move cancelled');
  assert.ok(await listed(sub.id), 'still in the undated list');
  await tab.done();
});

// Gantt MSPDI export

for (const service of SERVICES) {
  const p = PROFILES[service];
  test(`${service}: the Gantt exports MSPDI and reads it back with the names, tree, dates and links the Gantt shows`, { skip }, async () => {
    const zone = 'America/New_York';
    const tab = await open(service, zone);
    const [download] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name: 'Export MSPDI' }).click()]);
    assert.equal(download.suggestedFilename(), `${service}.xml`);
    const file = readMspdi(readFileSync(await download.path()));
    const f = mspdiFields(file, { zone });
    const records = await stored(tab);
    const ids = records.map((r) => String(p.id(r)));
    const tasks = file.tasks.filter((t) => t.id !== '0');
    assert.equal(tasks.length, records.length, 'a task per record, under the project summary task');
    // mspdiTasks numbers the tasks from 1 in store order.
    const idOf = (uid) => ids[Number(uid) - 1];
    const byUid = new Map(tasks.map((t) => [t.id, t]));
    const level = (t) => (t.parent === '0' ? 1 : level(byUid.get(t.parent)) + 1);
    assert.deepEqual(tasks.map((t) => [f.name.read(t), level(t)]), (await trees(tab)).gantt, 'the Gantt task list, in its order at its depth');
    const bars = new Map(await tab.$$eval('#gantt [data-kind]', (bs) => bs.map((b) => [b.dataset.id, b.getAttribute('aria-label')])));
    for (const t of tasks) {
      const id = idOf(t.id);
      const minute = (k) => mspdiText(t, k)?.slice(0, 16).replace('T', ' ') ?? null;
      const m = /^.*?, (?:start (\S+(?: \d\d:\d\d)?), (?:end (\S+(?: \d\d:\d\d)?), |no end)|end (\S+(?: \d\d:\d\d)?), no start)/.exec(bars.get(id) ?? '');
      // The file writes a day as minutes: from its 00:00, and to the next day's 00:00 for a last day.
      const written = (t, end) => (t && t.length === 10 ? `${iso(Date.parse(t) + (end ? DAY : 0))} 00:00` : (t ?? null));
      assert.deepEqual([minute('Start'), minute('Finish')], m ? [written(m[1], false), written(m[2] ?? m[3], true)] : [null, null], `${id} dates as its bar "${bars.get(id)}"`);
      const record = records[ids.indexOf(id)];
      const inside = p.predecessors(record).filter((x) => ids.includes(String(x.source)));
      assert.deepEqual(t.predecessors.map((x) => [idOf(x.source), x.type]), inside.map((x) => [String(x.source), 'FS']), `${id} links`);
    }
    assert.ok(bars.size > 0, 'some record has a bar');
    assert.equal(tasks.reduce((n, t) => n + t.predecessors.length, 0), PERT_EDGES[service], 'as many links as the hand count of the manifest');
    await tab.done();
  });
}

// Gantt PDF export

/** A font made in test code that maps every character the Gantt writes for any service: task names, its header and time scale. */
const PDF_FONT = (() => {
  const names = SERVICES.flatMap((s) => load(s).records.map(PROFILES[s].title));
  const chars = new Set([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▲▼▾▸◂…', ...names.join('')]);
  return Buffer.from(testFont({ widths: Object.fromEntries([...chars].map((c, i) => [c, 400 + (i % 7) * 50])), cmap: 12, name: 'ReferencePdfTest' }));
})();

/** The strings a PDF page shows, one per text run, read back through its fonts' ToUnicode CMaps. */
function pdfRuns(pdf, page) {
  const maps = new Map();
  const map = (ref) => maps.get(ref) ?? maps.set(ref, toUnicode(Buffer.from(streamData(pdf, dict(pdf, { ref }).get('ToUnicode'))).toString('latin1'))).get(ref);
  return [...content(pdf, page).matchAll(/\/F(\d+) [\d.]+ Tf[^<]*<([0-9A-F]*)> Tj/g)].map(([, f, hex]) => (hex.match(/..../g) ?? []).map((h) => map(Number(f)).get(parseInt(h, 16))).join(''));
}

const axeOn = async (tab, selector) => {
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  return tab.evaluate(async (s) => (await window.axe.run(s, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`), selector);
};

for (const service of SERVICES) {
  test(`${service}: outputs the Gantt as PDF`, { skip, timeout: 120_000 }, async () => {
    const tab = await open(service);
    const button = tab.getByRole('button', { name: 'Export PDF' });
    assert.ok(await button.isDisabled(), 'no font picked, no PDF');
    assert.deepEqual(await axeOn(tab, '.gantt-out'), [], 'axe before a font is picked');
    await tab.getByLabel('PDF font').setInputFiles({ name: 'test.ttf', mimeType: 'font/ttf', buffer: PDF_FONT });
    await tab.waitForFunction(() => !document.getElementById('gantt-pdf').disabled);
    const [download] = await Promise.all([tab.waitForEvent('download'), button.click()]);
    assert.equal(download.suggestedFilename(), `${service}-gantt.pdf`);
    const pdf = readPdf(readFileSync(await download.path()));
    const status = await tab.getByRole('status').filter({ hasText: 'PDF' }).textContent();
    const count = Number(/^PDF saved, (\d+) pages?$/.exec(status)?.[1]);
    const all = pdfPages(pdf);
    assert.equal(all.length, count, `a PDF page per page the status names: "${status}"`);
    // Every service's tasks fit one page's height, so the first page lists them all; a name wider than its cell is cut with "…".
    const first = pdfRuns(pdf, all[0]);
    const shows = (run, name) => run === name || (run.length > 1 && run.endsWith('…') && name.startsWith(run.slice(0, -1)));
    const names = (await trees(tab)).gantt.map(([name]) => name);
    let at = 0;
    for (const run of first) if (at < names.length && shows(run, names[at])) at++;
    assert.equal(at, names.length, `the first page names every Gantt task in the Gantt's order: ${JSON.stringify(first)}`);
    assert.deepEqual(await axeOn(tab, '.gantt-out'), [], 'axe after the export');
    await tab.done();
  });
}

test('a bad font file shows a message and disables Export PDF', { skip, timeout: 60_000 }, async () => {
  const tab = await open(SERVICES[0]);
  const button = tab.getByRole('button', { name: 'Export PDF' });
  const input = tab.getByLabel('PDF font');
  await input.setInputFiles({ name: 'test.ttf', mimeType: 'font/ttf', buffer: PDF_FONT });
  await tab.waitForFunction(() => !document.getElementById('gantt-pdf').disabled);
  await input.setInputFiles({ name: 'bad.ttf', mimeType: 'font/ttf', buffer: Buffer.from('not a font at all') });
  await tab.waitForFunction(() => document.getElementById('gantt-pdf-status').textContent !== '', null, { timeout: 10_000 });
  assert.match(await tab.getByRole('status').filter({ hasText: 'PDF' }).textContent(), /^PDF font not read: \S/);
  assert.ok(await button.isDisabled(), 'a bad font after a good one leaves no font to export with');
  await tab.done();
});

test(`${SERVICES[0]}: Tab reaches the PDF font input and, once a font is read, Export PDF, and Enter saves the PDF`, { skip, timeout: 60_000 }, async () => {
  const tab = await open(SERVICES[0]);
  const focused = () => tab.evaluate(() => document.activeElement.id);
  await tab.getByRole('button', { name: 'Export MSPDI' }).focus();
  await tab.keyboard.press('Tab');
  assert.equal(await focused(), 'gantt-font', 'Tab from Export MSPDI reaches the PDF font input');
  const [chooser] = await Promise.all([tab.waitForEvent('filechooser'), tab.keyboard.press('Space')]);
  await chooser.setFiles({ name: 'test.ttf', mimeType: 'font/ttf', buffer: PDF_FONT });
  await tab.waitForFunction(() => !document.getElementById('gantt-pdf').disabled);
  await tab.keyboard.press('Tab');
  assert.equal(await focused(), 'gantt-pdf', 'Tab from the font input reaches Export PDF');
  const [download] = await Promise.all([tab.waitForEvent('download'), tab.keyboard.press('Enter')]);
  assert.equal(download.suggestedFilename(), `${SERVICES[0]}-gantt.pdf`);
  const pdf = readPdf(readFileSync(await download.path()));
  const status = await tab.getByRole('status').filter({ hasText: 'PDF' }).textContent();
  assert.equal(pdfPages(pdf).length, Number(/^PDF saved, (\d+) pages?$/.exec(status)?.[1]), `the saved PDF has the pages the status names: "${status}"`);
  await tab.done();
});
