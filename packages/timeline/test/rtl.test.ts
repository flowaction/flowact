import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { fixedAxis } from '@flowact/virtual';
import {
  barsInView,
  dragStep,
  IDLE,
  indexItems,
  indexLinks,
  linksInView,
  minuteAt,
  nonWorkingRuns,
  scaleWidth,
  spanX,
  ticks,
  timeAt,
  timeScale,
  xOf,
  ZOOM_LEVELS,
  type DragConfig,
  type DragEvent,
  type DragState,
  type ItemAccess,
  type Link,
  type LinkItem,
  type ScaleOptions,
  type TickCell,
  type TimeScale,
} from '@flowact/timeline';
import { int, rng } from './rng.ts';

// 2026-11-02 is a Monday. Office hours 8-12, 13-17, Monday to Friday.
const at = (day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour, minute });
const office: DayHours = [
  [480, 720],
  [780, 1020],
];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });
const [hourZoom, dayZoom] = [ZOOM_LEVELS[0]!, ZOOM_LEVELS[1]!];

const pairs: Record<string, ScaleOptions> = {
  day: { start: at(2), end: at(16), zoom: dayZoom },
  'day, weekends hidden': { start: at(2), end: at(16), zoom: dayZoom, hideNonWorking: calendar },
  'hour, nights hidden': { start: at(2), end: at(5), zoom: hourZoom, hideNonWorking: calendar },
};
const both = (o: ScaleOptions): [TimeScale, TimeScale] => [timeScale(o), timeScale({ ...o, direction: 'rtl' })];
const mirrored = (scale: TimeScale, c: TickCell): TickCell => ({ ...c, x: scaleWidth(scale) - c.x - c.width });
/** Widths come from a different subtraction in rtl, so they agree to rounding, not bit for bit. */
const rounded = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_, n: unknown) => (typeof n === 'number' ? Math.round(n * 1e6) / 1e6 : n)));

test('rtl: time runs right to left; the scale starts at the right edge and ends at 0', () => {
  const [, rtl] = both(pairs.day!);
  assert.equal(scaleWidth(rtl), 14 * 40);
  assert.equal(xOf(rtl, at(2)), 560);
  assert.equal(xOf(rtl, at(3)), 520);
  assert.equal(xOf(rtl, at(16)), 0);
  assert.equal(timeAt(rtl, 520), at(3));
  assert.equal(timeAt(rtl, 519), at(3) + 36, 'left of x is later in rtl; 1 px is 36 minutes');
  assert.equal(timeAt(rtl, 521), at(3) - 36);
  assert.throws(() => timeScale({ ...pairs.day!, direction: 'right' as never }), RangeError);
});

test('rtl: x of a time is the ltr width minus its ltr x, with and without hidden spans', () => {
  const r = rng(29);
  for (const [name, o] of Object.entries(pairs)) {
    const [ltr, rtl] = both(o);
    assert.equal(scaleWidth(rtl), scaleWidth(ltr), name);
    assert.deepEqual(rtl.hidden, ltr.hidden, name);
    for (let i = 0; i < 500; i++) {
      const t = int(r, o.start, o.end);
      assert.equal(xOf(rtl, t), scaleWidth(ltr) - xOf(ltr, t), `${name} t=${t}`);
    }
  }
});

test('rtl: timeAt and minuteAt invert xOf; a hidden span folds to one x', () => {
  const r = rng(291);
  for (const [name, o] of Object.entries(pairs)) {
    const [ltr, rtl] = both(o);
    const w = scaleWidth(ltr);
    for (let i = 0; i < 500; i++) {
      const x = r() * w;
      assert.equal(timeAt(rtl, x), timeAt(ltr, w - x), `${name} x=${x}`);
      assert.equal(minuteAt(rtl, x), minuteAt(ltr, w - x), `${name} x=${x}`);
      const t = int(r, o.start, o.end - 1) as Minute;
      const hidden = (rtl.hidden ?? []).some((h) => h.start <= t && t < h.end);
      if (!hidden) assert.equal(timeAt(rtl, xOf(rtl, t)), t, `${name} t=${t}`);
      else assert.ok(!(rtl.hidden ?? []).some((h) => h.start <= timeAt(rtl, xOf(rtl, t)) && timeAt(rtl, xOf(rtl, t)) < h.end), `${name} hidden t=${t}`);
    }
  }
  const [, days] = both(pairs['day, weekends hidden']!);
  for (const t of [at(7), at(8, 12), at(9)]) assert.equal(xOf(days, t), xOf(days, at(9)));
  assert.equal(timeAt(days, xOf(days, at(9))), at(9));
});

test('rtl: header cells are the ltr cells mirrored, in time order, for a mirrored window', () => {
  const r = rng(292);
  for (const [name, o] of Object.entries(pairs)) {
    const [ltr, rtl] = both(o);
    const w = scaleWidth(ltr);
    for (let i = 0; i < 50; i++) {
      const left = r() * w;
      const right = left + r() * w;
      const want = ticks(ltr, left, right).map((row) => ({ ...row, cells: row.cells.map((c) => mirrored(ltr, c)) }));
      assert.deepEqual(rounded(ticks(rtl, w - right, w - left)), rounded(want), `${name} [${left}, ${right})`);
    }
    for (const c of ticks(rtl, 0, w).at(-1)!.cells) assert.deepEqual({ x: c.x, width: c.width }, spanX(rtl, c.start, c.end), name);
  }
});

test('rtl: non-working runs are the ltr runs mirrored', () => {
  const [ltr, rtl] = both(pairs.day!);
  const w = scaleWidth(ltr);
  const runs = nonWorkingRuns(rtl, calendar, 0, w);
  assert.deepEqual(rounded(runs), rounded(nonWorkingRuns(ltr, calendar, 0, w).map((c) => mirrored(ltr, c))));
  assert.deepEqual(runs.map((c) => [c.x, c.width]), [[w - 7 * 40, 80], [0, 80]]);
});

interface Item extends LinkItem {
  readonly id: string;
}
const access: ItemAccess<Item, string> = { id: (i) => i.id, start: (i) => i.start, end: (i) => i.end, row: (i) => i.row };

test('rtl: bars and link routes are the ltr ones mirrored; a bar x is its left edge', () => {
  const r = rng(293);
  const items: Item[] = Array.from({ length: 60 }, (_, i) => {
    const start = int(r, at(1), at(15)) as Minute;
    return { id: `i${i}`, start, end: (r() < 0.1 ? start : start + int(r, 1, 3 * 1440)) as Minute, row: int(r, 0, 9) };
  });
  const rowAxis = fixedAxis(10, 24);
  const byId = new Map(items.map((i) => [i.id, i]));
  const links: Link<string, string>[] = Array.from({ length: 40 }, (_, i) => ({ id: `l${i}`, source: `i${int(r, 0, 59)}`, target: `i${int(r, 0, 59)}`, type: (['FS', 'SS', 'FF', 'SF'] as const)[i % 4]! }));
  const linkIndex = indexLinks(links, (id) => byId.get(id)?.row ?? -1);
  for (const [name, o] of Object.entries(pairs)) {
    const [ltr, rtl] = both(o);
    const w = scaleWidth(ltr);
    const index = indexItems(items, access);
    for (let k = 0; k < 20; k++) {
      const left = r() * w;
      const right = left + r() * (w - left);
      const want = barsInView(index, ltr, rowAxis, { rows: { start: 0, end: 10 }, left, right }).map((b) => ({ ...b, x: w - b.x - b.width }));
      const got = barsInView(index, rtl, rowAxis, { rows: { start: 0, end: 10 }, left: w - right, right: w - left });
      assert.deepEqual(rounded(got), rounded(want), `${name} bars [${left}, ${right})`);
      for (const b of got) assert.equal(b.x, xOf(rtl, b.item.end), `${name} ${b.id} left edge is its end`);
    }
    const rows = { start: 0, end: 10 };
    const want = linksInView(linkIndex, rows, (id) => byId.get(id), ltr, rowAxis).map((l) => ({ ...l, points: l.points.map((p, i) => (i % 2 === 0 ? w - p : p)) }));
    const got = linksInView(linkIndex, rows, (id) => byId.get(id), rtl, rowAxis);
    assert.deepEqual(got, want, `${name} links`);
    for (const { link, points } of got.filter((l) => l.link.type === 'FS')) {
      assert.equal(points[0], xOf(rtl, byId.get(link.source)!.end), `${name} ${link.id} leaves the source end`);
      assert.equal(points.at(-2), xOf(rtl, byId.get(link.target)!.start), `${name} ${link.id} enters the target start`);
    }
  }
});

test('a milestone on either edge of the scale is in a frame over the whole scale, in both directions', () => {
  const o = pairs.day!;
  const items: Item[] = [
    { id: 'first', start: o.start, end: o.start, row: 0 },
    { id: 'last', start: o.end, end: o.end, row: 0 },
  ];
  for (const scale of both(o)) {
    const w = scaleWidth(scale);
    const got = barsInView(indexItems(items, access), scale, fixedAxis(1, 24), { rows: { start: 0, end: 1 }, left: 0, right: w }).map((b) => [b.id, b.x]);
    const rtl = scale.direction === 'rtl';
    assert.deepEqual(got, [['first', rtl ? w : 0], ['last', rtl ? 0 : w]], scale.direction ?? 'ltr');
  }
});

test('rtl: a mirrored pointer drag commits the same change as the ltr drag', () => {
  const [ltr, rtl] = both(pairs.day!);
  const w = scaleWidth(ltr);
  const grab = { mode: 'move', id: 'a', start: at(4), end: at(6), row: 0 } as const;
  const drag = (scale: TimeScale, x: (ltrX: number) => number): DragState<string> => {
    const config: DragConfig = { scale, snap: { unit: 'day' } };
    const x0 = xOf(ltr, at(4)) + 10;
    const events: DragEvent<string>[] = [
      { type: 'down', x: x(x0), y: 0, grab },
      { type: 'move', x: x(x0 + 85), y: 0 },
      { type: 'up', x: x(x0 + 85), y: 0 },
    ];
    return events.reduce((s, e) => dragStep(s, e, config), IDLE as DragState<string>);
  };
  const committed = drag(ltr, (x) => x);
  assert.equal(committed.kind, 'committed');
  assert.deepEqual(drag(rtl, (x) => w - x), committed);
});
