// Small Gantt scenarios for gantt-fixture.test.mjs, shared by the page (main.js) and the test's Node oracle. Every
// scenario starts with the records autoSchedule would keep, on a 5x8 calendar (08:00-12:00, 13:00-17:00, Mon-Fri).
import { createStore } from '@flowact/data';
import { autoSchedule, keySegments, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';

export const at = (day, hour = 8) => minuteFromCivil({ year: 2026, month: 11, day, hour });
const hours = [[480, 720], [780, 1020]];
export const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const every = (h) => new WorkCalendar({ week: Array(7).fill(h) });
export const calendars = new Map([['early', every([[360, 840]])], ['late', every([[720, 1200]])], ['night', every([[1200, 1440]])]]);
const DAY = 480;

export const fields = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', predecessors: 'preds', constraint: 'constraint', calendar: 'calendar', name: 'name', assignments: 'assigned', deadline: keyField('due', isoDate) };

/** The `nestedpreds` predecessors accessor: the links sit at `dep.blocks`, and a write keeps every other key of `dep`. */
export const blocks = { read: (r) => r.dep?.blocks, write: (r, list) => ({ ...r, dep: { ...r.dep, blocks: list } }) };

const people = [
  { id: 'ann', name: 'Ann', calendar: 'early' },
  { id: 'bob', name: 'Bob', calendar: 'late' },
  { id: 'cat', name: 'Cat', calendar: 'night' },
  { id: 'dan', name: 'Dan' },
];

/**
 * - `backward`: a chain A > B > C scheduled back from the project end, Friday 2026-11-13 17:00, and D unlinked. C
 *   and D have date-only deadlines: C the day before it ends, D the day it ends.
 * - `constraints`: forward from Monday 2026-11-02 08:00; a chain A > B > C where C must finish by Thursday (FNLT), D
 *   must start on Friday (MSO), and E follows A as late as possible (ALAP).
 * - `crew`: tasks on resources with shift calendars. A is Ann's (early), B follows A without a resource, C is Ann's and
 *   Bob's, so it works only where their shifts meet (12:00-14:00).
 * - `fnpreds`: the `constraints` tasks with predecessors read through a function.
 * - `links`: forward from Monday 2026-11-02 08:00; seven tasks joined by three FS links (one with no type), two SS,
 *   two FF, and one SF.
 * - `nestedpreds`: the `links` tasks with their predecessors nested in `dep.blocks`, beside a `dep.tag` of their own,
 *   read and written through a `RecordField`.
 * - `empty`: no task.
 * - `tree`: forward from Monday 2026-11-02 08:00, with `parent` mapped: summary P over X, then A and B at the top
 *   level. So Alt+ArrowRight on A puts it under P (a parent change) and Alt+ArrowDown swaps it with B (not one).
 * - `unscheduled`: forward from Monday 2026-11-02 08:00; A, then U (three days, no dates) after A, and B after U. N is a
 *   task with neither dates nor a duration, M a milestone with no date. Only A and B are scheduled. It maps `parent`,
 *   so a summary whose children are all undated is undated too.
 */
/** `schedule: false` leaves the store with its planned dates and no live `autoSchedule`, so an edit moves nothing else. */
export function scenario(name, { schedule = true } = {}) {
  if (name === 'segments' || name === 'segmentdays') return segmentScenario(name === 'segmentdays');
  const plans = {
    backward: [
      { id: 'A', name: 'Task A', kind: 'task', duration: DAY },
      { id: 'B', name: 'Task B', kind: 'task', duration: 2 * DAY, preds: [{ source: 'A' }] },
      { id: 'C', name: 'Task C', kind: 'task', duration: DAY, preds: [{ source: 'B' }], due: '2026-11-12' },
      { id: 'D', name: 'Task D', kind: 'task', duration: DAY, due: '2026-11-13' },
    ],
    constraints: [
      { id: 'A', name: 'Task A', kind: 'task', duration: DAY },
      { id: 'B', name: 'Task B', kind: 'task', duration: DAY, preds: [{ source: 'A' }] },
      { id: 'C', name: 'Task C', kind: 'task', duration: DAY, preds: [{ source: 'B' }], constraint: { type: 'FNLT', date: at(5, 17) } },
      { id: 'D', name: 'Task D', kind: 'task', duration: DAY, constraint: { type: 'MSO', date: at(6) } },
      { id: 'E', name: 'Task E', kind: 'task', duration: DAY, preds: [{ source: 'A' }], constraint: { type: 'ALAP' } },
    ],
    crew: [
      { id: 'A', name: 'Task A', kind: 'task', duration: DAY, assigned: [{ resource: 'ann' }] },
      { id: 'B', name: 'Task B', kind: 'task', duration: DAY, preds: [{ source: 'A' }], assigned: [] },
      { id: 'C', name: 'Task C', kind: 'task', duration: DAY, assigned: [{ resource: 'ann' }, { resource: 'bob' }] },
    ],
    links: [
      { id: 'A', name: 'Task A', kind: 'task', duration: DAY },
      { id: 'B', name: 'Task B', kind: 'task', duration: DAY, preds: [{ source: 'A' }] },
      { id: 'C', name: 'Task C', kind: 'task', duration: 2 * DAY, preds: [{ source: 'A', type: 'SS', lag: DAY / 2 }] },
      { id: 'D', name: 'Task D', kind: 'task', duration: DAY, preds: [{ source: 'B', type: 'FF' }] },
      { id: 'E', name: 'Task E', kind: 'task', duration: DAY, preds: [{ source: 'C', type: 'SF', lag: DAY }] },
      { id: 'F', name: 'Task F', kind: 'task', duration: DAY, preds: [{ source: 'C', type: 'FS' }, { source: 'D', type: 'SS' }] },
      { id: 'G', name: 'Task G', kind: 'task', duration: DAY, preds: [{ source: 'E', type: 'FF' }, { source: 'A', type: 'FS' }] },
    ],
    empty: [],
    tree: [
      { id: 'P', name: 'Project P', kind: 'summary' },
      { id: 'X', name: 'Task X', kind: 'task', duration: DAY, parent: 'P' },
      { id: 'A', name: 'Task A', kind: 'task', duration: DAY },
      { id: 'B', name: 'Task B', kind: 'task', duration: DAY },
    ],
    unscheduled: [
      { id: 'A', name: 'Task A', kind: 'task', duration: 2 * DAY },
      { id: 'U', name: 'Task U', kind: 'task', duration: 3 * DAY, preds: [{ source: 'A' }], undated: true },
      { id: 'B', name: 'Task B', kind: 'task', duration: DAY, preds: [{ source: 'U' }] },
      { id: 'N', name: 'Task N', kind: 'task', undated: true },
      { id: 'M', name: 'Milestone M', kind: 'milestone', undated: true },
    ],
  };
  const fnpreds = name === 'fnpreds';
  const nested = name === 'nestedpreds';
  const flat = plans[fnpreds ? 'constraints' : nested ? 'links' : name];
  if (!flat) throw new RangeError(`no scenario ${name}`);
  // The nested case keeps its links under `dep.blocks`, beside a key of its own, so a write through the accessor shows.
  const plan = nested ? flat.map(({ preds, ...r }) => ({ ...r, dep: { tag: r.id.toLowerCase(), ...(preds && { blocks: preds }) } })) : flat;
  const project = name === 'backward' ? { end: at(13, 17) } : { start: at(2) };
  const resources = name === 'crew' ? { records: createStore({ getId: (p) => p.id, records: people }), calendar: (p) => p.calendar, name: (p) => p.name } : undefined;
  const options = { project, calendar, calendars, ...(resources && { resources }) };
  const tree = name === 'unscheduled' || name === 'tree' ? { ...fields, parent: 'parent' } : nested ? { ...fields, predecessors: blocks } : fields;
  // An undated task stays unscheduled, so each starts with a placeholder date that `compress` replaces with its place.
  const seed = createStore({ getId: (r) => r.id, records: [] });
  autoSchedule(seed, tree, { ...options, gaps: 'compress' });
  seed.transact((d) => plan.forEach(({ undated, ...r }) => d.add(undated ? r : { ...r, start: at(2), end: at(2) })));
  const store = createStore({ getId: (r) => r.id, records: seed.ids().map((id) => seed.get(id)), historyLimit: 20 });
  const scheduler = schedule ? autoSchedule(store, tree, options) : undefined;
  const scenarioFields = fnpreds ? { ...fields, predecessors: (r) => r.preds } : tree;
  return { store, scheduler, fields: scenarioFields, project, resources, calendar, calendars };
}

/**
 * - `segments`: in UTC, split task P works Mon-Tue 2026-11-02 to 03 and Thu-Fri 05 to 06, its dates and segment
 *   elements offset ISO strings in two notations (`Z`, `+00:00`), one element with a key of its own.
 * - `segmentdays`: the same plan in dates only, the ends inclusive.
 */
export const SEGMENTS = {
  segments: { start: '2026-11-02T08:00Z', end: '2026-11-06T17:00:00+00:00', segments: [{ start: '2026-11-02T08:00:00+00:00', end: '2026-11-03T17:00:00+00:00', note: 'kept' }, { start: '2026-11-05T08:00Z', end: '2026-11-06T17:00Z' }] },
  segmentdays: { start: '2026-11-02', end: '2026-11-06', segments: [{ start: '2026-11-02', end: '2026-11-03', note: 'kept' }, { start: '2026-11-05', end: '2026-11-06' }] },
};
function segmentScenario(days) {
  const format = days ? isoDate : isoDateTime;
  const segmentFields = { start: keyField('start', format), end: keyField('end', format), duration: 'duration', kind: 'kind', name: 'name', constraint: 'constraint', predecessors: 'preds', segments: keySegments('segments', format) };
  const store = createStore({ getId: (r) => r.id, records: [{ id: 'P', name: 'Task P', kind: 'task', duration: 4 * DAY, ...SEGMENTS[days ? 'segmentdays' : 'segments'] }], historyLimit: 20 });
  const project = { start: at(2) };
  const scheduler = autoSchedule(store, segmentFields, { project, calendar, zone: 'UTC' });
  return { store, scheduler, fields: segmentFields, project, calendar, calendars, zone: 'UTC' };
}
