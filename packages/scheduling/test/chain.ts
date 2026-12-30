import assert from 'node:assert/strict';
import { createStore, type Draft } from '@flowact/data';
import { asMinute, autoSchedule, minuteFromCivil, WorkCalendar, type DayHours, type FixedValue, type TaskFieldMap } from '@flowact/scheduling';
import type { Rec } from './reference.ts';

/** A chain record with the work and fixed fields the effort solver reads. */
type Job = Rec & { readonly work?: number; readonly fixed?: FixedValue };

const DAY = 1440;
const nineToFive: DayHours = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []] });
const start = minuteFromCivil({ year: 2026, month: 1, day: 5, hour: 9 });
const fields: TaskFieldMap<Job> = { start: 'start', end: 'end', duration: 'duration', predecessors: 'preds' };
/** The same map with the actual fields given, which every pass then reads. */
const withActuals: TaskFieldMap<Job> = { ...fields, actualStart: 'actualStart', actualEnd: 'actualEnd', remaining: 'remaining' };
/** The same map with every task on one resource and solved for its length. */
const withEffort: TaskFieldMap<Job> = { ...fields, assignments: 'assignments', work: 'work', fixed: 'fixed' };

export interface ChainTimes {
  readonly preview: number[];
  readonly commit: number[];
}

/**
 * A finish-to-start chain t0 -> t1 -> ... of `size` one-day tasks on a 5x8 calendar from Monday 2026-01-05, kept by
 * `autoSchedule`. Each round moves t0 from Monday to Tuesday, which moves every task one working day: it times
 * `preview` and then the committing `transact`, checks both moved all tasks, and undoes the commit outside the timing.
 */
export function timeChainEdit(rounds: number, { size = 1000, warmup = 20, actuals = false, effort = false } = {}): ChainTimes {
  const store = createStore<Job>({ getId: (r) => r.id });
  const auto = autoSchedule(store, effort ? withEffort : actuals ? withActuals : fields, { project: { start }, calendar, ...(actuals && { statusDate: asMinute(start) }) });
  store.transact((d) => {
    for (let i = 0; i < size; i++)
      d.add({ id: `t${i}`, start, duration: 480, ...(i > 0 && { preds: [{ source: `t${i - 1}` }] }), ...(effort && { assignments: [{ resource: 'ann' }], work: 480, fixed: 'units' as const }) });
  });
  const last = `t${size - 1}`;
  const lastStart = store.get(last)!.start!;
  const moved = calendar.next(calendar.add(asMinute(lastStart), 480));
  const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update('t0', { start: start + DAY });
  const times: ChainTimes = { preview: [], commit: [] };
  for (let i = -warmup; i < rounds; i++) {
    let t0 = performance.now();
    const p = auto.preview(write);
    const previewMs = performance.now() - t0;
    assert.ok(p.ok, 'the preview schedules the edit');
    assert.equal(p.tasks.size, size, 'the preview moves every task');
    assert.equal(p.tasks.get(last)!.start, moved, 'the preview moves the last task one working day');
    t0 = performance.now();
    const tx = store.transact(write);
    const commitMs = performance.now() - t0;
    assert.equal(tx?.changes.length, size, 'the commit writes every task');
    assert.equal(store.get(last)!.start, moved, 'the commit moves the last task one working day');
    store.undo();
    assert.equal(store.get(last)!.start, lastStart, 'undo restores the chain');
    if (i >= 0) {
      times.preview.push(previewMs);
      times.commit.push(commitMs);
    }
  }
  auto.dispose();
  return times;
}

export const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;

const shortDays: DayHours = [[540, 780]];
/** The same days as `calendar` at half the hours, so every task in a chain moves and keeps its working minutes. */
const halved = new WorkCalendar({ week: [[], shortDays, shortDays, shortDays, shortDays, shortDays, []] });

/**
 * The same chain at `size`, with the calendar swapped for one of half the hours and undone again outside the timing.
 * Each round checks that every task but the first, which keeps the project start and has no end field, moved.
 */
export function timeCalendarSwap(rounds: number, { size = 10_000, warmup = 2 } = {}): number[] {
  const store = createStore<Job>({ getId: (r) => r.id });
  const auto = autoSchedule(store, fields, { project: { start }, calendar });
  store.transact((d) => {
    for (let i = 0; i < size; i++) d.add({ id: `t${i}`, start, duration: 480, ...(i > 0 && { preds: [{ source: `t${i - 1}` }] }) });
  });
  const times: number[] = [];
  for (let i = -warmup; i < rounds; i++) {
    const t0 = performance.now();
    const result = auto.setCalendars({ calendar: halved });
    const ms = performance.now() - t0;
    assert.ok(result.ok, 'the calendars go in');
    assert.equal(result.moved.length, size - 1, 'every task but the first moves');
    const span = halved.workBetween(asMinute(store.get('t0')!.start!), asMinute(store.get(`t${size - 1}`)!.start!));
    assert.equal(span, 480 * (size - 1), 'every task in the chain kept its 480 working minutes');
    store.undo();
    if (i >= 0) times.push(ms);
  }
  auto.dispose();
  return times;
}
