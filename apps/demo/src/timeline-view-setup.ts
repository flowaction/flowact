/**
 * The Timeline view pages' records and options. The vanilla page (timeline-view.ts) and the wrapper pages
 * (timeline-view-<framework>.ts) show the same view from this module: March 2026 tasks in lanes under a band row of
 * period groups. `?lanes=status|parent|period` changes the lane field, `?tasks=N` the task count (default 60, or the
 * root's `data-tasks`), `?people=N` the person count (default 6, or `data-people`), `?member=0` drops `member`, so items
 * do not drag. `?preset=day|week|month|quarter` the time unit (default month), `?date=YYYY-MM-DD` the shown date (default
 * 2026-03-10), `?zone=` the zone (default UTC), `?locale=`, `?hourCycle=h12|h23`, `?calendarSystem=` the date text and
 * calendar (default the runtime's locale, Gregorian). Non-working time is shaded from the Gantt page's 5x8 calendar with
 * holidays, Person 1's lane from its around-the-clock one; `?calendar=0` shades nothing. `?messages=custom` replaces
 * part of the view's texts (messages.ts). `?fields=epoch|local|range` reads the times in another notation
 * (timeline-view-scenario.ts `fieldsOf`). The tasks' `preds` draw as dependency lines; `?links=0` leaves them unmapped.
 * `?load=1` (or the root's `data-load`, as on workload.html) is Workload mode on the person lanes: a row of load cells
 * per person from the `who` assignments, Person 2 with capacity 2 and the others 1. There `?slots=1` shades each person's
 * free time and `?overlap=1` refuses a drop that books a person past capacity at once (`TimelineLoad.slots`,
 * `refuseOverlap`), `?refuse=store` refuses any write that does from the store instead (`refuseOverlap` of
 * `@flowact/scheduling`, on the same load items), and `?sum=1` makes each cell the sum of the tasks' `points` (`TimelineLoad.sum`). `?dir=rtl` puts
 * `dir="rtl"` on the root before the view is made, as timeline-view-rtl.html does for the vanilla page. `?toolbar=0`
 * leaves the built-in toolbar out, as an app that draws its own does. `?dateGrid` and `?segments` give the item editor the
 * date grid and the suite's own date sections.
 *
 * `?period=1` is period mode on every page: the tasks live on an in-memory server, the store starts with the tasks with
 * no dates only (a consumer's pre-fill), and the view gets a `connection` and asks the server for the periods it shows.
 * The server answers each request with the tasks whose dates touch its days after `?delay=` ms (default 0), picking them
 * when the request arrives. `?fail=n` or `window.server.failNext = n` rejects the next n requests;
 * `window.server.pause()` holds answers until `resume()`.
 */
import { connect, createStore, type Id, type RangeProvider } from '@flowact/data';
import type { OpenInfo, OpenPart } from '@flowact/dom';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { assignmentField, refuseOverlap, WorkCalendar, type CalendarSpec, type Minute } from '@flowact/scheduling';
import { readBound } from '@flowact/time';
import { dateGrid, segmentedInput } from '@flowact/time-editor';
import type { TimelineLanes, TimelinePreset, TimelineViewOptions, TimelineViewTooltipContext } from '@flowact/timeline-view';
import { newTooltipLog, tooltipDemo } from './tooltip-demo.ts';
import { calendar, calendars } from './gantt-scenario.ts';
import { customMessages, TIMELINE } from './messages.ts';
import { createPeople, DATE, fieldsOf, lanesOf, makeTasks, periodRecords, periodsOf, type Period, type Person, type Task } from './timeline-view-scenario.ts';
import { dragInOption } from './drag-in-demo.ts';
import { menuOption } from './menu-demo.ts';

const q = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (q.get('dir') === 'rtl') root.dir = 'rtl';
export const persons = createPeople(Number(q.get('people') ?? root.dataset.people ?? 6));
const tasks = makeTasks(Number(q.get('tasks') ?? root.dataset.tasks ?? 60), persons.size);
const lazy = q.has('period');
export const store = createStore<Task>({ getId: (t) => t.id, records: lazy ? tasks.filter((t) => !t.start && !t.end) : tasks });
export const periods = createStore<Period>({ getId: (p) => p.id, records: periodRecords() });
const { member: _, ...bands } = periodsOf(periods);

const day = (t: number): string => new Date(t).toISOString().slice(0, 10);
interface Call {
  readonly period: WallRange;
  readonly zone: string;
  readonly signal: AbortSignal;
  answer?: readonly Task[];
  error?: string;
}
let gate = Promise.resolve();
let open = (): void => {};
export const server = {
  tasks: new Map(tasks.map((t) => [t.id, t])),
  failNext: Number(q.get('fail') ?? 0),
  calls: [] as Call[],
  pause: () => void (gate = new Promise((r) => (open = r))),
  resume: () => open(),
  /** Each request as plain data: its days, zone, whether it was aborted, its error, and the ids it answered. */
  log: () => server.calls.map((c) => ({ period: `${day(c.period.from)}..${day(c.period.to)}`, zone: c.zone, aborted: c.signal.aborted, error: c.error, ids: c.answer?.map((t) => t.id) })),
  /** Every request answered, failed, or aborted. */
  settled: () => server.calls.length > 0 && server.calls.every((c) => c.answer || c.error || c.signal.aborted),
};
const provider: RangeProvider<Task> = {
  async loadPeriod({ period, zone, signal }) {
    const call: Call = { period, zone, signal };
    server.calls.push(call);
    const [from, to] = [day(period.from), day(period.to)];
    // The tasks' days, compared as text: the first and last day a task touches against the period's days.
    const answer = [...server.tasks.values()].filter((t) => {
      const first = (t.start ?? t.end)?.slice(0, 10);
      const last = (t.end ?? t.start)?.slice(0, 10);
      return first !== undefined && last !== undefined && first < to && last >= from;
    });
    await gate;
    await new Promise<void>((done, fail) => {
      const timer = setTimeout(done, Number(q.get('delay') ?? 0));
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        fail(signal.reason);
      });
    });
    if (server.failNext > 0) {
      server.failNext--;
      call.error = 'Server unavailable';
      throw new Error(call.error);
    }
    call.answer = answer;
    return answer;
  },
  save: async () => ({}),
};
export const connection = lazy ? connect(store, provider, { getId: (t) => t.id }) : undefined;

/** What the view reported through its callbacks, in order. */
export const changes: [string, unknown][] = [];

/**
 * Selecting and opening (`apps/demo/test/selection-open.mjs`). `?selection=t1,t2` starts a controlled selection,
 * `&apply` makes the page apply every reported one through the same hook a wrapper prop uses, `?open` adds an open
 * handler and `?open=prevent` one that also calls `preventDefault()`. `?readonly` is read by the pages that have an
 * editing mode of their own to turn off; here `?lock=all` is that switch, and `?readonly` changes nothing.
 */
export const selections: Id[][] = [];
export const onSelectionChange = ({ ids }: { readonly ids: readonly Id[] }): void => {
  selections.push([...ids]);
  if (q.has('apply')) (window as unknown as { demo?: TimelineViewDemo }).demo?.selection(ids);
};
/** Every open the view reported: the record, the part hit, the gesture, the box start, and the record's title. */
export const opens: { id: Id; part: OpenPart; type: string; start?: number; name: string }[] = [];
export const onOpen = (open: OpenInfo<Task>): void => {
  opens.push({ id: open.id, part: open.part, type: open.event.type, ...(open.start !== undefined && { start: open.start }), name: open.record.title });
  if (q.get('open') === 'prevent') open.event.preventDefault();
};
/** `?selection=t1,t2`: the ids the page holds as the controlled selection, undefined without it. */
export const startSelection = q.has('selection') ? q.get('selection')!.split(',').filter(Boolean) : undefined;
/** The around-the-clock calendar, which shades nothing. */
export const ALL_DAY = calendars.get('all-day') as WorkCalendar;
/** Another calendar holding the working time of `ALL_DAY`, as an app that rebuilds one from its spec on every render passes. */
export const allDayAgain = (): WorkCalendar => new WorkCalendar(JSON.parse(JSON.stringify(ALL_DAY.spec)) as CalendarSpec);
const shaded = q.get('calendar') !== '0';
const lanes = lanesOf(q.get('lanes') ?? 'resource', store, persons, periods);
const shadedLanes: typeof lanes = shaded ? { ...lanes, calendar: (l) => ((l as Partial<Person>).id === 'p1' ? ALL_DAY : undefined) } : lanes;
const workload = q.has('load') || root.dataset.load !== undefined;

/**
 * `?itemContent` draws the task's name and its points in every item box and counts the views it makes, updates and
 * destroys, so a test sees a recycled box torn down. `?columns` puts two lane header columns beside the lane name:
 * the person's role, and the count of that person's tasks.
 */
export const itemContentLog = { made: 0, updates: 0, destroyed: 0, last: '' };
/** What an item box says, so the wrapper pages and the export scene draw what the vanilla page draws. */
export const itemText = (ctx: { record: Task }): string => `${ctx.record.title} \u00b7 ${ctx.record.points ?? 0}`;
/** The lane header columns of `?columns`: the person's role and how many tasks that person holds. The lane records are the people. */
export const laneColumns: NonNullable<TimelineLanes<Task, unknown>['columns']> = [
  { header: 'Role', width: 90, text: (l) => (l as Person).role },
  { header: 'Tasks', width: 60, text: (l) => String(store.ids().filter((id) => (store.get(id)?.who ?? []).some((a) => a.resource === (l as Person).id)).length) },
];

/** `?tooltip`, and `?tooltip=own` for an app that opens its own kit's box; see `tooltip-demo.ts`. */
export const tooltipLog = newTooltipLog();
export const ownTooltip = q.get('tooltip') === 'own';
/** What an item's box says, so the wrapper pages draw what the vanilla page draws. */
export const tooltipText = (ctx: TimelineViewTooltipContext<Task>): string => `${ctx.record.title}, lane ${ctx.item.lane}`;

/** `?lock=a,b` locks those records through `readOnly`, `?lock=all` passes `readOnly: true`. */
const lock = q.get('lock');
/** Every `{ record, to }` a `?block` page's `canDrop` was asked, so a check can count how often a drag asks. */
export const drops: { record: string; to: unknown }[] = [];
/** `?block=undated`: the place with no dates, the list, is the refused one instead of a time. */
const blockUndated = q.get('block') === 'undated';
/** `?block=<wall minutes>`: every place starting at or after it is refused. */
let blockFrom = q.has('block') && !blockUndated ? Number(q.get('block')) : undefined;
/** Makes `canDrop` answer true from now on, so a check can see whether a view kept an answer past its gesture. */
export const allowAll = (): void => void (blockFrom = undefined);

export const options: TimelineViewOptions<Task, unknown, Period> & { readonly preset: TimelinePreset; readonly date: WallTime } = {
  ...(lock !== null && { readOnly: lock === 'all' ? true : (t: Task): boolean => lock.split(',').includes(t.id) }),
  ...(q.has('block') && {
    canDrop: ({ record, to }): boolean => {
      drops.push({ record: record.id, to });
      if (to.start === undefined) return !blockUndated;
      return blockFrom === undefined || to.start < blockFrom;
    },
  }),
  ...(q.has('itemContent') && {
    itemContent: (el: HTMLElement, ctx: { record: Task }) => {
      itemContentLog.made++;
      const write = (c: { record: Task }): void => {
        itemContentLog.updates++;
        itemContentLog.last = c.record.id;
        const text = itemText(c);
        if (el.textContent !== text) el.textContent = text;
      };
      write(ctx);
      return {
        update: write,
        destroy: () => {
          itemContentLog.destroyed++;
          el.textContent = '';
        },
      };
    },
  }),
  ...(q.has('tooltip') && { tooltip: tooltipDemo(tooltipLog, ownTooltip, tooltipText) }),
  store,
  fields: { ...fieldsOf(q.get('fields')), ...(q.get('links') !== '0' && { predecessors: 'preds' as const }) },
  title: (t) => t.title,
  // `?filter=<text>` shows only the tasks whose title holds it.
  // `?color=<CSS color or item color name>` colors every other task. `?length=1` drops an undated task as long as its `points`, in days.
  ...(q.has('color') && { itemColor: (t) => (Number(t.id.replace(/\D/g, '')) % 2 ? q.get('color')! : undefined) }),
  ...(q.get('filter') && { filter: (t) => t.title.includes(q.get('filter')!) }),
  ...(q.has('length') && { defaultDuration: (t) => (t.points ?? Number.NaN) * 1440 }),
  lanes: {
    ...(workload ? { ...shadedLanes, capacity: (l: unknown) => ((l as Partial<Person>).id === 'p2' ? 2 : 1) } : shadedLanes),
    ...(q.has('columns') && { columns: laneColumns }),
  },
  ...(workload && { load: { assignments: assignmentField<Task>('who'), ...(q.get('taskcal') === '1' && { calendar: () => (window as unknown as { taskCalendar?: WorkCalendar }).taskCalendar }), slots: q.get('slots') === '1', refuseOverlap: q.get('overlap') === '1', ...(q.get('sum') === '1' && { sum: (t: Task) => t.points ?? null }) } }),
  periods: q.get('member') === '0' ? bands : periodsOf(periods),
  preset: (q.get('preset') ?? 'month') as TimelinePreset,
  date: (q.has('date') ? Date.parse(`${q.get('date')}T00:00Z`) : DATE) as WallTime,
  zone: q.get('zone') ?? 'UTC',
  // `?now=<ISO wall time>` fixes the current time.
  ...(q.has('now') && { now: () => Date.parse(`${q.get('now')}Z`) as WallTime }),
  ...(q.has('locale') && { locale: q.get('locale')! }),
  ...(q.has('hourCycle') && { hourCycle: q.get('hourCycle') as NonNullable<TimelineViewOptions<Task>['hourCycle']> }),
  ...(q.has('calendarSystem') && { calendarSystem: q.get('calendarSystem')! }),
  ...(q.has('dateGrid') && { dateGrid }),
  ...(q.has('segments') && { segmentedInput }),
  ...(q.get('toolbar') === '0' && { toolbar: false }),
  ...(shaded && { calendar }),
  /** `?hide` draws the cells with no working minute on `calendar` zero wide, as `gantt.html?hide`. */
  ...(q.has('hide') && { hideNonWorking: true }),
  ...(connection && { connection }),
  ...(customMessages && { messages: TIMELINE }),
  ...(startSelection && { selection: startSelection }),
  onSelectionChange,
  ...(q.has('open') && { onOpen }),
  ...menuOption,
  ...dragInOption(({ id, title }) => ({ id, title }) as Task),
  onPresetChange: (p) => changes.push(['preset', p]),
  onDateChange: (d) => changes.push(['date', d]),
};

if (workload && q.get('refuse') === 'store') {
  const { start, end } = options.fields;
  const zone = options.zone ?? 'UTC';
  refuseOverlap(store, {
    resources: { records: persons, capacity: (p) => (p.id === 'p2' ? 2 : 1) },
    assignments: 'who',
    ...(shaded && { calendar: () => calendar }),
    span(t) {
      const s = start.read(t, zone);
      const e = end?.read(t, zone);
      return s && e ? { start: (s.wall / 60_000) as Minute, end: (readBound(e, true) / 60_000) as Minute } : undefined;
    },
  });
}

/** `?length`'s `defaultDuration`, which takes a value or a function; None when it is not a function. */
const ownLength = typeof options.defaultDuration === 'function' ? options.defaultDuration : undefined;
/**
 * A new `defaultDuration` function on every call, so a wrapper page passes a new inline one on every render; None
 * without `?length`. `tick` is read and nothing else, so a framework that tracks what a render reads reruns it.
 */
export const freshLength = (tick: number): ((t: Task) => number) | undefined => (ownLength ? (t: Task) => (void tick, ownLength(t)) : undefined);

/** The filter `TimelineViewDemo.filter` sets; `?filter=<text>` starts with it. */
export const titleHas = (text: string | undefined): ((t: Task) => boolean) | undefined => (text ? (t) => t.title.includes(text) : undefined);

export interface TimelineViewDemo {
  /** Shows `preset` and `date`: the setters on the vanilla page, the `preset` and `date` props on the wrapper pages. */
  show(preset: TimelinePreset, date: WallTime): void;
  /**
   * Makes the view calendar the around-the-clock one, which shades nothing: `setCalendars` on the vanilla page, the
   * `calendar` prop on the wrapper pages. `same` passes `allDayAgain()` instead, which must change nothing on screen.
   */
  allDay(same?: boolean): void;
  /** Shows only the tasks whose title holds `text`, every task without one: `setFilter`, or the `filter` prop. */
  filter(text?: string): void;
  /** Shows these records as selected: `setSelection`, or the `selection` prop on the wrapper pages. */
  selection(ids: readonly Id[]): void;
  /** Wrapper pages only: passes a new `label`, an option with no setter. */
  label?(): void;
  /** Wrapper pages only: passes `on` as a new `toolbar` prop, an option with no setter. */
  toolbar?(on: boolean): void;
  /** Wrapper pages only: a parent render whose only change is a new inline `defaultDuration` function (`?length`). */
  bump?(): void;
  unmount(): void;
}
