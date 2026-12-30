/**
 * Calendar heatmap recipe over the Jira service fixture: the original estimate hours of the issues due on each
 * day. The chart knows only records, a time per record and an amount; the recipe picks the due date (date-only, so each
 * issue keeps its day in every zone) and the estimate in hours. An issue due without an estimate adds 0, so its day holds
 * a value of 0, unlike a day nothing is due on. `?time=created` shows how many issues were created on each day instead:
 * instants, whose day follows the chart's zone.
 */
import type { ChartMessages, RecordData } from '@flowact/chart';
import { jiraIssueFields, type JiraIssue } from '@flowact/reference';
import { timetrackingOptions } from '../../../fixtures/contracts/jira/config.json';
import { issues as issuesJson } from '../../../fixtures/contracts/jira/issues.json';
import { generated } from './chart-generated.ts';

const fields = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: timetrackingOptions.workingHoursPerDay, daysPerWeek: timetrackingOptions.workingDaysPerWeek });
const created = new URLSearchParams(location.search).get('time') === 'created';

let issues: readonly JiraIssue[] = generated?.issues ?? issuesJson;
const listeners = new Set<() => void>();

/** Estimate hours due per day, or issues created per day under `?time=created`. */
export const heatmapData = (): RecordData<JiraIssue> =>
  created
    ? { kind: 'records', records: issues, time: fields.created, shape: 'calendar' }
    : { kind: 'records', records: issues, time: fields.due, shape: 'calendar', amount: (issue) => (fields.estimate.read(issue) ?? 0) / 60 };

export const heatmapLabel = created ? 'Issues created' : 'Estimate hours due';

export const heatmapMessages: Partial<ChartMessages> = created ? {} : { cell: (date, value) => (value === null ? `${date}: nothing due` : `${date}: ${value} h due`) };

/** Calls `listener` after each `recordHeatmap()`. */
export const onHeatmap = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** ORB-3, estimated at 4 hours, becomes due on 2026-11-13. */
export function recordHeatmap(): void {
  issues = issues.map((issue) => (issue.key === 'ORB-3' ? { ...issue, fields: { ...issue.fields, duedate: '2026-11-13' } } : issue));
  for (const l of listeners) l();
}
