// The funnel and pyramid plot on chart-funnel.html: work items at each release stage, a linear funnel with a 4 px gap,
// rounded corners, and value labels. Each section's width, read back from the drawn path, must be its value's share of
// the largest; a pyramid's apex must follow the data order unless the direction is given; labels must sit inside their
// sections; the open table must hold the drawn values; arrow keys must move through sections and announce stage,
// value, and share; `?dir=rtl` must mirror the sections; axe must find no serious or critical violation. Builds the
// demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const [PAD, GAP] = [4, 4];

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-funnel.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** Redraws with the page's funnel options and `extra`, and `rows` when given. */
const set = (tab, extra, rows) =>
  tab.evaluate(([extra, rows]) => {
    if (rows) window.plot.setDataset(rows);
    window.plot.setSeries([window.funnel({ ...window.options, ...extra })]);
  }, [extra, rows]);

/** The drawn sections as on-curve points, left to right (an rtl drawing mirrored back), with the area and the labels. */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const width = Number(svg.getAttribute('width'));
    const { area, rtl } = window.plot.layout();
    const back = (x) => (rtl ? width - x : x);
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
    const sections = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')].map((p) => ({ d: p.getAttribute('d'), fill: p.getAttribute('fill'), points: points(p.getAttribute('d')) }));
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent, x: back(Number(t.getAttribute('x'))), y: Number(t.getAttribute('y')), raw: Number(t.getAttribute('x')), anchor: t.getAttribute('text-anchor') }));
    return { sections, texts, area, rtl, width, rows: window.rows };
  });

/** A section's cross width at its start edge and its end edge: the spread of the points nearest each end. */
function edges(points, vertical) {
  const [along, across] = vertical ? [1, 0] : [0, 1];
  const ends = [Math.min(...points.map((p) => p[along])), Math.max(...points.map((p) => p[along]))];
  return ends.map((e) => {
    const at = points.filter((p) => Math.abs(p[along] - e) <= 0.011).map((p) => p[across]);
    return { at: e, width: Math.max(...at) - Math.min(...at), count: at.length };
  });
}

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => ({ live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: document.querySelector('.fs-plot path.fs-chart-cursor')?.getAttribute('d') ?? null }));
};

async function tables(tab) {
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  return tab.evaluate(() =>
    [...document.querySelectorAll('.fs-chart-table table')].map((t) => ({
      caption: t.caption.textContent,
      head: [...t.tHead.rows[0].cells].map((c) => c.textContent),
      body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)),
    })),
  );
}

test('section widths follow the values in order', { skip }, async () => {
  const tab = await open();
  for (const [curve, orientation] of [['linear', 'vertical'], ['step', 'vertical'], ['linear', 'horizontal']]) {
    await set(tab, { curve, orientation, cornerRadius: 0 });
    const { sections, area, rows } = await read(tab);
    const vertical = orientation === 'vertical';
    const max = Math.max(...rows.map((r) => r.items));
    const widest = (vertical ? area.width : area.height) - 2 * PAD;
    const length = (vertical ? area.height : area.width) - 2 * PAD;
    const band = (length - GAP * (rows.length - 1)) / rows.length;
    assert.equal(sections.length, rows.length, `${curve} ${orientation}`);
    sections.forEach((s, i) => {
      const [start, end] = edges(s.points, vertical);
      const label = `${curve} ${orientation} ${rows[i].stage}`;
      assert.ok(Math.abs((start.width / widest) * max - rows[i].items) <= 0.02, `${label}: its start edge reads back to ${rows[i].items}`);
      const next = curve === 'linear' ? (rows[i + 1] ?? rows[i]).items : rows[i].items;
      assert.ok(Math.abs((end.width / widest) * max - next) <= 0.02, `${label}: its end edge reads back to ${next}`);
      assert.ok(Math.abs(start.at - ((vertical ? area.y : area.x) + PAD + i * (band + GAP))) <= 0.011, `${label}: in data order, ${GAP} px apart`);
      assert.ok(Math.abs(end.at - start.at - band) <= 0.02, `${label}: an equal share of the length`);
    });
  }
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Release 3.2 pipeline. Work items: 5 sections, first 120, last 18');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent)), ['Proposed', 'Planned', 'Started', 'Reviewed', 'Released']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a pyramid points up for increasing data unless the direction is given', { skip }, async () => {
  const tab = await open();
  const apex = async () => {
    const { sections } = await read(tab);
    const [first] = edges(sections[0].points, true);
    const [, last] = edges(sections.at(-1).points, true);
    return first.count === 1 ? 'up' : last.count === 1 ? 'down' : 'none';
  };
  const rows = await tab.evaluate(() => window.rows);
  const rising = [...rows].reverse();
  await set(tab, { curve: 'pyramid', cornerRadius: 0 });
  assert.equal(await apex(), 'down', 'decreasing data points down');
  await set(tab, { curve: 'pyramid', cornerRadius: 0 }, rising);
  assert.equal(await apex(), 'up', 'increasing data points up');
  await set(tab, { curve: 'pyramid', cornerRadius: 0, direction: 'decreasing' });
  assert.equal(await apex(), 'down', 'a given direction wins over the data order');
  await set(tab, { curve: 'step-pyramid', cornerRadius: 0, direction: 'increasing' }, rows);
  const { sections, area } = await read(tab);
  sections.forEach((s, i) => {
    const [start, end] = edges(s.points, true);
    const want = ((area.width - 2 * PAD) * (i + 1)) / rows.length;
    assert.ok(Math.abs(start.width - want) <= 0.02 && Math.abs(end.width - want) <= 0.02, `step ${i} is ${i + 1} fifths wide`);
  });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('value labels sit inside their sections', { skip }, async () => {
  const tab = await open();
  const { sections, texts, area, rows } = await read(tab);
  assert.deepEqual(texts.map((t) => t.text), rows.map((r) => String(r.items)));
  texts.forEach((t, i) => {
    const ys = sections[i].points.map((p) => p[1]);
    assert.ok(Math.abs(t.x - (area.x + area.width / 2)) <= 0.011, `${t.text}: centered across`);
    assert.ok(Math.abs(t.y - (Math.min(...ys) + Math.max(...ys)) / 2) <= 0.011, `${t.text}: in the middle of its section`);
  });
  await set(tab, { labels: 'category', labelPlacement: 'outside', cornerRadius: 0 });
  const beside = await read(tab);
  beside.texts.forEach((t, i) => {
    const right = Math.max(...beside.sections[i].points.map((p) => p[0]));
    assert.ok(Math.abs(t.x - right - 6) <= 0.02 && t.anchor === 'start', `${t.text}: 6 px past its section`);
    assert.ok(t.x + 6 * t.text.length < beside.area.x + beside.area.width, `${t.text}: inside the plot`);
  });
  await tab.close();
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  await set(tab, { cornerRadius: 0 });
  const { sections, area, rows } = await read(tab);
  const max = Math.max(...rows.map((r) => r.items));
  const drawn = sections.map((s) => (edges(s.points, true)[0].width / (area.width - 2 * PAD)) * max);
  const [table, ...more] = await tables(tab);
  assert.equal(more.length, 0);
  assert.deepEqual([table.caption, table.head], ['Work items', ['Category', 'Work items', 'Share of first']]);
  assert.equal(table.body.length, rows.length);
  table.body.forEach(([stage, value, share], i) => {
    assert.equal(stage, rows[i].stage);
    assert.ok(Math.abs(Number(value) - drawn[i]) <= 0.02, `${stage}: ${value} is the drawn ${drawn[i]}`);
    assert.ok(Math.abs(Number.parseFloat(share) / 100 - drawn[i] / drawn[0]) <= 0.0006, `${stage}: ${share} is the drawn share of the first`);
  });
  await tab.close();
});

test('arrow keys move through sections and announce stage, value, and share', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { sections } = await read(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Proposed, Work items: 120, 100%', query);
    assert.equal(first.cursor, sections[0].d, `${query}: the cursor outlines the first section`);
    assert.equal((await key(tab, forward)).live, 'Planned, Work items: 84, 70%', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Planned, Work items: 84, 70%', `${query}: one series, so ArrowDown stays`);
    const end = await key(tab, 'End');
    assert.equal(end.live, 'Released, Work items: 18, 15%', query);
    assert.equal(end.cursor, sections[4].d, query);
    assert.equal((await key(tab, back)).live, 'Reviewed, Work items: 30, 25%', query);
    assert.equal((await key(tab, 'Home')).live, 'Proposed, Work items: 120, 100%', query);
    assert.equal((await key(tab, back)).live, 'Proposed, Work items: 120, 100%', `${query}: the first section stays`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every section and label', { skip }, async () => {
  for (const extra of [{}, { orientation: 'horizontal', curve: 'pyramid', labels: 'category', labelPlacement: 'outside' }]) {
    const ltrTab = await open();
    await set(ltrTab, extra);
    const l = await read(ltrTab);
    await ltrTab.close();
    const rtlTab = await open('?dir=rtl');
    await set(rtlTab, extra);
    const r = await read(rtlTab);
    await rtlTab.close();
    const label = JSON.stringify(extra);
    assert.equal(r.rtl, true);
    assert.equal(r.sections.length, l.sections.length, label);
    // `read` mirrors an rtl drawing back, so a mirror image reads as the same points.
    r.sections.forEach((s, i) => {
      assert.equal(s.fill, l.sections[i].fill);
      s.points.forEach((p, k) => assert.ok(Math.abs(p[0] - l.sections[i].points[k][0]) <= 0.011 && p[1] === l.sections[i].points[k][1], `${label} section ${i} point ${k}`));
    });
    assert.equal(r.texts.length, l.texts.length, label);
    r.texts.forEach((t, i) => assert.ok(Math.abs(t.x - l.texts[i].x) <= 0.011 && t.y === l.texts[i].y && Math.abs(t.raw - (r.width - l.texts[i].raw)) <= 0.011, `${label} ${t.text} mirrored`));
  }
});

test('a negative value is refused and the plot stays', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    let error;
    try {
      window.plot.setDataset([...window.rows.slice(1), { stage: 'Lost', items: -1 }]);
    } catch (e) {
      error = e.message;
    }
    return { error, count: document.querySelectorAll('.fs-plot path:not(.fs-chart-cursor)').length };
  });
  assert.deepEqual(state, { error: 'funnel funnel-1 has a negative value for category Lost', count: 5 });
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tables(tab);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
