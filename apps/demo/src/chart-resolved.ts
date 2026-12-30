/**
 * Throughput and lead time recipes over the Jira service fixture: how many issues are resolved in each week
 * (bars), and how long issues took from creation to resolution (a histogram). The chart knows only a change list and an
 * opaque series key, or two time fields per record and a way to measure; the recipe turns the service data into them.
 *
 * An issue is resolved once its `resolutiondate` is set, so throughput counts the changes of that field into the
 * `resolved` series: null at `created`, with no `before` since the issue did not exist, then the resolution time. Lead
 * time runs from `created` to `resolutiondate`: the fixture has no time work started on a resolved issue, so the
 * recipe measures lead time, not cycle time. A consumer with such a time passes its field as `start`.
 *
 * Jira's time tracking settings give 8 working hours a day on 5 days a week but not which hours, so the recipe's work
 * calendar is Monday to Friday 09:00 to 17:00 on the chart zone's wall clock, and a bin is one working day. `?measure=`
 * picks `work` (default), `wall` or `elapsed`; the last two take day bins. `?bin=` sets the bin in minutes.
 */
import type { ChangeData, ChartMessages, DurationData } from '@flowact/chart';
import type { BucketUnit, FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { jiraIssueFields, type JiraIssue } from '@flowact/reference';
import { WorkCalendar, type DayHours } from '@flowact/scheduling';
import type { TimeField } from '@flowact/time';
import { timetrackingOptions } from '../../../fixtures/contracts/jira/config.json';
import { issues as issuesJson } from '../../../fixtures/contracts/jira/issues.json';
import { generated } from './chart-generated.ts';

const { workingHoursPerDay, workingDaysPerWeek } = timetrackingOptions;
const fields = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: workingHoursPerDay, daysPerWeek: workingDaysPerWeek });
const START = 9 * 60;
const hours: DayHours = [[START, START + workingHoursPerDay * 60]];
/** Monday to Friday 09:00 to 17:00. */
const calendar = new WorkCalendar({ week: Array.from({ length: 7 }, (_, day) => (day >= 1 && day <= workingDaysPerWeek ? hours : [])) });

let issues: readonly JiraIssue[] = generated?.issues ?? issuesJson;
const listeners = new Set<() => void>();
const instant = (field: TimeField<JiraIssue>, issue: JiraIssue) => field.read(issue, 'UTC')?.wall as number as Instant | undefined;

/** Each issue's `resolutiondate` changes: null from its creation, then its resolution time if it has one. */
const history = (): FieldChange[] =>
  issues
    .flatMap((issue) => {
      const resolved = instant(fields.resolved, issue);
      const created: FieldChange = { id: issue.id, field: 'resolutiondate', at: instant(fields.created, issue)!, after: null };
      return resolved === undefined ? [created] : [created, { id: issue.id, field: 'resolutiondate', at: resolved, before: null, after: issue.fields.resolutiondate }];
    })
    .sort((a, b) => a.at - b.at);

/** Issues resolved per `unit`. */
export const throughputData = (unit: BucketUnit): ChangeData => ({
  kind: 'changes',
  changes: history(),
  field: 'resolutiondate',
  unit,
  series: (resolved) => (resolved === null ? null : 'resolved'),
  shape: 'bar',
});

export const throughputMessages: Partial<ChartMessages> = { series: () => 'Resolved' };

const params = new URLSearchParams(location.search);
const measure = params.get('measure') ?? 'work';
const bin = params.get('bin');

/** Lead time of the resolved issues, measured as `?measure=` says. */
export const leadTimeData = (): DurationData<JiraIssue> => ({
  kind: 'durations',
  records: issues,
  start: fields.created,
  end: fields.resolved,
  measure: measure === 'work' ? calendar : (measure as 'wall' | 'elapsed'),
  bin: bin ? Number(bin) : measure === 'work' ? workingHoursPerDay * 60 : 1440,
});

/** Calls `listener` after each `recordResolved()`. */
export const onResolved = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** ORB-7 is resolved on 2026-11-10 at 10:00 in New York. */
export function recordResolved(): void {
  issues = issues.map((issue) => (issue.key === 'ORB-7' ? { ...issue, fields: { ...issue.fields, resolutiondate: '2026-11-10T10:00:00.000-0500' } } : issue));
  for (const l of listeners) l();
}
