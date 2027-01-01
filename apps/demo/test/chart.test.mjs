// One chart scenario on chart.html, which uses
// chart-setup.ts. The vanilla page must draw the same image name and ticks for status changes on the DST start day in
// America/New_York, for the same changes after a new one arrives through the `data` setter (no new chart), and after a
// `zone` change, which has no setter (one new chart). Date-only due dates must keep their ticks across that zone change,
// and a `persian` calendar, given or the default of `fa-IR`, must start a month tick on 1 Farvardin. Unmount must remove
// the chart. A
// narrower pane must redraw in week ticks from `weekStart` with no label overlapping another or leaving the plot, empty
// data must name the image as empty, and an unknown zone or calendar must throw with nothing mounted. With `?marks`
// the page must draw the today line and half-open period areas on axis coordinates, a range button must set the axis
// to its period and keep it across new data and new periods (no new chart), the image's name must count only the values
// in that period, and pressing it again must restore the axis.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { inBrowser, intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'chart.html' : `chart-${fw}.html`);
const WIDTH = 1280;
const HOURS = ['12 AM', ...Array.from({ length: 11 }, (_, h) => `${h + 1} AM`), '12 PM', ...Array.from({ length: 11 }, (_, h) => `${h + 1} PM`)];

let dist, server, browser, base;
/** Chrome's date-time text as the browser under test writes it (browser-intl.mjs). */
let local;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  local = await intlText(browser);
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, search = '') {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.chart && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.evaluate(() => {
    window.firstRoot = document.querySelector('.fs-chart');
    window.rootsAdded = 0;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches('.fs-chart') || n.querySelector('.fs-chart'))) window.rootsAdded++;
    }).observe(document.body, { subtree: true, childList: true });
  });
  tab.errors = errors;
  return tab;
}

const roots = (tab) => tab.evaluate(() => ({ same: document.querySelector('.fs-chart') === window.firstRoot, added: window.rootsAdded, count: document.querySelectorAll('.fs-chart').length }));

/** The image's role and name, and each tick row's labels with their x, in DOM order. */
const snapshot = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const row = (sel) => [...svg.querySelectorAll(sel)].map((t) => [t.textContent, Math.round(Number(t.getAttribute('x')))]);
    return { role: svg.getAttribute('role'), name: svg.getAttribute('aria-label'), width: svg.getBoundingClientRect().width, minor: row('.fs-chart-tick'), major: row('.fs-chart-period') };
  });

/** Opens every page, records a change, sets the zone, and returns each page's snapshot after each step. */
async function runAll(search, zone) {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, search);
    const run = { start: await snapshot(tab) };
    await tab.evaluate(() => window.demo.record());
    await frames(tab);
    run.recorded = await snapshot(tab);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: new data kept the chart`);
    await tab.evaluate((z) => window.demo.setZone(z), zone);
    await frames(tab);
    run.zoned = await snapshot(tab);
    assert.deepEqual(await roots(tab), { same: false, added: 1, count: 1 }, `${fw}: a zone change made one new chart`);
    await tab.evaluate(() => window.demo.unmount());
    await frames(tab);
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${fw}: unmount removed the chart`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  return runs.vanilla;
}

const texts = (row) => row.map(([text]) => text);
const ascending = (row, label) => row.slice(1).forEach(([, x], i) => assert.ok(x > row[i][1], `${label}: tick ${i + 1} right of tick ${i}`));

test('the vanilla page shows the DST day in 24 hour ticks, takes new data without a new chart, and moves the instants to a new zone', { skip }, async () => {
  const v = await runAll('', 'Pacific/Kiritimati');
  assert.deepEqual([v.start.role, v.start.width], ['img', WIDTH]);
  assert.equal(v.start.name, local('Status changes, 23 values from Mar 8, 2026, 12:30 AM to Mar 8, 2026, 11:30 PM'));
  assert.deepEqual(texts(v.start.minor), HOURS, 'America/New_York 2026-03-08 has 24 wall-clock hours, 2 AM included');
  assert.deepEqual(v.start.minor[3], ['3 AM', Math.round((3.5 * WIDTH) / 24)], 'hours are equal width, so 3 AM is the fourth cell');
  assert.deepEqual(v.start.major, [['Mar 8, 2026', 4]]);
  assert.equal(v.recorded.name, local('Status changes, 24 values from Mar 8, 2026, 12:30 AM to Mar 9, 2026, 9:00 AM'));
  assert.deepEqual(texts(v.recorded.minor), [...HOURS.filter((_, h) => h % 2 === 0), ...HOURS.filter((_, h) => h % 2 === 0)], 'two days in 2-hour ticks');
  assert.deepEqual(v.recorded.major, [['Mar 8, 2026', 4], ['Mar 9, 2026', WIDTH / 2 + 4]]);
  assert.equal(v.zoned.name, local('Status changes, 24 values from Mar 8, 2026, 7:30 PM to Mar 10, 2026, 3:00 AM'), 'the same instants on the UTC+14 wall clock');
  assert.deepEqual(texts(v.zoned.major), ['Mar 8, 2026', 'Mar 9, 2026', 'Mar 10, 2026']);
  assert.deepEqual(texts(v.zoned.minor).slice(0, 8), HOURS.filter((_, h) => h % 3 === 0), 'three days in 3-hour ticks');
  for (const [step, shot] of Object.entries(v)) for (const row of ['minor', 'major']) ascending(shot[row], `${step} ${row}`);
});

test('the vanilla page keeps date-only ticks across a zone change', { skip }, async () => {
  const v = await runAll('?dates', 'Pacific/Kiritimati');
  assert.equal(v.start.name, 'Due dates, 6 values from Mar 3, 2026 to Mar 18, 2026');
  assert.deepEqual(texts(v.start.minor), Array.from({ length: 16 }, (_, i) => String(i + 3)));
  assert.deepEqual(v.start.major, [['March 2026', 4]]);
  assert.equal(v.recorded.name, 'Due dates, 7 values from Mar 3, 2026 to Apr 2, 2026');
  assert.deepEqual(texts(v.recorded.minor), [...Array.from({ length: 29 }, (_, i) => String(i + 3)), '1', '2']);
  assert.deepEqual(v.recorded.major, [['March 2026', 4], ['April 2026', Math.round((29 * WIDTH) / 31 + 4)]]);
  assert.deepEqual(v.zoned, v.recorded, 'date-only values do not move with the zone');
});

test('the vanilla page starts a persian month tick on 1 Farvardin, from calendarSystem or from fa-IR alone, and writes ticks in the locale', { skip }, async () => {
  for (const [search, locale] of [['?dates&locale=ko-KR&calendarSystem=persian', 'ko-KR'], ['?dates&locale=fa-IR', 'fa-IR']]) {
    const v = await runAll(search, 'UTC');
    const months = await inBrowser(browser, (locale) => {
      const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', calendar: 'persian', timeZone: 'UTC' });
      return [month.format(Date.UTC(2026, 2, 3)), month.format(Date.UTC(2026, 2, 21))];
    }, locale);
    assert.deepEqual(
      v.recorded.major,
      [
        [months[0], 4],
        [months[1], Math.round((18 * WIDTH) / 31 + 4)],
      ],
      search,
    );
    assert.notEqual(v.recorded.major[0][0], v.recorded.major[1][0]);
    assert.equal(v.recorded.minor.length, 31, `${search}: day ticks stay Gregorian days`);
  }
});

/** Each row's labels as drawn boxes, left to right. */
const boxes = (tab) =>
  tab.evaluate(() => Object.fromEntries(['.fs-chart-tick', '.fs-chart-period'].map((sel) => [sel, [...document.querySelectorAll(sel)].map((t) => ({ text: t.textContent, left: t.getBBox().x, right: t.getBBox().x + t.getBBox().width }))])));

test('a narrower pane redraws in week ticks from weekStart, and no label runs into another or off the plot', { skip }, async () => {
  for (const [search, first] of [['?dates', 'Mar 2'], ['?dates&weekStart=0', 'Mar 1']]) {
    const tab = await open('vanilla', search);
    await tab.evaluate(() => window.demo.record());
    await tab.setViewportSize({ width: 600, height: 720 });
    await tab.waitForFunction(() => document.querySelector('.fs-chart svg').getAttribute('width') === '600');
    const rows = await boxes(tab);
    assert.equal(rows['.fs-chart-tick'][0].text, first, `${search}: Mar 3 to Apr 2 in 600 px is weeks`);
    assert.deepEqual(rows['.fs-chart-period'].map((b) => b.text), ['March 2026'], `${search}: April's two days are too narrow for its label`);
    for (const [sel, row] of Object.entries(rows)) {
      row.forEach((b, i) => assert.ok(b.left >= 0 && b.right <= 600 && (i === 0 || row[i - 1].right <= b.left), `${search} ${sel} ${b.text}: [${b.left}, ${b.right}]`));
    }
    await tab.close();
  }
});

test('in a grid or flex parent the chart follows the parent as the viewport narrows, with no page scroll', { skip }, async () => {
  for (const [layout, parentCss, rootCss] of [
    ['grid', 'display:grid;grid-template-columns:1fr', ''],
    ['flex', 'display:flex', 'flex:1'],
  ]) {
    const tab = await open('vanilla');
    await tab.evaluate(
      ([parentCss, rootCss]) => {
        const root = document.getElementById('root');
        const parent = document.createElement('div');
        parent.style.cssText = parentCss;
        root.style.cssText = rootCss;
        root.before(parent);
        parent.append(root);
      },
      [parentCss, rootCss],
    );
    for (const width of [800, 500]) {
      await tab.setViewportSize({ width, height: 720 });
      await tab.waitForFunction((w) => document.querySelector('.fs-chart svg').getAttribute('width') === String(w), width, { timeout: 5000 }).catch(() => {});
      const seen = await tab.evaluate(() => ({
        parent: document.getElementById('root').parentElement.clientWidth,
        root: document.querySelector('.fs-chart').getBoundingClientRect().width,
        svg: document.querySelector('.fs-chart svg').getBoundingClientRect().width,
        scroll: document.documentElement.scrollWidth,
      }));
      assert.deepEqual(seen, { parent: width, root: width, svg: width, scroll: width }, `${layout} at ${width} px`);
    }
    assert.deepEqual(tab.errors, [], layout);
    await tab.close();
  }
});

test('no data names the image as empty; an unknown zone or calendar throws before a chart is mounted', { skip }, async () => {
  const tab = await open('vanilla', '?dates');
  await tab.evaluate(() => window.chart.setData({ kind: 'records', records: [], time: { read: () => null } }));
  assert.deepEqual(await snapshot(tab), { role: 'img', name: 'Due dates, no values', width: WIDTH, minor: [], major: [] });
  await tab.close();
  for (const [search, error] of [['?calendarSystem=foo', /calendarSystem/], ['?zone=Mars/Base', /time zone/i]]) {
    const page = await browser.newPage();
    const thrown = page.waitForEvent('pageerror');
    await page.goto(`${base}/chart.html${search}`);
    assert.match((await thrown).message, error, search);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${search}: nothing left mounted`);
    await page.close();
  }
});

test('hourCycle h23 writes hours from 00', { skip }, async () => {
  const tab = await open('vanilla', '?hourCycle=h23');
  const shot = await snapshot(tab);
  assert.deepEqual([shot.minor[0][0], shot.minor[13][0], shot.minor.length], ['00', '13', 24]);
  assert.equal(shot.name, local('Status changes, 23 values from Mar 8, 2026, 00:30 to Mar 8, 2026, 23:30'));
  await tab.close();
});

/** The image's name, minor tick labels, rule x, reference areas (px rounded to 0.01) as [left, right], area labels, today line x, and range buttons. */
const marks = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const all = (sel) => [...svg.querySelectorAll(sel)];
    const num = (e, a) => Math.round(Number(e.getAttribute(a)) * 100) / 100;
    return {
      name: svg.getAttribute('aria-label'),
      minor: all('.fs-chart-tick').map((t) => t.textContent),
      rules: all('.fs-chart-rule').map((l) => num(l, 'x1')),
      areas: all('.fs-chart-area').map((r) => [num(r, 'x'), num(r, 'x') + num(r, 'width')]),
      labels: all('.fs-chart-area-label').map((t) => t.textContent),
      today: all('.fs-chart-today').map((l) => num(l, 'x1')),
      buttons: [...document.querySelectorAll('.fs-chart-ranges button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
    };
  });

const near = (x, want, label) => assert.ok(Math.abs(x - want) <= 1, `${label}: ${x} within 1 px of ${want}`);

test('the today line follows now each minute and lets a keyboard brush go on, today false draws none, and a time passed as today is refused', { skip }, async () => {
  const tab = await open('vanilla', '?marks');
  const got = await tab.evaluate(async () => {
    const ticks = [];
    const set = window.setInterval;
    window.setInterval = (f) => ticks.push(f);
    const host = document.body.appendChild(document.createElement('div'));
    host.style.cssText = 'width:900px;height:300px';
    let at = window.chartOptions.now();
    const make = (extra) => window.createChart(host, { ...window.chartOptions, data: window.chartData(), now: () => at, ...extra });
    const brushes = [];
    const chart = make({ brush: true, onBrush: (range) => brushes.push(range) });
    window.setInterval = set;
    const line = () => Number(host.querySelector('.fs-chart-today')?.getAttribute('x1'));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const brush = () => host.querySelector('svg').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true, cancelable: true }));
    host.querySelector('svg').focus();
    for (let i = 0; i < 3; i++) brush();
    const was = line();
    at += 3_600_000;
    for (const f of ticks) f();
    const moved = line() > was;
    brush();
    const kept = brushes.length > 1 && brushes.every((b) => Object.values(b)[0] === Object.values(brushes[0])[0]);
    at += 400 * 86_400_000;
    for (const f of ticks) f();
    const gone = host.querySelector('.fs-chart-today') === null;
    chart.destroy();
    at = window.chartOptions.now();
    const plain = make({ today: false });
    const none = host.querySelector('.fs-chart-today') === null;
    plain.destroy();
    const refused = [at, null].map((today) => {
      try {
        make({ today });
      } catch (e) {
        return e.name;
      }
    });
    host.remove();
    return { moved, kept, gone, none, refused };
  });
  assert.deepEqual(got, { moved: true, kept: true, gone: true, none: true, refused: ['TypeError', 'TypeError'] });
  await tab.close();
});

test('the vanilla page draws the today line and half-open period areas on axis coordinates, and a range button sets the axis to its period', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?marks');
    const run = { start: await marks(tab) };
    await tab.getByRole('button', { name: 'Period 2' }).click();
    await frames(tab);
    run.pressed = await marks(tab);
    await tab.evaluate(() => window.demo.record());
    await frames(tab);
    run.recorded = await marks(tab);
    await tab.evaluate(() => window.demo.addPeriod());
    await frames(tab);
    run.added = await marks(tab);
    assert.deepEqual(await roots(tab), { same: true, added: 0, count: 1 }, `${fw}: new data and new periods kept the chart`);
    await tab.getByRole('button', { name: 'Period 2' }).focus();
    await tab.keyboard.press('Enter');
    await frames(tab);
    run.released = await marks(tab);
    run.focus = await tab.evaluate(() => document.activeElement.textContent);
    await tab.evaluate(() => window.demo.unmount());
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  const hour = WIDTH / 24;
  const summary = local('Status changes, 23 values from Mar 8, 2026, 12:30 AM to Mar 8, 2026, 11:30 PM');
  const p1 = local('Period 1: Mar 8, 2026, 12:00 AM to Mar 8, 2026, 6:00 AM');
  const p2 = local('Period 2: Mar 8, 2026, 6:00 AM to Mar 8, 2026, 12:00 PM');
  assert.equal(v.start.name, local(`${summary}. ${p1}. Today: Mar 8, 2026, 3:00 AM. ${p2}`), 'areas and today in date order');
  near(v.start.today[0], 3 * hour, 'today 3 AM');
  near(v.start.today[0], v.start.rules.find((x) => Math.abs(x - 3 * hour) <= 1), 'today on the 3 AM rule');
  assert.deepEqual(v.start.areas, [[0, 6 * hour], [6 * hour, 12 * hour]], 'Period 1 ends where Period 2 starts, at 6 AM');
  assert.ok(v.start.rules.includes(6 * hour) && v.start.rules.includes(12 * hour), 'area edges sit on hour rules');
  assert.deepEqual(v.start.labels, ['Period 1', 'Period 2']);
  assert.deepEqual(v.start.buttons, [['Period 1', 'false'], ['Period 2', 'false']]);

  assert.deepEqual(v.pressed.minor, ['6 AM', '7 AM', '8 AM', '9 AM', '10 AM', '11 AM'], 'the axis is [6 AM, 12 PM)');
  assert.deepEqual(v.pressed.areas, [[0, WIDTH]], 'Period 1 ends at the axis start, so it is not drawn');
  const inPeriod2 = local('Status changes, 6 values from Mar 8, 2026, 6:30 AM to Mar 8, 2026, 11:30 AM');
  assert.deepEqual([v.pressed.today, v.pressed.name], [[], `${inPeriod2}. ${p2}`], 'today at 3 AM is off the axis; the name counts the values on the axis');
  assert.deepEqual(v.pressed.buttons, [['Period 1', 'false'], ['Period 2', 'true']]);

  assert.deepEqual(v.recorded.minor, v.pressed.minor, 'new data keeps the pressed range');
  assert.equal(v.recorded.name, `${inPeriod2}. ${p2}`, 'the new value on Mar 9 is off the axis');
  assert.deepEqual(v.added.buttons, [['Period 1', 'false'], ['Period 2', 'true'], ['Period 3', 'false']], 'new periods keep the pressed button');
  assert.deepEqual(v.added.areas, [[0, WIDTH]], 'Period 3 starts at the axis end, so it is not drawn');

  const day = WIDTH / 2;
  assert.deepEqual(v.released.areas, [[0, day / 4], [day / 4, day / 2], [day / 2, (3 * day) / 4]], 'Enter on the pressed button shows the two days of data again');
  near(v.released.today[0], day / 8, 'today 3 AM on the two-day axis');
  assert.deepEqual([v.released.buttons.map(([, p]) => p), v.focus], [['false', 'false', 'false'], 'Period 2'], 'focus stays on the button');
});

test('whole-day periods name their last day, sit on day rules, and a period with from >= to throws', { skip }, async () => {
  const tab = await open('vanilla', '?dates&marks');
  const shot = await marks(tab);
  const day = WIDTH / 16;
  assert.equal(shot.name, local('Due dates, 6 values from Mar 3, 2026 to Mar 18, 2026. Period 1: Mar 3, 2026 to Mar 9, 2026. Period 2: Mar 10, 2026 to Mar 16, 2026. Today: Mar 12, 2026, 12:00 PM'));
  assert.deepEqual(shot.areas, [[0, 7 * day], [7 * day, 14 * day]]);
  assert.ok(shot.rules.includes(7 * day), 'the edge between the periods is the Mar 10 rule');
  near(shot.today[0], 9.5 * day, 'today Mar 12 noon');
  for (const call of ['setAreas', 'setRangeButtons']) {
    const error = await tab.evaluate((call) => {
      try {
        window.chart[call]([{ from: 5, to: 5, label: 'x' }]);
      } catch (e) {
        return e.constructor.name;
      }
    }, call);
    assert.equal(error, 'RangeError', call);
  }
  assert.deepEqual(await marks(tab), shot, 'a rejected list leaves the chart as it was');
  await tab.evaluate(() => {
    const p = { from: Date.UTC(2026, 2, 10), to: Date.UTC(2026, 2, 17) };
    window.chart.setRangeButtons([{ ...p, label: 'Week' }, { ...p, label: 'Week 11' }]);
  });
  await tab.getByRole('button', { name: 'Week 11' }).click();
  assert.deepEqual((await marks(tab)).buttons, [['Week', 'false'], ['Week 11', 'true']], 'only the pressed button of two with one range');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('range buttons take their colors from the segmented control tokens, so a dark theme keeps both button states readable', { skip }, async () => {
  const tab = await open('vanilla', '?marks');
  const colors = () =>
    tab.evaluate(() =>
      [...document.querySelectorAll('.fs-chart-ranges button')].map((b) => {
        const s = getComputedStyle(b);
        return [b.textContent, b.getAttribute('aria-pressed'), s.color, s.backgroundColor];
      }),
    );
  const light = await colors();
  assert.deepEqual(light, [
    ['Period 1', 'false', 'rgb(99, 99, 99)', 'rgba(0, 0, 0, 0)'],
    ['Period 2', 'false', 'rgb(99, 99, 99)', 'rgba(0, 0, 0, 0)'],
  ], 'the defaults: the clean tokens, muted text on the segmented track');
  await tab.evaluate(() => {
    const root = document.getElementById('root');
    root.style.setProperty('--fs-muted-fg', '#94a3b8');
    root.style.setProperty('--fs-seg-active-bg', '#0f172a');
    root.style.setProperty('--fs-seg-active-fg', '#e2e8f0');
  });
  await tab.getByRole('button', { name: 'Period 2' }).click();
  // The colors ease in over --fs-duration.
  await tab.waitForTimeout(300);
  assert.deepEqual(await colors(), [
    ['Period 1', 'false', 'rgb(148, 163, 184)', 'rgba(0, 0, 0, 0)'],
    ['Period 2', 'true', 'rgb(226, 232, 240)', 'rgb(15, 23, 42)'],
  ], 'a dark theme: a button is muted text on the track, the pressed one the active colors');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
