import type { Id, Store } from '@flowact/data';
import { isUnscheduled, readField, type AutoScheduler, type TaskFieldMap, type TaskKind } from './auto-schedule.ts';
import type { WorkCalendar } from './calendar.ts';
import { loadItems, overAllocated, resourceLoad, type LoadItem } from './load.ts';
import { assignmentField, type ResourceSource } from './resources.ts';
import type { Minute } from './time.ts';
import { taskTimes } from './times.ts';

/** What `suggestAssignees` reads: the store and the schedule on it, with the options `autoSchedule` has. */
export interface AssigneeRequest<R, U> {
  readonly store: Store<R>;
  readonly fields: TaskFieldMap<R>;
  readonly scheduler: AutoScheduler<R>;
  readonly resources: ResourceSource<U>;
  /** The calendar of a resource that has none of its own. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /** The zone the date fields are read in. Default the one of the system. */
  readonly zone?: string;
  readonly task: Id;
  /** The resource whose place is to be taken. */
  readonly from: Id;
  /** Where load is counted, as in `LevelRequest.periods`. */
  readonly periods: readonly { readonly start: Minute; readonly end: Minute }[];
  /** Who can do the task. Default everyone. */
  readonly eligible?: (resource: U, task: R) => boolean;
  /** The one with the larger number comes first. Default: see `suggestAssignees`. */
  readonly score?: (assignee: Assignee, resource: U, task: R) => number;
}

/** One resource that could take the task over, and what the plan is like then. */
export interface Assignee {
  readonly resource: Id;
  /** The dates of the task on the calendar of this resource. */
  readonly start: Minute;
  readonly end: Minute;
  /** Work minutes of this resource past what it has, over all the periods. 0 when the task fits. */
  readonly over: number;
  /** Work minutes it has left in the periods. */
  readonly free: number;
  /** The other tasks that move. */
  readonly moved: readonly Id[];
}

/**
 * Who could take a task over from one of its resources, the first one first: the resources `eligible` accepts that are
 * not on the task yet, each tried on the whole schedule without writing. One the schedule refuses is left out. The
 * order is the one of `score`, and where that is equal or not given: the least load past what the resource has, then the
 * earliest end of the task, then the most time left. To take one, write the assignment with its `resource`.
 */
export function suggestAssignees<R, U>(request: AssigneeRequest<R, U>): readonly Assignee[] {
  const { store, fields, scheduler, resources, periods, score } = request;
  const record = store.get(request.task);
  if (record === undefined || fields.assignments === undefined) return [];
  const field = assignmentField(fields.assignments);
  const times = taskTimes(fields, request.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, scheduler.calendarOf);
  const team = field.read(record);
  if (!team.some((a) => a.resource === request.from)) return [];
  const busy = new Map<Id, Id[]>();
  for (const id of store.ids()) for (const resource of new Set(field.read(store.get(id)!).map((a) => a.resource))) busy.set(resource, [...(busy.get(resource) ?? []), id]);

  const list: (Assignee & { readonly rank: number })[] = [];
  for (const resource of resources.records.ids()) {
    const person = resources.records.get(resource)!;
    if (team.some((a) => a.resource === resource) || request.eligible?.(person, record) === false) continue;
    const taken = field.write(record, team.map((a) => (a.resource === request.from ? { ...a, resource } : a)));
    const plan = scheduler.preview((draft) => draft.update(request.task, () => taken));
    if (!plan.ok) continue;
    /** The load of the resource from one task, as the plan has it. */
    const items = (id: Id): readonly LoadItem[] => {
      const r = id === request.task ? taken : store.get(id)!;
      const at = plan.tasks.get(id);
      const kind = readField<R, TaskKind>(r, fields.kind) ?? 'task';
      const start = at?.start ?? times.start(r);
      const length = times.duration(r);
      if (start === undefined || kind !== 'task' || !times.active(r, (one) => store.get(one)) || isUnscheduled(kind, start, at?.end ?? times.end(r), length)) return [];
      const calendar = scheduler.calendarOf(r);
      const end = at?.end ?? times.end(r) ?? calendar.add(start, length!);
      const segments = times.segments(r)?.kept;
      return field.read(r).flatMap((a) => (a.resource === resource ? loadItems({ start, end, ...(segments?.[0]?.start === start && { segments }) }, a, calendar) : []));
    };
    const key = resources.calendar?.(person);
    const own = (key === undefined ? undefined : request.calendars?.get(key)) ?? request.calendar;
    const cells = resourceLoad([request.task, ...(busy.get(resource) ?? [])].flatMap(items), periods, own, resources.capacity?.(person) ?? 1);
    const sum = (of: (cell: (typeof cells)[number]) => number) => cells.reduce((n, cell) => n + Math.max(0, of(cell)), 0);
    const at = plan.tasks.get(request.task);
    const start = at?.start ?? times.start(taken);
    if (start === undefined) continue;
    const one = {
      resource,
      start,
      end: at?.end ?? times.end(taken) ?? scheduler.calendarOf(taken).add(start, times.duration(taken) ?? 0),
      over: sum(({ load, available }) => (overAllocated(load, available) ? load - available : 0)),
      free: sum(({ load, available }) => available - load),
      moved: [...plan.tasks.keys()].filter((id) => id !== request.task),
    };
    list.push({ ...one, rank: score?.(one, person, record) ?? 0 });
  }
  return list.sort((a, b) => b.rank - a.rank || a.over - b.over || a.end - b.end || b.free - a.free).map(({ rank: _, ...one }) => one);
}
