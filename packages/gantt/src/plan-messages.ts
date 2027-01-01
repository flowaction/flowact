import type { LevelReason } from '@flowact/scheduling';
import type { PlanChangeKind, PlanField, PlanLeft } from './plan-versions.ts';

/** What `planLeft` says of one thing `planRestore` could not put back, with the names in place of the ids. */
export interface PlanLeftText {
  readonly kind: PlanLeft['kind'];
  readonly task: string;
  /** The name of the other task or the resource it is about; absent for `children`, `locked` and `schedule`. */
  readonly other?: string;
  /** For `schedule`, what the automatic schedule gave another value, by its `planField` text. */
  readonly fields?: readonly string[];
}

/**
 * Replaceable texts of `planTable` and `planRestore`, English by default. Give them in the `messages` of both, beside the
 * Gantt's: the `gantt` set of a language pack holds the two.
 */
export interface PlanMessages {
  /** What happened to a task, or to one value of it. */
  planChange(kind: PlanChangeKind): string;
  /** Headers of `planTable`; the task column takes `taskField`. */
  planColumn(column: 'change' | 'before' | 'after'): string;
  planField(field: PlanField): string;
  /** A value that is on or off: scheduled by hand, active. */
  planFlag(on: boolean): string;
  /** `planRestore` is done: `count` tasks put back, `moved` other tasks moved by the schedule, `left` things not put back. */
  planRestored(count: number, moved: number, left: number): string;
  planLeft(left: PlanLeftText): string;
  /** Why leveling left `task` where it is (`explainLevel`), for the app to show. */
  levelReason(reason: LevelReason, task: string): string;
}

const CHANGES: Record<PlanChangeKind, string> = { added: 'Added', removed: 'Removed', moved: 'Moved', changed: 'Changed' };
const COLUMNS = { change: 'Change', before: 'Before', after: 'After' };
const FIELDS: Record<PlanField, string> = {
  name: 'Name',
  kind: 'Kind',
  parent: 'Summary task',
  dates: 'Dates',
  duration: 'Duration',
  segments: 'Segments',
  progress: 'Progress',
  constraint: 'Constraint',
  secondConstraint: 'Second constraint',
  calendar: 'Calendar',
  deadline: 'Deadline',
  manual: 'Scheduled by hand',
  active: 'Active',
  actualStart: 'Actual start',
  actualEnd: 'Actual end',
  remaining: 'Remaining work',
  work: 'Work',
  fixed: 'Kept value',
  projectKey: 'Project',
  predecessors: 'Predecessor',
  assignments: 'Resource',
};
const REASONS: Record<LevelReason, string> = {
  started: 'has started',
  pinned: 'has a date it must keep',
  split: 'is split',
  early: 'starts before the dates leveled',
  capacity: 'needs more than is there on any of the dates leveled',
  slack: 'has too little slack to reach a free place',
  schedule: 'would break a constraint in a free place',
  range: 'finds no free place in the dates leveled',
  pushed: 'now ends after the dates leveled',
};
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const DEFAULT_PLAN_MESSAGES: PlanMessages = {
  planChange: (kind) => CHANGES[kind],
  planColumn: (column) => COLUMNS[column],
  planField: (field) => FIELDS[field],
  planFlag: (on) => (on ? 'Yes' : 'No'),
  planRestored: (n, moved, left) =>
    `${n ? `Put back ${count(n, 'task', 'tasks')}` : 'Nothing was put back'}${moved ? `, ${count(moved, 'other task', 'other tasks')} moved` : ''}${left ? `, ${count(left, 'thing', 'things')} could not be put back` : ''}`,
  planLeft({ kind, task, other, fields }) {
    switch (kind) {
      case 'link':
        return `${task}: no link from ${other}, which is gone`;
      case 'assignment':
        return `${task}: not assigned to ${other}, who is gone`;
      case 'parent':
        return `${task}: no summary task, because ${other} is gone`;
      case 'loop':
        return `${task}: not moved into ${other}, which is one of its own subtasks`;
      case 'children':
        return `${task}: not removed, because it has subtasks that stay`;
      case 'locked':
        return `${task} is read only`;
      case 'schedule':
        return `${task}: the automatic schedule gave other values: ${fields?.join(', ')}`;
    }
  },
  levelReason: (reason, task) => `${task} ${REASONS[reason]}`,
};
