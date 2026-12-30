/**
 * Cumulative flow recipe: how many Jira issues hold each status at the end of each week, as a stacked area over the
 * service fixture. The chart knows only a change list and opaque series keys; the recipe turns the service
 * data into both. A status is counted by its id (`series`), stacked in the board's column order from Backlog down to
 * Finished (`order`), and named from the issues' status objects (`messages.series`). Sprints with dates are reference
 * areas and range buttons, whole days as the board writes them.
 */
import type { ChangeData, ChartMessages, ChartRange } from '@flowact/chart';
import type { BucketUnit, FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { jiraChanges, type JiraIssue } from '@flowact/reference';
import { isoDate, isoDateTime, readBound } from '@flowact/time';
// Named imports let the build keep only these parts, so the changelog's `self` URL stays out of the air-gap scan.
import { values as changelog } from '../../../fixtures/contracts/jira/changelog.json';
import { boardConfiguration } from '../../../fixtures/contracts/jira/config.json';
import { issues as issuesJson } from '../../../fixtures/contracts/jira/issues.json';
import { values as sprintValues } from '../../../fixtures/contracts/jira/sprints.json';
import { generated } from './chart-generated.ts';
import { fromCreation } from './flow.ts';

interface Status {
  readonly id: string;
  readonly name: string;
}

const issues: readonly JiraIssue[] = issuesJson;
const { columns } = boardConfiguration.columnConfig;

/**
 * Each issue's status changes from its creation (flow.ts). The fixture holds the changelog of ORB-2 only, so the other
 * issues read as created in the status they hold now.
 */
const history: readonly FieldChange[] =
  generated?.statusChanges ??
  fromCreation(
    issues,
    'status',
    { id: (i) => i.id, created: (i) => isoDateTime.parse(i.fields.created as string, 'UTC')!.wall as number as Instant, value: (i) => i.fields.status },
    jiraChanges('40002', changelog).changes,
  );
let added: readonly FieldChange[] = [];
const listeners = new Set<() => void>();
const names = new Map(history.map((c) => [(c.after as Status).id, (c.after as Status).name]));

/** The chart's data: the status changes in `at` order, counted at the end of each `unit`. */
export const flowData = (unit: BucketUnit): ChangeData => ({
  kind: 'changes',
  changes: [...history, ...added].sort((a, b) => a.at - b.at),
  field: 'status',
  unit,
  series: (status) => (status as Status).id,
  order: columns.flatMap((c) => c.statuses.map((s) => s.id)),
});

export const flowMessages: Partial<ChartMessages> = { series: (id) => names.get(id) ?? id };

/** Calls `listener` after each `recordFlow()`. */
export const onFlow = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** ORB-3 moves from To Do to In Progress on 2026-11-17. */
export function recordFlow(): void {
  added = [{ id: '40003', field: 'status', at: Date.parse('2026-11-17T09:00:00-05:00') as Instant, before: { id: '1', name: 'To Do' }, after: { id: '3', name: 'In Progress' } }];
  for (const l of listeners) l();
}

const day = (raw: string) => isoDate.parse(raw.slice(0, 10), 'UTC')!;
export const sprints: readonly ChartRange[] = sprintValues.flatMap((s) =>
  'startDate' in s && 'endDate' in s ? [{ from: day(s.startDate).wall, to: readBound(day(s.endDate), true), label: s.name }] : [],
);
