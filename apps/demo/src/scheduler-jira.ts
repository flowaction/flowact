/**
 * `?format=jira`: the Jira contract fixture's issues as events, read and written in Jira's own notation through time
 * fields. The start-date custom field and `duedate` are date-only, so an issue with both is an all-day event through its
 * due date, an issue with one of them is an all-day event on that day, and an issue with neither is off the calendar.
 */
import { wallTime } from '@flowact/recurrence';
import type { EventFields, EventWriter } from '@flowact/scheduler';
import raw from '../../../fixtures/contracts/jira/issues.json?raw';
import { jiraIssueFields, type JiraIssue } from '@flowact/reference';

const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: 8, daysPerWeek: 5 });

export type { JiraIssue };
export const jiraIssues: JiraIssue[] = JSON.parse(raw).issues;
export const jiraFields: EventFields<JiraIssue> = { start: jira.start, end: jira.due };
/** Issues do not recur and a new issue gets its id from the page, so the writer gets only an edited title: times go through the fields. */
export const jiraWriter: EventWriter<JiraIssue> = {
  newId: () => {
    throw new Error('the Jira page splits no series');
  },
  write: (r, f) => (f.title === undefined ? r : { ...r, fields: { ...r.fields, summary: f.title } }),
};
export const JIRA_DATE = wallTime(2026, 11, 16);
