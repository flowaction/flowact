import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, type Minute } from '@flowact/scheduling';
import { measuredAxis } from '@flowact/virtual';
import { indexLinks, LINK_SEP_PX, LINK_STUB_PX, linksInView, routeLink, routeLinks, spreadRuns, timeScale, xOf, ZOOM_LEVELS, type Link, type LinkEnd, type LinkType } from '@flowact/timeline';
import { int, rng } from './rng.ts';

const TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

function checkRoute(type: LinkType, from: LinkEnd, to: LinkEnd, points: readonly number[], label: string) {
  assert.equal(points.length % 2, 0);
  const fromEnd = type[0] === 'F';
  const toEnd = type[1] === 'F';
  const n = points.length;
  assert.deepEqual([points[0], points[1]], [fromEnd ? from.x + from.width : from.x, from.rowTop + from.rowHeight / 2], `${label}: source anchor`);
  assert.deepEqual([points[n - 2], points[n - 1]], [toEnd ? to.x + to.width : to.x, to.rowTop + to.rowHeight / 2], `${label}: target anchor`);
  for (let i = 2; i < n; i += 2) {
    assert.ok(points[i] === points[i - 2] || points[i + 1] === points[i - 1], `${label}: segment ${i / 2} is diagonal`);
  }
  // The route leaves outward from the source edge and enters the target from outside its edge.
  const out = fromEnd ? 1 : -1;
  const into = toEnd ? 1 : -1;
  assert.equal(points[1], points[3], `${label}: first segment horizontal`);
  assert.ok((points[2]! - points[0]!) * out > 0, `${label}: first segment goes outward`);
  assert.equal(points[n - 1], points[n - 3], `${label}: last segment horizontal`);
  assert.ok((points[n - 4]! - points[n - 2]!) * into > 0, `${label}: last segment comes from outside the target edge`);
}

test('routes start and end on the bar edges each link type names, and are orthogonal (property)', () => {
  const r = rng(21);
  for (let k = 0; k < 4000; k++) {
    const type = TYPES[k % 4]!;
    const end = (): LinkEnd => ({ x: int(r, 0, 400), width: r() < 0.1 ? 0 : int(r, 1, 200), rowTop: int(r, 0, 10) * 30, rowHeight: 30 });
    const from = end();
    const to = end();
    checkRoute(type, from, to, routeLink(type, from, to), `case ${k} ${type}`);
  }
});

test('FS elbows: a forward link drops straight down; a backward one runs back along the row gap', () => {
  const a = { x: 0, width: 100, rowTop: 0, rowHeight: 40 };
  assert.deepEqual(routeLink('FS', a, { x: 200, width: 50, rowTop: 80, rowHeight: 40 }), [100, 20, 110, 20, 110, 100, 200, 100]);
  assert.deepEqual(routeLink('FS', a, { x: 50, width: 50, rowTop: 80, rowHeight: 40 }), [100, 20, 110, 20, 110, 40, 40, 40, 40, 100, 50, 100]);
  assert.deepEqual(routeLink('FS', { ...a, rowTop: 80 }, { x: 50, width: 50, rowTop: 0, rowHeight: 40 }), [100, 100, 110, 100, 110, 80, 40, 80, 40, 20, 50, 20], 'upward link uses the gap above the source');
  assert.equal(LINK_STUB_PX, 10);
});

test('gaps: only stubs run along row middles; longer runs lie on the target row edge facing the source (property)', () => {
  const r = rng(23);
  for (let k = 0; k < 4000; k++) {
    const type = TYPES[k % 4]!;
    const end = (): LinkEnd => ({ x: int(r, 0, 400), width: r() < 0.1 ? 0 : int(r, 1, 200), rowTop: int(r, 0, 4) * 30, rowHeight: 30 });
    const from = end();
    const to = end();
    const p = routeLink(type, from, to, LINK_STUB_PX, true);
    const label = `case ${k} ${type}`;
    checkRoute(type, from, to, p, label);
    const n = p.length;
    if (n === 4) {
      assert.ok(from.rowTop === to.rowTop && Math.abs(p[2]! - p[0]!) <= 2 * LINK_STUB_PX, `${label}: a straight route joins near bars of one row`);
      continue;
    }
    assert.ok(Math.abs(p[2]! - p[0]!) === LINK_STUB_PX && Math.abs(p[n - 2]! - p[n - 4]!) === LINK_STUB_PX, `${label}: stubs`);
    for (let i = 4; i < n - 4; i += 2) {
      if (p[i + 1] !== p[i + 3]) continue;
      assert.ok(p[i + 1] === to.rowTop || p[i + 1] === to.rowTop + to.rowHeight, `${label}: run ${i / 2} on a row edge`);
    }
  }
});

test('gaps: a link into a lower row runs along the gap above the target row', () => {
  const a = { x: 0, width: 100, rowTop: 0, rowHeight: 24 };
  assert.deepEqual(routeLink('FS', a, { x: 300, width: 50, rowTop: 48, rowHeight: 24 }, 10, true), [100, 12, 110, 12, 110, 48, 290, 48, 290, 60, 300, 60]);
  assert.deepEqual(routeLink('FS', a, { x: 104, width: 50, rowTop: 0, rowHeight: 24 }, 10, true), [100, 12, 104, 12], 'near bars of one row: one segment');
  assert.deepEqual(routeLink('FS', a, { x: 300, width: 50, rowTop: 0, rowHeight: 24 }, 10, true), [100, 12, 110, 12, 110, 24, 290, 24, 290, 12, 300, 12], 'far bars of one row: the gap below');
});

test('spreadRuns parts vertical runs of different bar ends and keeps a fan out of one end together', () => {
  // Two sources end at x 100 and 101; each drops at its stub. The fan out of the first shares a trunk.
  const a1 = routeLink('FS', { x: 0, width: 100, rowTop: 0, rowHeight: 30 }, { x: 200, width: 50, rowTop: 90, rowHeight: 30 });
  const a2 = routeLink('FS', { x: 0, width: 100, rowTop: 0, rowHeight: 30 }, { x: 300, width: 50, rowTop: 150, rowHeight: 30 });
  const b = routeLink('FS', { x: 0, width: 101, rowTop: 30, rowHeight: 30 }, { x: 250, width: 50, rowTop: 120, rowHeight: 30 });
  const before = [a1, a2, b].map((p) => [...p]);
  spreadRuns([a1, a2, b]);
  assert.equal(a1[2], a2[2], 'one trunk');
  assert.ok(Math.abs(b[2]! - a1[2]!) >= LINK_SEP_PX, 'runs of different ends are apart');
  assert.ok(b[2]! > 111, 'the run moved away from its own source');
  [a1, a2, b].forEach((p, i) => {
    assert.deepEqual([p[0], p[1], p.at(-2), p.at(-1)], [before[i]![0], before[i]![1], before[i]!.at(-2), before[i]!.at(-1)], 'anchors stay');
    for (let k = 2; k < p.length; k += 2) assert.ok(p[k] === p[k - 2] || p[k + 1] === p[k - 1], 'orthogonal');
  });
  const tight = routeLink('FS', { x: 0, width: 101, rowTop: 30, rowHeight: 30 }, { x: 125, width: 50, rowTop: 120, rowHeight: 30 });
  const keep = [...tight];
  spreadRuns([routeLink('FS', { x: 0, width: 100, rowTop: 0, rowHeight: 30 }, { x: 200, width: 50, rowTop: 90, rowHeight: 30 }), tight]);
  assert.deepEqual(tight, keep, 'no room before the target stub: the run stays');
});

test('the link index returns exactly the links whose row span meets the visible rows (oracle)', () => {
  const r = rng(22);
  for (let k = 0; k < 300; k++) {
    const rows = int(r, 1, 200);
    const items = int(r, 1, 250);
    const rowOf = Array.from({ length: items }, () => (r() < 0.1 ? -1 : int(r, 0, rows - 1)));
    const links: Link<number, number>[] = Array.from({ length: int(r, 0, 300) }, (_, id) => ({ id, source: int(r, 0, items - 1), target: int(r, 0, items - 1), type: TYPES[int(r, 0, 3)]! }));
    const index = indexLinks(links, (i: number) => rowOf[i]!);
    const window = { start: int(r, 0, rows), end: int(r, 0, rows + 1) };
    const expected = links.filter((l) => {
      const a = rowOf[l.source]!;
      const b = rowOf[l.target]!;
      return a >= 0 && b >= 0 && Math.min(a, b) < window.end && Math.max(a, b) >= window.start && window.end > window.start;
    });
    assert.deepEqual(index.query(window).map((l) => l.id).sort((x, y) => x - y), expected.map((l) => l.id), `seed 22 case ${k}`);
  }
});

test('linksInView routes the links touching the rows from item times and the row axis', () => {
  const origin = minuteFromCivil({ year: 2026, month: 3, day: 2 });
  const scale = timeScale({ start: origin, end: (origin + 30 * 1440) as Minute, zoom: ZOOM_LEVELS[1]! });
  const axis = measuredAxis([30, 50, 30, 30]);
  const items = new Map([
    ['a', { start: origin, end: (origin + 2 * 1440) as Minute, row: 0 }],
    ['b', { start: (origin + 3 * 1440) as Minute, end: (origin + 4 * 1440) as Minute, row: 3 }],
    ['c', { start: (origin + 1440) as Minute, end: (origin + 1440) as Minute, row: 1 }],
  ]);
  const links: Link<string, string>[] = [
    { id: 'ab', source: 'a', target: 'b', type: 'FS' },
    { id: 'ac', source: 'a', target: 'c', type: 'SS' },
    { id: 'gone', source: 'a', target: 'missing', type: 'FF' },
  ];
  const rowOf = (id: string) => items.get(id)?.row ?? -1;
  const index = indexLinks(links, rowOf);
  assert.equal(index.size, 2);
  const routed = linksInView(index, { start: 2, end: 3 }, (id) => items.get(id), scale, axis);
  assert.deepEqual(routed.map((l) => l.link.id), ['ab'], 'a link passing through row 2 is in view; a-c is not');
  const [ab] = routed;
  assert.deepEqual([ab!.points[0], ab!.points[1]], [xOf(scale, (origin + 2 * 1440) as Minute), 15]);
  assert.deepEqual(ab!.points.slice(-2), [xOf(scale, (origin + 3 * 1440) as Minute), 110 + 15]);
});

test('routeLinks spreads the whole chart once, so a view or page cut of it keeps each run where the full chart puts it', () => {
  const origin = minuteFromCivil({ year: 2026, month: 3, day: 2 });
  const day = (d: number) => (origin + d * 1440) as Minute;
  const axis = measuredAxis(Array.from({ length: 12 }, () => 30));
  // Bars ending on one day: their FS runs into later rows would stack on one x.
  const items = new Map<string, { start: Minute; end: Minute; row: number; reach?: number }>([
    ['a', { start: day(0), end: day(2), row: 0 }],
    ['b', { start: day(1), end: day(2), row: 1 }],
    ['c', { start: day(0), end: day(2), row: 2 }],
    ['x', { start: day(4), end: day(5), row: 8 }],
    ['y', { start: day(4), end: day(5), row: 9 }],
    ['z', { start: day(4), end: day(5), row: 10 }],
    ['m', { start: day(4), end: day(4), row: 11, reach: 7 }],
  ]);
  const links: Link<string, string>[] = [
    { id: 'ax', source: 'a', target: 'x', type: 'FS' },
    { id: 'by', source: 'b', target: 'y', type: 'FS' },
    { id: 'cz', source: 'c', target: 'z', type: 'FS' },
    { id: 'cm', source: 'c', target: 'm', type: 'FS' },
  ];
  const itemOf = (id: string) => items.get(id);
  const ltr = timeScale({ start: origin, end: day(30), zoom: ZOOM_LEVELS[1]! });
  const all = routeLinks(links, itemOf, ltr, axis);
  const runs = [...all.values()].map((p) => p[2]);
  assert.equal(new Set(runs).size, 3, 'runs of different bar ends are parted; c fans out on one run');
  const spread = links.map((l) => routeLink(l.type, ...([l.source, l.target].map((id) => {
    const it = items.get(id)!;
    const x = xOf(ltr, it.start) - (it.reach ?? 0);
    return { x, width: xOf(ltr, it.end) + (it.reach ?? 0) - x, rowTop: it.row * 30, rowHeight: 30 };
  }) as [LinkEnd, LinkEnd])));
  spreadRuns(spread);
  assert.deepEqual([...all.values()], spread, 'routeLink from the item boxes, then spreadRuns over all of them');
  const index = indexLinks(links, (id) => items.get(id)?.row ?? -1);
  for (const rows of [{ start: 0, end: 3 }, { start: 8, end: 12 }, { start: 9, end: 10 }]) {
    for (const l of index.query(rows)) assert.deepEqual(all.get(l), routeLinks(links, itemOf, ltr, axis).get(l), `rows ${rows.start}-${rows.end}: ${l.id}`);
  }
  assert.equal(all.get(links[3]!)!.at(-2), xOf(ltr, day(4)) - 7, 'a mark with reach is entered at its edge, not its time');
  const rtl = routeLinks(links, itemOf, timeScale({ start: origin, end: day(30), zoom: ZOOM_LEVELS[1]!, direction: 'rtl' }), axis);
  const width = xOf(ltr, day(30));
  for (const l of links) assert.deepEqual(rtl.get(l), all.get(l)!.map((v, k) => (k % 2 === 0 ? width - v : v)), `rtl mirrors ${l.id}`);
});
