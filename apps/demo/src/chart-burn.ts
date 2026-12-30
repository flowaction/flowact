/**
 * Burndown and burnup recipe: the estimated hours left and done in a ClickUp sprint at the end of each day, two lines
 * over the service fixture. The chart knows only a change list, opaque series keys and an amount per record;
 * the recipe turns the service data into them. A sprint is a List with a start and a due date (date-only, 04:00 in the
 * zone of the user who set them, here the fixture user's), and its tasks are the List's. A task is done once its
 * `date_closed` is set, so the counted field is `date_closed`: null from `date_created`, the closing time from then on.
 * A task's amount is its `time_estimate` in hours, 0 without one. The done line is the burnup, which is also the
 * S-curve: the work done so far, which only grows unless a task reopens.
 */
import type { ChangeData, ChartMessages, ChartRange } from '@flowact/chart';
import type { BucketUnit, FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { clickupTaskFields, type ClickUpTask } from '@flowact/reference';
import { readBound, toDateOnly, type TimeField } from '@flowact/time';
import { due_date, id as listId, name as listName, start_date } from '../../../fixtures/contracts/clickup/list.json';
import { tasks as tasksJson } from '../../../fixtures/contracts/clickup/tasks.json';
import { user } from '../../../fixtures/contracts/clickup/user.json';
import { generated } from './chart-generated.ts';

const fields = clickupTaskFields({ userZone: user.timezone });
const sprintList = { id: listId, start_date, due_date };
/** The sprint's days on the wall clock, from its start date to the end of its due date. */
export const sprint: ChartRange = {
  from: toDateOnly(fields.start.read(sprintList, user.timezone)!).wall,
  to: readBound(toDateOnly(fields.due.read(sprintList, user.timezone)!), true),
  label: listName,
};

const tasks: readonly ClickUpTask[] = tasksJson.filter((t) => t.list.id === listId);
const instant = (field: TimeField<ClickUpTask>, t: ClickUpTask) => field.read(t, 'UTC')?.wall as number as Instant | undefined;
/** Each task's `date_closed` changes: null from its creation, with no `before` since it did not exist, then its closing. */
const history: readonly FieldChange[] = tasks.flatMap((t) => {
  const closed = instant(fields.closed, t);
  return [{ id: t.id, field: 'date_closed', at: instant(fields.created, t)!, after: null }, ...(closed === undefined ? [] : [{ id: t.id, field: 'date_closed', at: closed, before: null, after: t.date_closed }])];
});
const hours = new Map(tasks.map((t) => [t.id, (fields.estimate.read(t) ?? 0) / 60]));
let added: readonly FieldChange[] = [];
const listeners = new Set<() => void>();

/** The chart's data: remaining and done hours over the sprint, or the generated issues' 26 weeks under `?generate=`, read at the end of each `unit`. */
export const burnData = (unit: BucketUnit): ChangeData => ({
  kind: 'changes',
  changes: [...(generated?.resolved ?? history), ...added].sort((a, b) => a.at - b.at),
  field: generated ? 'resolved' : 'date_closed',
  unit,
  series: (closed) => (closed === null ? 'remaining' : 'done'),
  order: ['remaining', 'done'],
  shape: 'line',
  amount: (id) => (generated?.hours ?? hours).get(id as string) ?? 0,
  range: generated?.range ?? sprint,
});

const NAMES: Readonly<Record<string, string>> = { remaining: 'Remaining', done: 'Done' };
export const burnMessages: Partial<ChartMessages> = { series: (key) => NAMES[key] ?? key };

/** Calls `listener` after each `recordBurn()`. */
export const onBurn = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Tag build (half an hour) closes on 2026-11-10 at 15:00 in Berlin. */
export function recordBurn(): void {
  const at = Date.parse('2026-11-10T15:00:00+01:00') as Instant;
  added = [{ id: 'k3p7a03', field: 'date_closed', at, before: null, after: String(at) }];
  for (const l of listeners) l();
}
