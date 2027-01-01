// One Timeline view scenario on timeline-view.html, which uses
// timeline-view-setup.ts. The page must draw the lanes, bands, and undated
// list, write the fields for a pointer drop and a keyboard move (also under de-DE, h23, and the persian calendar,
// whose title and header cells must read as Intl writes them), show the quarter after a `preset` and `date`
// prop change without a new view, and report the preset and date changes for the user's navigation. On the React, Vue,
// Angular, and Svelte pages a `calendar` prop change, which has no setter, must make one new view that shades the new calendar and keeps the
// preset the props followed, and unmount must destroy the view. In period mode (`?period=1`, a `connection` prop) the
// page must ask the server for the periods before and after those prop changes, and show a failed period with a
// Retry that asks for it again. With `?dir=rtl` the page must draw the items mirrored and write the same fields for the
// mirrored pointer drop and keyboard move.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { inBrowser } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'timeline-view.html' : `timeline-view-${fw}.html`);
const DAY = 86_400_000;
const MARCH_10 = Date.UTC(2026, 2, 10);

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.timeline && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Counts view roots added under the page from now on, and remembers the current one. */
const watchRoots = (tab) =>
  tab.evaluate(() => {
    window.firstRoot = document.querySelector('.fs-tl');
    window.rootsAdded = 0;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches('.fs-tl') || n.querySelector('.fs-tl'))) window.rootsAdded++;
    }).observe(document.body, { subtree: true, childList: true });
  });
const roots = (tab) => tab.evaluate(() => ({ same: document.querySelector('.fs-tl') === window.firstRoot, added: window.rootsAdded, count: document.querySelectorAll('.fs-tl').length }));

/** What the view shows: its title, pressed preset, lanes with their boxes and shades, bands, and the undated list. */
const snapshot = (tab) =>
  tab.evaluate(() => {
    const at = (e, origin) => {
      const b = e.getBoundingClientRect();
      return { left: Math.round(b.left - origin.left), top: Math.round(b.top - origin.top), width: Math.round(b.width) };
    };
    const grid = document.querySelector('.fs-tl-grid');
    const g = grid.getBoundingClientRect();
    return {
      preset: window.timeline.getPreset(),
      date: window.timeline.getDate(),
      title: document.querySelector('[id^="fs-tl-title-"]').textContent,
      pressed: [...document.querySelectorAll('.fs-tl [aria-checked=true]')].map((b) => b.textContent),
      grid: { role: grid.getAttribute('role'), label: grid.getAttribute('aria-label') },
      lanes: [...document.querySelectorAll('.fs-tl-row')].map((row) => {
        const cell = row.querySelector('.fs-tl-lane');
        const c = cell.getBoundingClientRect();
        return {
          name: row.querySelector('[role=rowheader]').textContent,
          height: Math.round(c.height),
          items: [...cell.querySelectorAll('.fs-tl-item')].map((e) => ({ key: e.dataset.key, shape: e.dataset.shape, label: e.getAttribute('aria-label'), ...at(e, c) })),
          more: [...cell.querySelectorAll('.fs-tl-more')].map((e) => e.textContent),
          shades: cell.querySelectorAll('.fs-tl-shade').length,
        };
      }),
      bands: [...document.querySelectorAll('.fs-tl-band')].map((e) => ({ key: e.dataset.key, text: e.textContent, ...at(e, g) })),
      undated: [...document.querySelectorAll('.fs-tl-ud')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent),
    };
  });

test('the vanilla page draws the same lanes, bands, and undated list, and the same quarter after a preset and date prop change, without a new view', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    await watchRoots(tab);
    const run = { month: await snapshot(tab) };
    await tab.evaluate((d) => window.demo.show('quarter', d), MARCH_10 + 60 * DAY);
    await frames(tab);
    run.quarter = await snapshot(tab);
    run.changes = await tab.evaluate(() => window.changes);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: the props kept the view`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual([v.month.preset, v.month.date, v.month.pressed], ['month', MARCH_10, ['Month']]);
  assert.ok(v.month.lanes.length === 7 && v.month.lanes.every((l) => l.height > 0), `${v.month.lanes.length} lanes`);
  assert.ok(v.month.lanes.flatMap((l) => l.items).length > 30, 'items drawn');
  assert.ok(v.month.lanes[0].shades > 0, 'the view calendar shades the None lane');
  assert.equal(v.month.lanes.find((l) => l.name === 'Ola Berg').shades, 0, "Ola Berg's around-the-clock calendar shades nothing");
  assert.deepEqual(v.month.bands.map((b) => b.key), ['i1', 'r1', 'i2', 'i3']);
  assert.ok(v.month.undated.length > 0, 'records with no dates are listed');
  assert.deepEqual([v.quarter.preset, v.quarter.date, v.quarter.pressed], ['quarter', MARCH_10 + 60 * DAY, ['Quarter']]);
  assert.notEqual(v.quarter.title, v.month.title);
  assert.deepEqual(v.changes, [], 'the preset and date the props set are not reported back');
});

const task = (id, start, end, who) => ({ id, title: `Task ${id}`, start, end, who: [{ resource: who }] });

/**
 * On each page: a pointer drop of `a` onto Ola Berg and a keyboard move of `k`, and what they wrote. With `rtl` (and
 * `&dir=rtl` in `search`) the drag goes left and the keyboard move uses ArrowLeft, the mirrored gestures.
 */
async function edits(search, rtl = false) {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, `?tasks=0&people=2${search}`);
    await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [task('a', '2026-03-05', '2026-03-06', 'p0'), task('k', '2026-03-12', '2026-03-13', 'p0')]);
    await tab.evaluate(() => {
      window.txs = [];
      const changed = (c) => Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort();
      window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: changed(c) }))));
    });
    await frames(tab);
    const day = await tab.evaluate(() => document.querySelector('.fs-tl-tick').getBoundingClientRect().width);
    const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
    const lane = await tab.locator('.fs-tl-row', { has: tab.getByRole('rowheader', { name: 'Ola Berg', exact: true }) }).boundingBox();
    await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width / 2 + (rtl ? -2.3 : 2.3) * day, lane.y + lane.height / 2, { steps: 8 });
    await tab.mouse.up();
    await tab.focus('.fs-tl-item[data-key="k"]');
    const later = rtl ? 'ArrowLeft' : 'ArrowRight';
    for (const key of ['Enter', later, `Shift+${later}`, 'Enter']) await tab.keyboard.press(key);
    runs[fw] = {
      a: await tab.evaluate(() => window.store.get('a')),
      k: await tab.evaluate(() => window.store.get('k')),
      txs: await tab.evaluate(() => window.txs),
      status: await tab.textContent('.fs-tl [role=status]'),
      focus: await tab.evaluate(() => document.activeElement.dataset.key),
    };
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
  return runs.vanilla;
}

const EDITED = {
  a: task('a', '2026-03-07', '2026-03-08', 'p1'),
  k: task('k', '2026-03-13', '2026-03-15', 'p0'),
  txs: [[{ id: 'a', keys: ['end', 'start', 'who'] }], [{ id: 'k', keys: ['end', 'start'] }]],
  focus: 'k',
};

test('the vanilla page writes only the changed fields, in one transaction each, for a pointer drop and a keyboard move', { skip }, async () => {
  assert.deepEqual(await edits(''), { ...EDITED, status: 'Moved: Task k, Mar 13 – 15, 2026, Hana Seo' });
});

/** Each item of each lane: its key, and its distance from the lane cell's inline start edge (right in rtl), width, and top. */
const itemsFromStart = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-lane[data-lane]')].map((cell) => {
      const c = cell.getBoundingClientRect();
      const rtl = getComputedStyle(cell).direction === 'rtl';
      return [...cell.querySelectorAll('.fs-tl-item')].map((e) => {
        const r = e.getBoundingClientRect();
        return [e.dataset.nav, Math.round(rtl ? c.right - r.right : r.left - c.left), Math.round(r.width), Math.round(r.top - c.top)];
      });
    }),
  );

test('with ?dir=rtl the vanilla page draws the LTR items mirrored, and the mirrored pointer drop and keyboard move write the LTR fields', { skip }, async () => {
  const ltr = await open('vanilla');
  const want = await itemsFromStart(ltr);
  await ltr.close();
  assert.ok(want.flat().length > 30, 'items drawn');
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dir=rtl');
    const got = await itemsFromStart(tab);
    assert.deepEqual(got.map((l) => l.map(([nav]) => nav)), want.map((l) => l.map(([nav]) => nav)), `${fw}: the same items`);
    got.flat().forEach(([nav, ...a], i) => a.forEach((v, k) => assert.ok(Math.abs(v - want.flat()[i][k + 1]) <= 1, `${fw} ${nav}: ${a} vs ${want.flat()[i].slice(1)}`)));
    assert.equal(await tab.evaluate(() => getComputedStyle(document.querySelector('.fs-tl')).direction), 'rtl', fw);
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
  assert.deepEqual(await edits('&dir=rtl', true), { ...EDITED, status: 'Moved: Task k, Mar 13 – 15, 2026, Hana Seo' });
});

/** Width and height of a base64 PNG, from its IHDR chunk. */
const pngSize = (b64) => {
  const png = Buffer.from(b64, 'base64');
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

test('with ?dir=rtl the screenshot of the lanes is the LTR one mirrored, text hidden', { skip }, async () => {
  const shots = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open('vanilla', dir === 'rtl' ? '?dir=rtl' : '');
    // Rounded corners and the arrowheads of dependency lines anti-alias differently once mirrored at a fractional x, so
    // corners compare square and the lines, whose mirrored routes the test in timeline-view.test.mjs checks, are hidden.
    await tab.addStyleTag({ content: '.fs-tl *, .fs-tl *::before, .fs-tl *::after { color: transparent !important; border-radius: 0 !important } .fs-tl svg { visibility: hidden }' });
    await frames(tab);
    shots[dir] = (await tab.locator('.fs-tl-grid').screenshot()).toString('base64');
    assert.deepEqual(tab.errors, [], dir);
    await tab.close();
  }
  // Past the end of a smaller RTL image every compare reads undefined and matches, so the sizes must match first.
  assert.deepEqual(pngSize(shots.rtl), pngSize(shots.ltr), 'the RTL screenshot is as large as the LTR one');
  const tab = await browser.newPage();
  const { differ, total } = await tab.evaluate(async ({ ltr, rtl }) => {
    const pixels = async (b64, mirror) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      if (mirror) g.setTransform(-1, 0, 0, 1, img.width, 0);
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height).data;
    };
    const a = await pixels(ltr, true);
    const b = await pixels(rtl, false);
    const off = (i, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2])) > 16;
    // A fractional edge snaps to the device pixel on its side, so a mirrored edge may land one pixel over: a pixel differs
    // only when neither it nor its horizontal neighbours match.
    let differ = 0;
    for (let i = 4; i < a.length - 4; i += 4) if (off(i, i) && off(i, i - 4) && off(i, i + 4)) differ++;
    return { differ, total: a.length / 4 };
  }, shots);
  await tab.close();
  assert.equal(differ, 0, `${differ} of ${total} pixels differ from the mirrored LTR screenshot`);
});

test('the vanilla page writes the same fields under de-DE, h23, and the persian calendar, and shows the dates in them', { skip }, async () => {
  const { status, ...written } = await edits('&locale=de-DE&hourCycle=h23&calendarSystem=persian');
  assert.deepEqual(written, EDITED);
  const want = await inBrowser(browser, () => new Intl.DateTimeFormat('de-DE', { month: 'short', day: 'numeric', year: 'numeric', calendar: 'persian', timeZone: 'UTC' }).formatRange(Date.UTC(2026, 2, 13), Date.UTC(2026, 2, 15)));
  assert.equal(status, `Moved: Task k, ${want}, Hana Seo`);
});

test('the vanilla page shows the title and header cells as Intl writes them in de-DE, h23, and the persian calendar', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?tasks=0&people=1&locale=de-DE&hourCycle=h23&calendarSystem=persian');
    /** The title and each header cell, shown and as Intl writes the cell's start, which is `left` over the cell width from the range start. */
    const axis = (fields, title, cellMs) =>
      tab.evaluate(
        ([fields, title, cellMs]) => {
          const f = (o) => new Intl.DateTimeFormat('de-DE', { ...o, hourCycle: 'h23', calendar: 'persian', timeZone: 'UTC' });
          const { from } = window.timeline.getRange();
          const ticks = [...document.querySelectorAll('.fs-tl-tick')];
          const w = ticks[0].getBoundingClientRect().width;
          return {
            title: [document.querySelector('[id^="fs-tl-title-"]').textContent, f(title).format(from)],
            cells: ticks.map((t) => [t.textContent, f(fields).format(from + Math.round(t.offsetLeft / w) * cellMs)]),
          };
        },
        [fields, title, cellMs],
      );
    const month = await axis({ day: 'numeric' }, { month: 'long', year: 'numeric' }, DAY);
    await tab.evaluate((d) => window.demo.show('day', d), MARCH_10 + DAY);
    await frames(tab);
    const day = await axis({ hour: 'numeric' }, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, DAY / 24);
    runs[fw] = { month, day };
    for (const [step, a] of Object.entries(runs[fw])) {
      assert.equal(a.title[0], a.title[1], `${fw} ${step} title`);
      for (const [shown, want] of a.cells) assert.equal(shown, want, `${fw} ${step} cell`);
    }
    assert.deepEqual([month.cells.length, day.cells.length], [29, 24], `${fw}: Esfand 1404 in days, a day in hours`);
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
});

test('the vanilla page reports the preset and date the user picks, and its props follow them, keeping one view', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    await watchRoots(tab);
    await tab.click('.fs-tl button:text-is("Week")');
    await tab.click('.fs-tl button[aria-label="Next week"]');
    await tab.click('.fs-tl button[aria-label="Next week"]');
    await frames(tab);
    runs[fw] = { changes: await tab.evaluate(() => window.changes), shown: await snapshot(tab) };
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: navigation kept the view`);
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(v.changes.map(([k]) => k), ['preset', 'date', 'date', 'date']);
  assert.deepEqual([v.shown.preset, v.shown.pressed], ['week', ['Week']]);
});

for (const fw of WRAPPERS) {
  test(`${fw}: a calendar prop change goes through setCalendars, shading the new calendar on the same view`, { skip }, async () => {
    const tab = await open(fw);
    await tab.click('.fs-tl button:text-is("Week")');
    await frames(tab);
    const before = await snapshot(tab);
    assert.ok(before.lanes[0].shades > 0, 'the view calendar shades the None lane');
    await watchRoots(tab);
    await tab.evaluate(() => window.demo.allDay());
    await frames(tab);
    const after = await snapshot(tab);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, 'the same view');
    assert.deepEqual(after.lanes.map((l) => l.shades), after.lanes.map(() => 0), 'the around-the-clock calendar shades nothing');
    assert.deepEqual([after.preset, after.date, after.pressed], [before.preset, before.date, ['Week']], 'the preset and date the props followed are still shown');
    assert.deepEqual(after.lanes.map((l) => l.items), before.lanes.map((l) => l.items));
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

for (const fw of FRAMEWORKS) {
  test(`${fw}: unmount destroys the view`, { skip }, async () => {
    const tab = await open(fw, '?tasks=0&people=2');
    await tab.evaluate(() => (window.detached = document.querySelector('.fs-tl')));
    await tab.evaluate(() => window.demo.unmount());
    await frames(tab);
    assert.equal(await tab.$('.fs-tl').then((h) => h === null), true);
    await tab.evaluate((t) => window.store.transact((d) => d.add(t)), task('late', '2026-03-05', '2026-03-06', 'p0'));
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.detached.querySelector('[data-key="late"]')), null, 'a destroyed view no longer redraws on a store write');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

const requests = (tab) => tab.evaluate(() => window.server.log());
const settled = async (tab) => {
  await frames(tab);
  await tab.waitForFunction(() => window.server.settled());
  await frames(tab);
};
/** The grid's busy flag and the header's load text. */
const loadState = (tab) => tab.evaluate(() => ({ busy: document.querySelector('.fs-tl-grid').getAttribute('aria-busy'), text: document.querySelector('.fs-tl-load').textContent }));
const MONTH_AND_SIDES = ['2026-03-01..2026-04-01', '2026-02-01..2026-03-01', '2026-04-01..2026-05-01'];

test('in period mode the vanilla page asks the connection for the same periods, after a preset and date prop change too, and a calendar prop change keeps the view', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?period=1&delay=50');
    await settled(tab);
    const run = { month: await requests(tab), drawn: await snapshot(tab) };
    await watchRoots(tab);
    await tab.evaluate((d) => window.demo.show('quarter', d), MARCH_10 + 60 * DAY);
    await settled(tab);
    run.quarter = await requests(tab);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: the preset and date props kept the view`);
    await tab.evaluate(() => window.demo.allDay());
    await settled(tab);
    run.allDay = await requests(tab);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: the calendar prop kept the view`);
    run.shown = await snapshot(tab);
    run.load = await loadState(tab);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(v.month.map((c) => c.period), MONTH_AND_SIDES, 'March, then February and April');
  assert.deepEqual(v.quarter.slice(3).map((c) => c.period), ['2026-01-01..2026-02-01', '2026-05-01..2026-07-01', '2026-07-01..2026-10-01'], 'January for the quarter the preset showed, then the gaps of the quarter the date showed and the next one');
  assert.deepEqual(v.allDay, v.quarter, 'the calendar change asks the connection for nothing: the range did not move');
  assert.ok(v.allDay.every((c) => c.zone === 'UTC' && !c.aborted && c.ids), 'in the view zone, every request answered');
  assert.ok(v.drawn.lanes.flatMap((l) => l.items).length > 30, 'the answers are drawn');
  assert.deepEqual([v.shown.preset, v.shown.date], ['quarter', MARCH_10 + 60 * DAY], 'the view still shows the quarter the props showed');
  assert.deepEqual(v.load, { busy: null, text: '' });
});

test('in period mode the vanilla page shows a failed period with Retry, and Retry asks for it again', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?period=1&delay=50&fail=1');
    await watchRoots(tab);
    await settled(tab);
    const run = { failed: await loadState(tab), status: await tab.textContent('.fs-tl [role=status]') };
    await tab.focus('.fs-tl-load button');
    await tab.keyboard.press('Enter');
    run.busy = (await loadState(tab)).busy;
    await settled(tab);
    run.requests = await requests(tab);
    run.load = await loadState(tab);
    run.items = await tab.$$eval('.fs-tl-item', (els) => els.length);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: Retry kept the view`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(v.failed, { busy: null, text: 'Items did not load: Server unavailable Retry' });
  assert.equal(v.status, 'Items did not load: Server unavailable', 'the live region says why');
  assert.equal(v.busy, 'true', 'busy again after Retry');
  assert.deepEqual(
    v.requests.map((c) => [c.period, c.error]),
    [[MONTH_AND_SIDES[0], 'Server unavailable'], ...MONTH_AND_SIDES.map((p) => [p, undefined])],
    'the failed month again, then the months around it',
  );
  assert.deepEqual(v.load, { busy: null, text: '' });
  assert.ok(v.items > 20, 'the month shows what arrived');
});
