/**
 * An S-curve built from the Gantt's own records and a Chart: the work planned by the baseline at the start of each day,
 * and the work earned up to the status date, both as a share of all planned work. A task's planned work is the working
 * time of its baseline. What it has earned is its progress of that, spread over the working time from its start to its
 * end or the status date, since the records hold no progress of earlier days. `window.curve()` gives the rows.
 */
import { createPlot, line, referenceLine, timeAxis } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { asMinute, WorkCalendar, type Minute } from '@flowact/scheduling';
import type { WallTime } from '@flowact/time';

interface Task {
  readonly id: string;
  readonly name: string;
  readonly start: Minute;
  readonly end: Minute;
  readonly plannedStart: Minute;
  readonly plannedEnd: Minute;
  readonly progress: number;
}
const DAY = 1440;
const at = (text: string): Minute => asMinute(Date.parse(`2027-${text}Z`) / 60_000);
const task = (id: string, name: string, planned: [string, string], now: [string, string], progress: number): Task => ({
  id,
  name,
  plannedStart: at(`${planned[0]}T08:00`),
  plannedEnd: at(`${planned[1]}T16:00`),
  start: at(`${now[0]}T08:00`),
  end: at(`${now[1]}T16:00`),
  progress,
});
const store = createStore<Task>({
  getId: (t) => t.id,
  historyLimit: 50,
  records: [
    task('survey', 'Survey', ['03-01', '03-03'], ['03-01', '03-03'], 1),
    task('dig', 'Dig', ['03-04', '03-10'], ['03-04', '03-12'], 1),
    task('pour', 'Pour', ['03-11', '03-17'], ['03-15', '03-19'], 0.4),
    task('frame', 'Frame', ['03-15', '03-26'], ['03-17', '03-30'], 0.1),
    task('roof', 'Roof', ['03-25', '04-02'], ['03-29', '04-06'], 0),
    task('fit', 'Fit out', ['04-01', '04-09'], ['04-05', '04-13'], 0),
  ],
});
const day = [[480, 960]] as const;
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
const statusDate = at('03-18T00:00');

interface Point {
  readonly day: Minute;
  readonly planned: number;
  readonly earned: number | null;
}
function curve(): Point[] {
  const tasks = store.ids().map((id) => store.get(id)!);
  /** The working time of `a` to `b` that is over at `t`. */
  const until = (t: Minute, a: Minute, b: Minute): number => Math.max(0, calendar.workBetween(a, t < b ? t : b));
  const sum = (of: (t: Task) => number): number => tasks.reduce((n, t) => n + of(t), 0);
  const work = (t: Task): number => calendar.workBetween(t.plannedStart, t.plannedEnd);
  const all = sum(work);
  const planned = (now: Minute): number => sum((t) => until(now, t.plannedStart, t.plannedEnd)) / all;
  const earned = (now: Minute): number =>
    sum((t) => {
      const spent = until(statusDate, t.start, t.end);
      // Work done ahead of its start counts on the status date, as no earlier day is known.
      return t.progress * work(t) * (spent ? until(now, t.start, t.end) / spent : Number(now >= statusDate));
    }) / all;
  const from = Math.floor(Math.min(...tasks.map((t) => Math.min(t.start, t.plannedStart))) / DAY);
  const to = Math.ceil(Math.max(...tasks.map((t) => Math.max(t.end, t.plannedEnd))) / DAY);
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const now = asMinute((from + i) * DAY);
    return { day: now, planned: planned(now), earned: now <= statusDate ? earned(now) : null };
  });
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;
const wall = (t: Minute): WallTime => (t * 60_000) as WallTime;
performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root')!, {
  store,
  fields: { name: 'name', start: 'start', end: 'end', progress: 'progress', baselineStart: 'plannedStart', baselineEnd: 'plannedEnd' },
  calendar,
  statusDate,
  today: false,
  gridWidth: 260,
  columns: [
    { id: 'name', header: 'Task', value: (t) => t.name, width: 160 },
    { id: 'progress', header: 'Done', type: 'number', width: 100, value: (t) => Math.round(t.progress * 100), format: (v) => `${v}%`, set: (t, v) => ({ ...t, progress: Math.min(Math.max(Number(v) / 100, 0), 1) }) },
  ],
});
const plot = createPlot<Point>(document.getElementById('chart')!, {
  label: 'Planned and earned work',
  dataset: curve(),
  x: [timeAxis<Point>({ time: { read: (p) => ({ wall: wall(p.day), dateOnly: true }) }, zone: 'UTC' })],
  y: [{ label: 'Work', max: 1, format: (v) => percent(Number(v)) }],
  series: [line<Point>({ value: 'planned', label: 'Planned', marks: false }), line<Point>({ value: 'earned', label: 'Earned', marks: false })],
  references: [referenceLine({ x: wall(statusDate), label: 'Status date' })],
});
const status = document.getElementById('curve-status')!;
const draw = (): void => {
  const rows = curve();
  plot.setDataset(rows);
  const now = rows.find((p) => p.day === statusDate)!;
  status.textContent = `${percent(now.earned!)} earned of ${percent(now.planned)} planned by the status date`;
};
draw();
store.subscribe(draw);
performance.mark('fs:first-render');
Object.assign(window, { gantt, plot, store, curve, statusDate });
