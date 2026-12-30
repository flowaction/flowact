/**
 * Scheduler Excel page: the week of 2026-03-02 to 03-08 in New York, where 03-08 is the DST start, with
 * a daily series, a two-day all-day event, a night across the gap, an event of a hidden group, and an event of another
 * member (Ben). "Save Excel" writes `schedulerSheet` as an .xlsx file. `draw` makes the scheduler again with another
 * view, hidden weekdays, member, or year, as the browser test does.
 */
import { createStore } from '@flowact/data';
import { toXlsx } from '@flowact/export';
import { createScheduler, schedulerSheet, type Scheduler, type SchedulerView } from '@flowact/scheduler';
import { wallTime, type WallTime, type Weekday } from '@flowact/recurrence';

interface Ev {
  readonly id: string;
  readonly title: string;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay?: boolean;
  readonly rrule?: string;
  readonly group: string;
  readonly who: readonly string[];
}

interface Draw {
  readonly view: SchedulerView;
  readonly hiddenWeekdays?: readonly Weekday[];
  /** Shows only Ann's events, as a scheduler of one member does. */
  readonly member?: boolean;
  /** The same events and dates in another year. */
  readonly year?: number;
  /** Shows every event but Review, as `SchedulerOptions.filter` does. */
  readonly filter?: boolean;
}

const root = document.getElementById('root') as HTMLElement;
let scheduler: Scheduler | undefined;

/** Makes the page's scheduler again, and returns it with the number of distinct occurrences drawn as buttons. */
function draw(s: Draw): { scheduler: Scheduler; drawn: number } {
  scheduler?.destroy();
  const y = s.year ?? 2026;
  const at = (d: number, h = 0, m = 0) => wallTime(y, 3, d, h, m);
  const records: Ev[] = [
    { id: 'standup', title: 'Standup', start: at(1, 9), end: at(1, 9, 30), rrule: 'FREQ=DAILY', group: 'a', who: ['ann', 'ben'] },
    { id: 'offsite', title: 'Offsite', start: at(3), end: at(5), allDay: true, group: 'a', who: ['ann'] },
    { id: 'night', title: 'Night', start: at(8, 1), end: at(8, 4), group: 'a', who: ['ann'] },
    { id: 'private', title: 'Private', start: at(4, 13), end: at(4, 14), group: 'b', who: ['ann'] },
    { id: 'review', title: 'Review', start: at(5, 15), end: at(5, 16), group: 'a', who: ['ben'] },
  ];
  scheduler = createScheduler<Ev>(root, {
    store: createStore({ getId: (r) => r.id, records }),
    fields: { start: (r) => r.start, end: (r) => r.end, allDay: (r) => r.allDay ?? false, rrule: (r) => r.rrule },
    writer: { newId: () => 'n', write: (r) => r },
    title: (r) => r.title,
    zone: 'America/New_York',
    view: s.view,
    date: at(4, 12),
    locale: 'en-US',
    ...(s.hiddenWeekdays && { hiddenWeekdays: s.hiddenWeekdays }),
    ...(s.member && { member: { field: { read: (r: Ev) => r.who }, key: 'ann' } }),
    ...(s.filter && { filter: (r: Ev) => r.id !== 'review' }),
    groups: { field: { read: (r) => [r.group] }, list: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }], hidden: ['b'] },
  });
  const drawn = new Set([...root.querySelectorAll<HTMLElement>('.fs-sched-ev[data-key]')].map((b) => b.dataset.key)).size;
  return { scheduler, drawn };
}

draw({ view: 'week' });
document.getElementById('save')!.addEventListener('click', async () => {
  const bytes = await toXlsx({ sheets: [schedulerSheet(scheduler!)] });
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes as BlobPart], { type })), download: 'scheduler.xlsx' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

Object.assign(window, { draw, schedulerSheet, toXlsx });
