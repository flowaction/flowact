// Radial bars and radial lines on chart-radial.html: stacked bars on a band rotation axis (value as radius), bars on a
// band radius axis (value as angle), and closed radial lines with area and marks. Each drawn shape, read back through
// the plot's layout, must give its data value; stacked bars must stand on the bar below; a closed line must join its
// last point to its first; the open tables must hold the drawn values; arrow keys must move through bars and series
// and announce them; `?dir=rtl` must mirror every shape; axe must find no serious or critical violation. Builds the
// demo into a temp dir.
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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-radial.html${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/**
 * Plot `id`'s drawn series shapes as on-curve points, left to right (an rtl drawing mirrored back): filled bars, line
 * strokes, areas, and marks, each with its path text and commands. Also the center, the data, and the layout's angle
 * of each category and px of each value the test asks for.
 */
const read = (tab, id) =>
  tab.evaluate((id) => {
    const svg = document.querySelector(`#${id} .fs-plot svg`);
    const width = Number(svg.getAttribute('width'));
    const layout = window.plots[id].layout();
    const back = (x) => (layout.rtl ? width - x : x);
    const points = (d) => {
      const t = d.split(' ');
      const out = [];
      for (let i = 0; i < t.length; ) {
        const n = t[i] === 'C' ? 6 : t[i] === 'Z' ? 0 : 2;
        if (n) out.push([back(Number(t[i + n - 1])), Number(t[i + n])]);
        i += n + 1;
      }
      return out;
    };
    const shapes = (filter) =>
      [...svg.querySelectorAll('path:not(.fs-chart-cursor)')].filter(filter).map((p) => ({ d: p.getAttribute('d'), fill: p.getAttribute('fill'), commands: p.getAttribute('d').split(' ').filter((t) => /^[MLCZ]$/.test(t)), points: points(p.getAttribute('d')) }));
    const series = (p) => p.getAttribute('fill')?.startsWith('var(--fs-chart-series') || p.getAttribute('stroke')?.startsWith('var(--fs-chart-series');
    return {
      width,
      rtl: layout.rtl,
      cx: layout.center.x,
      cy: layout.center.y,
      bars: shapes((p) => series(p) && !p.hasAttribute('opacity') && !p.hasAttribute('stroke')),
      lines: shapes((p) => series(p) && p.getAttribute('stroke-width') === '2'),
      areas: shapes((p) => series(p) && p.getAttribute('opacity') === '0.4'),
      marks: shapes((p) => p.getAttribute('fill') === 'var(--fs-chart-surface,var(--fs-bg,#ffffff))'),
      data: window.data,
      angle: Object.fromEntries([...window.data.days.map((r) => r.day), ...window.data.months.map((r) => r.month), ...window.data.teams.map((r) => r.team)].flatMap((c) => {
        try {
          return [[c, layout.rotation()(c)]];
        } catch {
          return [];
        }
      }).filter(([, a]) => Number.isFinite(a))),
      // px per value on a radius axis from 0, angle per value on a rotation axis from 0.
      radiusPer: Number.isFinite(layout.radius()(10)) ? (layout.radius()(10) - layout.radius()(0)) / 10 : null,
      radiusZero: layout.radius()(0),
      anglePer: id === 'rings' ? (layout.rotation()(100) - layout.rotation()(0)) / 100 : null,
      band: id === 'rings' ? window.data.teams.map((r) => layout.radius()(r.team)) : null,
    };
  }, id);

const angleOf = (cx, cy, [x, y]) => ((Math.atan2(x - cx, cy - y) * 180) / Math.PI + 360) % 360;
const radii = (s, p) => p.map(([x, y]) => Math.hypot(x - s.cx, y - s.cy));

test('a radial bar spans its value on the radius axis', { skip }, async () => {
  const tab = await open();
  const s = await read(tab, 'bars');
  const { days } = s.data;
  // Sat has no review hours: no review bar there.
  assert.equal(s.bars.length, 11, 'six build bars, five review bars');
  s.bars.slice(0, 6).forEach((bar, i) => {
    const r = radii(s, bar.points);
    assert.ok(Math.min(...r) < 0.02, `${days[i].day}: build starts at the center`);
    assert.ok(Math.abs(Math.max(...r) / s.radiusPer - days[i].build) < 0.01, `${days[i].day}: build reads back to ${days[i].build}`);
    const angles = bar.points.filter((p) => Math.hypot(p[0] - s.cx, p[1] - s.cy) > 1).map((p) => angleOf(s.cx, s.cy, p));
    // Svg numbers are rounded to 0.01 px, so the angle is as near as 0.02 px along the bar's outer arc.
    const off = (((Math.min(...angles) + Math.max(...angles)) / 2 - (s.angle[days[i].day] % 360)) * Math.PI) / 180;
    assert.ok(Math.abs(off) * Math.max(...r) < 0.02, `${days[i].day}: centered on its band`);
  });
  const name = await tab.evaluate(() => document.querySelector('#bars .fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Hours by weekday. Build: 6 values, first 6, last 1, lowest 1, highest 8. Review: 6 values, first 2, last 0, lowest 0, highest 4');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('stacked radial bars follow the stack offset', { skip }, async () => {
  const tab = await open();
  const s = await read(tab, 'bars');
  const reviewed = s.data.days.filter((d) => d.review > 0);
  s.bars.slice(6).forEach((bar, i) => {
    const r = radii(s, bar.points);
    const d = reviewed[i];
    assert.ok(Math.abs(Math.min(...r) / s.radiusPer - d.build) < 0.01, `${d.day}: review stands on build's ${d.build}`);
    assert.ok(Math.abs(Math.max(...r) / s.radiusPer - (d.build + d.review)) < 0.01, `${d.day}: and reaches ${d.build + d.review}`);
  });
  await tab.evaluate(() => window.plots.bars.setSeries(['build', 'review'].map((value) => window.radialBar({ value, stack: 'hours', stackOffset: 'expand' }))));
  const e = await read(tab, 'bars');
  const top = e.bars.slice(6).map((bar) => Math.max(...radii(e, bar.points)));
  assert.ok(top.every((r) => Math.abs(r - top[0]) < 0.02), 'expand: every stack reaches the same radius');
  await tab.close();
});

test('a radial bar on a band radius axis spans its value as an angle', { skip }, async () => {
  const tab = await open();
  const s = await read(tab, 'rings');
  const { teams } = s.data;
  assert.equal(s.bars.length, 8);
  for (const [k, key] of ['done', 'planned'].entries()) {
    s.bars.slice(4 * k, 4 * k + 4).forEach((bar, i) => {
      // The ring starts at 12 o'clock: an angle a hair under 360 there is 0.
      const angles = bar.points.map((p) => angleOf(s.cx, s.cy, p)).map((a) => (a > 359 ? a - 360 : a));
      assert.ok(Math.abs(Math.min(...angles)) < 0.01, `${teams[i].team} ${key}: from 0`);
      assert.ok(Math.abs(Math.max(...angles) / s.anglePer - teams[i][key]) < 0.01, `${teams[i].team} ${key}: reads back to ${teams[i][key]}%`);
      const r = radii(s, bar.points);
      const mid = (Math.min(...r) + Math.max(...r)) / 2;
      assert.ok(k === 0 ? mid < s.band[i] : mid > s.band[i], `${teams[i].team} ${key}: in its slot ${k === 0 ? 'inside' : 'outside'} the band middle`);
    });
  }
  await tab.close();
});

test('a closed radial line joins the last point to the first', { skip }, async () => {
  const tab = await open();
  const s = await read(tab, 'line');
  const { months } = s.data;
  const [opened, closed] = s.lines;
  assert.deepEqual(opened.commands, ['M', ...months.slice(1).map(() => 'L'), 'Z'], 'straight segments closed by Z');
  opened.points.forEach((p, i) => {
    assert.ok(Math.abs(Math.hypot(p[0] - s.cx, p[1] - s.cy) / s.radiusPer - months[i].opened) < 0.01, `${months[i].month}: reads back to ${months[i].opened}`);
    assert.ok(Math.abs(((angleOf(s.cx, s.cy, p) - s.angle[months[i].month] + 540) % 360) - 180) < 0.01, `${months[i].month}: at its angle`);
  });
  assert.deepEqual(closed.commands, ['M', ...months.map(() => 'C'), 'Z'], 'the smooth line has a curve per month, back to the first');
  closed.points.forEach((p, i) => assert.ok(Math.abs(Math.hypot(p[0] - s.cx, p[1] - s.cy) / s.radiusPer - months[i % 12].closed) < 0.01, `closed ${months[i % 12].month}`));
  assert.equal(s.areas.length, 1, 'opened has an area');
  assert.equal(s.areas[0].d, opened.d, 'and it is the loop around the center');
  assert.equal(s.marks.length, 24, 'a mark on every point');
  await tab.close();
});

async function tables(tab, id) {
  await tab.click(`#${id} .fs-chart-table summary`);
  await tab.waitForSelector(`#${id} .fs-chart-table table`);
  return tab.evaluate((id) => [...document.querySelectorAll(`#${id} .fs-chart-table table`)].map((t) => ({ head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) })), id);
}

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const bars = await read(tab, 'bars');
  const [hours] = await tables(tab, 'bars');
  assert.deepEqual(hours.head, ['Day', 'Build', 'Review']);
  let review = 6;
  hours.body.forEach(([day, build, rev], i) => {
    assert.equal(day, bars.data.days[i].day);
    assert.equal(Number(build), Math.round(Math.max(...radii(bars, bars.bars[i].points)) / bars.radiusPer), `${day} build is drawn`);
    if (Number(rev) === 0) return;
    const r = radii(bars, bars.bars[review++].points);
    assert.equal(Number(rev), Math.round((Math.max(...r) - Math.min(...r)) / bars.radiusPer), `${day} review is drawn`);
  });
  const rings = await read(tab, 'rings');
  const [share] = await tables(tab, 'rings');
  assert.deepEqual(share.head, ['Team', 'Done', 'Planned']);
  share.body.forEach(([team, done, planned], i) => {
    const drawn = [0, 4].map((k) => Math.round(Math.max(...rings.bars[k + i].points.map((p) => angleOf(rings.cx, rings.cy, p)).map((a) => (a > 359 ? a - 360 : a))) / rings.anglePer));
    assert.deepEqual([team, done, planned], [rings.data.teams[i].team, `${drawn[0]}%`, `${drawn[1]}%`]);
  });
  const line = await read(tab, 'line');
  const [items] = await tables(tab, 'line');
  assert.deepEqual(items.head, ['Month', 'Opened', 'Closed']);
  items.body.forEach(([month, opened], i) => assert.deepEqual([month, Number(opened)], [line.data.months[i].month, Math.round(Math.hypot(line.lines[0].points[i][0] - line.cx, line.lines[0].points[i][1] - line.cy) / line.radiusPer)]));
  await tab.close();
});

const key = async (tab, id, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate((id) => ({ live: document.querySelector(`#${id} .fs-chart-live`).textContent, cursor: document.querySelector(`#${id} path.fs-chart-cursor`)?.getAttribute('d') ?? null }), id);
};

test('arrow keys move through bars and series and announce them', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { bars } = await read(tab, 'bars');
    const raw = await tab.evaluate(() => [...document.querySelectorAll('#bars .fs-plot svg path[fill^="var(--fs-chart-series"]')].map((p) => p.getAttribute('d')));
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('#bars .fs-plot svg');
    const first = await key(tab, 'bars', forward);
    assert.equal(first.live, 'Mon, Build: 6', query);
    assert.equal(first.cursor, raw[0], `${query}: the cursor outlines the bar`);
    assert.equal((await key(tab, 'bars', forward)).live, 'Tue, Build: 7', query);
    assert.equal((await key(tab, 'bars', 'ArrowDown')).live, 'Tue, Review: 1', `${query}: the next series at the same day`);
    const sat = await key(tab, 'bars', 'End');
    assert.equal(sat.live, 'Sat, Review: 0', `${query}: a value of 0 is a stop`);
    assert.ok(sat.cursor && !raw.includes(sat.cursor), `${query}: its cursor is its base`);
    assert.equal((await key(tab, 'bars', back)).live, 'Fri, Review: 4', query);
    assert.equal(bars.length, 11);
    await tab.focus('#line .fs-plot svg');
    assert.equal((await key(tab, 'line', forward)).live, 'Jan, Opened: 14', query);
    assert.equal((await key(tab, 'line', 'End')).live, 'Dec, Opened: 12', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every bar, line, area, and mark', { skip }, async () => {
  const [ltrTab, rtlTab] = [await open(), await open('?dir=rtl')];
  for (const id of ['bars', 'rings', 'line']) {
    const [l, r] = [await read(ltrTab, id), await read(rtlTab, id)];
    assert.equal(r.rtl, true);
    for (const part of ['bars', 'lines', 'areas', 'marks']) {
      assert.equal(r[part].length, l[part].length, `${id} ${part}`);
      // `read` mirrors an rtl drawing back, so a mirror image reads as the same points.
      r[part].forEach((s, i) => s.points.forEach((p, k) => assert.ok(Math.abs(p[0] - l[part][i].points[k][0]) <= 0.011 && p[1] === l[part][i].points[k][1], `${id} ${part} ${i} point ${k}`)));
    }
  }
  await ltrTab.close();
  await rtlTab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, tables open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    for (const id of ['bars', 'rings', 'line']) await tables(tab, id);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
