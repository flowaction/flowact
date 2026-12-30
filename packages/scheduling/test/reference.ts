import type { Change, Id } from '@flowact/data';
import {
  asMinute,
  placeSegments,
  schedule,
  taskCalendars,
  workSegments,
  type Assignment,
  type AutoScheduleOptions,
  type Conflict,
  type Constraint,
  type Minute,
  type Predecessor,
  type Refusal,
  type ScheduleInput,
  type ScheduleLink,
  type ScheduleTask,
  type Segment,
  type TaskCalendars,
  type TaskFieldMap,
  type TaskKind,
} from '@flowact/scheduling';

export interface Rec {
  readonly id: string;
  readonly name?: string;
  readonly kind?: TaskKind;
  readonly start?: number | undefined;
  readonly end?: number | undefined;
  readonly duration?: number | undefined;
  readonly parent?: string | undefined;
  readonly calendar?: string | undefined;
  readonly constraint?: Constraint | undefined;
  readonly preds?: readonly Predecessor[];
  readonly assignments?: readonly Assignment[];
  readonly segs?: readonly Segment[] | undefined;
  readonly actualStart?: number | undefined;
  readonly actualEnd?: number | undefined;
  readonly remaining?: number | undefined;
}

/**
 * The calendar `r` schedules on: its own and its resources' calendars, intersected. An intersection its resources leave
 * with no working time in the week is `empty`, and the task falls back to its own calendar.
 */
export function calendarKey(cals: TaskCalendars, r: Rec): { key: string | undefined; empty: boolean } {
  const key = cals.key(r.calendar, r.assignments ?? []);
  const empty = key !== r.calendar && key !== undefined && cals.calendars.has(key) && !cals.hasWork(key);
  return empty ? { key: r.calendar, empty } : { key, empty };
}

export type Plan =
  | { ok: true; patches: Map<Id, Partial<Rec>>; dates: Map<Id, { start: Minute; end: Minute }>; conflicts: Conflict<Id, string>[]; input: ScheduleInput<Id, string> }
  | { ok: false; refusal: Refusal };

/**
 * What `autoSchedule` gives without keeping a schedule between edits: build every task from the records and schedule
 * them all, then patch the records the edit changed and the ones whose dates differ from the schedule of the store
 * before the edit (all of them when that store has none).
 */
export function reference(map: TaskFieldMap<Rec>, options: AutoScheduleOptions, ids: readonly Id[], draft: (id: Id) => Rec | undefined, edits: readonly Change<Rec>[]): Plan {
  // The oracle reads key fields only; time fields go through `taskTimes`, tested on its own.
  const fields = map as { readonly start: keyof Rec; readonly end?: keyof Rec; readonly duration?: keyof Rec; readonly segments?: keyof Rec };
  const read = <V>(r: Rec, f: keyof Rec | undefined) => (f === undefined ? undefined : (r[f] as V));
  const cals = taskCalendars(options.calendar, options.calendars, options.resources);
  const calendarOf = (key: string | undefined) => (key === undefined ? undefined : cals.calendars.get(key)) ?? options.calendar;
  const spanOf = (r: Rec) => {
    const segs = (r.kind ?? 'task') === 'task' ? read<readonly Segment[]>(r, fields.segments) : undefined;
    return segs && workSegments(calendarOf(calendarKey(cals, r).key), segs);
  };
  // An edit of the start, end or duration field alone of a task with segments edits its segments. A start
  // places them from there, an end ends the last one there, a duration gives the last one what the others leave.
  // Clearing the start or the end clears them.
  const cells = new Map<Id, Rec>();
  const refused = new Set<Id>();
  for (const c of edits) {
    const was = c.before && spanOf(c.before);
    const span = c.after && spanOf(c.after);
    if (!was || !span || JSON.stringify(was.kept) !== JSON.stringify(span.kept)) continue;
    const [s0, s1, e0, e1, d0, d1] = [fields.start, fields.end, fields.duration].flatMap((f) => [read<number>(c.before!, f), read<number>(c.after!, f)]);
    if (s0 === s1 && e0 === e1 && d0 === d1) continue;
    let segs: Segment[] = [];
    if (!((s0 !== undefined && s1 === undefined) || (e0 !== undefined && e1 === undefined))) {
      const cal = calendarOf(calendarKey(cals, c.after!).key);
      segs = s0 === s1 ? [...span.kept] : placeSegments(cal, asMinute(s1!), span.segments ?? [{ offset: 0, duration: span.duration }]);
      const last = segs.at(-1)!;
      const work = e0 !== e1 ? cal.workBetween(last.start, asMinute(e1!)) : d0 !== d1 && d1 !== undefined ? d1 - span.duration + cal.workBetween(last.start, last.end) : undefined;
      if (work !== undefined && work <= 0) refused.add(c.id);
      if (work !== undefined) segs[segs.length - 1] = { start: last.start, end: cal.add(last.start, work) };
    }
    cells.set(c.id, { ...c.after!, [fields.segments!]: segs });
  }
  if (refused.size > 0) return { ok: false, refusal: { kind: 'end-before-start', tasks: ids.filter((id) => refused.has(id)) } };
  const get = (id: Id) => cells.get(id) ?? draft(id);
  const changes = edits.map((c) => (cells.has(c.id) ? { ...c, after: cells.get(c.id)! } : c));
  const removed = new Set(changes.filter((c) => c.after === undefined).map((c) => c.id));
  const all = [...ids.filter((id) => !removed.has(id)), ...changes.filter((c) => c.before === undefined).map((c) => c.id)];
  const present = new Set(all);
  const resized = new Set(changes.filter((c) => c.before && c.after && fields.end !== undefined && c.before[fields.end] !== c.after[fields.end] && (fields.duration === undefined || c.before[fields.duration] === c.after[fields.duration])).map((c) => c.id));
  const tasks: ScheduleTask<Id>[] = [];
  const links: ScheduleLink<Id, string>[] = [];
  const derived = new Map<Id, number>();
  // A task with a segment left reads its dates and work from its segments.
  const split = new Map<Id, NonNullable<ReturnType<typeof workSegments>>>();
  const edited = new Map(changes.filter((c) => c.after !== undefined).map((c) => [c.id, c.before]));
  const inverts = (r: Rec | undefined) => r !== undefined && (read<number>(r, fields.end) ?? Infinity) < (read<number>(r, fields.start) ?? -Infinity);
  const inverted: Id[] = [];
  const unworkable: Id[] = [];
  for (const id of all) {
    const r = get(id)!;
    const kind = r.kind ?? 'task';
    const { key: calendar, empty } = calendarKey(cals, r);
    const segs = kind === 'task' ? read<readonly Segment[]>(r, fields.segments) : undefined;
    const w = segs && workSegments(calendarOf(calendar), segs);
    if (w) split.set(id, w);
    const start = w?.start ?? read<Minute>(r, fields.start);
    const end = w?.end ?? read<Minute>(r, fields.end);
    // No start, or a task's start with no end and no duration.
    const unscheduled = kind !== 'summary' && (start === undefined || (kind === 'task' && end === undefined && (w?.duration ?? read(r, fields.duration)) === undefined));
    if (!unscheduled && empty && edited.has(id) && !(edited.get(id) !== undefined && calendarKey(cals, edited.get(id)!).empty)) unworkable.push(id);
    const base = { id, ...(r.parent !== undefined && { parent: r.parent }), ...(r.constraint && { constraint: r.constraint }), ...(calendar !== undefined && { calendar }), ...(start !== undefined && { start }), ...(end !== undefined && { end }), ...(unscheduled && { unscheduled }) };
    const stored = read<number>(r, fields.duration);
    if (kind === 'summary') {
      // A childless one is as long as its dates, so it inverts as a task whose length comes from its dates.
      if (end !== undefined && end < start! && edited.has(id) && !inverts(edited.get(id)) && !all.some((x) => get(x)!.parent === id)) inverted.push(id);
      tasks.push({ ...base, kind, ...(stored !== undefined && { duration: stored }) });
    }
    else if (kind !== 'task') tasks.push({ ...base, kind });
    else if (w) tasks.push(w.segments ? { ...base, kind, segments: w.segments } : { ...base, kind, duration: w.duration });
    else {
      let duration = read<number>(r, fields.duration);
      if ((duration === undefined || resized.has(id)) && start !== undefined && end !== undefined) {
        if (end < start && edited.has(id) && !inverts(edited.get(id))) inverted.push(id);
        duration = Math.max(0, calendarOf(calendar).workBetween(asMinute(start), asMinute(end)));
        derived.set(id, duration);
      }
      tasks.push({ ...base, kind, duration: duration ?? 0 });
    }
    r.preds?.forEach((p, i) => {
      if (present.has(p.source)) links.push({ id: `${String(id)}:${i}`, source: p.source, target: id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag }) });
    });
  }
  if (unworkable.length > 0) return { ok: false, refusal: { kind: 'no-working-time', tasks: unworkable } };
  if (inverted.length > 0) return { ok: false, refusal: { kind: 'end-before-start', tasks: inverted } };
  const input: ScheduleInput<Id, string> = { tasks, links, project: options.project, calendar: options.calendar, calendars: cals.calendars, ...(options.conflicts && { conflicts: options.conflicts }), ...(options.gaps && { gaps: options.gaps }) };
  const result = schedule({ ...input, criticalPath: false });
  if (!result.ok) return { ok: false, refusal: { kind: 'cycle', cycles: result.cycles } };
  const patches = new Map<Id, Partial<Rec>>();
  const dates = new Map<Id, { start: Minute; end: Minute }>();
  const byId = new Map(changes.map((c) => [c.id, c]));
  const prior = changes.length > 0 ? reference(map, options, ids, (id) => (byId.has(id) ? byId.get(id)!.before : get(id)), []) : undefined;
  const candidate = (id: Id, t: { start: Minute; end: Minute }) => {
    if (!prior?.ok || edited.has(id)) return true;
    const was = prior.dates.get(id);
    return was === undefined || was.start !== t.start || was.end !== t.end;
  };
  for (const [id, t] of result.tasks) {
    dates.set(id, { start: t.start, end: t.end });
    if (!candidate(id, t)) continue;
    const r = get(id)!;
    const patch: Record<string, unknown> = {};
    const w = split.get(id);
    if (w) {
      // Only fields that hold a value are written, and the segments as placed.
      const placed = t.segments ?? [{ start: t.start, end: t.end }];
      for (const [f, v] of [[fields.start, t.start], [fields.end, t.end], [fields.duration, w.duration]] as const) if (f !== undefined && read(r, f) !== undefined && read(r, f) !== v) patch[f] = v;
      if (JSON.stringify(read(r, fields.segments!)) !== JSON.stringify(placed)) patch[fields.segments!] = placed;
      if (Object.keys(patch).length > 0) patches.set(id, patch);
      continue;
    }
    if (read(r, fields.start) !== t.start) patch[fields.start] = t.start;
    const datedWithoutEnd = read(r, fields.start) !== undefined && read(r, fields.end) === undefined;
    if (fields.end !== undefined && !datedWithoutEnd && read(r, fields.end) !== t.end) patch[fields.end] = t.end;
    // A summary's duration, where it holds one, is the work between its dates.
    const d = (r.kind === 'summary' && read(r, fields.duration) !== undefined) ? calendarOf(calendarKey(cals, r).key).workBetween(t.start, t.end) : derived.get(id);
    if (fields.duration !== undefined && d !== undefined && read(r, fields.duration) !== undefined && read(r, fields.duration) !== d) patch[fields.duration] = d;
    if (Object.keys(patch).length > 0) patches.set(id, patch);
  }
  // Patches apply to the draft, before its cell edits.
  for (const [id, r] of cells) {
    const segs = read(r, fields.segments!);
    if (JSON.stringify(segs) !== JSON.stringify(read(draft(id)!, fields.segments!))) patches.set(id, { [fields.segments!]: segs, ...patches.get(id) });
  }
  return { ok: true, patches, dates, conflicts: [...result.conflicts], input };
}

