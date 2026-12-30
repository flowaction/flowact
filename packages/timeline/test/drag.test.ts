import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { dragStep, IDLE, timeScale, xOf, ZOOM_LEVELS, type DragConfig, type DragEvent, type DragState, type Grab, type ItemGrab } from '@flowact/timeline';
import { int, rng } from './rng.ts';

const at = (month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2024, month, day, hour, minute });
// 2024-01-01 is a Monday. Day zoom: 40 px per day.
const scale = timeScale({ start: at(1, 1), end: at(4, 1), zoom: ZOOM_LEVELS[1]! });
const pxPerDay = 40;
const office: DayHours = [
  [480, 720],
  [780, 1020],
];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });

const bar: ItemGrab<string> = { mode: 'move', id: 'a', start: at(1, 8), end: at(1, 10), row: 2 };
const grabX = xOf(scale, at(1, 8)) + 10;
const down = (grab: Grab<string> = bar, x = grabX, y = 5): DragEvent<string> => ({ type: 'down', x, y, grab });
const config: DragConfig = { scale, snap: { unit: 'day' } };

function run(events: readonly DragEvent<string>[], cfg: DragConfig = config, from: DragState<string> = IDLE): DragState<string> {
  return events.reduce((s, e) => dragStep(s, e, cfg), from);
}

const states: Record<string, DragState<string>> = {
  idle: IDLE,
  pending: run([down()]),
  dragging: run([down(), { type: 'move', x: grabX + pxPerDay, y: 5 }]),
  'dragging (keyboard)': run([{ type: 'grab', grab: bar }]),
  cancelled: run([down(), { type: 'move', x: grabX + pxPerDay, y: 5 }, { type: 'key', key: 'Escape' }]),
  committed: run([down(), { type: 'move', x: grabX + pxPerDay, y: 5 }, { type: 'up', x: grabX + pxPerDay, y: 5 }]),
};

const events: Record<string, DragEvent<string>> = {
  down: down(),
  grab: { type: 'grab', grab: bar },
  'move under threshold': { type: 'move', x: grabX + 2, y: 6 },
  'move past threshold': { type: 'move', x: grabX + 2 * pxPerDay, y: 5 },
  'up at grab point': { type: 'up', x: grabX, y: 5 },
  'up moved': { type: 'up', x: grabX + 2 * pxPerDay, y: 5 },
  Escape: { type: 'key', key: 'Escape' },
  Enter: { type: 'key', key: 'Enter' },
  ArrowRight: { type: 'key', key: 'ArrowRight' },
  cancel: { type: 'cancel' },
};

/** Expected state kind for each state x event. `=` means the state object is returned unchanged. */
const table: Record<string, Record<string, string>> = {
  idle: { down: 'pending', grab: 'dragging', 'move under threshold': '=', 'move past threshold': '=', 'up at grab point': '=', 'up moved': '=', Escape: '=', Enter: '=', ArrowRight: '=', cancel: '=' },
  pending: { down: '=', grab: '=', 'move under threshold': '=', 'move past threshold': 'dragging', 'up at grab point': 'idle', 'up moved': 'idle', Escape: 'cancelled', Enter: '=', ArrowRight: '=', cancel: 'cancelled' },
  dragging: { down: '=', grab: '=', 'move under threshold': 'dragging', 'move past threshold': 'dragging', 'up at grab point': 'cancelled', 'up moved': 'committed', Escape: 'cancelled', Enter: 'committed', ArrowRight: 'dragging', cancel: 'cancelled' },
  'dragging (keyboard)': { down: '=', grab: '=', 'move under threshold': '=', 'move past threshold': '=', 'up at grab point': '=', 'up moved': '=', Escape: 'cancelled', Enter: 'cancelled', ArrowRight: 'dragging', cancel: 'cancelled' },
  cancelled: { down: 'pending', grab: 'dragging', 'move under threshold': '=', 'move past threshold': '=', 'up at grab point': '=', 'up moved': '=', Escape: '=', Enter: '=', ArrowRight: '=', cancel: '=' },
  committed: { down: 'pending', grab: 'dragging', 'move under threshold': '=', 'move past threshold': '=', 'up at grab point': '=', 'up moved': '=', Escape: '=', Enter: '=', ArrowRight: '=', cancel: '=' },
};

test('state machine: every state x event (table)', () => {
  assert.deepEqual(Object.keys(table), Object.keys(states));
  for (const [s, row] of Object.entries(table)) {
    assert.deepEqual(Object.keys(row), Object.keys(events), `${s}: table row lists every event`);
    for (const [e, expected] of Object.entries(row)) {
      const before = states[s]!;
      const after = dragStep(before, events[e]!, config);
      if (expected === '=') assert.equal(after, before, `${s} x ${e}: unchanged`);
      else assert.equal(after.kind, expected, `${s} x ${e}`);
    }
  }
});

test('commit carries a plain change; the dragged state never writes anywhere', () => {
  const s = states.committed!;
  assert.equal(s.kind, 'committed');
  assert.deepEqual(s.kind === 'committed' && s.change, { kind: 'item', mode: 'move', id: 'a', start: at(1, 9), end: at(1, 11), row: 2 });
  const enter = run([{ type: 'key', key: 'ArrowRight' }, { type: 'key', key: 'ArrowRight' }, { type: 'key', key: 'Enter' }], config, states['dragging (keyboard)']);
  assert.deepEqual(enter.kind === 'committed' && enter.change, { kind: 'item', mode: 'move', id: 'a', start: at(1, 10), end: at(1, 12), row: 2 });
});

test('a press under the threshold never becomes a drag (property)', () => {
  const r = rng(41);
  for (let k = 0; k < 500; k++) {
    const threshold = int(r, 1, 10);
    const cfg = { ...config, threshold };
    let s = run([down()], cfg);
    for (let i = 0; i < int(r, 0, 20); i++) {
      const a = r() * 2 * Math.PI;
      const d = r() * threshold * 0.999;
      s = dragStep(s, { type: 'move', x: grabX + Math.cos(a) * d, y: 5 + Math.sin(a) * d }, cfg);
      assert.equal(s.kind, 'pending', `case ${k}`);
    }
    assert.equal(dragStep(s, { type: 'up', x: grabX + 3 * pxPerDay, y: 5 }, cfg).kind, 'idle', `case ${k}: a click`);
  }
});

test('Escape cancels from every active state, for every mode', () => {
  const grabs: Grab<string>[] = [bar, { ...bar, mode: 'resize-start' }, { ...bar, mode: 'resize-end' }, { mode: 'link', id: 'a', side: 'end' }];
  for (const grab of grabs) {
    for (const path of [[down(grab)], [down(grab), { type: 'move', x: grabX + 100, y: 40 } as const]]) {
      const active = run(path);
      assert.ok(active.kind === 'pending' || active.kind === 'dragging');
      const after = dragStep(active, { type: 'key', key: 'Escape' }, config);
      assert.deepEqual(after, { kind: 'cancelled', grab }, `${grab.mode} from ${active.kind}`);
    }
  }
});

/** Press at `grabX` and move by `dx`. Previews follow the pointer delta, not its absolute position. */
const dragTo = (grab: Grab<string>, dx: number, cfg: DragConfig, extra: Partial<{ row: number }> = {}) => {
  const s = run([down(grab), { type: 'move', x: grabX + dx, y: 50, ...extra }], cfg);
  assert.equal(s.kind, 'dragging');
  return s.kind === 'dragging' ? s.preview : null;
};

test('previews snap to the unit: move keeps the duration, resize stops at the other edge', () => {
  const hourly: DragConfig = { scale, snap: { unit: 'hour', step: 6 } };
  const day = pxPerDay;
  assert.deepEqual(dragTo(bar, 1.4 * day, config), { kind: 'item', start: at(1, 9), end: at(1, 11), row: 2 }, '1.4 days rounds to 1');
  assert.deepEqual(dragTo(bar, 1.6 * day, config), { kind: 'item', start: at(1, 10), end: at(1, 12), row: 2 });
  assert.deepEqual(dragTo(bar, 0.3 * day, hourly), { kind: 'item', start: at(1, 8, 6), end: at(1, 10, 6), row: 2 }, '7.2 hours rounds to 6');
  assert.deepEqual(dragTo({ ...bar, mode: 'resize-end' }, 3 * day + 3, config), { kind: 'item', start: at(1, 8), end: at(1, 13), row: 2 });
  assert.deepEqual(dragTo({ ...bar, mode: 'resize-end' }, -8 * day, config), { kind: 'item', start: at(1, 8), end: at(1, 8), row: 2 }, 'end stops at start');
  assert.deepEqual(dragTo({ ...bar, mode: 'resize-start' }, 5 * day, config), { kind: 'item', start: at(1, 10), end: at(1, 10), row: 2 }, 'start stops at end');
  assert.deepEqual(dragTo(bar, day, config, { row: 7 }), { kind: 'item', start: at(1, 9), end: at(1, 11), row: 7 }, 'move takes the row under the pointer');
  assert.deepEqual(dragTo({ ...bar, mode: 'resize-end' }, 2 * day, config, { row: 7 }), { kind: 'item', start: at(1, 8), end: at(1, 12), row: 2 }, 'resize keeps the row');
  assert.deepEqual(dragTo(bar, 7, { scale }), { kind: 'item', start: (at(1, 8) + 252) as Minute, end: (at(1, 10) + 252) as Minute, row: 2 }, 'no snap: whole minutes');
});

test('working time: a start snaps forward, an end back, and a move keeps the working duration', () => {
  const cfg: DragConfig = { scale, snap: { unit: 'hour' }, calendar };
  const task: Grab<string> = { mode: 'move', id: 'a', start: at(1, 10, 8), end: at(1, 10, 17), row: 0 };
  const hour = pxPerDay / 24;
  // Wed 8:00-17:00 (8 working hours) dragged by 2 days and 1 hour lands Friday 9:00 and runs into Monday.
  assert.deepEqual(dragTo(task, 2 * pxPerDay + hour, cfg), { kind: 'item', start: at(1, 12, 9), end: at(1, 15, 9), row: 0 });
  // Dropped on Saturday: the start moves to Monday 8:00.
  assert.deepEqual(dragTo(task, 3 * pxPerDay, cfg), { kind: 'item', start: at(1, 15, 8), end: at(1, 15, 17), row: 0 });
  // Lunch: a start at 12:00 moves to 13:00 and 8 working hours end Thursday 12:00; an end at 13:00 moves back to 12:00.
  assert.deepEqual(dragTo(task, 4 * hour, cfg), { kind: 'item', start: at(1, 10, 13), end: at(1, 11, 12), row: 0 });
  assert.deepEqual(dragTo({ ...task, mode: 'resize-end' }, -4 * hour, cfg), { kind: 'item', start: at(1, 10, 8), end: at(1, 10, 12), row: 0 });
  assert.deepEqual(dragTo({ ...task, mode: 'resize-start' }, 4 * hour, cfg), { kind: 'item', start: at(1, 10, 13), end: at(1, 10, 17), row: 0 });
  for (let k = 0, r = rng(42); k < 300; k++) {
    const mode = (['move', 'resize-start', 'resize-end'] as const)[k % 3]!;
    const p = dragTo({ ...task, mode }, (r() - 0.3) * 20 * pxPerDay, cfg);
    assert.ok(p?.kind === 'item');
    assert.ok(p.start <= p.end, `case ${k}`);
    if (mode !== 'resize-end') assert.ok(calendar.isWorking(p.start) || p.start === p.end, `case ${k}: start ${p.start} is working time`);
    if (mode !== 'resize-start' && p.end > p.start) assert.ok(calendar.isWorking((p.end - 1) as Minute), `case ${k}: end closes working time`);
    if (mode === 'move') assert.equal(calendar.workBetween(p.start, p.end), 9 * 60 - 60, `case ${k}: working duration kept`);
  }
});

test('keyboard nudges step one snap unit and skip non-working time', () => {
  const cfg: DragConfig = { scale, snap: { unit: 'day' }, calendar };
  const fri: ItemGrab<string> = { mode: 'move', id: 'a', start: at(1, 12, 8), end: at(1, 12, 17), row: 0 };
  const right = run([{ type: 'grab', grab: fri }, { type: 'key', key: 'ArrowRight' }], cfg);
  assert.deepEqual(right.kind === 'dragging' && right.preview, { kind: 'item', start: at(1, 15, 8), end: at(1, 15, 17), row: 0 }, 'Friday to Monday');
  const back = dragStep(right, { type: 'key', key: 'ArrowLeft' }, cfg);
  assert.deepEqual(back.kind === 'dragging' && back.preview, { kind: 'item', start: at(1, 12, 8), end: at(1, 12, 17), row: 0 }, 'Monday back to Friday');
});

test('a nudge of an item with no length at the end of a working day moves it a day, not to the next working start it is already at', () => {
  const cfg = { ...config, calendar };
  // Monday 17:00 and Tuesday 08:00 are one work position, so a schedule would put a milestone written there back.
  const grab: ItemGrab<string> = { mode: 'move', id: 'm', start: at(1, 1, 17), end: at(1, 1, 17), row: 0 };
  const step = (key: 'ArrowLeft' | 'ArrowRight') => {
    const s = run([{ type: 'grab', grab }, { type: 'key', key }], cfg);
    return s.kind === 'dragging' && s.preview.kind === 'item' ? [s.preview.start, s.preview.end] : s.kind;
  };
  assert.deepEqual(step('ArrowRight'), [at(1, 3, 8), at(1, 3, 8)]);
  assert.deepEqual(step('ArrowLeft'), [at(1, 1, 8), at(1, 1, 8)]);
});

test('a keyboard nudge from mid-cell lands on the nearest snapped position that way, skipping none', () => {
  const cfg: DragConfig = { scale, snap: { unit: 'day' }, calendar };
  const key = (grab: ItemGrab<string>, dir: 'ArrowLeft' | 'ArrowRight') => {
    const s = run([{ type: 'grab', grab }, { type: 'key', key: dir }], cfg);
    assert.ok(s.kind === 'dragging' && s.preview.kind === 'item');
    return s.preview;
  };
  const afterLunch: ItemGrab<string> = { mode: 'move', id: 'a', start: at(1, 15, 13), end: at(1, 16, 12), row: 0 };
  assert.equal(key(afterLunch, 'ArrowRight').start, at(1, 16, 8), 'a Monday 13:00 start steps to Tuesday, not Wednesday');
  const morningEnd: ItemGrab<string> = { mode: 'resize-end', id: 'a', start: at(1, 15, 8), end: at(1, 16, 11), row: 0 };
  assert.equal(key(morningEnd, 'ArrowLeft').end, at(1, 15, 17), 'a Tuesday 11:00 end steps back to Monday, not Friday');
  const shared = new WorkCalendar({ week: Array<DayHours>(7).fill([[720, 840]]) });
  const noon: ItemGrab<string> = { mode: 'move', id: 'a', start: at(1, 15, 12), end: at(1, 18, 14), row: 0 };
  const s = run([{ type: 'grab', grab: noon }, { type: 'key', key: 'ArrowRight' }], { ...cfg, calendar: shared });
  assert.equal(s.kind === 'dragging' && s.preview.kind === 'item' && s.preview.start, at(1, 16, 12), 'a start exactly at midday steps one day on a calendar that works every day');

  for (let k = 0, r = rng(7); k < 600; k++) {
    const mode = (['move', 'resize-start', 'resize-end'] as const)[k % 3]!;
    const dir = k % 2 ? 'ArrowRight' : 'ArrowLeft';
    const start = calendar.next((at(1, 8) + int(r, 0, 14 * 1440)) as Minute);
    const grab: ItemGrab<string> = { mode, id: 'a', start, end: calendar.add(start, int(r, 30, 5 * 480)), row: 0 };
    const p = key(grab, dir);
    const edge = mode === 'resize-end' ? 'end' : 'start';
    const [from, to] = [grab[edge], p[edge]];
    if (from === to) continue;
    assert.ok(dir === 'ArrowRight' ? to > from : to < from, `case ${k}: ${dir} moves the ${edge}`);
    for (let b = at(1, 1) - 14 * 1440; b < at(1, 1) + 28 * 1440; b += 1440) {
      const snap = edge === 'end' ? calendar.previous(b as Minute) : calendar.next(b as Minute);
      assert.ok(!(snap > Math.min(from, to) && snap < Math.max(from, to)), `case ${k}: ${mode} ${dir} from ${from} to ${to} skips snapped ${edge} ${snap}`);
    }
  }
});

test('link creation: the side pair names the type; a drop off a handle or on the same item cancels', () => {
  const pairs = [
    ['end', 'start', 'FS'],
    ['start', 'start', 'SS'],
    ['end', 'end', 'FF'],
    ['start', 'end', 'SF'],
  ] as const;
  for (const [from, to, type] of pairs) {
    const grab: Grab<string> = { mode: 'link', id: 'a', side: from };
    const over = { id: 'b', side: to } as const;
    const moving = run([down(grab), { type: 'move', x: 300, y: 90, over }]);
    assert.deepEqual(moving.kind === 'dragging' && moving.preview, { kind: 'link', x: 300, y: 90, over });
    assert.deepEqual(dragStep(moving, { type: 'up', x: 300, y: 90, over }, config), { kind: 'committed', grab, change: { kind: 'link', source: 'a', target: 'b', type } });
    assert.equal(dragStep(moving, { type: 'up', x: 300, y: 90 }, config).kind, 'cancelled');
    assert.equal(dragStep(moving, { type: 'up', x: 300, y: 90, over: { id: 'a', side: to } }, config).kind, 'cancelled');
  }
});
