// Plot locale sweep: chart-plot-rtl.html with `?locale=` draws every plot kind's numbers as
// `Intl.NumberFormat(locale)` writes them in the browser under test: axis ticks, value labels, legend steps, table
// cells, the gauge's value, pie and funnel shares as percent text, and time axis dates in the locale's digits. Persian
// (`fa-IR`) on a left-to-right page and Arabic (`ar`) on a right-to-left page. `?messages=custom` replaces the container's
// and every kind's message table, and every summary name then reads the replaced texts. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** Kinds whose open table has a column of the `plan` values, and those with a `team` column too. */
const PLAN = ['bar', 'line', 'scatter', 'candlestick', 'heatmap', 'pie', 'funnel', 'radar', 'radialBar', 'radialLine', 'treemap'];
const TEAM = ['bar', 'line', 'scatter', 'candlestick', 'heatmap', 'radar', 'radialBar'];
/** Kinds drawing two series. */
const TWO = ['bar', 'line', 'radar', 'radialBar'];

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

async function open(query) {
  const tab = await browser.newPage({ viewport: { width: 760, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-rtl.html?${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** Per kind, with every table open: svg texts, legend texts, table cells, the image's name and value text; and the locale's texts of the page's numbers. */
const read = (tab, locale) =>
  tab.evaluate(async (locale) => {
    const tables = [...document.querySelectorAll('details')];
    for (const d of tables) d.open = true;
    while (!tables.every((d) => d.querySelector('table'))) await new Promise((r) => setTimeout(r, 10));
    const number = new Intl.NumberFormat(locale);
    const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
    const { plan, team, gauge } = window.values;
    const total = plan.reduce((a, b) => a + b, 0);
    const texts = (sec, sel) => [...sec.querySelectorAll(sel)].map((e) => e.textContent);
    return {
      digits: number.format(1234567890),
      strip: window.labels,
      plan: plan.map((v) => number.format(v)),
      team: team.map((v) => number.format(v)),
      gauge: number.format(gauge),
      shares: plan.map((v) => percent.format(v / total)),
      firstShares: plan.map((v) => percent.format(v / plan[0])),
      kinds: Object.fromEntries(
        [...document.querySelectorAll('section')].map((sec) => {
          const svg = sec.querySelector('svg.fs-chart-svg');
          return [sec.dataset.kind, { svg: texts(sec, 'svg text'), legend: texts(sec, '.fs-chart-legend li'), cells: texts(sec, '.fs-chart-table td, .fs-chart-table th[scope=row]'), name: svg.getAttribute('aria-label'), valuetext: svg.getAttribute('aria-valuetext'), toggle: texts(sec, 'summary')[0] }];
        }),
      ),
    };
  }, locale);

/** Every decimal digit, of any script, in `s`. */
const digitsOf = (s) => s.match(/\p{Nd}/gu) ?? [];

for (const [locale, dir] of [['fa-IR', 'ltr'], ['ar', 'rtl']]) {
  test(`${locale} numbers equal Intl.NumberFormat in every kind, ${dir} page`, { skip }, async () => {
    const tab = await open(`locale=${locale}&dir=${dir}`);
    const r = await read(tab, locale);
    const own = new Set(digitsOf(r.digits));
    for (const [kind, k] of Object.entries(r.kinds)) {
      for (const s of [...k.svg, ...k.legend, ...k.cells]) {
        // A label the page gave, whole or cut with an ellipsis, may hold digits of its own.
        const bare = s.endsWith('…') && r.strip.some((l) => l.startsWith(s.slice(0, -1))) ? '' : r.strip.reduce((a, l) => a.split(l).join(''), s);
        assert.deepEqual(digitsOf(bare).filter((d) => !own.has(d)), [], `${kind} "${s}": digits of ${locale} only (${r.digits})`);
      }
      if (PLAN.includes(kind)) for (const v of r.plan) assert.ok(k.cells.includes(v), `${kind} table holds ${v}`);
      if (TEAM.includes(kind)) for (const v of r.team) assert.ok(k.cells.includes(v), `${kind} table holds ${v}`);
    }
    assert.ok(r.kinds.bar.svg.includes(r.plan[1]), `bar value label ${r.plan[1]}`);
    assert.ok(r.kinds.bar.name.includes(r.plan[1]), `bar summary name holds its highest value ${r.plan[1]}`);
    assert.deepEqual(r.kinds.pie.svg.toSorted(), r.shares.toSorted(), 'pie share labels');
    assert.deepEqual(r.kinds.funnel.svg.toSorted(), r.firstShares.toSorted(), 'funnel share-of-first labels');
    assert.equal(r.kinds.gauge.valuetext, r.gauge, 'gauge value text');
    assert.ok(r.kinds.gauge.svg.includes(r.gauge), 'gauge center text');
    assert.ok(r.kinds.line.svg.filter((s) => digitsOf(s).length > 0).length >= 5, 'time axis ticks with dates');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a replaced message table changes every summary name', { skip }, async () => {
  const [en, custom] = await Promise.all([open(''), open('messages=custom&dir=rtl')]);
  const [a, b] = [await read(en, 'en-US'), await read(custom, 'en-US')];
  for (const [kind, k] of Object.entries(b.kinds)) {
    const series = TWO.includes(kind) ? 2 : 1;
    assert.ok(k.name.startsWith(`${kind} / `), `${kind}: "${k.name}" joins its parts with the replaced summary`);
    assert.equal(k.name.split('recap').length - 1, series, `${kind}: "${k.name}" reads the replaced describe once per series`);
    assert.notEqual(k.name, a.kinds[kind].name, `${kind}: the default name differs`);
    assert.ok(!a.kinds[kind].name.includes('recap'), `${kind}: the default name has none of it`);
    assert.equal(k.toggle, 'Show the numbers', `${kind}: the table button`);
  }
  assert.deepEqual([...en.errors, ...custom.errors], []);
  await Promise.all([en.close(), custom.close()]);
});
