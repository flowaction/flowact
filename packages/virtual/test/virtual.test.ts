import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COLUMN_OVERSCAN_PX,
  ROW_OVERSCAN_PX,
  axisExtent,
  createScrollAxis,
  fixedAxis,
  itemAt,
  itemStart,
  measuredAxis,
  mountIndices,
  moveFocus,
  resizeItem,
  type Axis,
  type IndexRange,
} from '@flowact/virtual';
// windowOf is internal to ScrollAxis and not part of the public surface.
import { windowOf } from '../src/virtual.ts';

// Deterministic PRNG so property failures reproduce.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: () => number, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1));

function randomAxis(r: () => number): { axis: Axis; sizes: number[] } {
  const count = int(r, 0, 10_000);
  if (r() < 0.4) {
    const size = int(r, 1, 80);
    return { axis: fixedAxis(count, size), sizes: Array.from({ length: count }, () => size) };
  }
  // Variable heights including zero-size items (collapsed rows).
  const sizes = Array.from({ length: count }, () => (r() < 0.05 ? 0 : int(r, 12, 240)));
  return { axis: measuredAxis(sizes), sizes };
}

// Reference implementation by linear scan.
function naiveItemAt(sizes: number[], px: number): number {
  if (!sizes.length) return 0;
  let start = 0;
  let found = -1;
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i] as number;
    if (start <= px && px < start + s) found = i;
    start += s;
    if (found >= 0) break;
  }
  if (found >= 0) return found;
  if (px < 0) return 0;
  // px at or past the extent: the last item whose start is <= px
  let last = 0;
  start = 0;
  for (let i = 0; i < sizes.length; i++) { if (start <= px) last = i; start += sizes[i] as number; }
  return last;
}

function assertCovers(axis: Axis, r: IndexRange, scroll: number, viewport: number, overscan: number, msg: string): void {
  const extent = axisExtent(axis);
  const top = Math.max(0, Math.min(scroll, extent));
  const bottom = Math.min(extent, scroll + viewport);
  assert.ok(r.start <= r.end && r.end <= axis.count, `${msg}: range ${r.start}..${r.end}`);
  if (bottom > top) {
    assert.ok(itemStart(axis, r.start) <= top, `${msg}: start item begins after viewport top`);
    assert.ok(itemStart(axis, r.end) >= bottom, `${msg}: end item begins before viewport bottom`);
  }
  // Tight: every mounted item intersects [scroll - overscan, scroll + viewport + overscan].
  const lo = Math.max(0, scroll - overscan);
  const hi = scroll + viewport + overscan;
  for (const i of [r.start, r.end - 1]) {
    if (i < r.start || i >= r.end) continue;
    assert.ok(itemStart(axis, i) < hi || itemStart(axis, i) === 0, `${msg}: item ${i} starts after the window`);
    assert.ok(itemStart(axis, i + 1) > lo || itemStart(axis, i + 1) === itemStart(axis, i), `${msg}: item ${i} ends before the window`);
  }
}

test('fixed axis basics', () => {
  const a = fixedAxis(10_000, 32);
  assert.equal(axisExtent(a), 320_000);
  assert.equal(itemStart(a, 3), 96);
  assert.equal(itemAt(a, 0), 0);
  assert.equal(itemAt(a, 31.9), 0);
  assert.equal(itemAt(a, 32), 1);
  assert.equal(itemAt(a, -50), 0);
  assert.equal(itemAt(a, 1e9), 9_999);
  assert.throws(() => fixedAxis(-1, 32), RangeError);
  assert.throws(() => fixedAxis(10, 0), RangeError);
  assert.deepEqual(windowOf(fixedAxis(0, 32), 0, 720, 400), { start: 0, end: 0 });
});

test('10,000 rows x 32px, 720px viewport, 400px overscan mount at most 49 rows at every scroll position', () => {
  const a = fixedAxis(10_000, 32);
  let max = 0;
  for (let scroll = 0; scroll <= axisExtent(a) - 720; scroll += 7) {
    const r = windowOf(a, scroll, 720, ROW_OVERSCAN_PX);
    assertCovers(a, r, scroll, 720, ROW_OVERSCAN_PX, `scroll ${scroll}`);
    max = Math.max(max, r.end - r.start);
  }
  assert.ok(max <= 49, `max mounted ${max}`);
  assert.equal(windowOf(a, 0, 720, ROW_OVERSCAN_PX).start, 0);
  assert.equal(windowOf(a, axisExtent(a) - 720, 720, ROW_OVERSCAN_PX).end, 10_000);
});

test('property: window covers the viewport and stays tight, fixed and variable heights', () => {
  const r = rng(7);
  for (let k = 0; k < 300; k++) {
    const { axis } = randomAxis(r);
    const extent = axisExtent(axis);
    const viewport = int(r, 0, 1200);
    const overscan = r() < 0.5 ? ROW_OVERSCAN_PX : COLUMN_OVERSCAN_PX;
    const scroll = r() < 0.1 ? -int(r, 0, 50) : r() * Math.max(extent - viewport, 0);
    assertCovers(axis, windowOf(axis, scroll, viewport, overscan), scroll, viewport, overscan, `case ${k}`);
  }
});

// Reference window by linear scan: start = item containing lo, end = number of items starting before hi.
function naiveWindow(sizes: number[], scroll: number, viewport: number, overscan: number): IndexRange {
  if (!sizes.length) return { start: 0, end: 0 };
  const extent = sizes.reduce((s, x) => s + x, 0);
  const lo = Math.min(Math.max(0, scroll - overscan), extent);
  const hi = Math.min(extent, Math.max(0, scroll + viewport + overscan));
  const start = naiveItemAt(sizes, lo);
  if (hi <= lo) return { start, end: start };
  let end = 0;
  let at = 0;
  for (const s of sizes) { if (at < hi) end++; at += s; }
  return { start, end };
}

test('property: window equals a linear-scan reference, including overscan on both sides', () => {
  const r = rng(13);
  for (let k = 0; k < 150; k++) {
    const { axis, sizes } = randomAxis(r);
    const viewport = int(r, 0, 1200);
    const overscan = int(r, 0, 600);
    const scroll = r() * (axisExtent(axis) + 100) - 50;
    assert.deepEqual(windowOf(axis, scroll, viewport, overscan), naiveWindow(sizes, scroll, viewport, overscan), `case ${k}`);
  }
});

test('property: window start and end never decrease as scroll increases', () => {
  const r = rng(11);
  for (let k = 0; k < 40; k++) {
    const { axis } = randomAxis(r);
    const viewport = int(r, 1, 1000);
    let prev: IndexRange = { start: 0, end: 0 };
    const step = Math.max(1, axisExtent(axis) / 500);
    for (let s = 0; s <= axisExtent(axis); s += step) {
      const w = windowOf(axis, s, viewport, ROW_OVERSCAN_PX);
      assert.ok(w.start >= prev.start && w.end >= prev.end, `case ${k} scroll ${s}`);
      prev = w;
    }
  }
});

test('property: measured itemAt matches a linear scan', () => {
  const r = rng(23);
  for (let k = 0; k < 60; k++) {
    const count = int(r, 1, 400);
    const sizes = Array.from({ length: count }, () => (r() < 0.1 ? 0 : int(r, 1, 100)));
    const axis = measuredAxis(sizes);
    for (let q = 0; q < 50; q++) {
      const px = r() * (axisExtent(axis) + 200) - 100;
      assert.equal(itemAt(axis, px), naiveItemAt(sizes, px), `case ${k} px ${px}`);
    }
  }
});

test('resizeItem: fixed stays fixed on equal size, turns measured on a different size, input untouched', () => {
  const a = fixedAxis(5, 10);
  assert.equal(resizeItem(a, 2, 10), a);
  const b = resizeItem(a, 2, 25);
  assert.equal(b.kind, 'measured');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => itemStart(b, i)), [0, 10, 20, 45, 55, 65]);
  assert.equal(a.kind, 'fixed');
  const c = resizeItem(b, 0, 0);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => itemStart(c, i)), [0, 0, 10, 35, 45, 55]);
  assert.equal(itemStart(b, 1), 10);
  assert.throws(() => resizeItem(a, 5, 10), RangeError);
});

test('property: repeated resizes equal a fresh measured axis', () => {
  const r = rng(31);
  const sizes = Array.from({ length: 2_000 }, () => 32);
  let axis: Axis = fixedAxis(2_000, 32);
  for (let k = 0; k < 200; k++) {
    const i = int(r, 0, 1_999);
    const s = int(r, 0, 120);
    sizes[i] = s;
    axis = resizeItem(axis, i, s);
  }
  const fresh = measuredAxis(sizes);
  for (let i = 0; i <= 2_000; i += 13) assert.equal(itemStart(axis, i), itemStart(fresh, i));
  assert.equal(axisExtent(axis), axisExtent(fresh));
});

test('mountIndices keeps focused and editing rows outside the window, sorted and unique', () => {
  assert.deepEqual(mountIndices({ start: 10, end: 13 }, []), [10, 11, 12]);
  assert.deepEqual(mountIndices({ start: 10, end: 13 }, [11, 500, 2, 500, -1, 1.5]), [2, 10, 11, 12, 500]);
});

test('ScrollAxis notifies only when the index window changes', () => {
  const sa = createScrollAxis(fixedAxis(10_000, 32), ROW_OVERSCAN_PX);
  let calls = 0;
  const off = sa.subscribe(() => { calls++; });
  sa.setViewport(720);
  assert.equal(calls, 1);
  const ranges = new Set<string>();
  let expected = 0;
  let prev = `${sa.range().start}:${sa.range().end}`;
  for (let px = 0; px <= 3_200; px++) {
    sa.setScroll(px);
    const now = `${sa.range().start}:${sa.range().end}`;
    if (now !== prev) expected++;
    ranges.add(now);
    prev = now;
  }
  assert.equal(calls, 1 + expected);
  assert.ok(expected < 3_200 / 10, `notified ${expected} times for 3,200 px`);
  sa.setScroll(3_200);
  assert.equal(calls, 1 + expected, 'same scroll does not notify');
  sa.setAxis(resizeItem(sa.axis, 100, 64));
  assert.equal(calls, 2 + expected, 'a new axis notifies even when the range is the same');
  off();
  sa.setScroll(0);
  assert.equal(calls, 2 + expected, 'unsubscribed');
});

test('moveFocus follows the APG grid model and clamps at edges', () => {
  const dims = { rows: 100, cols: 5, pageRows: 20 };
  const f = { row: 10, col: 2 };
  assert.deepEqual(moveFocus(f, 'ArrowUp', dims), { row: 9, col: 2 });
  assert.deepEqual(moveFocus(f, 'ArrowDown', dims), { row: 11, col: 2 });
  assert.deepEqual(moveFocus(f, 'ArrowLeft', dims), { row: 10, col: 1 });
  assert.deepEqual(moveFocus(f, 'ArrowRight', dims), { row: 10, col: 3 });
  assert.deepEqual(moveFocus(f, 'Home', dims), { row: 10, col: 0 });
  assert.deepEqual(moveFocus(f, 'End', dims), { row: 10, col: 4 });
  assert.deepEqual(moveFocus(f, 'PageUp', dims), { row: 0, col: 2 });
  assert.deepEqual(moveFocus(f, 'PageDown', dims), { row: 30, col: 2 });
  assert.deepEqual(moveFocus(f, 'CtrlHome', dims), { row: 0, col: 0 });
  assert.deepEqual(moveFocus(f, 'CtrlEnd', dims), { row: 99, col: 4 });
  assert.deepEqual(moveFocus({ row: 0, col: 0 }, 'ArrowUp', dims), { row: 0, col: 0 });
  assert.deepEqual(moveFocus({ row: 99, col: 4 }, 'ArrowRight', dims), { row: 99, col: 4 });
  assert.deepEqual(moveFocus(f, 'ArrowDown', { rows: 0, cols: 5, pageRows: 20 }), f);
});

test('setScroll and setViewport refuse NaN with a RangeError and keep the last range', () => {
  const sa = createScrollAxis(fixedAxis(1000, 32), ROW_OVERSCAN_PX);
  sa.setViewport(640);
  sa.setScroll(3_200);
  const range = sa.range();
  assert.throws(() => sa.setScroll(Number.NaN), RangeError);
  assert.throws(() => sa.setViewport(Number.NaN), RangeError);
  assert.deepEqual(sa.range(), range);
  assert.equal(sa.scroll, 3_200);
  assert.equal(sa.viewport, 640);
});
