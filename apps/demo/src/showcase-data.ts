/**
 * Records of showcase.html: three projects that share four teams, in one plain list. Durations and dependencies are
 * written by hand; the scheduling engine sets the dates, so the page opens on a schedule `autoSchedule` would keep.
 * The names are made up and no service or company is meant.
 */
import { minuteFromCivil, schedule, WorkCalendar, type Assignment, type DayHours, type Minute, type Predecessor, type TaskKind } from '@flowact/scheduling';

export type ProjectId = 'warehouse' | 'portal' | 'training';

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly kind: TaskKind;
  readonly project: ProjectId;
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  /** Working minutes. */
  readonly duration?: number;
  readonly progress?: number;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
}

export interface Team {
  readonly id: string;
  readonly name: string;
}

export const DAY = 480;
const hours: DayHours = [[540, 1020]];
export const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const at = (month: number, day: number): Minute => minuteFromCivil({ year: 2027, month, day, hour: 9 });
export const START = at(1, 11);
/** The day the page calls today, fixed so the screen always shows the same week. */
export const TODAY = at(1, 27);
/** The month the workload opens on: the next one, where the plan can still change. */
export const NEXT_MONTH = at(2, 1);

export const TEAMS: readonly Team[] = [
  { id: 'design', name: 'Design' },
  { id: 'engineering', name: 'Engineering' },
  { id: 'field', name: 'Field crew' },
  { id: 'operations', name: 'Operations' },
];

export const PROJECTS: readonly { readonly id: ProjectId; readonly name: string }[] = [
  { id: 'warehouse', name: 'Warehouse fit-out' },
  { id: 'portal', name: 'Customer portal' },
  { id: 'training', name: 'Safety training' },
];

/** `[id, name, team, days, progress, ids it waits for, earliest start]`. No days makes a milestone; no team is unassigned. */
type Row = readonly [id: string, name: string, team: string | undefined, days: number, progress: number, after: readonly string[], from?: Minute];
const PLAN: Readonly<Record<ProjectId, readonly Row[]>> = {
  warehouse: [
    ['w1', 'Site survey', 'field', 6, 1, []],
    ['w2', 'Layout drawings', 'design', 4, 1, ['w1']],
    ['w3', 'Network cabling', 'engineering', 6, 1, ['w1']],
    ['w4', 'Electrical work', 'field', 13, 0.45, ['w1']],
    ['w5', 'Racking install', 'field', 9, 0, ['w2', 'w3', 'w4']],
    ['w6', 'Handover', 'operations', 0, 0, ['w5']],
  ],
  portal: [
    ['p1', 'Sign-in flow', 'design', 7, 1, [], at(1, 18)],
    ['p2', 'Help pages', 'operations', 6, 0.15, ['p1']],
    ['p3', 'Order history', 'engineering', 11, 0, ['p1']],
    ['p4', 'Usability test', 'design', 4, 0, ['p3']],
    ['p5', 'Invoice export', 'engineering', 8, 0, ['p3']],
    ['p6', 'Public launch', 'operations', 0, 0, ['p2', 'p4', 'p5']],
  ],
  training: [
    ['t1', 'Course outline', 'design', 6, 0, [], at(2, 1)],
    ['t2', 'Book venues', undefined, 4, 0, ['t1']],
    ['t3', 'Record lessons', 'design', 11, 0, ['t1']],
    ['t4', 'Enrollment opens', 'operations', 0, 0, ['t2', 't3']],
  ],
};

function build(): Task[] {
  const constraint = new Map<string, Minute>();
  const tasks: Task[] = PROJECTS.flatMap(({ id: project, name }) => [
    { id: project, name, kind: 'summary' as const, project },
    ...PLAN[project].map(([id, title, team, days, progress, after, from]): Task => {
      if (from !== undefined) constraint.set(id, from);
      return {
        id,
        name: title,
        project,
        parent: project,
        kind: days ? 'task' : 'milestone',
        ...(days && { duration: days * DAY, progress }),
        ...(after.length && { preds: after.map((source) => ({ source, type: 'FS' as const })) }),
        ...(team && { team: [{ resource: team }] }),
      };
    }),
  ]);
  const result = schedule({
    tasks: tasks.map((t) => ({
      id: t.id,
      ...(t.parent && { parent: t.parent }),
      ...(constraint.has(t.id) && { constraint: { type: 'SNET' as const, date: constraint.get(t.id)! } }),
      ...(t.kind === 'task' ? { kind: t.kind, duration: t.duration! } : { kind: t.kind }),
    })),
    links: tasks.flatMap((t) => (t.preds ?? []).map((p) => ({ id: `${p.source}>${t.id}`, source: String(p.source), target: t.id, type: 'FS' as const }))),
    project: { start: START },
    calendar,
  });
  if (!result.ok) throw new Error('the showcase plan has a cycle');
  return tasks.map((t) => {
    const { start, end } = result.tasks.get(t.id)!;
    return { ...t, start, end };
  });
}

export const TASKS: readonly Task[] = build();

export interface Week {
  readonly week: string;
  readonly warehouse: number;
  readonly portal: number;
  readonly training: number;
}

const label = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dayText = (t: number): string => label.format(t * 60_000);

/** Working days planned per project in each week from the first Monday through the last task's end. */
export function weeksOf(tasks: readonly Task[]): Week[] {
  const work = tasks.filter((t) => t.kind === 'task' && t.start !== undefined && t.end !== undefined);
  const week = 7 * 1440;
  const first = START - 540;
  const count = Math.ceil((Math.max(...work.map((t) => t.end!)) - first) / week);
  return Array.from({ length: count }, (_, i) => {
    const from = (first + i * week) as Minute;
    const days = (project: ProjectId): number =>
      work.filter((t) => t.project === project).reduce((sum, t) => {
        const [a, b] = [Math.max(from, t.start!) as Minute, Math.min(from + week, t.end!) as Minute];
        return a < b ? sum + calendar.workBetween(a, b) / DAY : sum;
      }, 0);
    return { week: dayText(from), warehouse: days('warehouse'), portal: days('portal'), training: days('training') };
  });
}
