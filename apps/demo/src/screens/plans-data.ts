/**
 * Records of the plans screen: five projects that share ten teams, in one plain list. Lengths and links are written by
 * hand and the scheduling engine sets the dates, once as first planned and once with what each task ran over, so late
 * tasks and double bookings follow from the data. The names are made up and no service or company is meant.
 */
import { createStore, type Id, type RecordField, type Scalar } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import type { ColumnDef } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import type { EventWriter } from '@flowact/scheduler';
import { assignmentField, autoSchedule, minuteFromCivil, schedule, WorkCalendar, type Assignment, type DayHours, type Minute, type Predecessor } from '@flowact/scheduling';
import { keyField, minutes, type TimeField } from '@flowact/time';
import { assignmentLanes, valueLanes, ZOOM_LEVELS } from '@flowact/timeline';

export interface Plan {
  readonly id: string;
  readonly name: string;
  readonly kind: 'task' | 'milestone';
  readonly project: string;
  readonly start: Minute;
  readonly end: Minute;
  /** Working minutes. */
  readonly duration: number;
  readonly progress: number;
  /** The dates the plan was agreed on. */
  readonly plannedStart: Minute;
  readonly plannedEnd: Minute;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly rank?: string;
}
export interface Named {
  readonly id: string;
  readonly name: string;
}

export const DAY = 480;
const hours: DayHours = [[540, 1020]];
export const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const at = (month: number, day: number): Minute => minuteFromCivil({ year: 2027, month, day, hour: 9 });
export const START = at(1, 4);
/** The day the screen calls today, fixed so it always opens on the same week. */
export const TODAY = at(2, 3);

export const TEAMS: readonly Named[] = [
  { id: 'survey', name: 'Survey' },
  { id: 'design', name: 'Design' },
  { id: 'civil', name: 'Civil works' },
  { id: 'electric', name: 'Electrical' },
  { id: 'network', name: 'Network' },
  { id: 'software', name: 'Software' },
  { id: 'content', name: 'Content' },
  { id: 'purchase', name: 'Purchasing' },
  { id: 'safety', name: 'Safety' },
  { id: 'support', name: 'Support' },
];
export const PROJECTS: readonly Named[] = [
  { id: 'hall', name: 'Harbor hall refit' },
  { id: 'portal', name: 'Booking portal' },
  { id: 'depot', name: 'North depot' },
  { id: 'course', name: 'Safety course' },
  { id: 'fair', name: 'Spring fair' },
];

/** `[name, team, working days, places back in the list it waits for, days it runs over, first start]`. No days makes a milestone. */
type Row = readonly [name: string, team: string | null, days: number, after?: readonly number[], over?: number, from?: Minute];
const ROWS: Readonly<Record<string, readonly Row[]>> = {
  hall: [
    ['Measure the hall', 'survey', 3],
    ['Floor drawings', 'design', 6, [1]],
    ['Structural check', 'safety', 3, [2]],
    ['Order steel', 'purchase', 4, [2]],
    ['Strip the old floor', 'civil', 7, [2], 2],
    ['Lay cable ducts', 'electric', 5, [1]],
    ['Pour the new floor', 'civil', 6, [2, 1, 3]],
    ['Main power board', 'electric', 5, [2]],
    ['Lighting', 'electric', 7, [2]],
    ['Wireless points', 'network', 4, [3]],
    ['Fire doors', null, 5, [4]],
    ['Wayfinding signs', 'design', 4, [5]],
    ['Fire inspection', 'safety', 2, [2, 4]],
    ['Final cleaning', 'support', 2, [1, 5]],
    ['Hall reopens', 'support', 0, [1]],
  ],
  portal: [
    ['Visitor interviews', 'design', 5, [], 0, at(1, 6)],
    ['Screen drafts', 'design', 7, [1]],
    ['Room and seat data', 'software', 6, [2]],
    ['Search and filters', 'software', 8, [2, 1]],
    ['Payment link', 'software', 6, [1]],
    ['Help texts', 'content', 5, [3]],
    ['Load test', 'network', 3, [2]],
    ['Usability round', 'design', 4, [3], 2],
    ['Fix list', 'software', 5, [1, 2]],
    ['Train the front desk', 'support', 3, [4]],
    ['Privacy review', null, 4, [6]],
    ['Data import', 'software', 4, [3]],
    ['Launch notes', 'content', 2, [3, 1]],
    ['Portal opens', 'software', 0, [1, 4, 3]],
  ],
  depot: [
    ['Site survey', 'survey', 4, [], 0, at(1, 11)],
    ['Soil report', 'survey', 5, [1]],
    ['Yard layout', 'design', 5, [2]],
    ['Groundwork', 'civil', 9, [2, 1]],
    ['Drainage', 'civil', 6, [1]],
    ['Racking order', 'purchase', 5, [3], 4],
    ['Power line', 'electric', 6, [3]],
    ['Gate and fence', 'civil', 5, [3]],
    ['Cameras', 'network', 4, [2, 1]],
    ['Racking install', 'civil', 8, [5, 4]],
    ['Forklift bays', null, 4, [4]],
    ['Dock levelers', 'electric', 5, [5]],
    ['Emergency plan', 'safety', 3, [3]],
    ['Trial week', 'support', 5, [4, 3, 5]],
    ['Depot opens', 'support', 0, [1]],
  ],
  course: [
    ['Course outline', 'safety', 4, [], 0, at(1, 18)],
    ['Lesson scripts', 'content', 7, [1], 2],
    ['Book training rooms', 'support', 2, [2]],
    ['Record lessons', 'content', 8, [2]],
    ['Slides and handouts', 'design', 5, [3]],
    ['Quiz questions', 'safety', 4, [4]],
    ['Upload to the portal', 'software', 3, [3, 2]],
    ['Order helmets', 'purchase', 3, [7]],
    ['Pilot group', 'safety', 5, [2, 3]],
    ['Corrections', 'content', 4, [1]],
    ['Trainer briefing', 'support', 2, [1]],
    ['Course starts', 'safety', 0, [1]],
  ],
  fair: [
    ['Pick the date', 'support', 2, [], 0, at(1, 25)],
    ['Stand plan', 'design', 5, [1]],
    ['Call for exhibitors', 'content', 6, [2]],
    ['Rent tents', 'purchase', 4, [2]],
    ['Stage power', 'electric', 4, [3]],
    ['Ticket shop', 'software', 6, [4]],
    ['Printed program', 'content', 5, [4]],
    ['Permit request', null, 6, [7]],
    ['Volunteer roster', 'support', 4, [5]],
    ['First aid post', 'safety', 2, [2]],
    ['Build the stands', 'civil', 5, [7, 9]],
    ['Sound check', 'network', 2, [1]],
    ['Fair opens', 'support', 0, [1, 5]],
  ],
};

interface Draft extends Omit<Plan, 'start' | 'end' | 'progress' | 'plannedStart' | 'plannedEnd'> {
  readonly over: number;
  readonly from: Minute | undefined;
}
const drafts: readonly Draft[] = PROJECTS.flatMap(({ id: project }) =>
  ROWS[project]!.map(([name, team, days, after = [], over = 0, from], i) => ({
    id: `${project}-${i + 1}`,
    name,
    kind: days ? 'task' : 'milestone',
    project,
    duration: days * DAY,
    over: over * DAY,
    from,
    ...(after.length && { preds: after.map((back) => ({ source: `${project}-${i + 1 - back}` })) }),
    ...(team && { team: [{ resource: team }] }),
  })),
);

function dates(over: boolean) {
  const result = schedule({
    tasks: drafts.map((d) => ({
      id: d.id,
      ...(d.from !== undefined && { constraint: { type: 'SNET' as const, date: d.from } }),
      ...(d.kind === 'task' ? { kind: d.kind, duration: d.duration + (over ? d.over : 0) } : { kind: d.kind }),
    })),
    links: drafts.flatMap((d) => (d.preds ?? []).map(({ source }) => ({ id: `${source}>${d.id}`, source: String(source), target: d.id, type: 'FS' as const }))),
    project: { start: START },
    calendar,
  });
  if (!result.ok) throw new Error('the plans have a cycle');
  return result.tasks;
}
const planned = dates(false);
const now = dates(true);

export const PLANS: readonly Plan[] = drafts.map(({ over, from: _from, ...d }) => {
  const { start, end } = now.get(d.id)!;
  const duration = d.duration + over;
  const done = start < TODAY && duration ? Math.min(1, calendar.workBetween(start, TODAY) / duration) : 0;
  const first = planned.get(d.id)!;
  return { ...d, duration, start, end, progress: Math.round(done * 20) / 20, plannedStart: first.start, plannedEnd: first.end };
});

export const store = createStore<Plan>({ getId: (plan) => plan.id, historyLimit: 100, records: PLANS });
export const fields: GanttFields<Plan> = {
  name: 'name', kind: 'kind', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress',
  predecessors: 'preds', assignments: 'team', baselineStart: 'plannedStart', baselineEnd: 'plannedEnd',
};
export const scheduler = autoSchedule(store, fields, { project: { start: START }, calendar });

export const all = (): Plan[] => store.ids().map((id) => store.get(id)!);
export const teamOf = (plan: Plan): string | null => (plan.team?.[0]?.resource as string | undefined) ?? null;
export const nameOf = (list: readonly Named[], id: string | null): string => list.find((x) => x.id === id)?.name ?? '';
export const isLate = (plan: Plan): boolean => plan.end > plan.plannedEnd && plan.progress < 1;

/** Tasks still to finish that start while an earlier one of the same team runs. */
export function doubleBooked(plans: readonly Plan[]): Set<string> {
  const out = new Set<string>();
  for (const { id } of TEAMS) {
    let until = -Infinity;
    for (const plan of plans.filter((p) => p.kind === 'task' && teamOf(p) === id).sort((a, b) => a.start - b.start)) {
      if (plan.start < until && plan.progress < 1) out.add(plan.id);
      until = Math.max(until, plan.end);
    }
  }
  return out;
}

const dayText = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const day = (t: number): string => dayText.format(t * 60_000);
export const span = (plan: Plan): string => (day(plan.start) === day(plan.end) ? day(plan.end) : `${day(plan.start)} to ${day(plan.end)}`);
export const today = (): WallTime => (TODAY * 60_000) as WallTime;
const dateField = (key: 'start' | 'end') => keyField<Plan>(key, minutes);
export const title = (plan: Plan): string => plan.name;
export const projectColor = (plan: Plan): string => `var(--fs-chart-${PROJECTS.findIndex((p) => p.id === plan.project) + 1})`;
const items = (list: readonly Named[]) => list.map(({ id, name }) => ({ value: id, label: name }));
export const PROJECT_ITEMS = items(PROJECTS);
export const TEAM_ITEMS = items(TEAMS);

/** Writes one record in one undo step. False when the scheduler refuses, for a circle of links or a task it cannot place. */
export function edit(id: Id, change: Partial<Plan>): boolean {
  try {
    store.transact((draft) => draft.update(id, (plan) => ({ ...plan, ...change })));
    return true;
  } catch {
    return false;
  }
}
const withTeam = (plan: Plan, team: string | null): Plan => {
  const { team: _old, ...rest } = plan;
  return team ? { ...rest, team: [{ resource: team }] } : rest;
};
export const giveTeam = (id: Id, team: string | null) => store.transact((draft) => draft.update(id, (plan) => withTeam(plan, team)));

// Made once: a view is built again when one of these changes.
const assigned = assignmentField<Plan>('team');
export const LANES = { records: { ids: () => TEAMS.map((t) => t.id), get: (id: Id) => TEAMS.find((t) => t.id === id) }, name: (t: Named) => t.name, field: assignmentLanes(assigned), capacity: () => 1 };
export const LOAD = { assignments: assigned };
export const LOAD_FIELDS = { start: dateField('start'), end: dateField('end') };
export const LOAD_TEXT = { lane: 'Team', none: 'No team yet' };
// By place in the list, not `order`, which would keep a project on screen after the filter emptied it.
export const GROUP = [{ value: (plan: Plan) => PROJECTS.findIndex((p) => p.id === plan.project), label: (i: Scalar) => PROJECTS[Number(i)]!.name }];
export const SPAN_TEXT = { groupDates: (start: Minute, end: Minute) => `${day(start)} to ${day(end)}` };
export const ZOOM = ZOOM_LEVELS.map((level) => (level.name === 'week' ? { ...level, pxPerDay: 14 } : level));
export const ZOOMS = ['day', 'week', 'month'].map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }));
export const VIEWS = [
  { value: 'gantt', label: 'Gantt' },
  { value: 'board', label: 'Board' },
  { value: 'table', label: 'Table' },
  { value: 'calendar', label: 'Calendar' },
];
export const COLUMNS_BY_TEAM = [{ id: '', label: 'No team yet' }, ...TEAMS.map((t) => ({ id: t.id, label: t.name }))];
export const TEAM_COLUMN: RecordField<Plan, Scalar> = { read: (plan) => teamOf(plan) ?? '', write: (plan, team) => withTeam(plan, team ? String(team) : null) };
export const BY_START = [{ value: (plan: Plan) => plan.start, dir: 'asc' as const }];
export const CALENDAR_VIEWS = ['month', 'agenda'] as const;
export const CALENDAR_GROUPS = { field: valueLanes<Plan, Id>('project'), list: PROJECTS.map((p, i) => ({ key: p.id, name: p.name, color: `var(--fs-chart-${i + 1})` })) };
export const EVENTS: EventWriter<Plan> = { newId: () => crypto.randomUUID(), write: (plan, { title: name }) => (name ? { ...plan, name } : plan) };

const name: ColumnDef<Plan> = { id: 'name', header: 'Task', width: 210, value: title };
const crew: ColumnDef<Plan> = { id: 'team', header: 'Team', width: 110, value: (plan) => nameOf(TEAMS, teamOf(plan)) || (plan.kind === 'task' ? 'No team yet' : null) };
const ends: ColumnDef<Plan> = { id: 'end', header: 'End', width: 84, time: dateField('end'), dateFormat: { month: 'short', day: 'numeric' } };
/** The screen draws the cells of `name`, a button that opens the record, and of `late`, a badge. */
export const GANTT_COLUMNS: readonly ColumnDef<Plan>[] = [name, crew, ends, { id: 'project', header: 'Project', width: 150, value: (plan) => plan.project, format: (id) => nameOf(PROJECTS, String(id)) }];
export const TABLE_COLUMNS: readonly ColumnDef<Plan>[] = [
  name,
  { ...crew, editor: 'team', options: TEAMS.map((t) => t.name), set: (plan, value) => withTeam(plan, TEAMS.find((t) => t.name === value)?.id ?? null) },
  { id: 'start', header: 'Start', width: 90, time: dateField('start'), dateFormat: { month: 'short', day: 'numeric' } },
  ends,
  { id: 'days', header: 'Days', width: 100, align: 'end', value: (plan) => plan.duration / DAY, aggregate: 'sum' },
  { id: 'progress', header: 'Done', width: 90, align: 'end', value: (plan) => (plan.kind === 'task' ? Math.round(plan.progress * 100) : null), format: (value) => (value === null ? '' : `${value}%`) },
  { id: 'late', header: 'Against the plan', width: 160, value: (plan) => Math.round(calendar.workBetween(plan.plannedEnd, plan.end) / DAY) },
];

export interface Narrowed { readonly search: string; readonly project: string | null; readonly team: string | null }
export const showing = ({ search, project, team }: Narrowed): ((plan: Plan) => boolean) => {
  const text = search.trim().toLowerCase();
  return (plan) => (!project || plan.project === project) && (!team || teamOf(plan) === team) && plan.name.toLowerCase().includes(text);
};
/** The same as filters of the Gantt's columns, which is how it filters. */
export const columnFilters = ({ search, project, team }: Narrowed) => ({
  ...(search.trim() && { name: { kind: 'text' as const, op: 'contains' as const, value: search.trim() } }),
  ...(project && { project: { kind: 'set' as const, values: [project] } }),
  ...(team && { team: { kind: 'set' as const, values: [nameOf(TEAMS, team)] } }),
});
/** The calendar has no filter: a plan without a start is not on it. */
export const eventsOf = (shown: (plan: Plan) => boolean) => {
  const only = (key: 'start' | 'end'): TimeField<Plan> => ({ ...dateField(key), read: (plan, zone) => (shown(plan) ? dateField(key).read(plan, zone) : undefined) });
  return { start: only('start'), end: only('end') };
};

export function summary() {
  const plans = all();
  return {
    plans,
    clashes: doubleBooked(plans),
    end: day(Math.max(...plans.map((plan) => plan.end))),
    late: plans.filter(isLate).length,
    unassigned: plans.filter((plan) => plan.kind === 'task' && !teamOf(plan)).length,
    /** The rows of the search for a task. */
    entries: plans.map((plan) => ({ value: plan.id, label: plan.name, description: nameOf(PROJECTS, plan.project) })),
  };
}
