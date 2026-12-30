import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { line } from '../../src/kinds/line.ts';
import { radar } from '../../src/kinds/radar.ts';
import type { Mark, Series } from '../../src/plot/draw.ts';
import { FADE, highlightOf, type PlotHighlightOptions } from '../../src/plot/highlight.ts';
import { pointFinder } from '../../src/plot/hit.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { polar } from '../../src/plot/shape.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (t: string): number => t.length * 6;
const rows = ['Mon', 'Tue', 'Wed', 'Thu'].map((day, i) => ({ day, a: i + 1, b: 2 * i + 1, c: 5 - i }));
const plotOf = (list: readonly Series<never>[], axes: PlotAxes<never>, rtl = false, r: readonly unknown[] = rows) => {
  const p = prepare(list, r, axes, number, DEFAULT_PLOT_MESSAGES);
  return { p, d: drawPlot(p, { width: 400, height: 200, rtl, measure }) };
};
const bars = (rtl = false) =>
  plotOf([bar({ value: 'a' }), bar({ value: 'b' }), bar({ value: 'c' })] as readonly Series<never>[], { x: [{ field: 'day' }] } as PlotAxes<never>, rtl);
const opts = (o: PlotHighlightOptions): Required<PlotHighlightOptions> => ({ scope: 'item', fade: 'none', axis: 'none', ...o });
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;
const ownerOf = (m: Mark): number | undefined => m.item?.series ?? m.series;

test('series scope fades every other series', () => {
  const { p, d } = bars();
  const l = highlightOf(p, d, { series: 1, index: 2 }, opts({ scope: 'series', fade: 'global' }), 400, measure);
  const layer = d.marks.slice(...d.layer);
  assert.equal(l.opacity.length, layer.length, 'one opacity per series layer mark');
  assert.deepEqual(
    layer.map((m, k) => [ownerOf(m), l.opacity[k]]),
    layer.map((m) => [ownerOf(m), ownerOf(m) === 1 ? undefined : FADE]),
    'the highlighted series keeps its own opacity and the other two fade',
  );
  assert.deepEqual([l.under, l.between, l.outline, l.over], [[], [], [], []], 'series scope draws no outline and no axis mark here');
  const cleared = highlightOf(p, d, null, opts({ scope: 'series', fade: 'global' }), 400, measure);
  assert.deepEqual(cleared.opacity, layer.map(() => undefined), 'no highlight gives every mark its own opacity back');
});

test('series fade dims the rest of the point series only, and item scope outlines the point mark', () => {
  const { p, d } = bars();
  const l = highlightOf(p, d, { series: 0, index: 1 }, opts({ fade: 'series' }), 400, measure);
  const layer = d.marks.slice(...d.layer);
  layer.forEach((m, k) => assert.equal(l.opacity[k], m.item?.series === 0 && m.item.index !== 1 ? FADE : undefined, `mark ${k}`));
  const own = layer.find((m) => m.item?.series === 0 && m.item.index === 1)!;
  assert.equal(l.outline.length, 1, 'one outline');
  assert.deepEqual(l.outline[0], { ...(own.kind === 'rect' ? { kind: 'rect', x: own.x, y: own.y, width: own.width, height: own.height } : {}), fill: 'none', stroke: 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))', strokeWidth: 2 }, 'the outline is the bar itself, stroked');
  assert.deepEqual(highlightOf(p, d, { series: 0, index: 9 }, opts({ fade: 'series' }), 400, measure).outline, [], 'a point the series lacks highlights nothing');
});

test('the axis band highlight covers the hovered category', () => {
  for (const rtl of [false, true]) {
    const { p, d } = bars(rtl);
    const x = d.layout.x();
    const step = x('Tue') - x('Mon');
    const l = highlightOf(p, d, { series: 2, index: 2 }, opts({ axis: 'band' }), 400, measure);
    const [band] = l.under;
    assert.ok(band?.kind === 'rect', 'one band under the grid');
    const left = rtl ? 400 - (x('Wed') + step / 2) : x('Wed') - step / 2;
    assert.deepEqual([band.x, band.width, band.y, band.height].map(r6), [left, step, d.layout.area.y, d.layout.area.height].map(r6), `${rtl ? 'rtl' : 'ltr'}: the band is the whole category step, full height`);
    const label = l.over.find((m) => m.kind === 'text');
    assert.ok(label?.kind === 'text');
    assert.equal(label.text, 'Wed', 'the axis names the category');
    assert.equal(label.x, rtl ? 400 - x('Wed') : x('Wed'), 'centered on the category');
    assert.ok(label.y > d.layout.area.y + d.layout.area.height, 'on the bottom axis, under the area');
  }
  const { p, d } = bars();
  const [rule] = highlightOf(p, d, { series: 0, index: 0 }, opts({ axis: 'line' }), 400, measure).between;
  assert.ok(rule?.kind === 'line');
  assert.deepEqual([rule.x1, rule.x2, rule.y1, rule.y2], [d.layout.x()('Mon'), d.layout.x()('Mon'), d.layout.area.y, d.layout.area.y + d.layout.area.height], 'the axis line runs through the category, above the series');
});

test('a line series is highlighted through its marks, and series fade reaches its path', () => {
  const { p, d } = plotOf([line({ value: 'a' }), line({ value: 'b' })] as readonly Series<never>[], { x: [{ field: 'day' }] } as PlotAxes<never>);
  const layer = d.marks.slice(...d.layer);
  const paths = layer.filter((m) => m.kind === 'path' && !m.item);
  assert.deepEqual(paths.map(ownerOf), [0, 1], 'each line path names its own series, though the last series draws them all');
  const l = highlightOf(p, d, { series: 0, index: 3 }, opts({ fade: 'global' }), 400, measure);
  layer.forEach((m, k) => assert.equal(l.opacity[k], ownerOf(m) === 0 && (!m.item || m.item.index === 3) ? undefined : FADE, `mark ${k}`));
  assert.equal(l.outline.length, 1, 'the point marker is outlined');
  assert.ok(l.outline[0]!.kind === 'path');

  // Too many points for marks: the point's box is outlined instead, as the keyboard cursor is.
  const many = Array.from({ length: 900 }, (_, i) => ({ t: i, v: i % 7 }));
  const s = plotOf([line({ value: 'v' })] as readonly Series<never>[], { x: [{ scale: 'linear', field: 't' }] } as PlotAxes<never>, false, many);
  const [ring] = highlightOf(s.p, s.d, { series: 0, index: 450 }, opts({}), 400, measure).outline;
  assert.deepEqual(ring, { kind: 'rect', ...s.d.shown[0]!.points.box(450), fill: 'none', stroke: 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))', strokeWidth: 2 });
});

test('a radar point highlights its spoke, as a line or as a band of its step', () => {
  const metrics = ['A', 'B', 'C', 'D'].map((metric, i) => ({ metric, a: 10 + i, b: 20 - i }));
  const axes = { rotation: [{ field: 'metric', scale: 'point' }] } as PlotAxes<never>;
  const { p, d } = plotOf([radar({ value: 'a' }), radar({ value: 'b' })] as readonly Series<never>[], axes, false, metrics);
  const { center, area } = d.layout;
  const [spoke] = highlightOf(p, d, { series: 1, index: 1 }, opts({ axis: 'line' }), 400, measure).between;
  const [x2, y2] = polar(center.x, center.y, area.width / 2, 90);
  assert.ok(spoke?.kind === 'line');
  assert.deepEqual([spoke.x1, spoke.y1], [center.x, center.y], 'from the center');
  assert.ok(Math.abs(spoke.x2 - x2) < 1e-9 && Math.abs(spoke.y2 - y2) < 1e-9, 'to the outer circle at metric B, 90 degrees');
  const [band] = highlightOf(p, d, { series: 1, index: 1 }, opts({ axis: 'band' }), 400, measure).under;
  assert.ok(band?.kind === 'path', 'a sector from 45 to 135 degrees');
  const [sx, sy] = polar(center.x, center.y, area.width / 2, 45);
  assert.ok(Math.abs((band.d[1] as number) - sx) < 1e-9 && Math.abs((band.d[2] as number) - sy) < 1e-9, 'it starts half a step before the spoke');
});

test('the pointer finds the bar under it, the polar point nearest its angle, and nothing off the marks', () => {
  const { p, d } = bars();
  const own = d.marks.slice(...d.layer).find((m) => m.item?.series === 1 && m.item.index === 3);
  assert.ok(own?.kind === 'rect');
  const find = pointFinder(p, d, 400);
  assert.deepEqual(find(own.x + own.width / 2, own.y + own.height / 2), { series: 1, index: 3 });
  assert.equal(find(1, 1), null);
  const metrics = ['A', 'B', 'C', 'D'].map((metric, i) => ({ metric, a: 10 + i }));
  const r = plotOf([radar({ value: 'a' })] as readonly Series<never>[], { rotation: [{ field: 'metric', scale: 'point' }] } as PlotAxes<never>, false, metrics);
  const [x, y] = polar(r.d.layout.center.x, r.d.layout.center.y, 30, 180);
  assert.deepEqual(pointFinder(r.p, r.d, 400)(x, y), { series: 0, index: 2 }, 'metric C, at 180 degrees');
});
