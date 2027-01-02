// Scheduler page (scheduler.html): 2,000 events around Monday 2026-03-16, 20% recurring, week view by
// default. Expected positions come from the pure layout (occurrences, timeGrid, monthGrid) over the same
// scenario module, so the DOM is compared with the layout rather than with numbers copied from a run.
// Interactions run with real pointer and keyboard input on `?events=0` plus fixtures added through the
// page's store. The recurring scope choice is "Only this event", "This and following events" or "All events".
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { monthGrid, eventOccurrences, timeGrid, viewRange } from '../../../packages/scheduler/src/index.ts';
import { checkUi } from '../../../tools/check-ui.mjs';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { ANCHOR, fields, makeEvents } from '../src/scheduler-scenario.ts';
import { changedPaths } from '@flowact/reference';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const HH = 48;
const MIN_DURATION = (22 / HH) * HOUR;
const MIN_WIDTH = 40;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const source = { records: createStore({ getId: (r) => r.id, records: makeEvents(2000) }), fields };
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

async function open(search = '', options = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/scheduler.html${search}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

// A window in which a month week holds the default 3 lanes: the scheduler fills the window under the 55 px page header,
// and at 720 px its weeks hold 2 (lanes follow the pane height). The "+N more" counts below assume 3.
const MONTH3 = { viewport: { width: 1280, height: 800 } };

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

/** Adds fixture records in one transaction and returns the transaction count after it. */
const seed = (tab, records) =>
  tab.evaluate((rs) => {
    window.store.transact((d) => rs.forEach((r) => d.add(r)));
    return window.txLog.length;
  }, records);

const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
/**
 * The live region's text with the zero-width space that `announce` of `@flowact/dom` puts on a message said
 * twice in a row (WCAG 4.1.3) taken off: that mark alternates, so only the test that holds the rule,
 * `apps/demo/test/live-region.test.mjs`, reads it.
 */
const live = async (tab) => (await tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent)).replaceAll('\u200B', '');

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Viewport point at `hour` in time-grid day column `day`, horizontally at `fx` of the column. */
const timePoint = (tab, day, hour, fx = 0.5) =>
  tab.evaluate(([day, hour, fx, hh]) => {
    const col = document.querySelectorAll('.fs-sched-col')[day];
    const r = col.getBoundingClientRect();
    return { x: r.left + col.clientLeft + col.clientWidth * fx, y: r.top + col.clientTop + hour * hh };
  }, [day, hour, fx, HH]);

/** Center of the month cell for `day` days after the grid start, or of all-day cell `day` in a time grid. */
const cellPoint = (tab, day, lane = 2) =>
  tab.evaluate(([day, lane]) => {
    const rows = [...document.querySelectorAll('.fs-sched-week, .fs-sched-allday')];
    const row = rows[Math.floor(day / 7)] ?? rows[0];
    const cell = row.querySelectorAll('[role=gridcell]')[rows.length === 1 ? day : day % 7];
    const r = cell.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 22 + lane * 22 + 10 };
  }, [day, lane]);

/** Accessible names of the buttons in `locator`'s accessibility subtree, the button itself included. */
const names = async (locator) => [...(await locator.ariaSnapshot()).matchAll(/- button "(.*)"/g)].map((m) => m[1]);

const center = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 20), y: r.top + Math.min(r.height / 2, 8) };
  }, selector);

async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
}

const key = (id, start) => `[data-key="${id}@${start}"]`;

/** Center of the `edge` resize handle of the first drawn segment of `selector` that has one. */
const handle = (tab, selector, edge = 'end') =>
  tab.evaluate(([s, edge]) => {
    const r = document.querySelector(`${s} > .fs-sched-rs[data-edge=${edge}]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [selector, edge]);

/** Every rendered event in the open view: key, surface, cell index, and box against its cell's padding box. */
const rendered = (tab) =>
  tab.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const out = [];
    const cols = [...document.querySelectorAll('.fs-sched-col')];
    cols.forEach((c, d) => {
      const r = box(c);
      const inner = { left: r.left + c.clientLeft, top: r.top + c.clientTop, width: c.clientWidth };
      for (const e of c.querySelectorAll(':scope > .fs-sched-ev')) {
        const b = box(e);
        out.push({ key: e.dataset.key, surface: 'time', row: 0, day: d, left: b.left - inner.left, top: b.top - inner.top, width: b.width, height: b.height, colWidth: inner.width });
      }
    });
    [...document.querySelectorAll('.fs-sched-week, .fs-sched-allday')].forEach((row, w) => {
      const cells = [...row.querySelectorAll('[role=gridcell]')];
      cells.forEach((c, d) => {
        const r = box(c);
        for (const e of c.querySelectorAll(':scope > .fs-sched-ev')) {
          const b = box(e);
          out.push({ key: e.dataset.key, surface: 'days', row: w, day: d, left: b.left - r.left, top: b.top - r.top, right: b.right, height: b.height, cellRights: cells.map((x) => box(x).right) });
        }
      });
    });
    return out;
  });

const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);
const keyOf = (o) => `${o.id}@${o.start}`;

/** Asserts every timed event, "+K" button, and all-day bar of the open `view` sits where timeGrid places `src`; returns the layout. */
async function assertTimeGrid(tab, view, src) {
  const range = viewRange(view, ANCHOR);
  const got = await rendered(tab);
  const timed = got.filter((g) => g.surface === 'time');
  const fit = Math.floor(timed[0].colWidth / (MIN_WIDTH + 2));
  const layout = timeGrid(eventOccurrences(src, range), { start: range.from, days: view === 'day' ? 1 : 7, minDuration: MIN_DURATION, maxColumns: fit });
  assert.ok(timed.every((g) => g.width >= MIN_WIDTH), `narrowest ${Math.min(...timed.map((g) => g.width))} px`);
  const boxes = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-col')].flatMap((c, d) => {
      const r = c.getBoundingClientRect();
      return [...c.querySelectorAll('.fs-sched-overflow')].map((b) => {
        const x = b.getBoundingClientRect();
        return { d, text: b.textContent, top: x.top - r.top - c.clientTop, left: x.left - r.left - c.clientLeft, width: x.width };
      });
    }),
  );
  assert.deepEqual(
    boxes.map((b) => [b.d, b.text]),
    layout.more.flatMap((list, d) => list.map((m) => [d, `+${m.items.length}`])),
    '"+K" per capped cluster',
  );
  layout.more.flatMap((list, d) => list.map((m) => ({ m, d }))).forEach(({ m, d }, i) => {
    near(boxes[i].top, ((m.start - (range.from + d * DAY)) / HOUR) * HH, `+K ${i} top`);
    near(boxes[i].left, (m.column / m.columns) * timed[0].colWidth, `+K ${i} left`);
    assert.ok(boxes[i].width >= MIN_WIDTH, `+K ${i} width ${boxes[i].width}`);
  });
  const expected = layout.columns.flatMap((items, d) => items.map((item) => ({ item, d })));
  assert.equal(timed.length, expected.length, 'timed parts drawn');
  const byKey = new Map(timed.map((g) => [`${g.key}/${g.day}`, g]));
  for (const { item, d } of expected) {
    const g = byKey.get(`${keyOf(item.occurrence)}/${d}`);
    assert.ok(g, `drawn ${keyOf(item.occurrence)} on day ${d}`);
    const dayStart = range.from + d * DAY;
    near(g.top, ((item.start - dayStart) / HOUR) * HH, `${g.key} top`);
    near(g.height, (Math.max(item.end - item.start, MIN_DURATION) / HOUR) * HH, `${g.key} height`);
    near(g.left, (item.column / item.columns) * g.colWidth, `${g.key} left`);
    near(g.width, g.colWidth / item.columns - 2, `${g.key} width`);
  }
  const bars = got.filter((g) => g.surface === 'days');
  assert.equal(bars.length, layout.allDay.length, 'all-day bars drawn');
  for (const s of layout.allDay) {
    const g = bars.find((b) => b.key === keyOf(s.occurrence) && b.day === s.day);
    assert.ok(g, `all-day ${keyOf(s.occurrence)}`);
    near(g.left, 2, `${g.key} left`);
    near(g.top, 1 + s.lane * 22, `${g.key} top`);
    near(g.right, g.cellRights[s.day + s.span - 1] - 2, `${g.key} right edge`);
  }
  return layout;
}

test('week view: every timed event, "+K" button, and all-day bar sits where timeGrid places it; no event is narrower than 40 px', { skip }, async () => {
  const tab = await open();
  const layout = await assertTimeGrid(tab, 'week', source);
  assert.ok(layout.more.flat().length > 0, 'the demo week has clusters wider than fit');
  const parts = layout.columns.flat().length;
  assert.ok(parts > 150, `enough timed parts to compare: ${parts}`);
  await close(tab);
});

/** `n` timed events on the anchor Monday, 30 minutes to 3 hours long, starting between 8:00 and 18:00 so most of them overlap. */
const denseDay = (n) =>
  Array.from({ length: n }, (_, i) => {
    const start = at(0, 8) + ((i * 37) % 40) * 15 * MIN;
    return { id: `d${i}`, title: `Dense ${i}`, start, end: start + (2 + (i % 11)) * 15 * MIN };
  });
const DENSE = denseDay(400);

test('day view: every timed event, "+K" button, and all-day bar sits where timeGrid places it, for the demo day and 400 dense overlapping events', { skip }, async () => {
  const tab = await open('?view=day');
  await assertTimeGrid(tab, 'day', source);
  await close(tab);
  const dense = await open('?view=day&events=0');
  await seed(dense, DENSE);
  const layout = await assertTimeGrid(dense, 'day', { records: createStore({ getId: (r) => r.id, records: DENSE }), fields });
  assert.ok(layout.more.flat().length > 0, 'the dense day has clusters wider than fit');
  const parts = layout.columns.flat().length;
  assert.ok(parts > 100, `enough timed parts to compare: ${parts}`);
  await close(dense);
});

test('month view: shown bars match monthGrid lanes and spans, and each cell shows its "+N more"', { skip }, async () => {
  const tab = await open('?view=month', MONTH3);
  const range = viewRange('month', ANCHOR);
  const weeks = monthGrid(eventOccurrences(source, range), { year: 2026, month: 3, weekStart: 1, maxLanes: 3 });
  const got = await rendered(tab);
  const shown = weeks.flatMap((w, row) => w.segments.filter((s) => s.lane < 3).map((s) => ({ s, row })));
  assert.equal(got.length, shown.length, 'bars drawn');
  for (const { s, row } of shown) {
    const g = got.find((b) => b.key === keyOf(s.occurrence) && b.row === row && b.day === s.day);
    assert.ok(g, `bar ${keyOf(s.occurrence)} in week ${row}`);
    near(g.left, 2, `${g.key} left`);
    near(g.top, 22 + s.lane * 22, `${g.key} top`);
    near(g.right, g.cellRights[s.day + s.span - 1] - 2, `${g.key} right edge`);
  }
  const more = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-week')].map((r) => [...r.querySelectorAll('[role=gridcell]')].map((c) => c.querySelector('.fs-sched-more')?.textContent ?? '')));
  assert.deepEqual(more, weeks.map((w) => w.more.map((n) => (n ? `+${n} more` : ''))));
  await close(tab);
});

/** Month and year views of the locale page on 2026-06-01 with no calendarSystem: ranges, titles, and day cells after a step forward. */
async function localeCalendar(locale) {
  const tab = await open(`?events=0&view=month&locale=${locale}&date=2026-06-01`);
  const read = () =>
    tab.evaluate((locale) => {
      const [range, date, view] = [window.scheduler.getRange(), window.scheduler.getDate(), window.scheduler.getView()];
      const cells = [...document.querySelectorAll('.fs-sched-cell'), ...document.querySelectorAll('.fs-sched-ycell[data-day]')].map((c, i) => {
        const day = c.dataset.day ? Number(c.dataset.day) : range.from + i * 86_400_000;
        return [day, c.querySelector('[aria-hidden]')?.textContent ?? c.textContent, c.hasAttribute('data-out')];
      });
      return { view, date, range: [range.from, range.to], title: document.querySelector('.fs-sched h2').textContent, cells, locale };
    }, locale);
  const month = await read();
  await tab.evaluate(() => window.scheduler.next());
  const next = await read();
  await tab.evaluate(() => window.demo.show('year', window.scheduler.getDate()));
  await tab.waitForFunction(() => document.querySelector('.fs-sched-ycell[data-day]'));
  const year = await read();
  await close(tab);
  return { month, next, year };
}

test('without calendarSystem the month and year views, their steps, day numbers, and titles use the locale default calendar: persian for fa-IR, Gregorian for en-US', { skip }, async () => {
  const fa = await localeCalendar('fa-IR');
  const f = (o) => new Intl.DateTimeFormat('fa-IR', { calendar: 'persian', timeZone: 'UTC', ...o });
  const n = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
  const p = (t) => Object.fromEntries(n.formatToParts(t).map((x) => [x.type, Number(x.value) || x.value]));
  const dayPart = (t) => f({ day: 'numeric' }).formatToParts(t).find((x) => x.type === 'day').value;
  for (const [name, v, month] of [['month', fa.month, 3], ['next', fa.next, 4]]) {
    assert.equal(p(v.date).month, month, `${name} persian month`);
    assert.equal(v.title, f({ month: 'long', year: 'numeric' }).format(v.date), `${name} title`);
    const inside = v.cells.filter(([, , out]) => !out).map(([d]) => d);
    assert.deepEqual([p(inside[0]).day, p(inside[0]).month, p(inside.at(-1) + DAY).day], [1, month, 1], `${name} cells inside are persian month ${month}`);
    for (const [d, text, out] of v.cells) assert.deepEqual([text, out], [dayPart(d), p(d).month !== month], `${name} cell ${new Date(d).toISOString()}`);
  }
  assert.deepEqual(fa.year.range.map((t) => [p(t).year, p(t).month, p(t).day]), [[1405, 1, 1], [1406, 1, 1]], 'persian year range');
  assert.equal(fa.year.title, f({ year: 'numeric' }).format(fa.year.range[0]), 'year title');
  for (const [d, text] of fa.year.cells) assert.equal(text, dayPart(d), `year cell ${new Date(d).toISOString()}`);

  const en = await localeCalendar('en-US');
  assert.deepEqual(en.month.range, [viewRange('month', Date.UTC(2026, 5, 1)).from, viewRange('month', Date.UTC(2026, 5, 1)).to], 'en-US month range');
  assert.deepEqual([en.month.title, en.next.title, en.next.date], ['June 2026', 'July 2026', Date.UTC(2026, 6, 1)], 'en-US titles and step');
  for (const [d, text, out] of en.month.cells) assert.deepEqual([text, out], [String(new Date(d).getUTCDate()), new Date(d).getUTCMonth() !== 5], `en-US cell ${new Date(d).toISOString()}`);
  assert.deepEqual([en.year.range, en.year.title], [[Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1)], '2026'], 'en-US year');
});

test('"+N more" opens a popover listing every event of that day; Escape closes it', { skip }, async () => {
  const tab = await open('?view=month');
  const range = viewRange('month', ANCHOR);
  const weeks = monthGrid(eventOccurrences(source, range), { year: 2026, month: 3, weekStart: 1, maxLanes: 3 });
  // Week 3, day 1 is Tuesday 2026-03-17; bars that start Monday and run into it belong to its list too.
  const day = weeks[3].segments.filter((s) => s.day <= 1 && 1 < s.day + s.span).map((s) => s.occurrence.id);
  assert.ok(weeks[3].segments.some((s) => s.day === 0 && s.span > 1), 'a bar runs from Monday into Tuesday');
  await tab.click('.fs-sched-week:nth-child(4) [role=gridcell]:nth-child(2) .fs-sched-more');
  const pop = await tab.evaluate(() => {
    const p = document.querySelector('.fs-sched-pop');
    return { open: p.matches(':popover-open'), label: p.getAttribute('aria-label'), items: p.querySelectorAll('li').length, focused: document.activeElement === p };
  });
  assert.deepEqual(pop, { open: true, label: 'Tuesday, March 17, 2026', items: day.length, focused: true });
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the popover open');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false);
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-sched-more', 'focus back on "+N more"');
  await close(tab);
});

test('week: an event shorter than two lines shows its title from the first letter on one line, cut with an ellipsis; its name holds the full text', { skip }, async () => {
  const tab = await open();
  const events = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-col .fs-sched-ev')].filter((b) => b.clientHeight < 33).map((b) => {
      const shown = b.firstElementChild;
      const title = shown.querySelector('strong');
      const box = b.getBoundingClientRect();
      const range = document.createRange();
      range.setStart(title.firstChild, 0);
      range.setEnd(title.firstChild, 1);
      const first = range.getBoundingClientRect();
      const style = getComputedStyle(shown);
      return {
        key: b.dataset.key,
        firstLetterInside: first.top >= box.top - 0.5 && first.bottom <= box.bottom + 0.5 && first.right <= box.right + 0.5,
        oneLine: shown.scrollHeight <= b.clientHeight,
        cut: shown.scrollWidth > shown.clientWidth,
        ellipsis: style.textOverflow === 'ellipsis' && style.overflowX === 'hidden',
        named: b.querySelector('.fs-sched-sr').textContent.startsWith(`${title.textContent}, `),
      };
    }),
  );
  assert.ok(events.length > 20, `short events in the demo week: ${events.length}`);
  assert.deepEqual(events.filter((e) => !e.firstLetterInside || !e.oneLine).map((e) => e.key), [], 'the title starts inside the event on its one line');
  assert.ok(events.some((e) => e.cut), 'some titles are cut');
  assert.deepEqual(events.filter((e) => e.cut && !e.ellipsis).map((e) => e.key), [], 'a cut title ends with an ellipsis');
  assert.deepEqual(events.filter((e) => !e.named).map((e) => e.key), [], 'the accessible name starts with the full title');
  await close(tab);
});

test('week: every hour label at the opening scroll is inside the visible gutter, 7:00 AM included', { skip }, async () => {
  const tab = await open();
  const { labels, gutter } = await tab.evaluate(() => {
    const tg = document.querySelector('.fs-sched-tg').getBoundingClientRect();
    const head = document.querySelector('.fs-sched-head').getBoundingClientRect();
    const g = document.querySelector('.fs-sched-times .fs-sched-gutter').getBoundingClientRect();
    const gutter = { left: g.left, right: g.right, top: head.bottom, bottom: tg.bottom };
    const labels = [...document.querySelectorAll('.fs-sched-hour')].map((l) => {
      const r = l.getBoundingClientRect();
      return { text: l.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    return { labels: labels.filter((l) => l.bottom > gutter.top && l.top < gutter.bottom), gutter };
  });
  assert.equal(labels[0]?.text, '7:00 AM', 'the first label in view is the scroll hour');
  const out = labels.filter((l) => l.left < gutter.left || l.right > gutter.right || l.top < gutter.top);
  assert.deepEqual(out, [], 'labels whose box leaves the visible gutter');
  await close(tab);
});

test('header navigates by view length, switches views, scrolls the time grid to 7:00 and keeps it within a view', { skip }, async () => {
  const tab = await open();
  const title = () => tab.evaluate(() => document.querySelector('.fs-sched-bar h2').textContent);
  const top = () => tab.evaluate(() => document.querySelector('.fs-sched-tg').scrollTop);
  assert.equal(await title(), 'Mar 16 – 22, 2026');
  assert.equal(await top(), 7 * HH, 'opens at 7:00');
  const now = await tab.evaluate(() => {
    const line = document.querySelector('.fs-sched-now');
    return { day: [...document.querySelectorAll('.fs-sched-col')].indexOf(line.parentElement), top: parseFloat(line.style.top) };
  });
  assert.deepEqual(now, { day: 0, top: 10.5 * HH }, 'now line at 10:30 Monday');
  await tab.evaluate(() => (document.querySelector('.fs-sched-tg').scrollTop = 500));
  await tab.click('button[aria-label="Next week"]');
  assert.equal(await title(), 'Mar 23 – 29, 2026');
  assert.equal(await top(), 500, 'scroll kept across weeks');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-now')), null, 'no now line outside today');
  await tab.click('button[aria-label="Previous week"]');
  await tab.click('button[aria-label="Previous week"]');
  assert.equal(await title(), 'Mar 9 – 15, 2026');
  await tab.click('text=Today');
  assert.equal(await title(), 'Mar 16 – 22, 2026');
  await tab.click('button[data-view=month]');
  assert.equal(await title(), 'March 2026');
  assert.equal(await tab.evaluate(() => document.querySelector('[data-view=month]').getAttribute('aria-pressed')), 'true');
  await tab.click('button[aria-label="Next month"]');
  assert.equal(await title(), 'April 2026');
  await tab.click('button[data-view=day]');
  assert.equal(await title(), 'Thursday, April 16, 2026');
  assert.equal(await top(), 7 * HH, 'switching views scrolls to 7:00 again');
  await tab.click('button[data-view=agenda]');
  assert.equal(await title(), 'Apr 16 – 27, 2026');
  assert.match(await live(tab), /^Agenda view, Apr 16 – 27, 2026$/);
  await close(tab);
});

test('views: setView of a view left out throws before anything changes; the list, view, and default view are checked on creation', { skip }, async () => {
  const tab = await open('?events=0&views=month,day&view=day');
  const state = () => tab.evaluate(() => ({ view: window.scheduler.getView(), date: window.scheduler.getDate(), range: window.scheduler.getRange(), title: document.querySelector('.fs-sched-bar h2').textContent, pressed: document.querySelector('[aria-pressed=true]').dataset.view }));
  const was = await state();
  const refused = await tab.evaluate(() => {
    try {
      window.scheduler.setView('week');
      return null;
    } catch (e) {
      return `${e.constructor.name}: ${e.message}`;
    }
  });
  assert.equal(refused, "TypeError: the 'week' view is not in views");
  assert.deepEqual(await state(), was);
  await tab.evaluate(() => window.scheduler.setView('month'));
  assert.equal((await state()).title, 'March 2026');
  const made = await tab.evaluate((cases) =>
    cases.map((o) => {
      const host = document.body.appendChild(document.createElement('div'));
      try {
        const s = window.createScheduler(host, { ...window.options, view: undefined, views: undefined, ...o });
        const run = { view: s.getView(), buttons: [...host.querySelectorAll('[data-view]')].map((b) => b.dataset.view) };
        s.destroy();
        return run;
      } catch (e) {
        return { error: `${e.constructor.name}: ${e.message}`, drawn: host.childElementCount };
      } finally {
        host.remove();
      }
    }),
  [{}, { views: ['agenda', 'day'] }, { views: ['day', 'week', 'day'] }, { views: [] }, { views: ['day', 'grid'] }, { views: ['day', 'period'] }, { views: ['day', 'units'] }, { views: ['day', 'dya'] }, { view: 'week', views: ['day', 'month'] }]);
  const list = { error: 'TypeError: views must list one or more views the scheduler has', drawn: 0 };
  assert.deepEqual(made, [
    { view: 'week', buttons: ['day', 'week', 'month', 'year', 'week-agenda', 'day-timeline', 'agenda'] },
    { view: 'agenda', buttons: ['agenda', 'day'] },
    { view: 'week', buttons: ['day', 'week'] },
    list,
    list,
    list,
    list,
    list,
    { error: "TypeError: the 'week' view is not in views", drawn: 0 },
  ]);
  await close(tab);
});

test('agenda lists each day and its events in order, mounting only the rows near the viewport', { skip }, async () => {
  const tab = await open('?view=agenda');
  const range = viewRange('agenda', ANCHOR);
  const occs = eventOccurrences(source, range);
  const days = new Set();
  let rows = 0;
  for (const o of occs) for (let d = Math.max(range.from, Math.floor(o.start / DAY) * DAY); d < Math.min(range.to, o.end); d += DAY) { rows++; days.add(d); }
  const got = await tab.evaluate(() => {
    const items = [...document.querySelectorAll('[role=listitem]')];
    return { mounted: items.length, setsize: Number(items[0].getAttribute('aria-setsize')), first: items[0].textContent, second: items[1].dataset.key };
  });
  assert.equal(got.setsize, rows + days.size, 'one row per day plus one per event-day');
  assert.ok(got.mounted < 60 && got.setsize > 500, `virtualized: ${got.mounted} of ${got.setsize} mounted`);
  assert.equal(got.first, 'Monday, March 16, 2026');
  const firstDay = occs.filter((o) => o.start < range.from + DAY).sort((a, b) => a.start - b.start || b.end - a.end);
  assert.equal(got.second, keyOf(firstDay[0]));
  await close(tab);
});

test('agenda of 2,000 events: the focused row keeps its element, key, and focus while wheel scrolls take it far away and back; Tab returns to it', { skip }, async () => {
  const tab = await open('?view=agenda');
  const LIST = '.fs-sched-main [role=list]';
  const seen = new Map();
  const rowKeys = async (when) => {
    for (const [pos, k] of await tab.$$eval('.fs-sched-agenda-row[data-key]:not([hidden])', (els) => els.map((e) => [e.getAttribute('aria-posinset'), e.dataset.key]))) {
      assert.equal(seen.get(pos) ?? k, k, `row ${pos} ${when}`);
      seen.set(pos, k);
    }
  };
  const there = ([sel, down]) => (down ? document.querySelector(sel).scrollTop > 15_000 : document.querySelector(sel).scrollTop === 0);
  const frames = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const wheel = async (dy) => {
    await tab.mouse.move(640, 400);
    // Firefox scrolls at most a page per wheel event, so the wheel turns until the list is there.
    for (let i = 0; i < 60; i++) {
      await tab.mouse.wheel(0, dy);
      await frames();
      if (await tab.evaluate(there, [LIST, dy > 0])) break;
    }
    await tab.waitForFunction(there, [LIST, dy > 0]);
    await frames();
  };
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowDown');
  const row = await tab.evaluateHandle(() => document.activeElement);
  const at = await row.evaluate((e) => ({ key: e.dataset.key, pos: e.getAttribute('aria-posinset') }));
  assert.ok(at.key, 'an event row holds focus');
  await rowKeys('before the scroll');

  const state = () => row.evaluate((e) => ({ focused: e === document.activeElement, on: e.isConnected && !e.hidden, key: e.dataset.key, pos: e.getAttribute('aria-posinset') }));
  await wheel(20_000);
  assert.deepEqual(await state(), { focused: true, on: true, ...at }, 'scrolled far away, the focused row still shows its event and holds focus');
  assert.equal(await tab.$eval(LIST, (e) => e.tabIndex), -1, 'the row, not the list, is the Tab stop');
  await rowKeys('far away');
  await wheel(-20_000);
  assert.deepEqual(await state(), { focused: true, on: true, ...at }, 'scrolled back');
  assert.equal(await tab.$$eval(`.fs-sched-agenda-row:not([hidden])[aria-posinset="${at.pos}"]`, (els) => els.length), 1, 'one element for the row');
  await rowKeys('back at the top');

  await wheel(20_000);
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  assert.deepEqual(await state(), { focused: true, on: true, ...at }, 'Tab from the toolbar lands on the same row');
  assert.equal(await row.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const l = e.closest('[role=list]').getBoundingClientRect();
    return r.top >= l.top && r.bottom <= l.bottom;
  }), true, 'the row is scrolled into sight');
  await close(tab);
});

test('pointer: drag on empty time creates an event snapped to 15 minutes in one transaction; undo removes it', { skip }, async () => {
  const tab = await open('?events=0');
  const tx = await txCount(tab);
  await drag(tab, await timePoint(tab, 1, 9 + 2 / 60), await timePoint(tab, 1, 10.5 + 3 / 60));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(1, 9), end: at(1, 10.5) });
  assert.ok(await tab.$(key('new0', at(1, 9))), 'drawn');
  assert.match(await live(tab), /Created event, Tuesday, March 17, 9:00 AM to 10:30 AM/);
  await tab.evaluate(() => window.store.undo());
  assert.equal(await record(tab, 'new0'), null);
  assert.equal(await tab.$(key('new0', at(1, 9))).then((h) => h === null), true);
  await close(tab);
});

test('pointer: move a timed event across days and resize it from the bottom edge; each undo restores it', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [ev]);
  const grab = await center(tab, key('a', ev.start));
  const to = await timePoint(tab, 2, 11.25);
  await drag(tab, grab, { x: to.x, y: to.y + (grab.y - (await timePoint(tab, 0, 9)).y) });
  assert.equal(await txCount(tab), ++tx, 'move is one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...ev, start: at(2, 11.25), end: at(2, 12.25) });
  assert.equal(await tab.evaluate(() => document.activeElement?.dataset.key ?? null), `a@${at(2, 11.25)}`, 'focus follows the moved event');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), ev);

  const bottom = await handle(tab, key('a', ev.start));
  const end = await timePoint(tab, 0, 11.5);
  await drag(tab, bottom, { x: bottom.x, y: end.y });
  assert.equal(await txCount(tab), tx + 2, 'undo and resize');
  assert.deepEqual(await record(tab, 'a'), { ...ev, end: at(0, 11.5) });
  const box = await tab.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, key('a', ev.start));
  near(box, 2.5 * HH, 'resized height');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), ev);
  await close(tab);
});

test('pointer: Escape during a drag cancels it and writes nothing', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  const tx = await seed(tab, [ev]);
  const from = await center(tab, key('a', ev.start));
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 300, from.y + 100, { steps: 6 });
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 1, 'preview drawn');
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'a'), ev);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0, 'preview removed');
  assert.equal(await live(tab), 'Move cancelled');
  await close(tab);
});

test('pointer: after a drop or an Escape-cancelled drag the first click opens "+N more" or "+K" in month, week, and day views; the click that ends a drag reaches no listener', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  const overlaps = Array.from({ length: 40 }, (_, i) => ({ id: `o${i}`, title: `Overlap ${i}`, start: at(0, 9) + i * MIN, end: at(0, 11) }));
  const m = { id: 'm', title: 'Review', start: at(-12, 15), end: at(-12, 16) };
  const w = { id: 'w', title: 'Late', start: at(0, 15), end: at(0, 16) };
  let tx = await seed(tab, [...overlaps, m, w]);
  await tab.evaluate(() => {
    window.clicks = 0;
    document.addEventListener('click', () => window.clicks++);
  });
  const clickOpens = async (selector) => {
    const before = await tab.evaluate(() => window.clicks);
    const p = await center(tab, selector);
    await tab.mouse.click(p.x, p.y);
    const open = await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open'));
    await tab.keyboard.press('Escape');
    return { open, clicks: (await tab.evaluate(() => window.clicks)) - before };
  };
  const escDrag = async (from) => {
    const before = await tab.evaluate(() => window.clicks);
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    await tab.mouse.move(from.x + 200, from.y + 60, { steps: 6 });
    await tab.keyboard.press('Escape');
    await tab.mouse.up();
    return (await tab.evaluate(() => window.clicks)) - before;
  };

  // The March grid starts Monday Feb 23: Mar 4 is cell 9, Mar 16 with the overlaps is cell 21.
  await drag(tab, await center(tab, key('m', m.start)), await cellPoint(tab, 10));
  assert.equal(await txCount(tab), ++tx, 'month drop');
  assert.deepEqual(await clickOpens('[data-nav="more/21"]'), { open: true, clicks: 1 }, 'month: first click after a drop');
  assert.equal(await escDrag(await center(tab, key('m', at(-11, 15)))), 0, 'month: the click ending a cancelled drag');
  assert.deepEqual(await clickOpens('[data-nav="more/21"]'), { open: true, clicks: 1 }, 'month: first click after a cancelled drag');

  for (const view of ['week', 'day']) {
    await tab.evaluate((v) => window.scheduler.setView(v), view);
    const start = (await record(tab, 'w')).start;
    const from = await center(tab, key('w', start));
    await drag(tab, from, { x: from.x, y: from.y + HH });
    assert.equal(await txCount(tab), ++tx, `${view} drop`);
    assert.deepEqual(await clickOpens('.fs-sched-overflow'), { open: true, clicks: 1 }, `${view}: first click after a drop`);
    assert.equal(await escDrag(await center(tab, key('w', start + HOUR))), 0, `${view}: the click ending a cancelled drag`);
    assert.deepEqual(await clickOpens('.fs-sched-overflow'), { open: true, clicks: 1 }, `${view}: first click after a cancelled drag`);
  }
  await close(tab);
});

test('pointer: in month view an event moves by whole days and keeps its time; all-day bars move in the week view', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  const ev = { id: 'm', title: 'Review', start: at(-12, 15), end: at(-12, 16) };
  const allDay = { id: 'd', title: 'Offsite', start: at(0), end: at(2), allDay: true };
  let tx = await seed(tab, [ev, allDay]);
  // The March grid starts Monday Feb 23: Mar 4 is cell 9, Mar 12 is cell 17.
  await drag(tab, await center(tab, key('m', ev.start)), await cellPoint(tab, 17));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'm'), { ...ev, start: at(-4, 15), end: at(-4, 16) });
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'm'), ev);
  tx++;
  await tab.click('button[data-view=week]');
  await drag(tab, await center(tab, key('d', allDay.start)), await cellPoint(tab, 3, 0));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'd'), { ...allDay, start: at(3), end: at(5) });
  await close(tab);
});

test('jira format: dragging an issue in month view writes only its start and due dates, as dates, in any browser zone', { skip }, async () => {
  const tab = await open('?format=jira&view=month', { timezoneId: 'Pacific/Kiritimati' });
  const before = await records(tab);
  const tx = await txCount(tab);
  // ORB-2 runs Monday Nov 16 through its due date Friday Nov 27. The November grid starts Monday Oct 26: Nov 16 is cell 21.
  await drag(tab, await center(tab, key('40002', Date.UTC(2026, 10, 16))), await cellPoint(tab, 23));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const after = await records(tab);
  const changed = before.flatMap((r, i) => changedPaths(r, after[i]).map((p) => `${r.key} ${p}`));
  assert.deepEqual(changed.sort(), ['ORB-2 fields.customfield_10300', 'ORB-2 fields.duedate'], 'only the dragged issue, only its two dates');
  const moved = after.find((r) => r.key === 'ORB-2').fields;
  assert.deepEqual([moved.customfield_10300, moved.duedate], ['2026-11-18', '2026-11-29'], 'two days later, written as YYYY-MM-DD');
  await close(tab);
});

test('jira format: a due-only issue shows on its due date, moves by its due date alone, and cannot be resized', { skip }, async () => {
  const tab = await open('?format=jira&view=month', { ...MONTH3, timezoneId: 'Pacific/Kiritimati' });
  const shown = await tab.evaluate(() => [...new Set([...document.querySelectorAll('.fs-sched-ev')].map((b) => b.dataset.key.split('@')[0]))].sort());
  assert.deepEqual(shown, ['40001', '40002', '40005', '40007', '40008', '40009'], 'every issue with a date; ORB-5, 7 and 9 have only a due date');
  // ORB-5 is due Friday Oct 30, cell 4 of the November grid that starts Monday Oct 26. Sunday Nov 1 is cell 6.
  const orb5 = key('40005', Date.UTC(2026, 9, 30));
  assert.equal(await tab.locator(`${orb5} .fs-sched-rs`).count(), 0, 'no resize handles');
  const before = await records(tab);
  const tx = await txCount(tab);
  await drag(tab, await center(tab, orb5), await cellPoint(tab, 6));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const after = await records(tab);
  assert.deepEqual(before.flatMap((r, i) => changedPaths(r, after[i]).map((p) => `${r.key} ${p}`)), ['ORB-5 fields.duedate'], 'only the due date; no start date is written');
  assert.equal(after.find((r) => r.key === 'ORB-5').fields.duedate, '2026-11-01');

  const moved = key('40005', Date.UTC(2026, 10, 1));
  await tab.focus(moved);
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving .*\. Arrow keys move by a day or a week\. Enter to drop, Escape to cancel\.$/, 'no Shift resize offered');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1, 'Shift+arrow does not resize');
  assert.equal((await record(tab, '40005')).fields.duedate, '2026-11-01');
  await close(tab);
});

test('keyboard: Enter picks up an event, arrows move it by 15 minutes and by days, Enter drops, Escape cancels', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'k', title: 'Sync', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [ev]);
  await tab.focus(key('k', ev.start));
  assert.deepEqual(await names(tab.locator(key('k', ev.start))), ['Sync, Monday, March 16, 9:00 AM to 10:00 AM']);
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Sync\./);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await live(tab), 'Sync, Tuesday, March 17, 9:30 AM to 10:30 AM');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'k'), { ...ev, start: at(1, 9.5), end: at(1, 10.75) });
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.key), `k@${at(1, 9.5)}`, 'focus follows the moved event');
  assert.match(await live(tab), /^Moved Sync to Tuesday, March 17, 9:30 AM to 10:45 AM$/);

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Escape');
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  assert.equal(await live(tab), 'Move cancelled');
  assert.deepEqual(await record(tab, 'k'), { ...ev, start: at(1, 9.5), end: at(1, 10.75) });

  await tab.click('button[data-view=month]');
  await tab.focus(key('k', at(1, 9.5)));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'k'), { ...ev, start: at(7, 9.5), end: at(7, 10.75) }, 'month arrows move by a week and a day');
  await close(tab);
});

/** The focused element: its occurrence key or nav id, and its aria-label. */
const focused = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    return { id: a.dataset.key?.split('@')[0] ?? a.dataset.nav ?? null, key: a.dataset.key ?? null, label: a.getAttribute('aria-label'), inGrid: !!a.closest('.fs-sched-tg') };
  });
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
/** A button after the scheduler, so a Tab out of it lands somewhere: Firefox keeps focus on the page's last control. */
const tabStopAfter = (tab) => tab.evaluate(() => document.body.append(Object.assign(document.createElement('button'), { textContent: 'After' })));

test('40 overlapping events: none narrower than 40 px, "+K" lists the rest; the keyboard reaches and moves them; axe 0 with the popover open', { skip }, async (t) => {
  const tab = await open('?events=0');
  const evs = Array.from({ length: 40 }, (_, i) => ({ id: `o${i}`, title: `Overlap ${i}`, start: at(0, 9) + i * MIN, end: at(0, 11) }));
  const late = { id: 'late', title: 'Late', start: at(0, 15), end: at(0, 16) };
  let tx = await seed(tab, [...evs, late]);
  const layoutOf = () =>
    tab.evaluate(() => {
      const col = document.querySelector('.fs-sched-col');
      return { colWidth: col.clientWidth, drawn: [...col.querySelectorAll('.fs-sched-ev[data-key^=o]')].map((b) => ({ key: b.dataset.key, width: b.getBoundingClientRect().width })) };
    });
  const { colWidth, drawn } = await layoutOf();
  const fit = Math.floor(colWidth / (MIN_WIDTH + 2));
  t.diagnostic(`day column ${colWidth}px: ${drawn.length} shown, narrowest ${Math.min(...drawn.map((d) => d.width)).toFixed(1)} px`);
  assert.equal(drawn.length, fit - 1, 'shown columns: all that fit beside the "+K" column');
  assert.ok(drawn.every((d) => d.width >= MIN_WIDTH), 'no event narrower than the minimum');
  const hidden = evs.slice(drawn.length);
  assert.deepEqual(drawn.map((d) => d.key), evs.slice(0, drawn.length).map((e) => `${e.id}@${e.start}`));
  const more = tab.locator('.fs-sched-overflow');
  assert.equal(await more.count(), 1);
  assert.equal(await more.textContent(), `+${hidden.length}`);
  assert.ok((await more.boundingBox()).width >= MIN_WIDTH, '"+K" as wide as an event');

  await tab.focus(key('o0', evs[0].start));
  for (let i = 1; i < drawn.length; i++) {
    await tab.keyboard.press('ArrowDown');
    assert.equal((await focused(tab)).id, `o${i}`, 'Down walks the shown events by start');
  }
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).label, `+${hidden.length} more events, Monday, March 16, ${clock.format(hidden[0].start)} to 11:00 AM`);
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).id, 'late', '"+K" sits in the list at its cluster, before later events');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), true);
  assert.deepEqual(await names(tab.locator('.fs-sched-pop')), hidden.map((e) => `${e.title}, Monday, March 16, ${clock.format(e.start)} to 11:00 AM`));
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the "+K" popover open');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false, 'popover closed');
  assert.match(await live(tab), new RegExp(`^Moving ${hidden[1].title}\\.`));
  assert.match((await focused(tab)).label, /^\+\d+ more events?,/, 'focus back on "+K"');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, hidden[1].id), { ...hidden[1], start: hidden[1].start + DAY, end: hidden[1].end + DAY });
  assert.equal((await focused(tab)).key, `${hidden[1].id}@${hidden[1].start + DAY}`, 'focus follows the moved event');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('ArrowLeft');
  assert.equal((await focused(tab)).label, 'Time slot, Monday, March 16, 9:00 AM to 9:15 AM', 'Escape goes to the slot at the event start');

  await tab.setViewportSize({ width: 900, height: 720 });
  await tab.waitForFunction((n) => document.querySelectorAll('.fs-sched-col')[0].querySelectorAll('.fs-sched-ev[data-key^=o]').length !== n, drawn.length);
  const narrow = await layoutOf();
  t.diagnostic(`after resize, day column ${narrow.colWidth}px: ${narrow.drawn.length} shown`);
  assert.equal(narrow.drawn.length, Math.floor(narrow.colWidth / (MIN_WIDTH + 2)) - 1, 'a resize that changes the fit redraws');
  assert.ok(narrow.drawn.every((d) => d.width >= MIN_WIDTH));
  assert.equal(await more.textContent(), `+${40 - narrow.drawn.length - 1}`, 'the moved event left the cluster');
  await close(tab);
});

/** Resizes the viewport to `width` and waits until the time grid is drawn again. */
async function resizeRedraw(tab, width) {
  await tab.evaluate(() => {
    document.querySelector('.fs-sched-tg').dataset.stale = '';
  });
  await tab.setViewportSize({ width, height: 720 });
  await tab.waitForFunction(() => !('stale' in document.querySelector('.fs-sched-tg').dataset));
}
const ghosts = (tab) => tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length);
const held = (tab) => tab.evaluate(() => [...document.querySelectorAll('[data-held]')].map((b) => b.dataset.key));

test('a resize redraw during a keyboard move keeps the move, its preview, and focus on the held event or the "+K" now holding it', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'k', title: 'Sync', start: at(0, 9), end: at(0, 10) };
  const evs = Array.from({ length: 6 }, (_, i) => ({ id: `o${i}`, title: `Overlap ${i}`, start: at(2, 9) + i * MIN, end: at(2, 11) }));
  let tx = await seed(tab, [ev, ...evs]);
  await tab.focus(key('k', ev.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await resizeRedraw(tab, 800);
  assert.equal((await focused(tab)).key, `k@${ev.start}`, 'focus on the held event, not on body');
  assert.equal(await ghosts(tab), 1, 'preview drawn again');
  assert.deepEqual(await held(tab), [`k@${ev.start}`], 'the held event stays dimmed');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await live(tab), 'Sync, Monday, March 16, 9:30 AM to 10:30 AM', 'the move goes on from where it was');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'k'), { ...ev, start: at(0, 9.5), end: at(0, 10.5) });

  await resizeRedraw(tab, 1280);
  const shown = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-col')[2].querySelectorAll('.fs-sched-ev')].map((b) => b.dataset.key.split('@')[0]));
  const wide = await shown();
  const last = wide.at(-1);
  await tab.focus(key(last, evs.find((e) => e.id === last).start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await resizeRedraw(tab, 800);
  assert.ok(!(await shown()).includes(last), `precondition: ${last} is hidden at 800 px`);
  assert.match((await focused(tab)).label, /^\+\d+ more events?,/, 'focus on the "+K" now holding the held event');
  assert.equal(await ghosts(tab), 1, 'preview drawn again');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Move cancelled');
  assert.equal(await ghosts(tab), 0);
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  assert.match((await focused(tab)).label, /^\+\d+ more events?,/);
  await close(tab);
});

test('an event picked from a "+K" popover after a resize redraw gets focus on the "+K" now holding it', { skip }, async () => {
  const tab = await open('?events=0');
  const evs = Array.from({ length: 6 }, (_, i) => ({ id: `o${i}`, title: `Overlap ${i}`, start: at(0, 9) + i * MIN, end: at(0, 11) }));
  let tx = await seed(tab, evs);
  await tab.focus('.fs-sched-overflow');
  await tab.keyboard.press('Enter');
  const picked = evs[3];
  assert.equal((await names(tab.locator('.fs-sched-pop')))[0], `${picked.title}, Monday, March 16, 9:03 AM to 11:00 AM`, 'precondition: 3 shown at 1280 px');
  await resizeRedraw(tab, 800);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), true, 'popover stays open');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), new RegExp(`^Moving ${picked.title}\\.`));
  assert.match((await focused(tab)).label ?? '', /^\+\d+ more events?,/, 'focus on the "+K" drawn now, not on body');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, picked.id), { ...picked, start: picked.start + DAY, end: picked.end + DAY });
  await close(tab);
});

test('a store change that removes the held event cancels the keyboard move, says so, and keeps focus in the grid', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'k', title: 'Sync', start: at(0, 9), end: at(0, 10) };
  await seed(tab, [ev, { id: 'other', title: 'Other', start: at(1, 9), end: at(1, 10) }]);
  await tab.focus(key('k', ev.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  const tx = await tab.evaluate(() => {
    window.store.transact((d) => d.remove('k'));
    return window.txLog.length;
  });
  assert.equal(await live(tab), 'Move cancelled');
  assert.equal(await ghosts(tab), 0);
  assert.equal((await focused(tab)).id, 'slot', 'focus on the grid Tab stop, not on body');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^New event/, 'keys act on the slot, not on the cancelled move');
  await tab.keyboard.press('Escape');
  assert.equal(await txCount(tab), tx);
  await close(tab);
});

/** Applies `patch` to record `id` in one transaction from outside the scheduler; returns the transaction count. */
const edit = (tab, id, patch) =>
  tab.evaluate(([id, patch]) => {
    window.store.transact((d) => d.update(id, patch));
    return window.txLog.length;
  }, [id, patch]);
const ghostText = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => g.textContent));

test('a focused event keeps the focus, and the grid its scroll, when a change from outside moves its time or removes it', { skip }, async () => {
  const tab = await open('?events=0');
  await seed(tab, [{ id: 'k', title: 'Sync', start: at(0, 12), end: at(0, 13) }]);
  const scroll = () => tab.evaluate(() => document.querySelector('.fs-sched-tg').scrollTop);
  await tab.focus(key('k', at(0, 12)));
  // Past the 7:00 slot, the grid's Tab stop once no event has the focus.
  const was = await tab.evaluate(() => {
    const g = document.querySelector('.fs-sched-tg');
    g.scrollTop = 432;
    return g.scrollTop;
  });
  assert.ok(was > 336, `7:00 is above the top (${was})`);
  await edit(tab, 'k', { start: at(0, 14), end: at(0, 15) });
  assert.deepEqual([(await focused(tab)).id, await scroll()], ['k', was], 'moved');
  await tab.evaluate(() => void window.store.undo());
  assert.deepEqual([(await focused(tab)).id, await scroll()], ['k', was], 'undone');
  await tab.evaluate(() => void window.store.transact((d) => d.remove('k')));
  assert.deepEqual([(await focused(tab)).id, await scroll()], ['slot', was], 'removed');
  await close(tab);
});

test('an outside edit to the held event during a keyboard move: the preview and the drop keep its new length and fields; a resized end stays; a start change cancels', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'k', title: 'Sync', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [ev]);
  await tab.focus(key('k', ev.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  tx = await edit(tab, 'k', { title: 'Sync 2', end: at(0, 11) });
  assert.deepEqual(await ghostText(tab), ['9:15 AM to 11:15 AM'], 'the preview takes the new length');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await live(tab), 'Sync 2, Monday, March 16, 9:30 AM to 11:30 AM');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'k'), { ...ev, title: 'Sync 2', start: at(0, 9.5), end: at(0, 11.5) }, 'the drop keeps the outside edit');

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowDown');
  tx = await edit(tab, 'k', { end: at(0, 12) });
  assert.deepEqual(await ghostText(tab), ['9:30 AM to 11:45 AM'], 'an end set by Shift+Arrow stays');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'k'), { ...ev, title: 'Sync 2', start: at(0, 9.5), end: at(0, 11.75) });
  tx++;

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  tx = await edit(tab, 'k', { start: at(0, 8) });
  assert.equal(await live(tab), 'Move cancelled', 'a start change from elsewhere cancels the move');
  assert.equal(await ghosts(tab), 0);
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx, 'nothing written after the cancel');
  await close(tab);
});

test('an outside edit to the held event during a pointer drag or the scope dialog: the drop keeps its new length', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'p', title: 'Pointer', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [ev]);
  const from = await timePoint(tab, 0, 9 + 10 / 60);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
  const mid = await timePoint(tab, 1, 11);
  await tab.mouse.move(mid.x, mid.y, { steps: 4 });
  tx = await edit(tab, 'p', { end: at(0, 11) });
  assert.equal(await ghosts(tab), 1, 'the drag goes on');
  const to = await timePoint(tab, 2, 13 + 10 / 60);
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  assert.deepEqual(await ghostText(tab), ['1:00 PM to 3:00 PM'], 'the preview takes the new length');
  await tab.mouse.up();
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'p'), { ...ev, start: at(2, 13), end: at(2, 15) });

  await seed(tab, [series]);
  const s = await center(tab, key('s', series.start));
  const tue = await timePoint(tab, 1, 9);
  await drag(tab, s, { x: tue.x, y: s.y });
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-dialog').open), true);
  await edit(tab, 's', { end: at(0, 10) });
  await tab.click('.fs-sched-dialog button:text-is("All events")');
  assert.deepEqual(await record(tab, 's'), { ...series, start: at(1, 9), end: at(1, 10), rrule: 'FREQ=WEEKLY;BYDAY=TU' }, 'the series keeps the length set while the dialog was open');
  await close(tab);
});

test('a resize redraw during keyboard create keeps the new event, its preview, and focus on the time slot', { skip }, async () => {
  const tab = await open('?events=0');
  const tx = await txCount(tab);
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await resizeRedraw(tab, 800);
  assert.equal((await focused(tab)).id, 'slot', 'focus on the time slot, not on body');
  assert.equal(await ghosts(tab), 1, 'preview drawn again');
  await tab.keyboard.press('Shift+ArrowDown');
  assert.equal(await live(tab), 'New event, Monday, March 16, 7:15 AM to 7:45 AM');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(0, 7.25), end: at(0, 7.75) });
  assert.equal((await focused(tab)).key, `new0@${at(0, 7.25)}`);
  await close(tab);
});

test('a resize redraw during a pointer drag keeps the drag; the drop lands under the pointer in one transaction', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'p', title: 'Pointer', start: at(0, 9), end: at(0, 10) };
  const tx = await seed(tab, [ev]);
  const from = await timePoint(tab, 0, 9 + 10 / 60);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
  const mid = await timePoint(tab, 1, 11);
  await tab.mouse.move(mid.x, mid.y, { steps: 4 });
  await resizeRedraw(tab, 800);
  assert.equal((await focused(tab)).key, `p@${ev.start}`, 'focus stays on the pressed event, not on body');
  assert.equal(await ghosts(tab), 1, 'preview drawn again');
  assert.deepEqual(await held(tab), [`p@${ev.start}`]);
  const to = await timePoint(tab, 2, 13 + 10 / 60);
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  assert.deepEqual(await record(tab, 'p'), { ...ev, start: at(2, 13), end: at(2, 14) });
  assert.equal(await ghosts(tab), 0);
  assert.deepEqual(await held(tab), []);
  await close(tab);
});

test('a keyboard move or create stops at the edges of the shown range and says so', { skip }, async () => {
  const tab = await open('?events=0');
  await tab.click('button[data-view=day]');
  await tab.focus('.fs-sched-slot');
  for (let i = 0; i < 30; i++) await tab.keyboard.press('ArrowUp');
  assert.equal((await focused(tab)).label, 'Time slot, Monday, March 16, 12:00 AM to 12:15 AM');
  const tx = await txCount(tab);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await live(tab), 'Start of the day view. New event, Monday, March 16, 12:00 AM to 12:15 AM');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await live(tab), 'End of the day view. New event, Monday, March 16, 12:00 AM to 12:15 AM');
  assert.equal(await ghosts(tab), 1);
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1);
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(0, 0), end: at(0, 0.25) });

  await tab.click('button[data-view=week]');
  await tab.focus(key('new0', at(0, 0)));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await live(tab), 'Start of the week view. New event, Monday, March 16, 12:00 AM to 12:15 AM');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'new0'), { ...made, start: at(1, 0), end: at(1, 0.25) }, 'a step back inside the range still moves');
  await close(tab);
});

test('a keyboard move of an event that starts before the shown range can step back to its start, but not past it', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'b', title: 'Overnight', start: at(-1, 22), end: at(0, 2) };
  const tx = await seed(tab, [ev]);
  for (const view of ['day', 'week']) {
    await tab.click(`button[data-view=${view}]`);
    await tab.focus(key('b', ev.start));
    for (const k of ['Enter', 'ArrowRight', 'ArrowLeft', 'Enter']) await tab.keyboard.press(k);
    assert.equal(await txCount(tab), tx, `${view}: right then left back to the start writes nothing`);
    assert.deepEqual(await record(tab, 'b'), ev);

    await tab.focus(key('b', ev.start));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowLeft');
    assert.match(await live(tab), new RegExp(`^Start of the ${view} view\\. Overnight, `));
    await tab.keyboard.press('Enter');
    assert.equal(await txCount(tab), tx, `${view}: a step further out is refused`);
    assert.deepEqual(await record(tab, 'b'), ev);
  }
  await close(tab);
});

test('hours 7-20: grid draws 13 hour rows, an event at 06:00 sits at the top edge with its real time in the name, keyboard stops at 20:00', { skip }, async () => {
  const tab = await open('?events=0&view=day');
  const early = { id: 'early', title: 'Early', start: at(0, 6), end: at(0, 6.5) };
  const late = { id: 'late', title: 'Late', start: at(0, 19), end: at(0, 21) };
  await seed(tab, [early, late]);
  const refused = await tab.evaluate(() => {
    window.scheduler.destroy();
    try {
      window.createScheduler(document.getElementById('root'), { ...window.options, hours: { from: 20, to: 7 } });
      return null;
    } catch (e) {
      return e.constructor.name;
    }
  });
  assert.equal(refused, 'RangeError');
  const drawn = await tab.evaluate(() => {
    const root = document.getElementById('root');
    root.replaceChildren();
    window.scheduler = window.createScheduler(root, { ...window.options, hours: { from: 7, to: 20 } });
    const col = document.querySelector('.fs-sched-col');
    const top = col.getBoundingClientRect().top + col.clientTop;
    const box = (id) => {
      const b = document.querySelector(`.fs-sched-ev[data-key^="${id}@"]`);
      const r = b.getBoundingClientRect();
      return { top: Math.round(r.top - top), height: Math.round(r.height), name: b.querySelector('.fs-sched-sr').textContent.replace(/\s/g, ' '), above: 'above' in b.dataset, below: 'below' in b.dataset };
    };
    return { hours: [...document.querySelectorAll('.fs-sched-hour')].map((h) => h.textContent.replace(/\s/g, ' ')), height: col.clientHeight, early: box('early'), late: box('late') };
  });
  assert.equal(drawn.hours.length, 13);
  assert.deepEqual([drawn.hours[0], drawn.hours[12]], ['7:00 AM', '7:00 PM']);
  assert.equal(drawn.height, 13 * HH);
  assert.deepEqual({ ...drawn.early, name: undefined }, { top: 0, height: Math.round((MIN_DURATION / HOUR) * HH), name: undefined, above: true, below: false }, 'wholly before 7:00: at the top edge, cut above');
  assert.match(drawn.early.name, /^Early, .*6:00 AM to 6:30 AM/);
  assert.deepEqual({ ...drawn.late, name: undefined }, { top: 12 * HH, height: HH, name: undefined, above: false, below: true }, 'cut at 20:00');
  assert.match(drawn.late.name, /^Late, .*7:00 PM to 9:00 PM/);

  await tab.focus('.fs-sched-slot');
  assert.equal((await focused(tab)).label, 'Time slot, Monday, March 16, 7:00 AM to 7:15 AM');
  await tab.keyboard.press('ArrowUp');
  assert.equal((await focused(tab)).label, 'Time slot, Monday, March 16, 7:00 AM to 7:15 AM');
  for (let i = 0; i < 55; i++) await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).label, 'Time slot, Monday, March 16, 7:45 PM to 8:00 PM');

  await tab.focus(key('late', late.start));
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), /^End of the day view\. Late, /);
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'late'), { ...late, start: at(0, 19.75), end: at(0, 21.75) });
  await tab.focus(key('early', early.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  assert.match(await live(tab), /^Start of the day view\. Early, /);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'early'), { ...early, start: at(0, 6.25), end: at(0, 6.75) }, 'a step back toward the hours still moves');

  await drag(tab, await timePoint(tab, 0, 2 + 2 / 60), await timePoint(tab, 0, 3 - 2 / 60));
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(0, 9), end: at(0, 10) }, 'the pointer reads time from 7:00 at the top');
  await close(tab);
});

test('calendar shades lunch and the weekend, drags still land there', { skip }, async () => {
  // `?calendar=1` is 9:00 to 17:00 with a break from 12:30 to 13:00, Monday to Friday. Person 0 and 3 work 9 to 17, Person 1 7 to 15, Person 2 has no calendar.
  const tab = await open('?events=0&resources=4&calendar=1');
  /** Each time-grid column's shading as [from, to] hours of its day. */
  const columns = () => tab.evaluate((hh) => [...document.querySelectorAll('.fs-sched-col')].map((col) => [...col.querySelectorAll(':scope>.fs-sched-shade')].map((s) => [s.offsetTop / hh, (s.offsetTop + s.offsetHeight) / hh])), HH);
  /** Whether each shown day cell is shaded over its whole box. */
  const cells = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-week>[role=gridcell]:not([hidden])')].map((c) => [...c.querySelectorAll(':scope>.fs-sched-shade')].some((s) => s.offsetWidth === c.clientWidth && s.offsetHeight === c.clientHeight)));
  const show = (view) => tab.evaluate((v) => window.scheduler.setView(v), view);
  const workday = [[0, 9], [12.5, 13], [17, 24]];
  assert.deepEqual(await columns(), [...Array(5).fill(workday), [[0, 24]], [[0, 24]]], 'week: snap cells off the calendar, the weekend whole');
  const weekend = (n) => Array.from({ length: n }, (_, i) => i % 7 >= 5);
  await show('month');
  const month = await cells();
  assert.deepEqual(month, weekend(month.length), 'month: the weekend days');
  await show('week-agenda');
  assert.deepEqual(await cells(), weekend(7), 'week agenda: the weekend days');
  await show('units');
  // Hour cells as the resource-day rows: the half-hour break has working minutes in its hour.
  const office = [[0, 9], [17, 24]];
  assert.deepEqual(await columns(), [office, office, [[0, 7], [15, 24]], office, office], 'units: Unassigned and Person 2 take the calendar');
  await show('resource-day');
  const rows = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-lrow:not([hidden])>.fs-sched-lane')].map((l) => [...l.querySelectorAll('.fs-sched-shade')].map((s) => [s.offsetLeft, s.offsetWidth])));
  assert.deepEqual([rows[0], rows[3]], [rows[1], rows[1]], 'resource-day: Unassigned and Person 2 shade as Person 0');

  await show('week');
  const tx = await txCount(tab);
  await drag(tab, await timePoint(tab, 5, 10 + 2 / 60), await timePoint(tab, 5, 11 - 2 / 60));
  const made = await record(tab, 'new0');
  assert.deepEqual([made.start, made.end], [at(5, 10), at(5, 11)], 'created on Saturday where it was drawn');
  await drag(tab, await timePoint(tab, 5, 10 + 10 / 60), await timePoint(tab, 0, 12.5 + 10 / 60));
  const moved = await record(tab, 'new0');
  assert.deepEqual([moved.start, moved.end], [at(0, 12.5), at(0, 13.5)], 'moved into the lunch break as dropped');
  assert.equal(await txCount(tab), tx + 2);
  await close(tab);
});

test('in forced colors the non-working shade draws a GrayText hatch, apart from the CanvasText hatch of a blocked span', { skip }, async () => {
  const tab = await open('?events=0&calendar=1&blocked=1');
  const looks = () =>
    tab.evaluate(() =>
      ['.fs-sched-col>.fs-sched-shade', '.fs-sched-col>.fs-sched-blocked'].map((sel) => {
        const s = getComputedStyle(document.querySelector(sel));
        return { image: s.backgroundImage };
      }),
    );
  const [plain] = await looks();
  assert.equal(plain.image, 'none', 'without forced colors the shade is a fill');
  await tab.emulateMedia({ forcedColors: 'active' });
  const [shade, blocked] = await looks();
  assert.match(shade.image, /^repeating-linear-gradient\(-45deg, /, `shade ${shade.image}`);
  assert.match(blocked.image, /^repeating-linear-gradient\(45deg, /, `blocked ${blocked.image}`);
  assert.notEqual(shade.image.replace('-45deg', ''), blocked.image.replace('45deg', ''), 'another color and spacing than the blocked hatch');
  await tab.emulateMedia({ forcedColors: 'none' });
  await close(tab);
});

test('in forced colors the events of the month have a line around them', { skip }, async () => {
  const tab = await open('?view=month');
  const line = () => tab.evaluate(() => getComputedStyle(document.querySelector('.fs-sched-month .fs-sched-ev')).outlineStyle);
  assert.equal(await line(), 'none');
  await tab.emulateMedia({ forcedColors: 'active' });
  assert.equal(await line(), 'solid');
  await close(tab);
});

test('drag into a blocked span is refused in preview and writes nothing; keyboard step into it is refused and announced', { skip }, async () => {
  // `?blocked=1` blocks 14:00 to 16:00 of every day.
  const tab = await open('?events=0&blocked=1');
  const tx = await seed(tab, [{ id: 'b', title: 'Busy', start: at(0, 12), end: at(0, 13) }]);
  const ev = key('b', at(0, 12));
  const hatch = await tab.evaluate((hh) => [...document.querySelectorAll('.fs-sched-col')].map((col) => [...col.querySelectorAll(':scope>.fs-sched-blocked')].map((s) => [s.offsetTop / hh, (s.offsetTop + s.offsetHeight) / hh, s.getAttribute('aria-hidden')])), HH);
  assert.deepEqual(hatch, Array(7).fill([[14, 16, 'true']]), 'every day column hatches 14:00 to 16:00, hidden from assistive technology');
  const refusedGhost = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => g.hasAttribute('data-refused')));
  const said = /^Not available: Monday, March 16, 2:00\sPM to 4:00\sPM is blocked$/;

  // Move: the preview turns refused over the span, and the drop writes nothing.
  const from = await center(tab, ev);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + HH, { steps: 4 });
  assert.deepEqual(await refusedGhost(), [false], '13:00 to 14:00 touches the span only');
  await tab.mouse.move(from.x, from.y + 2.5 * HH, { steps: 4 });
  assert.deepEqual(await refusedGhost(), [true], '14:30 to 15:30 overlaps it');
  await tab.mouse.up();
  assert.deepEqual([(await record(tab, 'b')).start, await txCount(tab)], [at(0, 12), tx], 'move: nothing written');
  assert.match(await live(tab), said);
  assert.equal(await ghosts(tab), 0, 'the preview goes');

  // Resize into it, and create in it on Tuesday.
  const end = await handle(tab, ev);
  await drag(tab, end, { x: end.x, y: end.y + 1.5 * HH });
  assert.deepEqual([(await record(tab, 'b')).end, await txCount(tab)], [at(0, 13), tx], 'resize: nothing written');
  assert.match(await live(tab), said);
  await drag(tab, await timePoint(tab, 1, 14.25), await timePoint(tab, 1, 15));
  assert.deepEqual([await record(tab, 'new0'), await txCount(tab)], [null, tx], 'create: nothing written');
  assert.match(await live(tab), /^Not available: Tuesday, March 17, 2:00\sPM to 4:00\sPM is blocked$/);

  // Keyboard: four steps reach 13:00 to 14:00; the fifth would enter the span, so it jumps past it and says so.
  await tab.focus(ev);
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), /^Busy, Monday, March 16, 1:00\sPM to 2:00\sPM$/);
  const preview = () => tab.evaluate((hh) => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => [g.offsetTop / hh, g.hasAttribute('data-refused')]), HH);
  await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), /^Not available: Monday, March 16, 2:00\sPM to 4:00\sPM is blocked\. Busy, Monday, March 16, 4:00\sPM to 5:00\sPM$/);
  assert.deepEqual(await preview(), [[16, false]], 'the preview is past the span');
  await tab.keyboard.press('ArrowUp');
  assert.match(await live(tab), /^Not available: Monday, March 16, 2:00\sPM to 4:00\sPM is blocked\. Busy, Monday, March 16, 1:00\sPM to 2:00\sPM$/);
  assert.deepEqual(await preview(), [[13, false]], 'back up, it ends where the span starts');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  const moved = await record(tab, 'b');
  assert.deepEqual([moved.start, moved.end, await txCount(tab)], [at(0, 16), at(0, 17), tx + 1], 'the drop past the span writes');
  await close(tab);
});

/** Recreates the page's scheduler with `blocked` giving `spans` for any range; `window.blockedCalls` lists the ranges it was asked for. */
const reblock = (tab, spans) =>
  tab.evaluate((spans) => {
    window.blockedCalls = [];
    window.scheduler.destroy();
    window.scheduler = window.createScheduler(document.getElementById('root'), { ...window.options, blocked: (r) => (window.blockedCalls.push([r.from, r.to]), spans) });
  }, spans);

test('blocked: a top-edge resize and a keyboard create in a span are refused; keyboard steps jump past it, a resize stops at its edge', { skip }, async () => {
  // `?blocked=1` blocks 14:00 to 16:00 of every day.
  const tab = await open('?events=0&blocked=1');
  const late = { id: 'l', title: 'Late', start: at(0, 16), end: at(0, 17) };
  const busy = { id: 'b', title: 'Busy', start: at(1, 12), end: at(1, 13) + 50 * MIN };
  let tx = await seed(tab, [late, busy]);
  const monday = 'Not available: Monday, March 16, 2:00\\sPM to 4:00\\sPM is blocked';
  const tuesday = 'Not available: Tuesday, March 17, 2:00\\sPM to 4:00\\sPM is blocked';
  const said = (text, then = '') => new RegExp(`^${text}${then}$`);

  const top = await handle(tab, key('l', late.start), 'start');
  await drag(tab, top, { x: top.x, y: (await timePoint(tab, 0, 15.5)).y });
  assert.deepEqual([await record(tab, 'l'), await txCount(tab)], [late, tx], 'top-edge resize: nothing written');
  assert.match(await live(tab), said(monday));

  // Shift+Down from 13:50 would end at 14:05: the end stops at 14:00, and the next step stays.
  await tab.focus(key('b', busy.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowDown');
  assert.match(await live(tab), said(tuesday, '\\. Busy, Tuesday, March 17, 12:00\\sPM to 2:00\\sPM'));
  await tab.keyboard.press('Shift+ArrowDown');
  assert.match(await live(tab), said(tuesday));
  await tab.keyboard.press('Enter');
  assert.deepEqual([(await record(tab, 'b')).end, await txCount(tab)], [at(1, 14), ++tx], 'the resize to the edge writes');

  // A keyboard create steps past the span; one started inside it is refused. Escape on the event goes to the slot at its start.
  await tab.keyboard.press('Escape');
  for (let i = 0; i < 7; i++) await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).label, 'Time slot, Tuesday, March 17, 1:45 PM to 2:00 PM');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), said(tuesday, '\\. New event, Tuesday, March 17, 4:00\\sPM to 4:15\\sPM'));
  await tab.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await record(tab, 'new0'), await txCount(tab)], [null, tx], 'keyboard create in the span: nothing written');
  assert.match(await live(tab), said(tuesday));
  await close(tab);
});

test('blocked: an editor Save of times in a span is refused beside the time fields; all-day events move and are made on a blocked day', { skip }, async () => {
  const tab = await open('?events=0&blocked=1');
  const design = { id: 'a', title: 'Design', start: at(1, 10), end: at(1, 11) };
  const offsite = { id: 'd', title: 'Offsite', start: at(0), end: at(1), allDay: true };
  let tx = await seed(tab, [design, offsite]);
  await tab.focus(key('a', design.start));
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-03-17T15:30');
  await tab.fill('.fs-sched-editor input[aria-label="Start"]', '2026-03-17T14:30');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  const refused = () =>
    tab.evaluate(() => {
      const box = document.querySelector('.fs-sched-editor');
      return { open: box?.open ?? false, beside: box?.querySelector('.fs-sched-time-fields + [role=alert]')?.textContent ?? null, invalid: box ? [...box.querySelectorAll('.fs-sched-time-fields input')].map((i) => i.getAttribute('aria-invalid')) : [], focus: document.activeElement.getAttribute('aria-label') };
    });
  const r = await refused();
  assert.deepEqual({ ...r, beside: r.beside?.replace(/\s/g, ' ') }, { open: true, beside: 'Not available: Tuesday, March 17, 2:00 PM to 4:00 PM is blocked', invalid: ['true', 'true'], focus: 'Start' });
  assert.equal(await txCount(tab), tx, 'nothing written');
  await tab.fill('.fs-sched-editor input[aria-label="Start"]', '2026-03-17T16:00');
  assert.equal((await refused()).beside, '', 'an edit clears the reason');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-03-17T17:00');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.deepEqual([(await record(tab, 'a')).start, await txCount(tab)], [at(1, 16), ++tx], 'a Save past the span writes');

  // `?blocked=1` blocks every day; all-day events are not checked.
  await drag(tab, await center(tab, key('d', offsite.start)), await cellPoint(tab, 2, 0));
  assert.deepEqual([(await record(tab, 'd')).start, await txCount(tab)], [at(2), ++tx], 'the all-day event moved');
  await tab.click('button[data-view=month]');
  // The March grid starts Monday Feb 23: Mar 19 is cell 24.
  await drag(tab, await cellPoint(tab, 24, 0), await cellPoint(tab, 25, 0));
  const made = await record(tab, 'new0');
  assert.deepEqual([made?.start, made?.end, made?.allDay, await txCount(tab)], [at(3), at(5), true, ++tx], 'month: an all-day event made');
  await close(tab);
});

test('blocked: a recurring "All events" or "This and following" move is refused in the scope dialog when another shown instance would land in a span; "Only this event" moves', { skip }, async () => {
  const tab = await open('?events=0');
  await reblock(tab, [{ from: at(2, 10), to: at(2, 11) }]);
  const daily = { id: 's', title: 'Standup', start: at(0, 9), end: at(0, 9.5), rrule: 'FREQ=DAILY' };
  const tx = await seed(tab, [daily]);
  const from = await center(tab, key('s', daily.start));
  await drag(tab, from, { x: from.x, y: from.y + HH });
  const alert = () => tab.evaluate(() => [document.querySelector('.fs-sched-dialog').open, document.querySelector('.fs-sched-dialog [role=alert]').textContent.replace(/\s/g, ' ')]);
  for (const choice of ['All events', 'This and following events']) {
    await tab.click(`.fs-sched-dialog button:text-is("${choice}")`);
    assert.deepEqual(await alert(), [true, 'Not available: Wednesday, March 18, 10:00 AM to 11:00 AM is blocked'], choice);
    assert.equal(await txCount(tab), tx, `${choice}: nothing written`);
  }
  await tab.click('.fs-sched-dialog button:text-is("Only this event")');
  assert.equal(await txCount(tab), tx + 1);
  assert.deepEqual([(await record(tab, 'x0')).start, (await record(tab, 's')).start], [at(0, 10), daily.start]);
  await close(tab);
});

test('blocked: asked once per shown range, not per drag frame; a month or year day holding a span is marked; the week agenda preview says why it is refused', { skip }, async () => {
  const tab = await open('?events=0');
  await reblock(tab, [{ from: at(2, 14), to: at(2, 16) }]);
  const ev = { id: 'e', title: 'Review', start: at(0, 14.5), end: at(0, 15) };
  let tx = await seed(tab, [ev]);
  const calls = () => tab.evaluate(() => window.blockedCalls.length);
  assert.equal(await calls(), 1, 'the shown week');
  const from = await center(tab, key('e', ev.start));
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (const day of [1, 2, 3, 2]) {
    const p = await timePoint(tab, day, 14.5 + 10 / 60);
    await tab.mouse.move(p.x, p.y, { steps: 6 });
  }
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => g.hasAttribute('data-refused'))), [true]);
  await tab.mouse.up();
  assert.deepEqual([await record(tab, 'e'), await txCount(tab), await calls()], [ev, tx, 1], 'a drag of 24 frames asks nothing new');
  await tab.click('button[aria-label="Next week"]');
  assert.equal(await calls(), 2, 'the next week asks once');
  await tab.click('text=Today');

  const marked = (sel) => tab.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((c, i) => (c.hasAttribute('data-blocked') ? [[i, c.querySelector(':scope>.fs-sched-blocked')?.getAttribute('aria-hidden')]] : [])), sel);
  await tab.click('button[data-view=month]');
  // The March grid starts Monday Feb 23: Mar 18 is cell 23.
  assert.deepEqual(await marked('.fs-sched-week>[role=gridcell]'), [[23, 'true']], 'month: the Wednesday');
  await tab.click('button[data-view=year]');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ycell[data-blocked]')].map((c) => [Number(c.dataset.day), c.querySelector(':scope>.fs-sched-blocked').getAttribute('aria-hidden')])), [[at(2), 'true']], 'year: the Wednesday');
  // A solid triangle in the cell's inline-end top corner; its diagonal stays clear of the day number's box.
  const corner = (sel) =>
    tab.evaluate((sel) => {
      const m = document.querySelector(`${sel}[data-blocked]>.fs-sched-blocked`);
      const s = getComputedStyle(m);
      const r = m.getBoundingClientRect();
      const cell = m.parentElement.getBoundingClientRect();
      const num = document.createRange();
      num.selectNodeContents(m.parentElement.querySelector('.fs-sched-num>span') ?? m.parentElement.firstChild);
      const t = num.getBoundingClientRect();
      return { size: [r.width, r.height], corner: [Math.abs(r.right - cell.right) < 1.5, Math.abs(r.top - cell.top) < 1.5], solid: s.backgroundImage === 'none' && s.clipPath.startsWith('polygon'), clear: t.right - r.left < t.top - r.top };
    }, sel);
  assert.deepEqual(await corner('.fs-sched-ycell'), { size: [8, 8], corner: [true, true], solid: true, clear: true }, 'year');
  await tab.click('button[data-view=month]');
  assert.deepEqual(await corner('.fs-sched-week>[role=gridcell]'), { size: [12, 12], corner: [true, true], solid: true, clear: true }, 'month');

  await tab.click('button[data-view=week-agenda]');
  await tab.mouse.move(...Object.values(await center(tab, key('e', ev.start))));
  await tab.mouse.down();
  const to = await cellPoint(tab, 2, 1);
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  const ghost = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => ({ text: g.textContent.replace(/\s/g, ' '), refused: g.hasAttribute('data-refused'), whole: g.scrollWidth <= g.clientWidth && g.scrollHeight <= g.clientHeight })));
  assert.deepEqual(ghost, [{ text: 'Not available: Wednesday, March 18, 2:00 PM to 4:00 PM is blocked', refused: true, whole: true }], 'week agenda: the reason shows, uncut');
  await tab.mouse.up();
  assert.deepEqual([await record(tab, 'e'), await txCount(tab)], [ev, tx]);
  await close(tab);
});

test('blocked: a new daily series made in the editor is refused when a later shown instance lands in a span', { skip }, async () => {
  const tab = await open('?events=0');
  await reblock(tab, [{ from: at(2, 11), to: at(2, 12) }]);
  const tx = await txCount(tab);
  // New event opens the editor on Monday 11:00 to 12:00; Daily puts Wednesday's instance in the span.
  await tab.click('button.fs-sched-new');
  await tab.locator('.fs-sched-editor').getByRole('combobox', { name: 'Repeat' }).selectOption({ label: 'Daily' });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  const r = await tab.evaluate(() => {
    const box = document.querySelector('.fs-sched-editor');
    return { open: box?.open ?? false, beside: box?.querySelector('.fs-sched-time-fields + [role=alert]')?.textContent.replace(/\s/g, ' ') ?? null, focus: document.activeElement.getAttribute('aria-label') };
  });
  assert.deepEqual(r, { open: true, beside: 'Not available: Wednesday, March 18, 11:00 AM to 12:00 PM is blocked', focus: 'Start' });
  assert.deepEqual([await txCount(tab), await record(tab, 'new0')], [tx, null], 'nothing written');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-03-16T13:00');
  await tab.fill('.fs-sched-editor input[aria-label="Start"]', '2026-03-16T12:00');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  const made = await record(tab, 'new0');
  assert.deepEqual([made?.start, made?.rrule, await txCount(tab)], [at(0, 12), 'FREQ=DAILY', tx + 1], 'a series clear of the span writes');
  await close(tab);
});

test('blocked: a day step into a span goes on to the next day free at that time, or stops when no shown day is', { skip }, async () => {
  const tab = await open('?events=0');
  // Tuesday March 17, and Saturday April 4 and Sunday April 5 (the last two days of the March grid), 11:00 to 12:00.
  await reblock(tab, [1, 19, 20].map((d) => ({ from: at(d, 11), to: at(d, 12) })));
  const busy = { id: 'b', title: 'Busy', start: at(0, 11), end: at(0, 12) };
  const late = { id: 'l', title: 'Late', start: at(18, 11), end: at(18, 12) };
  let tx = await seed(tab, [busy, late]);
  const tuesday = 'Not available: Tuesday, March 17, 11:00\\sAM to 12:00\\sPM is blocked';

  // Week time grid: Right is a day step, so it keeps 11:00 and lands on Wednesday.
  await tab.focus(key('b', busy.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  assert.match(await live(tab), new RegExp(`^${tuesday}\\. Busy, Wednesday, March 18, 11:00\\sAM to 12:00\\sPM$`));
  await tab.keyboard.press('Escape');

  await tab.click('button[data-view=month]');
  await tab.focus(key('b', busy.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  assert.match(await live(tab), new RegExp(`^${tuesday}\\. Busy, Wednesday, March 18, 11:00\\sAM to 12:00\\sPM$`));
  await tab.keyboard.press('Enter');
  const moved = await record(tab, 'b');
  assert.deepEqual([moved.start, moved.end, await txCount(tab)], [at(2, 11), at(2, 12), ++tx], 'month: Wednesday at the same time');

  // Friday April 3: Saturday and Sunday are blocked at 11:00 and no shown day follows.
  await tab.focus(key('l', late.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  assert.match(await live(tab), /^Not available: Saturday, April 4, 11:00\sAM to 12:00\sPM is blocked$/);
  await tab.keyboard.press('Enter');
  assert.deepEqual([await record(tab, 'l'), await txCount(tab)], [late, tx], 'the step did not happen');
  await close(tab);
});

test('blocked: spans the function gives anew show after setView or setDate', { skip }, async () => {
  const tab = await open('?events=0');
  await tab.evaluate((spans) => {
    window.spans = spans;
    window.scheduler.destroy();
    window.scheduler = window.createScheduler(document.getElementById('root'), { ...window.options, blocked: () => window.spans });
  }, [{ from: at(2, 14), to: at(2, 16) }]);
  const hatch = () => tab.evaluate((hh) => [...document.querySelectorAll('.fs-sched-col')].flatMap((col) => [...col.querySelectorAll(':scope>.fs-sched-blocked')].map((s) => [s.offsetTop / hh, (s.offsetTop + s.offsetHeight) / hh])), HH);
  assert.deepEqual(await hatch(), [[14, 16]], 'week: Wednesday');
  await tab.evaluate((spans) => {
    window.spans = spans;
    window.scheduler.setView('day');
  }, [{ from: at(0, 10), to: at(0, 11) }]);
  assert.deepEqual(await hatch(), [[10, 11]], 'setView: Monday shows the new span');
  await tab.evaluate((spans) => {
    window.spans = spans;
    window.scheduler.setDate(window.scheduler.getDate());
  }, [{ from: at(0, 12), to: at(0, 13) }]);
  assert.deepEqual(await hatch(), [[12, 13]], 'setDate to the same day shows the next change');
  await close(tab);
});

test('blocked: a pointer move of an event already in a span ignores that span, as the keyboard does', { skip }, async () => {
  // `?blocked=1` blocks 14:00 to 16:00 of every day.
  const tab = await open('?events=0&blocked=1');
  const inside = { id: 'i', title: 'Inside', start: at(0, 14.5), end: at(0, 15) };
  let tx = await seed(tab, [inside]);
  const from = await center(tab, key('i', inside.start));
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
  await tab.mouse.move(from.x, from.y + HH / 2, { steps: 6 });
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => g.hasAttribute('data-refused'))), [false], 'the preview inside the same span is not refused');
  await tab.mouse.up();
  assert.deepEqual([(await record(tab, 'i')).start, await txCount(tab)], [at(0, 15), ++tx], 'pointer: moved within the span');

  // Tuesday's span is a new one: refused.
  const now = await center(tab, key('i', at(0, 15)));
  await drag(tab, now, await timePoint(tab, 1, 15 + 8 / 60));
  assert.deepEqual([(await record(tab, 'i')).start, await txCount(tab)], [at(0, 15), tx], 'into another span: nothing written');
  assert.match(await live(tab), /^Not available: Tuesday, March 17, 2:00\sPM to 4:00\sPM is blocked$/);

  await tab.focus(key('i', at(0, 15)));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  assert.deepEqual([(await record(tab, 'i')).start, await txCount(tab)], [at(0, 14.75), ++tx], 'keyboard: moved within the span');
  await close(tab);
});

test('focus on an all-day event leaves the time grid where it is scrolled, and a timed event under the head comes out below it', { skip }, async () => {
  const tab = await open('?events=0');
  await seed(tab, [
    { id: 'day', title: 'All day', start: at(0), end: at(1), allDay: true },
    { id: 'early', title: 'Early', start: at(0, 3), end: at(0, 4) },
    { id: 'next', title: 'Next', start: at(0, 6), end: at(0, 7) },
  ]);
  const focus = (key) =>
    tab.evaluate((k) => {
      const pane = document.querySelector('.fs-sched-tg');
      pane.scrollTop = 200;
      const from = pane.scrollTop;
      const ev = [...document.querySelectorAll('.fs-sched-ev')].find((e) => e.textContent.includes(k));
      ev.focus();
      const head = document.querySelector('.fs-sched-head').getBoundingClientRect().bottom;
      return { from, to: pane.scrollTop, clear: ev.getBoundingClientRect().top >= head - 1 };
    }, key);
  const day = await focus('All day');
  assert.ok(day.from > 0);
  assert.equal(day.to, day.from, 'the all-day event is in the sticky part already');
  // By key, as a person does: WebKit's own focus() knows no margin, and the scheduler scrolls after the key.
  await focus('Next');
  await tab.evaluate(() => void (document.querySelector('.fs-sched-tg').scrollTop = 200));
  await tab.keyboard.press('ArrowUp');
  const early = await tab.evaluate(() => ({ at: document.activeElement.textContent, clear: document.activeElement.getBoundingClientRect().top >= document.querySelector('.fs-sched-head').getBoundingClientRect().bottom - 1 }));
  assert.match(early.at, /Early/);
  assert.equal(early.clear, true, 'the event is not under the head');
  await tab.close();
});

test('a scheduler made or drawn again in a closed tab shows its hour, or where it was, when the tab opens', { skip }, async () => {
  const tab = await open('?events=0&view=week');
  const top = (display) =>
    tab.evaluate(async (d) => {
      const box = document.querySelector('#hidden') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'hidden' }));
      box.style.cssText = `position:fixed;inset:0;display:${d}`;
      window.tabbed ??= window.createScheduler(box, { ...window.options, view: 'week', scrollHour: 9 });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return box.querySelector('.fs-sched-tg').scrollTop;
    }, display);
  await top('none');
  const first = await top('block');
  assert.ok(first > 300, `${first}`);
  await tab.evaluate(() => void (document.querySelector('#hidden .fs-sched-tg').scrollTop = 100));
  await tab.evaluate(() => window.tabbed.next());
  await top('none');
  await tab.evaluate(() => window.tabbed.previous());
  assert.equal(await top('block'), 100);
  await close(tab);
});

test('a press on a fold button leaves a resource timeline where it is scrolled', { skip }, async () => {
  const tab = await open('?events=40&resources=12&teams=2&view=resource-day');
  const settle = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await tab.setViewportSize({ width: 700, height: 700 });
  await settle();
  const left = (to) => tab.evaluate((x) => { const g = document.querySelector('.fs-sched-main [role=treegrid]'); if (x) g.scrollLeft = x; return g.scrollLeft; }, to);
  const from = await left(200);
  assert.ok(from > 0);
  await settle();
  await tab.click('.fs-sched-fold');
  await settle();
  assert.equal(await left(), from);
  await tab.close();
});

test('+N on the all-day row lists hidden events, Enter picks one into move mode', { skip }, async () => {
  const tab = await open('?events=0');
  const evs = Array.from({ length: 4 }, (_, i) => ({ id: `d${i}`, title: `Day ${i}`, start: at(0), end: at(1), allDay: true }));
  const two = { id: 'two', title: 'Two days', start: at(1), end: at(3), allDay: true };
  let tx = await seed(tab, [...evs, two]);
  const row = () =>
    tab.evaluate(() => {
      const head = document.querySelector('.fs-sched-allday>.fs-sched-gutter').getBoundingClientRect();
      const more = [...document.querySelectorAll('.fs-sched-allday .fs-sched-overflow')].map((b) => {
        const r = b.getBoundingClientRect();
        return { nav: b.dataset.nav, text: b.textContent, label: b.getAttribute('aria-label'), inside: r.top >= head.top && r.bottom <= head.bottom };
      });
      return { height: Math.round(head.height), drawn: [...document.querySelectorAll('.fs-sched-allday .fs-sched-ev')].map((b) => b.dataset.key.split('@')[0]).sort(), more };
    });
  const uncapped = await row();
  assert.deepEqual([uncapped.drawn, uncapped.more], [['d0', 'd1', 'd2', 'd3', 'two'], []], 'no cap by default');
  await tab.evaluate(() => {
    window.scheduler.destroy();
    const root = document.getElementById('root');
    root.replaceChildren();
    window.scheduler = window.createScheduler(root, { ...window.options, maxAllDayLanes: 2 });
  });
  const capped = await row();
  assert.deepEqual(capped.drawn, ['d0', 'd1', 'two']);
  assert.deepEqual(capped.more, [{ nav: 'more/a0', text: '+2', label: '2 more events on Monday, March 16', inside: true }]);
  assert.ok(capped.height < uncapped.height, `the row holds two lanes and the "+N" line: ${capped.height} < ${uncapped.height}`);

  await tab.focus(key('d0', evs[0].start));
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).id, 'd1');
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).id, 'more/a0', 'Down reaches the "+N" under the shown lanes');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), true);
  assert.deepEqual(await names(tab.locator('.fs-sched-pop')), evs.map((e) => `${e.title}, Monday, March 16, all day`));
  for (let i = 0; i < 4; i++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false, 'popover closed');
  assert.match(await live(tab), /^Moving Day 3\./);
  assert.equal((await focused(tab)).id, 'more/a0', 'focus on the "+N" while moving');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'd3'), { ...evs[3], start: at(2), end: at(3) });
  assert.equal((await focused(tab)).key, `d3@${at(2)}`, 'focus follows the moved event, drawn on Wednesday');

  // Space picks from the list as Enter does; Escape then cancels and writes nothing.
  await tab.focus('[data-nav="more/a0"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Space');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false, 'Space closed the popover');
  assert.match(await live(tab), /^Moving Day 0\./);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Escape');
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  assert.deepEqual(await record(tab, 'd0'), evs[0]);
  assert.equal((await focused(tab)).id, 'more/a0', 'focus back on the "+N"');
  await close(tab);
});

test('pointer: dragging upward creates from the pointer to the end of the pressed slot', { skip }, async () => {
  const tab = await open('?events=0');
  const tx = await txCount(tab);
  await drag(tab, await timePoint(tab, 1, 10.5 + 2 / 60), await timePoint(tab, 1, 9 + 3 / 60));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(1, 9), end: at(1, 10.75) });
  assert.match(await live(tab), /Created event, Tuesday, March 17, 9:00 AM to 10:45 AM/);
  await close(tab);
});

test('keyboard: the time grid is one Tab stop; on a time slot arrows step it, Enter starts a one-snap event, Escape cancels, Enter creates', { skip }, async () => {
  const tab = await open('?events=0');
  await tabStopAfter(tab);
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  assert.deepEqual(await focused(tab), { id: 'slot', key: null, label: 'Time slot, Monday, March 16, 7:00 AM to 7:15 AM', inGrid: true });
  await tab.keyboard.press('Tab');
  assert.equal((await focused(tab)).inGrid, false, 'the next Tab leaves the grid');
  await tab.keyboard.press('Shift+Tab');
  assert.equal((await focused(tab)).id, 'slot');
  for (let i = 0; i < 8; i++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowRight');
  assert.equal((await focused(tab)).label, 'Time slot, Tuesday, March 17, 9:00 AM to 9:15 AM');
  const tx = await txCount(tab);
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^New event, Tuesday, March 17, 9:00 AM to 9:15 AM\. .*Enter to create, Escape to cancel\.$/);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 1, 'preview drawn');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Create cancelled');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0);
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const made = await record(tab, 'new0');
  assert.deepEqual({ start: made.start, end: made.end }, { start: at(1, 9), end: at(1, 9.25) });
  assert.equal(await live(tab), 'Created event, Tuesday, March 17, 9:00 AM to 9:15 AM');
  assert.equal((await focused(tab)).key, `new0@${at(1, 9)}`, 'focus on the new event');
  await tab.evaluate(() => window.store.undo());
  assert.equal(await record(tab, 'new0'), null);
  await close(tab);
});

test('keyboard: arrows move focus between events by start, across days to the nearest event, and into the all-day row; Escape and E switch to and from the time slot', { skip }, async () => {
  const tab = await open('?events=0');
  await tabStopAfter(tab);
  await seed(tab, [
    { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10) },
    { id: 'b', title: 'Bravo', start: at(0, 13), end: at(0, 14) },
    { id: 'c', title: 'Charlie', start: at(1, 13.5), end: at(1, 14) },
    { id: 'd', title: 'Delta', start: at(3, 8), end: at(3, 9) },
    { id: 'x', title: 'Offsite', start: at(0), end: at(2), allDay: true },
  ]);
  /** The time grid's Tab stops: occurrence id or nav id, and whether it has focus. */
  const stops = () =>
    tab.evaluate(() => [...document.querySelectorAll('.fs-sched-tg button')].filter((b) => b.tabIndex >= 0).map((b) => [b.dataset.key?.split('@')[0] ?? b.dataset.nav, b === document.activeElement]));
  assert.deepEqual(await stops(), [['slot', false]], 'before any focus, the slot is the one Tab stop');
  await tab.focus(key('a', at(0, 9)));
  const path = [];
  for (const k of ['ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) {
    await tab.keyboard.press(k);
    path.push((await focused(tab)).id);
  }
  // Wednesday is empty, so Right from Charlie goes on to Thursday; Left from the all-day bar skips itself.
  assert.deepEqual(path, ['b', 'a', 'x', 'a', 'b', 'c', 'd', 'c', 'x', 'a', 'c']);
  assert.deepEqual(await stops(), [['c', true]], 'one Tab stop, on the focused event');
  await tab.keyboard.press('Tab');
  assert.equal((await focused(tab)).inGrid, false);
  await tab.keyboard.press('Shift+Tab');
  assert.equal((await focused(tab)).id, 'c', 'Shift+Tab returns to the last focused event');

  await tab.keyboard.press('Escape');
  assert.equal((await focused(tab)).label, 'Time slot, Tuesday, March 17, 1:30 PM to 1:45 PM');
  await tab.keyboard.press('Shift+E');
  assert.equal((await focused(tab)).id, 'b', 'Shift+E: previous event');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('e');
  assert.equal((await focused(tab)).id, 'c', 'E: next event after Monday 1:15 PM');
  assert.deepEqual(await stops(), [['c', true]]);

  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Charlie\./, 'Enter still picks up the event');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Move cancelled');
  await close(tab);
});

/** The focused month cell's day, as its screen-reader text, or the focused event's id. */
const monthFocus = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    return a.classList.contains('fs-sched-cell') ? a.querySelector('.fs-sched-num .fs-sched-sr').textContent : (a.dataset.key?.split('@')[0] ?? a.dataset.nav ?? null);
  });
/** The month grid's Tab stops: day text or event id. */
const monthStops = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-month [data-nav]')].filter((e) => e.tabIndex >= 0).map((e) => (e.classList.contains('fs-sched-cell') ? e.querySelector('.fs-sched-num .fs-sched-sr').textContent : e.dataset.key.split('@')[0])),
  );

// The keyboard model of the week view on the APG grid pattern (https://www.w3.org/WAI/ARIA/apg/patterns/grid/):
// one Tab stop, day cells as the slot, E and Shift+E to the next and previous event.
test('month keyboard: one Tab stop; arrows, Home, End step day cells; E reaches events, arrows walk them, Home and End go to the first and last of the day, Escape returns to the day; Shift+arrows change the end', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  await tabStopAfter(tab);
  const evs = {
    a: { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10) },
    b: { id: 'b', title: 'Bravo', start: at(0), end: at(1), allDay: true },
    c: { id: 'c', title: 'Charlie', start: at(2, 10), end: at(2, 11) },
    x: { id: 'x', title: 'Offsite', start: at(1), end: at(4), allDay: true },
  };
  let tx = await seed(tab, Object.values(evs));
  assert.deepEqual(await monthStops(tab), ['Monday, March 16'], 'before any focus, today is the one Tab stop');
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  assert.equal(await monthFocus(tab), 'Monday, March 16');
  const path = [];
  for (const k of ['ArrowRight', 'ArrowDown', 'Home', 'End', 'ArrowUp', 'ArrowRight']) {
    await tab.keyboard.press(k);
    path.push(await monthFocus(tab));
  }
  assert.deepEqual(path, ['Tuesday, March 17', 'Tuesday, March 24', 'Monday, March 23', 'Sunday, March 29', 'Sunday, March 22', 'Monday, March 23']);
  assert.deepEqual(await monthStops(tab), ['Monday, March 23']);
  await tab.keyboard.press('Shift+E');
  assert.equal(await monthFocus(tab), 'x', 'Shift+E: the last event before March 23');
  path.length = 0;
  for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'End', 'Home']) {
    await tab.keyboard.press(k);
    path.push(await monthFocus(tab));
  }
  // Lanes: Bravo 0 and Alpha 1 on Monday, Offsite 0 from Tuesday, Charlie 1 on Wednesday.
  assert.deepEqual(path, ['c', 'x', 'b', 'a', 'b', 'a', 'b']);
  assert.deepEqual(await monthStops(tab), ['b']);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await monthFocus(tab), 'b', 'Shift+Tab returns to the last focused event');
  await tab.keyboard.press('Escape');
  assert.equal(await monthFocus(tab), 'Monday, March 16', 'Escape goes to the day');
  await tab.keyboard.press('e');
  assert.equal(await monthFocus(tab), 'b', 'E: the first event of the day');

  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Bravo\. Arrow keys move by a day or a week, with Shift they change the end\./);
  await tab.keyboard.press('Shift+ArrowRight');
  assert.equal(await live(tab), 'Bravo, Monday, March 16 to Tuesday, March 17, all day');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'b'), { ...evs.b, end: at(2) });

  await tab.focus(key('x', evs.x.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'x'), { ...evs.x, end: at(11) }, 'Shift+Down: the end a week later');
  await tab.focus(key('x', evs.x.start));
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 12; i++) await tab.keyboard.press('Shift+ArrowLeft');
  assert.equal(await live(tab), 'Offsite, Tuesday, March 17, all day', 'the end stops one day after the start');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'x'), { ...evs.x, end: at(2) });
  await close(tab);
});

// Multi-day and single-day events resize in the month view.
test('pointer: in month view the end edge of an event resizes it by whole days, keeps its time, and stops one day after the start', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  const x = { id: 'x', title: 'Offsite', start: at(1), end: at(4), allDay: true };
  const t = { id: 't', title: 'Review', start: at(-4, 15), end: at(-4, 16) };
  let tx = await seed(tab, [x, t]);
  // The March grid starts Monday Feb 23: Mar 13 is cell 18, Mar 24 is cell 29, Mar 10 is cell 15.
  await drag(tab, await handle(tab, key('x', x.start)), await cellPoint(tab, 29, 0));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'x'), { ...x, end: at(9) });
  assert.equal(await tab.locator(`${key('x', x.start)}`).count(), 2, 'drawn in two weeks');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'x'), x);
  tx++;
  await drag(tab, await handle(tab, key('x', x.start)), await cellPoint(tab, 15, 0));
  assert.deepEqual(await record(tab, 'x'), { ...x, end: at(2) }, 'dragging before the start leaves one day');
  tx++;
  await drag(tab, await handle(tab, key('t', t.start)), await cellPoint(tab, 18, 0));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 't'), { ...t, end: at(-3, 16) }, 'a timed event grows to a second day, ending at the same time');
  await close(tab);
});

test('pointer: the start edge resizes a timed event by 15 minutes in the time grid, and an event by whole days in month view, keeping the end', { skip }, async () => {
  const tab = await open('?events=0');
  const a = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [a]);
  const top = await handle(tab, key('a', a.start), 'start');
  // 8:15 is clear of the band under the header where a drag scrolls the grid, which would move `top`.
  await drag(tab, top, { x: top.x, y: (await timePoint(tab, 0, 8.25 + 4 / 60)).y });
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 8.25) });
  near(await tab.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, key('a', at(0, 8.25))), 1.75 * HH, 'resized height');
  assert.equal((await focused(tab)).key, `a@${at(0, 8.25)}`, 'focus follows the resized event');
  await tab.evaluate(() => window.store.undo());
  tx++;
  await drag(tab, top, { x: top.x, y: (await timePoint(tab, 0, 13)).y });
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 9.75) }, 'dragging past the end leaves one snap step');

  await tab.click('button[data-view=month]');
  const x = { id: 'x', title: 'Offsite', start: at(1), end: at(4), allDay: true };
  const t = { id: 't', title: 'Review', start: at(-4, 15), end: at(-4, 16) };
  tx = await seed(tab, [x, t]);
  // The March grid starts Monday Feb 23: Mar 13 is cell 18, Mar 10 is cell 15, Mar 19 is cell 24.
  await drag(tab, await handle(tab, key('x', x.start), 'start'), await cellPoint(tab, 15, 0));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'x'), { ...x, start: at(-6) });
  assert.equal(await tab.locator(key('x', at(-6))).count(), 2, 'drawn in two weeks');
  await tab.evaluate(() => window.store.undo());
  tx++;
  await drag(tab, await handle(tab, key('x', x.start), 'start'), await cellPoint(tab, 24, 0));
  assert.deepEqual(await record(tab, 'x'), { ...x, start: at(3) }, 'dragging past the end leaves one day');
  tx++;
  await drag(tab, await handle(tab, key('t', t.start), 'start'), await cellPoint(tab, 15, 0));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 't'), { ...t, start: at(-6, 15) }, 'a timed event grows back two days, starting at the same time');
  await close(tab);
});

test('jira format: the start edge of an issue in month view writes only its start date, as a date', { skip }, async () => {
  const tab = await open('?format=jira&view=month', { timezoneId: 'Pacific/Kiritimati' });
  const before = await records(tab);
  const tx = await txCount(tab);
  // ORB-2 runs Monday Nov 16 through Friday Nov 27. The November grid starts Monday Oct 26: Nov 18 is cell 23.
  await drag(tab, await handle(tab, key('40002', Date.UTC(2026, 10, 16)), 'start'), await cellPoint(tab, 23));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const after = await records(tab);
  assert.deepEqual(before.flatMap((r, i) => changedPaths(r, after[i]).map((p) => `${r.key} ${p}`)), ['ORB-2 fields.customfield_10300'], 'only the start date');
  assert.equal(after.find((r) => r.key === 'ORB-2').fields.customfield_10300, '2026-11-18');
  await close(tab);
});

test('month: dragging across day cells creates an all-day event in one transaction; on a day cell Enter starts one, arrows move it, Shift+arrows change the end', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  let tx = await txCount(tab);
  // The March grid starts Monday Feb 23: Mar 17 is cell 22, Mar 19 is cell 24.
  await drag(tab, await cellPoint(tab, 22), await cellPoint(tab, 24));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'new0'), { id: 'new0', title: 'New event', start: at(1), end: at(4), allDay: true });
  assert.equal((await focused(tab)).key, `new0@${at(1)}`, 'focus on the new event');
  assert.equal(await live(tab), 'Created event, Tuesday, March 17 to Thursday, March 19, all day');
  await tab.evaluate(() => window.store.undo());
  assert.equal(await record(tab, 'new0'), null);
  tx++;
  await drag(tab, await cellPoint(tab, 24), await cellPoint(tab, 22));
  assert.deepEqual(await record(tab, 'new1'), { id: 'new1', title: 'New event', start: at(1), end: at(4), allDay: true }, 'dragging backward covers the same days');
  await tab.evaluate(() => window.store.undo());
  tx += 2;

  await tab.click('.fs-sched-week:nth-child(4) [role=gridcell]:nth-child(2) .fs-sched-num');
  await tab.keyboard.press('Enter');
  assert.equal(await ghosts(tab), 1, 'preview drawn');
  assert.match(await live(tab), /^New event, Tuesday, March 17, all day\. Arrow keys move by a day or a week, with Shift they change the end\. Enter to create/);
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Create cancelled');
  assert.equal(await ghosts(tab), 0, 'preview removed');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Shift+ArrowRight');
  assert.equal(await live(tab), 'New event, Wednesday, March 18 to Thursday, March 19, all day');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'new2'), { id: 'new2', title: 'New event', start: at(2), end: at(4), allDay: true });
  assert.equal((await focused(tab)).key, `new2@${at(2)}`, 'focus on the new event');
  await close(tab);
});

test('month: a create drag runs across week rows and into the days of the previous and next month shown in the grid', { skip }, async () => {
  const tab = await open('?events=0&view=month');
  let tx = await txCount(tab);
  // The March grid starts Monday Feb 23 and ends Sunday Apr 5: Mar 14 is cell 19, Mar 18 is cell 23, Feb 26 is cell 3, Apr 2 is cell 38.
  const cases = [
    [19, 23, at(-2), at(3), 'Created event, Saturday, March 14 to Wednesday, March 18, all day'],
    [23, 3, at(-18), at(3), 'Created event, Thursday, February 26 to Wednesday, March 18, all day'],
    [33, 38, at(12), at(18), 'Created event, Saturday, March 28 to Thursday, April 2, all day'],
  ];
  for (const [i, [from, to, start, end, said]] of cases.entries()) {
    await drag(tab, await cellPoint(tab, from), await cellPoint(tab, to));
    assert.equal(await txCount(tab), ++tx, `cells ${from} to ${to}: one transaction`);
    assert.deepEqual(await record(tab, `new${i}`), { id: `new${i}`, title: 'New event', start, end, allDay: true });
    assert.equal(await live(tab), said);
    assert.equal((await focused(tab)).key, `new${i}@${start}`, 'focus on the new event');
    assert.equal(await ghosts(tab), 0, 'preview removed');
  }
  await close(tab);
});

test('create returning null makes nothing: no transaction, the preview goes, and the cancel is announced, by pointer and by keyboard', { skip }, async () => {
  const tab = await open('?events=0&view=month&create=refuse');
  const tx = await txCount(tab);
  const ids = await tab.evaluate(() => window.store.ids().length);
  await drag(tab, await cellPoint(tab, 19), await cellPoint(tab, 23));
  assert.equal(await txCount(tab), tx, 'no transaction');
  assert.equal(await tab.evaluate(() => window.store.ids().length), ids, 'store unchanged');
  assert.equal(await ghosts(tab), 0, 'preview removed');
  assert.equal(await live(tab), 'Create cancelled');

  await tab.click('.fs-sched-week:nth-child(4) [role=gridcell]:nth-child(2) .fs-sched-num');
  await tab.keyboard.press('Enter');
  assert.equal(await ghosts(tab), 1, 'preview drawn');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx, 'no transaction');
  assert.equal(await tab.evaluate(() => window.store.ids().length), ids, 'store unchanged');
  assert.equal(await ghosts(tab), 0, 'preview removed');
  assert.equal(await live(tab), 'Create cancelled');
  await tab.keyboard.press('Enter');
  assert.equal(await ghosts(tab), 1, 'the day cell keeps focus and starts another create');
  await close(tab);
});

test('day timeline: create returning null makes nothing, by a pointer drag across day rows and by Enter on the slot, which opens no editor', { skip }, async () => {
  const tab = await open('?events=0&view=day-timeline&create=refuse');
  const tx = await txCount(tab);
  const ids = await tab.evaluate(() => window.store.ids().length);
  const lanePoint = (row, hour) =>
    tab.evaluate(([row, hour]) => {
      const r = document.querySelectorAll('.fs-sched-lane')[row].getBoundingClientRect();
      return { x: r.left + (hour * r.width) / 24, y: r.top + r.height / 2 };
    }, [row, hour]);
  await drag(tab, await lanePoint(1, 10), await lanePoint(2, 12));
  assert.equal(await txCount(tab), tx, 'no transaction');
  assert.equal(await tab.evaluate(() => window.store.ids().length), ids, 'store unchanged');
  assert.equal(await ghosts(tab), 0, 'preview removed');
  assert.equal(await live(tab), 'Create cancelled');
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-editor[open]')), null, 'no editor');
  assert.equal(await txCount(tab), tx, 'no transaction');
  assert.equal(await live(tab), 'Create cancelled');
  await close(tab);
});

/** Viewport point at `hour` of shown day timeline row `row`, on its event bars. */
const rowPoint = (tab, row, hour) =>
  tab.evaluate(([row, hour]) => {
    const r = document.querySelectorAll('.fs-sched-lrow:not([hidden]) .fs-sched-lane')[row].getBoundingClientRect();
    return { x: r.left + (hour * r.width) / 24, y: r.top + 8 };
  }, [row, hour]);

/** The day timeline parts of event `id` as `row from-to hours, continues`. */
const dayParts = (tab, id) =>
  tab.evaluate((id) =>
    [...document.querySelectorAll(`.fs-sched-lrow:not([hidden]) .fs-sched-ev[data-key^="${id}@"]`)].map((b) => {
      const row = b.closest('.fs-sched-lrow');
      const lane = row.querySelector('.fs-sched-lane').getBoundingClientRect();
      const box = b.getBoundingClientRect();
      const hours = (x) => ((24 * (x - lane.left)) / lane.width).toFixed(2);
      return `${row.querySelector('.fs-sched-rname').textContent} ${hours(box.left)}-${hours(box.right)} ${'before' in b.dataset ? '<' : ''}${'after' in b.dataset ? '>' : ''}`;
    }),
  id);

test('day timeline: a drop with the pointer past the row\'s right end reads that row\'s 24:00, continues into the next day row, and is one announced transaction, also after other drags', { skip }, async () => {
  const tab = await open('?events=0&view=day-timeline');
  const fresh = { id: 'a', title: 'Planning', start: at(1, 10), end: at(1, 14) };
  const later = { id: 'b', title: 'Review', start: at(3, 5), end: at(3, 7) };
  let tx = await seed(tab, [fresh, later]);
  /** A point halfway between row `row`'s end and the viewport's right edge. */
  const past = async (row) => {
    const end = await rowPoint(tab, row, 24);
    const width = await tab.evaluate(() => document.documentElement.clientWidth);
    assert.ok(end.x + 8 < width, `row end ${end.x} inside the ${width} px viewport`);
    return { x: (end.x + width) / 2, y: end.y };
  };

  await drag(tab, await rowPoint(tab, 1, 12), await past(1));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...fresh, start: at(1, 22), end: at(2, 2) }, 'the grabbed middle stops at 24:00');
  assert.equal(await live(tab), 'Moved Planning to Tuesday, March 17, 10:00 PM to Wednesday, March 18, 2:00 AM');
  assert.deepEqual(await dayParts(tab, 'a'), ['Tue, Mar 17 22.00-24.00 >', 'Wed, Mar 18 0.00-2.00 <']);

  await drag(tab, await rowPoint(tab, 3, 6), await rowPoint(tab, 3, 8));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'b'), { ...later, start: at(3, 7), end: at(3, 9) });
  await drag(tab, await rowPoint(tab, 3, 8), await past(3));
  assert.equal(await txCount(tab), ++tx, 'one transaction after an earlier drag too');
  assert.deepEqual(await record(tab, 'b'), { ...later, start: at(3, 23), end: at(4, 1) });
  assert.equal(await live(tab), 'Moved Review to Thursday, March 19, 11:00 PM to Friday, March 20, 1:00 AM');
  assert.deepEqual(await dayParts(tab, 'b'), ['Thu, Mar 19 23.00-24.00 >', 'Fri, Mar 20 0.00-1.00 <']);
  await close(tab);
});

test('day timeline in New York: on the DST start and end days a row is 24 wall hours; events draw, move by pointer and keys, and are named at their wall times', { skip }, async () => {
  const tab = await open('?events=0&view=day-timeline', { timezoneId: 'America/New_York' });
  const wall = (month, day, hour) => Date.UTC(2026, month - 1, day) + hour * HOUR;
  const name = (id) => tab.evaluate((id) => document.querySelector(`.fs-sched-ev[data-key^="${id}@"] .fs-sched-sr`).textContent, id);
  // 2:00 to 3:00 AM does not happen in New York on March 8, 2026, and 1:00 to 2:00 AM happens twice on November 1.
  const spring = { id: 'spring', title: 'Spring', start: wall(3, 8, 1), end: wall(3, 8, 4) };
  const fall = { id: 'fall', title: 'Fall', start: wall(11, 1, 0.5), end: wall(11, 1, 2.5) };
  let tx = await seed(tab, [spring, fall]);

  await tab.evaluate((d) => window.scheduler.setDate(d), wall(3, 8, 0));
  assert.equal(await tab.textContent('.fs-sched h2'), 'Mar 2 – 8, 2026');
  assert.deepEqual(await dayParts(tab, 'spring'), ['Sun, Mar 8 1.00-4.00 ']);
  assert.equal(await name('spring'), 'Spring, Sunday, March 8, 1:00 AM to 4:00 AM');
  await drag(tab, await rowPoint(tab, 6, 2), await rowPoint(tab, 6, 4));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'spring'), { ...spring, start: wall(3, 8, 3), end: wall(3, 8, 6) }, 'two wall hours later, three long');
  assert.deepEqual(await dayParts(tab, 'spring'), ['Sun, Mar 8 3.00-6.00 ']);

  await tab.evaluate((d) => window.scheduler.setDate(d), wall(11, 1, 0));
  assert.equal(await tab.textContent('.fs-sched h2'), 'Oct 26 – Nov 1, 2026');
  assert.deepEqual(await dayParts(tab, 'fall'), ['Sun, Nov 1 0.50-2.50 ']);
  assert.equal(await name('fall'), 'Fall, Sunday, November 1, 12:30 AM to 2:30 AM');
  await tab.focus(`.fs-sched-ev[data-key^="fall@"]`);
  for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'fall'), { ...fall, start: wall(11, 1, 1.5), end: wall(11, 1, 3.5) }, 'one wall hour later, two long');
  assert.deepEqual(await dayParts(tab, 'fall'), ['Sun, Nov 1 1.50-3.50 ']);
  assert.equal(await name('fall'), 'Fall, Sunday, November 1, 1:30 AM to 3:30 AM');
  await close(tab);
});

test('a move, resize, create, or delete the store refuses writes nothing, announces it, keeps focus where it acted, and leaves no focus target', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  const standup = { id: 's', title: 'Standup', start: at(0, 13), end: at(0, 13.5), rrule: 'FREQ=WEEKLY;BYDAY=MO' };
  await seed(tab, [ev, standup]);
  await tab.evaluate(() => {
    const b = document.createElement('button');
    b.id = 'outside';
    b.textContent = 'Outside';
    document.body.append(b);
  });
  const keys = async (...ks) => {
    for (const k of ks) await tab.keyboard.press(k);
  };
  const gestures = {
    move: [async () => drag(tab, await center(tab, key('a', ev.start)), await timePoint(tab, 2, 11.25)), 'Planning', key('a', ev.start)],
    resize: [async () => drag(tab, await handle(tab, key('a', ev.start)), await timePoint(tab, 0, 11)), 'Planning', key('a', ev.start)],
    'keyboard move': [async () => (await tab.focus(key('a', ev.start)), keys('Enter', 'ArrowDown', 'Enter')), 'Planning', key('a', ev.start)],
    create: [async () => drag(tab, await timePoint(tab, 3, 14), await timePoint(tab, 3, 15)), 'New event', null],
    'keyboard create': [async () => (await tab.focus('[data-nav=slot]'), keys('Enter', 'Enter')), 'New event', '[data-nav=slot]'],
    delete: [async () => (await tab.focus(key('a', ev.start)), keys('Delete')), 'Planning', key('a', ev.start)],
    'recurring move': [
      async () => {
        await drag(tab, await center(tab, key('s', standup.start)), await timePoint(tab, 0, 15));
        await tab.click('.fs-sched-dialog button:text-is("Only this event")');
      },
      'Standup',
      key('s', standup.start),
    ],
  };
  for (const [name, [gesture, title, stays]] of Object.entries(gestures)) {
    await tab.evaluate(() => {
      window.refused = 0;
      window.allow = window.store.beforeCommit(() => {
        window.refused++;
        throw new Error('refused');
      });
    });
    const tx = await txCount(tab);
    await gesture();
    assert.equal(await tab.evaluate(() => window.refused), 1, `${name}: the store refused the write`);
    assert.equal(await txCount(tab), tx, `${name}: nothing written`);
    assert.equal(await live(tab), `Not saved: the change to ${title} was refused`, `${name}: announced`);
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0, `${name}: no preview left`);
    if (stays) assert.equal(await tab.evaluate((s) => document.activeElement === document.querySelector(s), stays), true, `${name}: focus stays on ${stays}`);
    await tab.evaluate(() => window.allow());
    await tab.focus('#outside');
    await tab.evaluate((id) => window.store.transact((d) => d.add({ id, title: 'Other', start: 0, end: 3_600_000 })), name);
    assert.equal(await tab.evaluate(() => document.activeElement.id), 'outside', `${name}: a later store change keeps focus on the page button`);
    await tab.evaluate((id) => window.store.transact((d) => d.remove(id)), name);
  }
  assert.deepEqual(await records(tab), [ev, standup]);
  await close(tab);
});

test('a write that throws by itself is a fault, not a refusal: it reaches the page as an error and is not announced', { skip }, async () => {
  const tab = await open('?events=0');
  const tx = await seed(tab, [{ id: 'new0', title: 'Taken', start: at(5, 9), end: at(5, 10) }]);
  await drag(tab, await timePoint(tab, 3, 14), await timePoint(tab, 3, 15));
  for (let i = 0; i < 100 && !tab.errors.length; i++) await tab.waitForTimeout(10);
  assert.deepEqual(tab.errors.splice(0), ['duplicate id new0'], 'the duplicate id the demo create returned');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.notEqual(await live(tab), 'Not saved: the change to New event was refused');
  await close(tab);
});

test('an editor save the store refuses keeps the editor open with the input, says why in its alert, and focuses Save; Save after the hook goes writes', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  let tx = await seed(tab, [ev]);
  const unhook = await tab.evaluateHandle(() =>
    window.store.beforeCommit(() => {
      throw new Error('refused');
    }),
  );
  await tab.focus(key('a', ev.start));
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=title]', 'Renamed');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'a'), ev);
  const editor = () =>
    tab.evaluate(() => {
      const d = document.querySelector('.fs-sched-editor[open]');
      return d && { title: d.querySelector('[name=title]').value, alert: d.querySelector('[role=alert]').textContent, focus: document.activeElement.textContent };
    });
  assert.deepEqual(await editor(), { title: 'Renamed', alert: 'Not saved: the change to Planning was refused', focus: 'Save' });
  assert.deepEqual(await axe(tab), [], 'axe serious or critical with the refusal shown');
  await unhook.evaluate((allow) => allow());
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...ev, title: 'Renamed' });
  assert.equal(await editor(), null, 'closed after the write');
  assert.equal(await live(tab), 'Saved Planning');
  assert.equal((await focused(tab)).key, `a@${ev.start}`, 'focus on the saved event');
  await close(tab);
});

test('jira format: an issue created from month cells writes its start and due dates through the fields, as dates', { skip }, async () => {
  const tab = await open('?format=jira&view=month', { timezoneId: 'Pacific/Kiritimati' });
  const tx = await txCount(tab);
  // The November grid starts Monday Oct 26: Nov 4 is cell 9, Nov 5 is cell 10.
  await drag(tab, await cellPoint(tab, 9), await cellPoint(tab, 10));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  assert.deepEqual(await record(tab, 'new0'), { id: 'new0', key: 'NEW-0', fields: { summary: 'New issue', customfield_10300: '2026-11-04', duedate: '2026-11-05' } });
  assert.equal((await focused(tab)).key, `new0@${Date.UTC(2026, 10, 4)}`, 'drawn and focused');
  await close(tab);
});

test('pointer: in the week all-day row the end edge of a bar resizes it by whole days, keeps its time, and stops one day after the start', { skip }, async () => {
  const tab = await open('?events=0');
  const x = { id: 'x', title: 'Offsite', start: at(1), end: at(3), allDay: true };
  const t = { id: 't', title: 'Trip', start: at(1, 15), end: at(2, 16) };
  let tx = await seed(tab, [x, t]);
  await drag(tab, await handle(tab, key('x', x.start)), await cellPoint(tab, 4, 0));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'x'), { ...x, end: at(5) });
  const cells = await rendered(tab);
  const bar = cells.find((g) => g.key === `x@${x.start}`);
  near(bar.right, bar.cellRights[4] - 2, 'bar ends at Friday');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'x'), x);
  tx++;
  await drag(tab, await handle(tab, key('x', x.start)), await cellPoint(tab, 0, 0));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'x'), { ...x, end: at(2) }, 'dragging before the start leaves one day');
  await drag(tab, await handle(tab, key('t', t.start)), await cellPoint(tab, 3, 0));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 't'), { ...t, end: at(3, 16) }, 'a timed bar grows by a day, ending at the same time');
  await close(tab);
});

test('month: an event moved from a "+N more" popover gets focus where it is drawn, or on the "+N more" now holding it, also after a redraw replaced the trigger', { skip }, async () => {
  const tab = await open('?events=0&view=month', MONTH3);
  const day = (d, n) => Array.from({ length: n }, (_, i) => ({ id: `${d}-${i}`, title: `Day ${d} ${i}`, start: at(d, 9 + i), end: at(d, 9.5 + i) }));
  // The March grid starts Monday Feb 23: Mar 17 is cell 22 with four events, Mar 18 already shows three.
  const hidden = day(1, 4)[3];
  let tx = await seed(tab, [...day(1, 4), ...day(2, 3)]);
  const pickHidden = async () => {
    await tab.click('[data-nav="more/22"]');
    for (let i = 0; i < 4; i++) await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.textContent), `${hidden.title}, Tuesday, March 17, 12:00 PM to 12:30 PM12:00 PM ${hidden.title}`);
    await tab.keyboard.press('Enter');
    assert.equal((await focused(tab)).id, 'more/22', 'focus on the "+N more" while moving');
  };
  await pickHidden();
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, hidden.id), { ...hidden, start: at(2, 12), end: at(2, 12.5) });
  assert.deepEqual(await focused(tab), { id: 'more/23', key: null, label: '1 more event on Wednesday, March 18', inGrid: false }, 'focus on the "+N more" now holding it');
  await tab.evaluate(() => window.store.undo());
  tx++;

  await pickHidden();
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, hidden.id), { ...hidden, start: at(8, 12), end: at(8, 12.5) });
  assert.equal((await focused(tab)).key, `${hidden.id}@${at(8, 12)}`, 'focus on the event where it is drawn');
  await tab.evaluate(() => window.store.undo());

  await tab.click('[data-nav="more/22"]');
  await seed(tab, [{ id: 'far', title: 'Far', start: at(10, 9), end: at(10, 10) }]);
  for (let i = 0; i < 4; i++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.equal((await focused(tab)).id, 'more/22', 'a redraw while the popover was open: focus on the "+N more" drawn now');
  await close(tab);
});

const series ={ id: 's', title: 'Standup', start: at(0, 9), end: at(0, 9.5), rrule: 'FREQ=WEEKLY;BYDAY=MO' };

/** Drags the Monday 2026-03-16 instance of `series` to Tuesday at the same time and picks `choice` in the dialog, when given. */
async function dragSeries(tab, choice) {
  const from = await center(tab, key('s', series.start));
  const to = await timePoint(tab, 1, 9);
  await drag(tab, from, { x: to.x, y: from.y });
  const dialog = await tab.evaluate(() => {
    const d = document.querySelector('.fs-sched-dialog');
    return { open: d.open, buttons: [...d.querySelectorAll('button')].map((b) => b.textContent) };
  });
  assert.deepEqual(dialog, { open: true, buttons: ['Only this event', 'This and following events', 'All events', 'Cancel'] });
  if (choice) await tab.click(`.fs-sched-dialog button:text-is("${choice}")`);
}

/** Accessible names of the events drawn in time-grid day column `day`. */
async function titlesOn(tab, day) {
  const evs = tab.locator('.fs-sched-col').nth(day).locator('.fs-sched-ev');
  const out = [];
  for (let i = 0; i < (await evs.count()); i++) out.push(...(await names(evs.nth(i))));
  return out;
}

test('recurring: "Only this event" adds one exception; the rest of the series stays; undo restores', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [series]);
  const before = await records(tab);
  assert.deepEqual(await titlesOn(tab, 0), ['Standup, Monday, March 16, 9:00 AM to 9:30 AM, repeats weekly on Monday']);
  await dragSeries(tab, 'Only this event');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await records(tab), [series, { ...series, id: 'x0', start: at(1, 9), end: at(1, 9.5), rrule: undefined, rid: { series: 's', start: series.start } }].map((r) => JSON.parse(JSON.stringify(r))));
  assert.deepEqual(await titlesOn(tab, 0), []);
  assert.equal((await titlesOn(tab, 1)).length, 1);
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.key), `x0@${at(1, 9)}`, 'focus on the moved instance');
  await tab.click('button[aria-label="Next week"]');
  assert.equal((await titlesOn(tab, 0)).length, 1, 'next Monday unchanged');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before);
  await close(tab);
});

test('recurring: "This and following" splits the series; "All events" moves every instance; each is one undo', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [{ ...series, start: at(-7, 9), end: at(-7, 9.5) }]);
  const before = await records(tab);
  await dragSeries(tab, 'This and following events');
  assert.equal(await txCount(tab), ++tx);
  const split = await records(tab);
  assert.equal(split.length, 2);
  assert.match(split[0].rrule, /UNTIL=20260316T085959/);
  assert.deepEqual({ start: split[1].start, rrule: split[1].rrule }, { start: at(1, 9), rrule: 'FREQ=WEEKLY;BYDAY=TU' });
  await tab.click('button[aria-label="Previous week"]');
  assert.equal((await titlesOn(tab, 0)).length, 1, 'earlier Monday kept');
  await tab.click('button[aria-label="Next week"]');
  await tab.click('button[aria-label="Next week"]');
  assert.deepEqual([(await titlesOn(tab, 0)).length, (await titlesOn(tab, 1)).length], [0, 1], 'later weeks on Tuesday');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before);
  tx++;

  await tab.click('text=Today');
  await dragSeries(tab, 'All events');
  assert.equal(await txCount(tab), ++tx);
  const moved = await records(tab);
  assert.deepEqual(moved.map((r) => [r.start, r.rrule]), [[at(-6, 9), 'FREQ=WEEKLY;BYDAY=TU']]);
  await tab.click('button[aria-label="Previous week"]');
  assert.deepEqual([(await titlesOn(tab, 0)).length, (await titlesOn(tab, 1)).length], [0, 1], 'earlier weeks moved too');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before);
  await close(tab);
});

test('recurring: a move the rule cannot express shows the refusal and writes nothing; another scope still works', { skip }, async () => {
  const tab = await open('?events=0');
  // 2026-03-16 is the third Monday of March; one day later is not a "third Tuesday" in every month.
  const review = { ...series, id: 's', title: 'Review', rrule: 'FREQ=MONTHLY;BYDAY=3MO' };
  let tx = await seed(tab, [review]);
  const before = await records(tab);
  await dragSeries(tab, 'All events');
  const alert = await tab.evaluate(() => document.querySelector('.fs-sched-dialog [role=alert]').textContent);
  assert.match(alert, /"All events" can't be applied: the repeat rule can't express this move/);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-dialog').open), true, 'dialog stays open');
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the dialog and its alert');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await records(tab), before);
  await tab.click('.fs-sched-dialog button:text-is("This and following events")');
  assert.match(await tab.evaluate(() => document.querySelector('.fs-sched-dialog [role=alert]').textContent), /"This and following events" can't be applied/);
  await tab.click('.fs-sched-dialog button:text-is("Only this event")');
  assert.equal(await txCount(tab), ++tx);
  assert.equal((await records(tab)).length, 2);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before);

  // Cancel and Escape end the move in their own event, as a choice does, not a task later in the dialog's close event:
  // read in the task that clicks Cancel, the preview is gone and the cancel is announced.
  await dragSeries(tab);
  const cancelled = await tab.evaluate(() => {
    const d = document.querySelector('.fs-sched-dialog');
    [...d.querySelectorAll('button')].find((b) => b.textContent === 'Cancel').click();
    return { open: d.open, previews: document.querySelectorAll('.fs-sched-ghost').length, said: document.querySelector('.fs-sched [role=status]').textContent };
  });
  assert.deepEqual(cancelled, { open: false, previews: 0, said: 'Move cancelled' });
  await dragSeries(tab);
  await tab.keyboard.press('Escape');
  assert.deepEqual(await tab.evaluate(() => [document.querySelector('.fs-sched-dialog').open, document.querySelectorAll('.fs-sched-ghost').length]), [false, 0], 'Escape');
  assert.equal(await txCount(tab), tx + 1, 'cancel writes nothing');
  assert.deepEqual(await titlesOn(tab, 0), ['Review, Monday, March 16, 9:00 AM to 9:30 AM, repeats monthly on the 3rd Monday, selected'], 'back in place, still picked by the press');
  await close(tab);
});

const meeting = { id: 'a', title: 'Design review', start: at(1, 10), end: at(1, 11) };

/**
 * The open event editor: modal, accessible name, the names and values of its title, time and all-day controls, and the
 * focused control's name; null when closed. The repeat rule group is left out.
 */
const editor = (tab) =>
  tab.evaluate(() => {
    const d = document.querySelector('.fs-sched-editor[open]');
    if (!d) return null;
    const times = '.fs-time-editor input';
    const controls = [...d.querySelectorAll(`[name], ${times}`)];
    return {
      modal: d.matches(':modal'),
      name: document.getElementById(d.getAttribute('aria-labelledby')).textContent,
      labels: [...d.querySelectorAll(`label > span, ${times}`)].map((s) => s.getAttribute('aria-label') ?? s.textContent),
      values: controls.map((c) => (c.type === 'checkbox' ? c.checked : c.value)),
      focus: d.contains(document.activeElement) ? document.activeElement.name : null,
    };
  });
const focusedKey = (tab) => tab.evaluate(() => document.activeElement.dataset.key ?? null);
/** The recurring scope dialog, the one that is not the editor. */
const scopeDialog = '.fs-sched-dialog:not(.fs-sched-editor)';

test('editor: F2 on an event opens a modal editor; a title edit is one transaction and one undo; focus returns to the event', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [meeting]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('F2');
  assert.deepEqual(await editor(tab), {
    modal: true,
    name: 'Edit Design review',
    labels: ['Title', 'Start', 'End', 'All day'],
    values: ['Design review', '2026-03-17T10:00', '2026-03-17T11:00', false],
    focus: 'title',
  });
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the editor open');
  await tab.fill('.fs-sched-editor [name=title]', 'Design sync');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null, 'Enter in a field saves and closes');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...meeting, title: 'Design sync' });
  assert.equal(await focusedKey(tab), `a@${meeting.start}`, 'focus returns to the event');
  assert.equal(await live(tab), 'Saved Design review');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), meeting);
  await close(tab);
});

test('editor: Escape and Cancel write nothing and return focus; a double click opens it; a time edit writes only the times; all day writes whole days', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [meeting]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=title]', 'Not saved');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null, 'Escape closes the editor');
  assert.equal(await focusedKey(tab), `a@${meeting.start}`, 'Escape returns focus');
  await tab.dblclick(key('a', meeting.start));
  assert.equal((await editor(tab))?.name, 'Edit Design review', 'a double click opens the editor');
  await tab.click('.fs-sched-editor button:text-is("Cancel")');
  assert.equal(await editor(tab), null);
  assert.equal(await focusedKey(tab), `a@${meeting.start}`, 'Cancel returns focus');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'a'), meeting);

  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-03-17T09:00');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-editor [role=alert]').textContent), 'End is before the start');
  assert.equal(await txCount(tab), tx, 'a refused draft writes nothing');
  await tab.fill('.fs-sched-editor input[aria-label="Start"]', '2026-03-18T13:00');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-03-18T14:30');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), ++tx);
  const moved = await record(tab, 'a');
  assert.deepEqual(changedPaths(meeting, moved).sort(), ['end', 'start'], 'only the edited fields');
  assert.deepEqual([moved.start, moved.end], [at(2, 13), at(2, 14.5)]);
  assert.equal(await focusedKey(tab), `a@${at(2, 13)}`, 'focus follows the event');

  await tab.keyboard.press('F2');
  await tab.check('.fs-sched-editor [name=allDay]');
  assert.deepEqual((await editor(tab)).values.slice(1), ['2026-03-18', '2026-03-18', true], 'the days the event covers');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.deepEqual(await record(tab, 'a'), { ...meeting, start: at(2), end: at(3), allDay: true });
  await close(tab);
});

test('editor: Delete removes an event; on a recurring event "Only this event" writes an EXDATE and keeps the series; each is one undo', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [meeting, series]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('F2');
  await tab.click('.fs-sched-editor button:text-is("Delete")');
  assert.equal(await editor(tab), null);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal(await record(tab, 'a'), null);
  assert.equal(await live(tab), 'Deleted Design review');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-main').contains(document.activeElement)), true, 'focus stays in the grid');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), meeting);
  tx++;

  await tab.focus(key('s', series.start));
  await tab.keyboard.press('F2');
  await tab.click('.fs-sched-editor button:text-is("Delete")');
  const scope = await tab.evaluate((s) => {
    const d = document.querySelector(s);
    return { modal: d.matches(':modal'), heading: d.querySelector('h2').textContent, buttons: [...d.querySelectorAll('button')].map((b) => b.textContent) };
  }, scopeDialog);
  assert.deepEqual(scope, { modal: true, heading: 'Delete recurring event', buttons: ['Only this event', 'This and following events', 'All events', 'Cancel'] });
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the scope dialog over the editor');
  await tab.click(`${scopeDialog} button:text-is("Only this event")`);
  assert.equal(await editor(tab), null, 'the choice closes the editor too');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 's'), { ...series, exdate: [series.start] });
  assert.deepEqual(await titlesOn(tab, 0), [], 'this Monday is gone');
  await tab.click('button[aria-label="Next week"]');
  assert.equal((await titlesOn(tab, 0)).length, 1, 'next Monday stays');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 's'), series);
  await close(tab);
});

test('editor: a recurring event asks the scope over the editor; Cancel there goes back to the draft; "All events" renames the series', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [series]);
  await tab.focus(key('s', series.start));
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=title]', 'Daily sync');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await tab.evaluate((s) => document.querySelector(s).querySelector('h2').textContent, scopeDialog), 'Edit recurring event');
  await tab.click(`${scopeDialog} button:text-is("Cancel")`);
  assert.equal((await editor(tab)).values[0], 'Daily sync', 'the draft stays');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Save', 'focus is back on Save');
  assert.equal(await txCount(tab), tx, 'nothing written');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.click(`${scopeDialog} button:text-is("All events")`);
  assert.equal(await editor(tab), null);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await records(tab), [{ ...series, title: 'Daily sync' }], 'the series, renamed, and nothing else');
  assert.equal(await focusedKey(tab), `s@${series.start}`, 'focus returns to the event');
  await close(tab);
});

test('jira format: the editor writes an edited due date as a date and a title as the summary, and nothing else', { skip }, async () => {
  const tab = await open('?format=jira&view=month', { timezoneId: 'Pacific/Kiritimati' });
  const before = await records(tab);
  const tx = await txCount(tab);
  // ORB-2 runs Monday Nov 16 through its due date Friday Nov 27.
  await tab.focus(key('40002', Date.UTC(2026, 10, 16)));
  await tab.keyboard.press('F2');
  const shown = await editor(tab);
  assert.deepEqual(shown.labels, ['Title', 'Start', 'End'], 'no all-day switch: both fields hold dates');
  assert.deepEqual(shown.values.slice(1), ['2026-11-16', '2026-11-27'], 'the end shows the due date');
  await tab.fill('.fs-sched-editor [name=title]', 'Renamed');
  await tab.fill('.fs-sched-editor input[aria-label="End"]', '2026-11-30');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const after = await records(tab);
  assert.deepEqual(before.flatMap((r, i) => changedPaths(r, after[i]).map((p) => `${r.key} ${p}`)).sort(), ['ORB-2 fields.duedate', 'ORB-2 fields.summary'], 'only the edited fields');
  const orb2 = after.find((r) => r.key === 'ORB-2').fields;
  assert.deepEqual([orb2.summary, orb2.duedate], ['Renamed', '2026-11-30'], 'the due date written as YYYY-MM-DD');
  await close(tab);
});

test('a custom editor factory replaces the default editor; its draft is written as a patch, and it is destroyed once per open', { skip }, async () => {
  const tab = await open('?events=0&editor=custom');
  let tx = await seed(tab, [meeting]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('F2');
  assert.deepEqual(await editor(tab), { modal: true, name: 'Edit Design review', labels: [], values: ['Design review'], focus: 'title' });
  await tab.fill('.fs-sched-editor textarea', 'Custom');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...meeting, title: 'Custom' });
  await tab.keyboard.press('F2');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.editorLog.destroyed), 2);
  await close(tab);
});

test('first render of month views (1,000 events, also with event content, and 2,000, also in the persian calendar), and of the resource views (500 people, 5,000 events) is under 200 ms; axe serious/critical 0 in every view', { skip }, async (t) => {
  const pages = [
    'scheduler.html?view=month&events=1000',
    'scheduler.html?view=month&events=1000&content=app',
    'scheduler.html?view=month',
    'scheduler.html?view=month&calendarSystem=persian&hourCycle=h23',
    'scheduler.html?view=day',
    'scheduler.html?view=agenda',
    'scheduler.html?view=resource-week&resources=500&events=5000',
    'scheduler.html?view=resource-day&resources=500&events=5000',
  ];
  await timingGate(t, 'scheduler first render', async () => {
    const results = await checkUi(demoDist(), pages, { runs: 3, budgetMs: 200 });
    for (const r of results) t.diagnostic(`${r.page}: median ${r.firstRender.median_ms} ms (runs ${r.firstRender.runs.join(', ')}); axe ${JSON.stringify(r.violations.map((v) => `${v.impact} ${v.id}`))}`);
    for (const r of results) timing.ok(r.firstRender.median_ms <= 200, `${r.page} ${r.firstRender.median_ms} ms`);
    for (const r of results) {
      assert.deepEqual(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), [], `${r.page} axe`);
      assert.deepEqual(r.errors, [], `${r.page} errors`);
    }
  });
});

/**
 * 4x CPU wheel scroll gate on `search`: 60 wheel steps of 400 px over the scroller (the document when
 * `scroller` is null) at `point`, down and back in runs of three to keep a short scroller moving.
 * `records` are seeded before recording, and `minDrawn` events must be drawn when it starts.
 */
async function scrollGate(t, name, { search = '', height = 720, root, scroller = '.fs-sched-tg', point = [640, 500], records, minDrawn }) {
  await timingGate(t, name, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height } });
    try {
      await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      const tab = await context.newPage();
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await tab.goto(`${base}/scheduler.html${search}`);
      await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
      if (records) await seed(tab, records);
      if (root) {
        await tab.evaluate((h) => (document.getElementById('root').style.height = `${h}px`), root);
        await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      }
      const drawn = await tab.evaluate(() => document.querySelectorAll('.fs-sched-ev, [role=listitem]').length);
      assert.ok(drawn >= minDrawn, `${drawn} events drawn`);
      await watchFrames(tab, ...point);
      await tab.evaluate((s) => {
        const g = s ? document.querySelector(s) : document.scrollingElement;
        window.__travel = 0;
        let last = g.scrollTop;
        (s ? g : document).addEventListener('scroll', () => {
          window.__travel += Math.abs(g.scrollTop - last);
          last = g.scrollTop;
        });
      }, scroller);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, Math.floor(i / 3) % 2 ? -400 : 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const travel = await tab.evaluate(() => window.__travel);
      t.diagnostic(`${name}: ${drawn} events drawn, ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, page frames over 50 ms ${v.ours.length}, host stalls ${JSON.stringify(v.stalls)}, scrolled ${travel}px in total`);
      assert.ok(travel >= 5000, `scrolled ${travel}`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
    } finally {
      await context.close();
    }
  });
}

test('4x CPU wheel scroll of the week time grid has no long task, no slow page frame', { skip }, (t) => scrollGate(t, 'week 4x CPU scroll', { minDrawn: 150 }));

// The scheduler fills the window, so the test gives it a 720 px root: its weeks fit there and have no scroller of their
// own, so a 360 px tall viewport scrolls the page across it.
test('4x CPU wheel scroll of the page across the month view (1,000 events) has no long task, no slow page frame', { skip }, (t) =>
  scrollGate(t, 'month 4x CPU scroll', { search: '?view=month&events=1000', height: 360, root: 720, scroller: null, point: [640, 200], minDrawn: 50 }));

test('4x CPU wheel scroll of the day time grid with 400 dense overlapping events has no long task, no slow page frame', { skip }, (t) =>
  scrollGate(t, 'day 4x CPU scroll', { search: '?view=day&events=0', records: DENSE, minDrawn: 100 }));

test('4x CPU wheel scroll of the agenda (1,000 events) has no long task, no slow page frame', { skip }, (t) =>
  scrollGate(t, 'agenda 4x CPU scroll', { search: '?view=agenda&events=1000', scroller: '[role=list]', minDrawn: 10 }));

test('4x CPU wheel scroll of the resource week (500 people, 5,000 events) has no long task, no slow page frame', { skip }, (t) =>
  scrollGate(t, 'resource week 4x CPU scroll', { search: '?view=resource-week&resources=500&events=5000', scroller: '[role=grid]', point: [640, 400], minDrawn: 100 }));

test('4x CPU wheel scroll of the resource day (500 people, 5,000 events) has no long task, no slow page frame', { skip }, (t) =>
  scrollGate(t, 'resource day 4x CPU scroll', { search: '?view=resource-day&resources=500&events=5000', scroller: '[role=grid]', point: [640, 400], minDrawn: 20 }));

// A fault in the consumer's own code during an edit must not be read as a refusal and dropped: the user still hears
// that nothing was saved, and the fault behind it reaches the page so a reporter sees it.
test('a TypeError from a save hook is refused on screen and reaches the page as one error event', { skip }, async () => {
  const tab = await open('?events=0');
  const ev = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
  const tx = await seed(tab, [ev]);
  await tab.evaluate(() => {
    window.faults = [];
    addEventListener('error', (e) => window.faults.push(e.message));
    window.store.beforeCommit(() => {
      throw new TypeError('consumer bug');
    });
  });
  await tab.focus(key('a', ev.start));
  await tab.keyboard.press('Delete');
  assert.equal(await live(tab), 'Not saved: the change to Planning was refused', 'the user still hears the edit was refused');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await tab.evaluate(() => [window.faults.length, window.faults.some((m) => m.includes('consumer bug'))]), [1, true], 'one window error event carrying the fault');
  tab.errors.length = 0;
  await close(tab);
});
