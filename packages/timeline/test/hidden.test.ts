import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { dragStep, IDLE, scaleWidth, ticks, timeAt, timeScale, xOf, ZOOM_LEVELS, type DragConfig, type DragEvent, type DragState, type ItemGrab, type TimeScale } from '@flowact/timeline';
import { int, rng } from './rng.ts';

// Hidden non-working time cases. 2026-11-02 is a Monday. Office hours 8-12, 13-17, Monday to Friday.
const at = (day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour, minute });
const office: DayHours = [
  [480, 720],
  [780, 1020],
];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });
const [hourZoom, dayZoom] = [ZOOM_LEVELS[0]!, ZOOM_LEVELS[1]!];
const days = timeScale({ start: at(2), end: at(16), zoom: dayZoom, hideNonWorking: calendar });
const hours = timeScale({ start: at(2), end: at(5), zoom: hourZoom, hideNonWorking: calendar });

const inside = (scale: TimeScale, t: number): boolean => (scale.hidden ?? []).some((h) => h.start <= t && t < h.end);

test('day zoom hides the weekend cells; the day row keeps the ten weekdays', () => {
  assert.deepEqual(days.hidden?.map((h) => [h.start, h.end]), [[at(7), at(9)], [at(14), at(16)]]);
  const cells = ticks(days, 0, scaleWidth(days)).at(-1)!.cells;
  assert.deepEqual(cells.map((c) => c.start), [2, 3, 4, 5, 6, 9, 10, 11, 12, 13].map((d) => at(d)));
  assert.ok(cells.every((c) => c.width === 40));
  assert.equal(scaleWidth(days), 400);
});

test('hour zoom hides nights and lunch; the day header is as wide as its visible hours', () => {
  const cells = ticks(hours, 0, scaleWidth(hours)).at(-1)!.cells.filter((c) => c.start < at(3));
  assert.deepEqual(cells.map((c) => (c.start - at(2)) / 60), [8, 9, 10, 11, 13, 14, 15, 16]);
  const daysRow = ticks(hours, 0, scaleWidth(hours))[0]!.cells;
  assert.deepEqual(daysRow.map((c) => c.width), [320, 320, 320]);
});

test('a time inside a hidden span sits at the x of the span end', () => {
  for (const t of [at(7), at(7, 10), at(8, 23), at(9)]) assert.equal(xOf(days, t), xOf(days, at(9)), `day ${t}`);
  assert.ok(xOf(days, at(6, 17)) < xOf(days, at(9)));
  for (const t of [at(3, 12), at(3, 12, 30), at(3, 13)]) assert.equal(xOf(hours, t), xOf(hours, at(3, 13)), `lunch ${t}`);
  for (const t of [at(3, 17), at(3, 20), at(4, 8)]) assert.equal(xOf(hours, t), xOf(hours, at(4, 8)), `night ${t}`);
});

test('timeAt gives no hidden time; the boundary x is the time after the span', () => {
  const edge = xOf(days, at(9));
  assert.equal(timeAt(days, edge), at(9));
  assert.ok(timeAt(days, edge - 1) < at(7));
  for (const scale of [days, hours]) {
    for (let x = 0; x < scaleWidth(scale); x += 0.25) {
      const t = timeAt(scale, x);
      assert.ok(!inside(scale, t), `x ${x} gave hidden ${t}`);
      assert.ok(xOf(scale, t) <= x && x < xOf(scale, t + 1), `x ${x} within its minute`);
    }
  }
});

test('a scale ending inside a hidden span ends at the last visible cell', () => {
  const s = timeScale({ start: at(2), end: at(8, 12), zoom: dayZoom, hideNonWorking: calendar });
  assert.equal(scaleWidth(s), xOf(s, at(7)));
  assert.equal(scaleWidth(s), 200);
});

const drag = (config: DragConfig, grab: ItemGrab<string>, dx: number): DragState<string> => {
  const x = xOf(config.scale, grab.mode === 'resize-end' ? grab.end : grab.start);
  const events: DragEvent<string>[] = [
    { type: 'down', x, y: 0, grab },
    { type: 'move', x: x + dx, y: 0 },
    { type: 'up', x: x + dx, y: 0 },
  ];
  return events.reduce((s, e) => dragStep(s, e, config), IDLE as DragState<string>);
};
const result = (s: DragState<string>): [Minute, Minute] => {
  assert.equal(s.kind, 'committed');
  const c = s.kind === 'committed' && s.change.kind === 'item' ? s.change : assert.fail('item change');
  return [c.start, c.end];
};
const byDay: DragConfig = { scale: days, snap: { unit: 'day' }, calendar };

test('moving a Friday bar by one visible cell lands on Monday, by two on Tuesday', () => {
  const c: ItemGrab<string> = { mode: 'move', id: 'C', start: at(6, 8), end: at(6, 17), row: 0 };
  assert.deepEqual(result(drag(byDay, c, 40)), [at(9, 8), at(9, 17)]);
  assert.deepEqual(result(drag(byDay, c, 80)), [at(10, 8), at(10, 17)]);
});

test('stretching a Thursday end by one visible cell ends Friday, by two Monday', () => {
  const t: ItemGrab<string> = { mode: 'resize-end', id: 'T', start: at(5, 8), end: at(5, 17), row: 0 };
  assert.deepEqual(result(drag(byDay, t, 40)), [at(5, 8), at(6, 17)]);
  assert.deepEqual(result(drag(byDay, t, 80)), [at(5, 8), at(9, 17)]);
});

test('hour zoom, two visible cells past lunch', () => {
  const l: ItemGrab<string> = { mode: 'move', id: 'L', start: at(3, 11), end: at(3, 14), row: 0 };
  assert.deepEqual(result(drag({ scale: hours, snap: { unit: 'hour' }, calendar }, l, 80)), [at(3, 14), at(3, 16)]);
});

test('an arrow key moves a bar the same with the scale hidden or not', () => {
  const plain = timeScale({ start: at(2), end: at(16), zoom: dayZoom });
  const c: ItemGrab<string> = { mode: 'move', id: 'C', start: at(6, 8), end: at(6, 17), row: 0 };
  const nudged = (scale: TimeScale) =>
    [{ type: 'grab', grab: c }, { type: 'key', key: 'ArrowRight' }, { type: 'key', key: 'Enter' }].reduce(
      (s, e) => dragStep(s, e as DragEvent<string>, { ...byDay, scale }),
      IDLE as DragState<string>,
    );
  assert.deepEqual(result(nudged(days)), result(nudged(plain)));
});

test('drag results never start or end inside a hidden span (property)', () => {
  const r = rng(16);
  for (const [scale, snap] of [[days, { unit: 'day' }], [hours, { unit: 'hour' }], [hours, undefined]] as const) {
    const config: DragConfig = { scale, calendar, ...(snap && { snap }) };
    for (let i = 0; i < 300; i++) {
      const start = calendar.next((scale.origin + int(r, 0, 3 * 1440)) as Minute);
      const grab: ItemGrab<string> = { mode: (['move', 'resize-start', 'resize-end'] as const)[int(r, 0, 2)]!, id: 'x', start, end: calendar.add(start, int(r, 60, 1200)), row: 0 };
      const s = drag(config, grab, int(r, -150, 300));
      if (s.kind !== 'committed') continue;
      const [a, b] = result(s);
      assert.ok(!inside(scale, a), `start ${a} hidden`);
      assert.ok(!(scale.hidden ?? []).some((h) => h.start < b && b < h.end), `end ${b} hidden`);
    }
  }
});

test('without hideNonWorking the scale has no hidden spans and stays linear', () => {
  const plain = timeScale({ start: at(2), end: at(16), zoom: dayZoom });
  assert.equal(plain.hidden, undefined);
  assert.equal(xOf(plain, at(9)), 7 * 40);
});
