import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Font, SceneItem } from '@flowact/export';
import { isoDate, keyField, type WallTime } from '@flowact/time';
import { bar } from '../../src/kinds/bar.ts';
import { line } from '../../src/kinds/line.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { stateScene } from '../../src/plot/output.ts';
import { tablesOf } from '../../src/plot/points.ts';
import type { PlotState } from '../../src/plot/state.ts';
import { createPlot } from '../../src/plot/plot.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';
import { brushOf, edged, inView, panned, viewsOf, zoomAxes, zoomed, type ZoomAxis } from '../../src/plot/zoom.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
const size = { width: 400, height: 200, rtl: false, measure, zoomAxes };
const DAY = 86_400_000;

type Row = { readonly m: string; readonly t: number; readonly v: number };
const rows: Row[] = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'].map((m, i) => ({ m, t: i * 10, v: [3, 9, 4, 12, 5, 30, 6, 2][i]! }));
const bars = [bar<Row>({ value: 'v' })];
const draw = (axes: PlotAxes<never>, views?: Map<string, { from: number; to: number }>, list = bars) => {
  const p = prepare(list as never, rows, axes, number, DEFAULT_PLOT_MESSAGES);
  return { p, d: drawPlot(p, { ...size, views }) };
};
const axis = (d: { zoom: readonly ZoomAxis[] }, key = 'x x'): ZoomAxis => d.zoom.find((a) => a.key === key)!;

test('plus halves the visible domain around its center, on a number axis and on a band axis in whole categories', () => {
  const { d } = draw({ x: [{ scale: 'linear', field: 't', domainLimit: 'strict', zoom: true }], y: [{}] }, undefined, [line<Row>({ value: 'v' })]);
  const x = axis(d);
  assert.deepEqual(x.extent, { from: 0, to: 70 }, 'the unzoomed domain');
  assert.deepEqual(zoomed(x, 0.5), { from: 17.5, to: 52.5 }, 'half the width around the middle');
  const half = drawPlot(prepare([line<Row>({ value: 'v' })] as never, rows, { x: [{ scale: 'linear', field: 't', domainLimit: 'strict', zoom: true }], y: [{}] }, number, DEFAULT_PLOT_MESSAGES), { ...size, views: new Map([['x x', { from: 17.5, to: 52.5 }]]) });
  assert.deepEqual(axis(half).view, { from: 17.5, to: 52.5 });
  assert.equal(half.layout.x()(17.5), half.layout.area.x, 'the view starts at the area start');
  assert.equal(half.layout.x()(52.5), half.layout.area.x + half.layout.area.width, 'and ends at its end');

  const band = axis(draw({ x: [{ field: 'm', zoom: true }], y: [{}] }).d);
  assert.deepEqual(band.extent, { from: 0, to: 8 });
  assert.deepEqual(zoomed(band, 0.5), { from: 2, to: 6 }, 'four of eight categories around the middle');
  assert.deepEqual(zoomed({ ...band, view: { from: 2, to: 5 } }, 0.5), { from: 3, to: 5 }, 'a half of three categories rounds to two, around the middle');
  assert.deepEqual(zoomed({ ...band, view: { from: 3, to: 4 } }, 0.5), { from: 3, to: 4 }, 'no narrower than one category');
  assert.equal(zoomed({ ...band, view: { from: 2, to: 6 } }, 2), null, 'minus past the whole axis is no zoom');
});

test('a log axis zooms, pans, and moves an edge in decades, no narrower than a hundredth of its decades', () => {
  const x = axis(draw({ x: [{ scale: 'log', field: 'v', zoom: true }], y: [{}] }, undefined, [line<Row>({ value: 't' })]).d);
  assert.deepEqual(x.extent, { from: 1, to: 100 }, 'two decades');
  const decades = (r: { from: number; to: number } | null, want: readonly [number, number], what: string): void =>
    assert.ok(r && Math.abs(Math.log10(r.from) - want[0]) < 1e-4 && Math.abs(Math.log10(r.to) - want[1]) < 1e-4, `${what}: ${JSON.stringify(r)}`);
  decades(zoomed(x, 0.5), [0.5, 1.5], 'plus keeps 10, the drawn middle');
  decades(zoomed(x, 0.5, 10 ** 1.5), [0.75, 1.75], 'a zoom around a value keeps it at its drawn place');
  const view = { ...x, view: { from: 10 ** 0.5, to: 10 ** 1.5 } };
  decades(panned(view, 0.25), [0.75, 1.75], 'a pan moves decades');
  decades(edged(view, 'to', 10 ** 1.8), [0.5, 1.8], 'an edge moves to its value');
  const min = zoomed(x, 1e-9)!;
  assert.ok(Math.abs(Math.log10(min.to / min.from) - 0.02) < 1e-4, `a hundredth of two decades: ${JSON.stringify(min)}`);
});

test('a zoomed band axis draws the categories in view across the area, clips the bars, and drops ticks outside', () => {
  const { d } = draw({ x: [{ field: 'm', zoom: true }], y: [{}] }, new Map([['x x', { from: 2, to: 5 }]]));
  const { area } = d.layout;
  const x = d.layout.x();
  const step = area.width / (3 + 0.2);
  assert.ok(Math.abs(x('Mar') - (area.x + step * (0.2 + 0.4))) < 1e-9, 'Mar is the first band, after one gap');
  assert.ok(x('Jan') < area.x && x('Jun') > area.x + area.width, 'Jan and Jun lie outside the area');
  const ticks = d.marks.flatMap((m) => (m.kind === 'text' && /^[A-Z][a-z]{2}$/.test(m.text) ? [m.text] : []));
  assert.deepEqual(ticks, ['Mar', 'Apr', 'May'], 'only the categories in view have labels');
  const clip = d.marks.find((m) => m.kind === 'clip');
  assert.ok(clip?.kind === 'clip' && clip.x === area.x && clip.width === area.width && clip.items.some((m) => m.kind === 'rect'), 'bars draw inside a clip of the area');
  assert.equal(drawPlot(prepare(bars as never, rows, { x: [{ field: 'm', zoom: true }], y: [{}] }, number, DEFAULT_PLOT_MESSAGES), size).marks.some((m) => m.kind === 'clip'), false, 'no clip without a view');
});

test('a view outside the extent moves into it, and a range of an axis without zoom is left out', () => {
  const p = prepare(bars as never, rows, { x: [{ field: 'm', zoom: true }], y: [{ id: 'y' }] }, number, DEFAULT_PLOT_MESSAGES);
  const views = viewsOf(p, [{ axis: 'x', from: 6, to: 10 }, { axis: 'y', from: 0, to: 5 }]);
  assert.deepEqual([...views.keys()], ['x x'], 'y has no zoom');
  assert.deepEqual(axis(drawPlot(p, { ...size, views })).view, { from: 4, to: 8 }, 'four categories ending at the last');
});

test('pan and edge drags keep whole categories, and a brush on a band axis snaps to whole categories', () => {
  const band = { ...axis(draw({ x: [{ field: 'm', zoom: true, brush: true }], y: [{}] }).d), view: { from: 2, to: 4 } };
  assert.deepEqual(panned(band, 1.4), { from: 3, to: 5 });
  assert.deepEqual(panned(band, -10), { from: 0, to: 2 }, 'stops at the start');
  assert.deepEqual(edged(band, 'to', 6.6), { from: 2, to: 7 });
  assert.deepEqual(brushOf(band, 1.3, 3.7), { from: 1, to: 4 }, 'from the start of the first category to the end of the last');
  assert.deepEqual(brushOf(band, 5.5, 5.9), { from: 5, to: 6 }, 'one category');
  assert.deepEqual(band.ends({ from: 1, to: 4 }), ['Feb', 'Apr']);
  assert.ok(Math.abs(band.at(band.px(2.5)) - 2.5) < 1e-9, 'px and at are inverses');
});

test('discard leaves rows outside the view out of the value axis domain and the table; keep leaves them in', () => {
  const axes = { x: [{ field: 'm', zoom: { filter: 'discard' } }], y: [{}] } as PlotAxes<never>;
  const p = prepare(bars as never, rows, axes, number, DEFAULT_PLOT_MESSAGES);
  const views = new Map([['x x', { from: 0, to: 3 }]]);
  const kept = inView(p, views, rows, axes)!;
  assert.deepEqual(kept.rows.map((r) => (r as Row).m), ['Jan', 'Feb', 'Mar']);
  const q = prepare(bars as never, kept.rows, kept.axes, number, DEFAULT_PLOT_MESSAGES);
  const d = drawPlot(q, { ...size, views, base: p });
  assert.deepEqual(axis(d).extent, { from: 0, to: 8 }, 'the axis keeps its eight categories');
  assert.deepEqual(axis(d).view, { from: 0, to: 3 });
  assert.equal(d.layout.y()(10), d.layout.area.y, 'the y axis ends at 10, over Feb\'s 9, not at Jun\'s 30');
  assert.deepEqual(tablesOf(d.shown, 'Chart', DEFAULT_PLOT_MESSAGES)[0]!.rows.length, 8, 'a wide table row per category');
  assert.deepEqual(d.shown[0]!.points.length, 3, 'three points on the keyboard path');
  const keep = { x: [{ field: 'm', zoom: true }], y: [{}] } as PlotAxes<never>;
  assert.equal(inView(prepare(bars as never, rows, keep, number, DEFAULT_PLOT_MESSAGES), views, rows, keep), undefined, 'keep reads every row');
});

test('a zoomed time axis draws over the view and a brush snaps to its tick cells', () => {
  const days = Array.from({ length: 10 }, (_, i) => ({ on: `2026-03-${String(i + 2).padStart(2, '0')}`, v: i }));
  const x = [timeAxis<(typeof days)[number]>({ time: keyField('on', isoDate), zone: 'UTC', zoom: true, brush: true })];
  const p = prepare([line<(typeof days)[number]>({ value: 'v' })] as never, days, { x, y: [{}] } as never, number, DEFAULT_PLOT_MESSAGES);
  const whole = axis(drawPlot(p, size));
  const from = Date.parse('2026-03-02T00:00Z');
  assert.deepEqual(whole.extent, { from, to: from + 10 * DAY });
  const view = { from: from + 2 * DAY, to: from + 4 * DAY };
  const d = drawPlot(p, { ...size, views: new Map([['x x', view]]) });
  assert.deepEqual(axis(d).view, view);
  assert.equal(d.layout.x()(view.from as WallTime), d.layout.area.x);
  const cell = axis(d).cell(view.from + 5 * 3_600_000);
  assert.ok(cell.from <= view.from + 5 * 3_600_000 && cell.to > view.from + 5 * 3_600_000 && cell.to - cell.from <= DAY, `the day cell holding the time: ${JSON.stringify(cell)}`);
});

test('the output scene draws the zoomed view, its series in a clip', () => {
  const font: Font = { bytes: new Uint8Array(), face: 0, name: 'Test', outline: 'glyf', unitsPerEm: 1000, ascent: 800, descent: -200, glyphCount: 96, glyph: (cp) => (cp >= 32 && cp < 127 ? cp - 31 : 0), advance: () => 560 };
  const axes = { x: [{ field: 'm', zoom: true }], y: [{}] } as PlotAxes<never>;
  const p = prepare(bars as never, rows, axes, number, DEFAULT_PLOT_MESSAGES);
  const views = viewsOf(p, [{ axis: 'x', from: 2, to: 5 }]);
  const state: PlotState = {
    ...{ width: 400, height: 200, rtl: false, name: 'Months', summary: 'Months', locale: 'en-US', root: undefined as never, legend: [] },
    draw: (m) => drawPlot(p, { width: 400, height: 200, rtl: false, measure: m, zoomAxes, views }),
    tables: () => [],
  };
  const items: SceneItem[] = [];
  const walk = (list: readonly SceneItem[]): void => list.forEach((i) => (items.push(i), 'items' in i && walk(i.items)));
  walk(stateScene(state, { fonts: [font], theme: 'default' }).items);
  const texts = items.flatMap((i) => (i.kind === 'text' ? [i.text] : []));
  assert.deepEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'].filter((m) => texts.includes(m)), ['Mar', 'Apr', 'May'], 'only the months in view have tick text');
  assert.ok(items.some((i) => i.kind === 'clip' && i.items.some((c) => c.kind === 'rect')), 'the bars are in a clip');
});

test('an axis with zoom or brush needs the plot option zoom: plotZoom(), checked before anything is mounted', () => {
  // read(), the first step of createPlot, throws before the container is touched past its document.
  const container = { ownerDocument: { defaultView: null } } as unknown as HTMLElement;
  for (const x of [{ field: 'm', zoom: true }, { field: 'm', brush: true }] as const)
    assert.throws(() => createPlot(container, { dataset: rows, series: bars, x: [x] }), /zoom: plotZoom\(\)/);
});
