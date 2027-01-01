/**
 * Server-computed dates in the year, units, grid, week agenda, and day timeline views on scheduler-server.html
 * (fixtures/server-computed): each of the five 1,000-record variants in the year, units, grid, week agenda, and day
 * timeline views, in America/New_York, each child assigned to its summary. Drawing, stepping across the whole project, a
 * pane resize, a keyboard move that ends where it started, a pointer drag released where it started, and an editor or
 * day list closed with Escape write no transaction and change no date. Each drawn event starts where the server sent it,
 * and each view shows as many events per day or month as the sent records overlap (a week agenda box by its list size, as
 * it draws only its scroll window). In period mode the only transactions are period answers, which keep every record as
 * sent. The fixtures' date-only records are one day each, so a three-day one is added to check the inclusive end. Builds
 * the demo first. Needs Chrome.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { assertAsSent, extent, load, overlaps, spanOf, VARIANTS } from '../../../fixtures/server-computed/harness.ts';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
const DAY = 86_400_000;
const VIEWS = ['year', 'units', 'grid', 'week-agenda', 'day-timeline'];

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

async function open(search, page = 'scheduler-server.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => window.scheduler && !document.querySelector('.fs-sched-main[aria-busy]'));
  await frames(tab);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const storeNow = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const count = (sent, from, to) => sent.filter((r) => overlaps(r, { from, to })).length;
const day = (t) => new Date(t).toISOString().slice(0, 10);

/**
 * Checks what the shown range draws against the sent records: every event starts at its record's sent start, and the
 * view's per-day (or, in the grid view, per-month) count is how many sent records overlap that day. Returns the events
 * and hidden "+K" events drawn.
 */
async function assertShown(tab, sent, view, what) {
  const shown = await tab.evaluate(async () => {
    const plus = (root) => [...root.querySelectorAll('.fs-sched-overflow')].reduce((n, b) => n + Number(b.textContent.slice(1)), 0);
    const keys = (root) => [...root.querySelectorAll('.fs-sched-ev[data-key]')].map((e) => e.dataset.key);
    // A units view too wide for the pane draws only the columns in sight: scroll across and count each drawn target once.
    const wide = document.querySelector('.fs-sched-tg[data-wide]');
    if (wide) {
      const events = new Map();
      const more = new Map();
      // One pane width a step: the columns drawn at each stop cover the pane, so no column is skipped.
      for (let x = 0; ; x += wide.clientWidth - 56) {
        wide.scrollLeft = x;
        await new Promise((r) => requestAnimationFrame(r));
        for (const e of wide.querySelectorAll('.fs-sched-ev[data-key]')) events.set(e.dataset.nav, e.dataset.key);
        for (const b of wide.querySelectorAll('.fs-sched-overflow')) more.set(b.dataset.nav, Number(b.textContent.slice(1)));
        if (x >= wide.scrollWidth - wide.clientWidth) break;
      }
      wide.scrollLeft = 0;
      await new Promise((r) => requestAnimationFrame(r));
      return { range: window.scheduler.getRange(), keys: [...events.values()], plus: [...more.values()].reduce((n, k) => n + k, 0) };
    }
    return {
      range: window.scheduler.getRange(),
      keys: keys(document),
      plus: plus(document),
      year: [...document.querySelectorAll('.fs-sched-ycell[data-day]')].map((c) => [Number(c.dataset.day), Number(c.dataset.count ?? 0)]),
      // A box draws only its scroll window, so its list size says how many it lists.
      weekAgenda: [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell')].map((c) => Number(c.querySelector('[role=listitem]')?.getAttribute('aria-setsize') ?? 0)),
      lanes: [...document.querySelectorAll('.fs-sched-lrow .fs-sched-lane')].map((c) => [Number(c.dataset.row), new Set(keys(c)).size + plus(c)]),
      gridRows: Number(document.querySelector('.fs-sched-gridview .fs-grid')?.getAttribute('aria-rowcount') ?? 0) - 1,
    };
  });
  const byId = new Map(sent.map((r) => [r.id, r]));
  const off = shown.keys.filter((k) => {
    const [id, at] = k.split('@');
    return !byId.has(id) || spanOf(byId.get(id)).start !== Number(at);
  });
  assert.deepEqual(off, [], `${what}: events drawn away from their sent start`);
  const { from, to } = shown.range;
  if (view === 'year') {
    assert.equal(shown.year.length, (to - from) / DAY, `${what}: a cell per day`);
    for (const [d, n] of shown.year) assert.equal(n, count(sent, d, d + DAY), `${what}: ${day(d)} count`);
    return shown.year.reduce((s, [, n]) => s + n, 0);
  }
  if (view === 'grid') {
    assert.equal(shown.gridRows, count(sent, from, to), `${what}: a row per record in ${day(from)}`);
    return shown.gridRows;
  }
  if (view === 'week-agenda') {
    assert.deepEqual(shown.weekAgenda, Array.from({ length: 7 }, (_, i) => count(sent, from + i * DAY, from + (i + 1) * DAY)), `${what}: events per day from ${day(from)}`);
  } else if (view === 'day-timeline') {
    assert.equal(shown.lanes.length, 7, `${what}: a row per day`);
    for (const [row, n] of shown.lanes) assert.equal(n, count(sent, from + row * DAY, from + (row + 1) * DAY), `${what}: ${day(from + row * DAY)} events and "+K"`);
  } else {
    assert.equal(new Set(shown.keys).size + shown.plus, count(sent, from, to), `${what}: ${day(from)} events and "+K"`);
  }
  return shown.keys.length + shown.plus;
}

/** Steps `view` from the project's first day to its last, checking each range. Returns the events drawn on the way. */
async function walk(tab, sent, view) {
  const end = extent(sent).to;
  let drawn = 0;
  for (;;) {
    drawn += await assertShown(tab, sent, view, view);
    if ((await tab.evaluate(() => window.scheduler.getRange().to)) >= end) return drawn;
    await tab.evaluate(() => window.scheduler.next());
    await frames(tab);
  }
}

/** Presses the first event in view, drags it `dx` px across and back, and releases it where it started. */
async function dragAndReturn(tab, dx) {
  const box = await tab.evaluate((dx) => {
    const m = document.querySelector('.fs-sched-main').getBoundingClientRect();
    for (const e of document.querySelectorAll('.fs-sched-ev')) {
      const r = e.getBoundingClientRect();
      const x = r.x + Math.min(r.width / 2, 20);
      const y = (Math.max(r.top, m.top) + Math.min(r.bottom, m.bottom)) / 2;
      if (x + dx < m.right && document.elementFromPoint(x, y)?.closest('.fs-sched-ev') === e && !document.elementFromPoint(x, y).closest('.fs-sched-rs')) return { x, y };
    }
  }, dx);
  assert.ok(box, 'an event in view to drag');
  await tab.mouse.move(box.x, box.y);
  await tab.mouse.down();
  await tab.mouse.move(box.x + dx, box.y, { steps: 6 });
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-sched-ghost') !== null), 'the event is dragged');
  await tab.mouse.move(box.x, box.y, { steps: 6 });
  await tab.mouse.up();
  await frames(tab);
}

/** Opens what a keyboard user opens on the view, and leaves it with nothing changed. */
async function keyboardNoop(tab, view) {
  const status = tab.locator('.fs-sched [role=status]');
  if (view === 'year') {
    const cell = tab.locator('.fs-sched-ycell[data-count]').first();
    await cell.click();
    assert.equal(await tab.locator('.fs-sched-pop:popover-open li button').count(), Number(await cell.getAttribute('data-count')), 'the day list opens');
    await tab.keyboard.press('Escape');
    return;
  }
  if (view === 'grid') {
    await tab.locator('.fs-grid [role=gridcell][aria-colindex="2"]').first().click();
    await tab.keyboard.press('Enter');
    assert.ok(await tab.evaluate(() => !document.activeElement.matches('[role=gridcell]')), 'the Start editor opens');
    await tab.keyboard.press('Escape');
    await tab.locator('.fs-grid [role=gridcell][aria-colindex="3"]').first().click();
    await tab.keyboard.press('F2');
    assert.ok(await tab.evaluate(() => !document.activeElement.matches('[role=gridcell]')), 'the End editor opens');
    await tab.keyboard.press('Escape');
    return;
  }
  // An event that starts before the range cannot step back once stepped forward.
  const inRange = await tab.evaluate(async () => {
    const at = () => [...document.querySelectorAll('.fs-sched-ev[data-key]')].findIndex((e) => Number(e.dataset.key.split('@')[1]) >= window.scheduler.getRange().from);
    // A units view too wide for the pane draws only the columns in sight: scroll across to one that has such an event.
    const wide = document.querySelector('.fs-sched-tg[data-wide]');
    for (let x = 0; wide && at() < 0 && x <= wide.scrollWidth; x += wide.clientWidth / 2) {
      wide.scrollLeft = x;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    return at();
  });
  assert.ok(inRange >= 0, 'an event that starts in the range');
  const event = tab.locator('.fs-sched-ev[data-key]').nth(inRange);
  await event.focus();
  for (const key of ['Enter', 'ArrowRight', 'ArrowLeft', 'Escape']) await tab.keyboard.press(key);
  assert.equal(await status.textContent(), 'Move cancelled', 'Escape ends the move');
  await event.focus();
  for (const key of ['Enter', 'ArrowRight', 'ArrowLeft', 'Enter']) await tab.keyboard.press(key);
  assert.equal(await status.textContent(), 'Move cancelled', 'Enter with no change ends the move');
}

test('date-only-mix: a date-only end is the last day shown, in every new view, and a keyboard move by a day writes dates one day on', { skip }, async () => {
  const records = load('date-only-mix');
  const tab = await open('?variant=date-only-mix&view=week-agenda');
  const parent = records.find((r) => r.parent)?.parent;
  const three = { id: 'x3', name: 'Three days', kind: 'task', parent, start: '2026-10-27', end: '2026-10-29' };
  const one = { id: 'x1', name: 'One day', kind: 'task', parent, start: '2026-10-30', end: '2026-10-30' };
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r)), { origin: 'load' }), [three, one]);
  await frames(tab);
  const sent = [...records, three, one];
  assert.deepEqual(spanOf(three), { start: Date.UTC(2026, 9, 27), end: Date.UTC(2026, 9, 30), allDay: true }, 'the harness reads Tuesday to Thursday');
  for (const view of VIEWS) {
    await tab.evaluate((v) => window.scheduler.setView(v), view);
    await tab.evaluate((d) => window.scheduler.setDate(d), Date.UTC(2026, 9, 28));
    await frames(tab);
    assert.ok((await assertShown(tab, sent, view, `${view} with date-only spans`)) > 0, `${view}: events drawn`);
  }
  await tab.evaluate(() => window.scheduler.setView('week-agenda'));
  await frames(tab);
  const days = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell')].map((c, i) => (c.querySelector('.fs-sched-ev[data-key^="x3@"]') ? i : -1)).filter((i) => i >= 0));
  assert.deepEqual(days, [1, 2, 3], 'Tuesday, Wednesday, and Thursday boxes list the three-day record');
  await tab.locator('.fs-sched-wa .fs-sched-cell:nth-child(2) .fs-sched-ev[data-key^="x3@"]').focus();
  for (const key of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.get('x3')), { ...three, start: '2026-10-28', end: '2026-10-30' }, 'dates one day on, the end still the last day');
  assert.deepEqual(await tab.evaluate(() => window.txs.map((t) => [t.origin, t.ids])), [['load', ['x3', 'x1']], ['user', ['x3']]], 'one write');
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
});

// The variants differ in the server's data, not in what the browser does with it: all of them in Chrome, the first
// in Firefox and WebKit.
const chrome = browserName() === 'chromium';
for (const variant of VARIANTS) {
  for (const view of VIEWS) {
    test(`${variant}, ${view}: drawing, stepping across the project, resize, and gestures that end where they started write nothing; events at the sent dates`, { skip: skip || (!chrome && variant !== VARIANTS[0] && 'the other variants run in Chrome') }, async () => {
      const records = load(variant);
      const tab = await open(`?variant=${variant}&view=${view}`);
      assert.equal(await tab.evaluate(() => window.store.ids().length), records.length);
      const first = await tab.evaluate(() => window.scheduler.getDate());
      assert.ok((await walk(tab, records, view)) > 0, 'events drawn');

      await tab.evaluate((d) => window.scheduler.setDate(d), first);
      await tab.setViewportSize({ width: 700, height: 500 });
      await frames(tab);
      await tab.evaluate(() => document.querySelectorAll('.fs-sched-tg, .fs-sched-year, .fs-sched-main [role=grid][style*=overflow], .fs-grid').forEach((e) => e.scrollTo(400, 400)));
      await frames(tab);
      await tab.setViewportSize({ width: 1280, height: 720 });
      await frames(tab);
      await keyboardNoop(tab, view);
      if (view !== 'year' && view !== 'grid') await dragAndReturn(tab, view === 'week-agenda' ? 180 : 60);
      assert.ok((await assertShown(tab, records, view, 'after gestures')) > 0, 'events drawn after gestures');

      assert.deepEqual(await tab.evaluate(() => [window.txs, window.saves]), [[], []], 'no transaction, nothing saved');
      const now = await storeNow(tab);
      assertAsSent(records, (id) => now[id], 'every record as sent');
      assert.deepEqual(tab.errors, [], 'page errors');
      await tab.close();
    });
  }

  test(`${variant}: in period mode, period answers in every new view are the only transactions and keep every record as sent`, { skip }, async () => {
    const records = load(variant);
    const tab = await open(`?variant=${variant}&view=year&period=1`);
    await tab.evaluate(() => window.scheduler.next());
    await tab.waitForFunction((n) => window.store.ids().length === n && !document.querySelector('.fs-sched-main[aria-busy]'), records.length);
    for (const view of VIEWS) {
      await tab.evaluate((v) => window.scheduler.setView(v), view);
      await tab.evaluate((d) => window.scheduler.setDate(d), extent(records).from);
      await tab.waitForFunction(() => !document.querySelector('.fs-sched-main[aria-busy]'));
      await frames(tab);
      assert.ok((await assertShown(tab, records, view, `period mode ${view}`)) > 0, `${view}: events drawn`);
    }
    const txs = await tab.evaluate(() => window.txs);
    assert.ok(txs.length > 0, 'periods were answered');
    assert.deepEqual(txs.filter((t) => t.origin !== 'load'), [], 'only period answers write');
    assert.deepEqual(await tab.evaluate(() => window.saves), [], 'nothing saved');
    const now = await storeNow(tab);
    assertAsSent(records, (id) => now[id], 'every record as sent');
    assert.deepEqual(tab.errors, [], 'page errors');
    await tab.close();
  });
}

/**
 * Clicks the middle of `selector` with the mouse and returns how many clicks the element got. Playwright's own click
 * waits while a button is aria-disabled; a mouse click at the point goes through the page's hit testing, so a count of 1
 * shows the click reached that button and nothing covered it.
 */
async function clicks(tab, selector) {
  const at = await tab.evaluate((s) => {
    const b = document.querySelector(s);
    b.scrollIntoView({ block: 'nearest' });
    window.clicked = 0;
    window.stopCounting = new AbortController();
    b.addEventListener('click', () => window.clicked++, { signal: window.stopCounting.signal });
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  await tab.mouse.click(at.x, at.y);
  return tab.evaluate(() => (window.stopCounting.abort(), window.clicked));
}

test('on the last day of year 9999 and the first day of year 1, next and previous, year view Page Down and Page Up, and the period mode load of the neighbor ranges keep the date and throw nothing', { skip }, async () => {
  const tab = await open('?view=year&period=1');
  await tab.evaluate(() => {
    window.rejections = [];
    addEventListener('unhandledrejection', (e) => window.rejections.push(String(e.reason)));
  });
  const settle = async () => {
    await tab.waitForFunction(() => !document.querySelector('.fs-sched-main[aria-busy]'));
    await frames(tab);
  };
  const state = () => tab.evaluate(() => ({ view: window.scheduler.getView(), date: window.scheduler.getDate(), range: window.scheduler.getRange(), title: document.querySelector('.fs-sched-bar h2').textContent }));
  // Date.UTC maps years 0-99 to 1900-1999.
  const midnight = (y, m, d) => new Date(0).setUTCFullYear(y, m - 1, d);
  for (const [day, side, key] of [[midnight(9999, 12, 31), 'Next', 'PageDown'], [midnight(1, 1, 1), 'Previous', 'PageUp']]) {
    for (const view of ['year', 'month', 'grid', 'day']) {
      await tab.evaluate(([v, d]) => (window.scheduler.setDate(d), window.scheduler.setView(v)), [view, day + 10 * 3_600_000]);
      await settle();
      const before = await state();
      assert.deepEqual([before.view, before.date], [view, day + 10 * 3_600_000], `${view} shows ${day}`);
      if (view === 'year') {
        await tab.focus(`.fs-sched-ycell[data-day="${day}"]`);
        await tab.keyboard.press(key);
        assert.equal(await tab.evaluate(() => Number(document.activeElement.dataset.day)), day, `year view ${key} stays on the edge day`);
      }
      const what = `${view} ${side} at ${new Date(day).toISOString()}`;
      assert.equal(await clicks(tab, `.fs-sched-bar button[aria-label^="${side}"]`), 1, `${what}: the click reaches the button`);
      await settle();
      assert.deepEqual(tab.errors, [], `${what}: page errors`);
      assert.deepEqual(await tab.evaluate(() => window.rejections), [], `${what}: unhandled rejections`);
      assert.deepEqual(await state(), before, `${what} changes nothing`);
    }
  }
  await tab.close();
});

test('at the end of year 9999 and the start of year 1, next and previous, by button or by call, redraw, load, and announce nothing', { skip }, async () => {
  const tab = await open('?view=year&period=1');
  const settle = async () => {
    await tab.waitForFunction(() => !document.querySelector('.fs-sched-main[aria-busy]'));
    await frames(tab);
  };
  const midnight = (y, m, d) => new Date(0).setUTCFullYear(y, m - 1, d);
  for (const [day, side, call] of [[midnight(9999, 12, 31), 'Next', 'next'], [midnight(1, 1, 1), 'Previous', 'previous']]) {
    for (const view of ['year', 'month', 'grid', 'day', 'week-agenda']) {
      await tab.evaluate(([v, d]) => (window.scheduler.setDate(d), window.scheduler.setView(v)), [view, day + 10 * 3_600_000]);
      await settle();
      const what = `${view} ${side} at ${new Date(day).toISOString()}`;
      await tab.evaluate(() => {
        window.mutations = 0;
        window.observer = new MutationObserver((records) => (window.mutations += records.length));
        window.observer.observe(document.querySelector('.fs-sched'), { subtree: true, childList: true, attributes: true, characterData: true });
      });
      assert.equal(await clicks(tab, `.fs-sched-bar button[aria-label^="${side}"]`), 1, `${what}: the click reaches the button`);
      await tab.evaluate((c) => window.scheduler[c](), call);
      await settle();
      assert.equal(await tab.evaluate(() => (window.observer.disconnect(), window.mutations)), 0, `${what}: no redraw, load, or announcement`);
      assert.equal(await tab.evaluate(() => window.scheduler.getDate()), day + 10 * 3_600_000, `${what}: the date stays`);
      assert.deepEqual(tab.errors, [], `${what}: page errors`);
    }
  }
  await tab.close();
});

test('at the range end the previous and next buttons are disabled in every calendar system and announce nothing', { skip }, async () => {
  // scheduler.html takes calendarSystem: each case creates one more scheduler with it next to the page's.
  const tab = await open('?events=0&grid=1', 'scheduler.html');
  const calendars = await tab.evaluate(() => Intl.supportedValuesOf('calendar'));
  assert.ok(calendars.includes('persian') && calendars.includes('hebrew') && calendars.includes('islamic-umalqura'), calendars.join());
  const midnight = (y, m, d) => new Date(0).setUTCFullYear(y, m - 1, d) + 10 * 3_600_000;
  for (const calendarSystem of calendars) {
    for (const view of ['day', 'month', 'grid', 'year']) {
      for (const [from, dir, side, call, back] of [[midnight(9999, 12, 31), 1, 'Next', 'next', 'Previous'], [midnight(1, 1, 1), -1, 'Previous', 'previous', 'Next']]) {
        // The last date toward this end that the view can show: setView refuses a date whose range leaves the contract range.
        const end = await tab.evaluate(([calendarSystem, view, from, dir]) => {
          const host = document.body.appendChild(document.createElement('div'));
          host.id = 'end';
          host.style.height = '400px';
          // createScheduler checks that the date's calendar month lies in the contract range, so it starts inside.
          window.at = window.createScheduler(host, { ...window.options, calendarSystem, view: 'day', date: from - dir * 100 * 86_400_000 });
          for (let d = from; ; d -= dir * 86_400_000) {
            try {
              window.at.setDate(d);
              window.at.setView(view);
              return d;
            } catch (e) {
              if (!(e instanceof RangeError)) throw e;
            }
          }
        }, [calendarSystem, view, from, dir]);
        const what = `${calendarSystem} ${view} ${side} at ${new Date(end).toISOString()}`;
        await frames(tab);
        const disabled = (label) => tab.evaluate((l) => document.querySelector(`#end .fs-sched-bar button[aria-label^="${l}"]`).getAttribute('aria-disabled'), label);
        assert.deepEqual([await disabled(side), await disabled(back)], ['true', null], `${what}: only the ${side} button is disabled`);
        await tab.evaluate(() => {
          window.mutations = 0;
          window.observer = new MutationObserver((records) => (window.mutations += records.length));
          window.observer.observe(document.querySelector('#end .fs-sched'), { subtree: true, childList: true, attributes: true, characterData: true });
        });
        assert.equal(await clicks(tab, `#end .fs-sched-bar button[aria-label^="${side}"]`), 1, `${what}: the click reaches the button`);
        await tab.evaluate((c) => window.at[c](), call);
        await frames(tab);
        assert.equal(await tab.evaluate(() => (window.observer.disconnect(), window.mutations)), 0, `${what}: no redraw or announcement`);
        assert.equal(await tab.evaluate(() => window.at.getDate()), end, `${what}: the date stays`);
        if (view === 'month' && dir === 1) assert.deepEqual(await axe(tab), [], `${what}: axe serious/critical`);
        await tab.click(`#end .fs-sched-bar button[aria-label^="${back}"]`);
        assert.notEqual(await tab.evaluate(() => window.at.getDate()), end, `${what}: ${back} moves away from the end`);
        assert.equal(await disabled(side), null, `${what}: one step back the ${side} button is on again`);
        assert.deepEqual(tab.errors, [], `${what}: page errors`);
        await tab.evaluate(() => (window.at.destroy(), document.getElementById('end').remove()));
      }
    }
  }
  await tab.close();
});

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}
