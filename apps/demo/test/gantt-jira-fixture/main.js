// The Jira contract fixture's issues on a Gantt for gantt-jira.test.mjs, read and written in Jira's notation through the
// reference adapter's date-only fields. ORB-5, 7 and 9 have only a due date. `?scheduler` puts autoSchedule on the store,
// `?milestone` makes ORB-2 a milestone, `?summary` makes it the summary of SPAN, `?fit` leaves
// the grid's width to the Gantt, and `?estimate` maps the original estimate as each issue's duration.
import { createStore } from '@flowact/data';
import { createGantt } from '@flowact/gantt';
import { jiraIssueFields } from '@flowact/reference';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import contract from '../../../../fixtures/contracts/jira/issues.json';

const jira = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: 8, daysPerWeek: 5 });
const hours = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const search = new URLSearchParams(location.search);
const kind = { read: (r) => (r.key === 'ORB-2' ? 'milestone' : 'task'), write: (r) => r };
const fields = {
  start: jira.start,
  end: jira.due,
  name: { read: (r) => r.fields.summary, write: (r, summary) => ({ ...r, fields: { ...r.fields, summary } }) },
  ...(search.has('milestone') && { kind }),
  ...(search.has('summary') && { kind: { ...kind, read: (r) => (r.key === 'ORB-2' ? 'summary' : 'task') }, parent: { read: (r) => (r.key === 'SPAN' ? 'ORB-2' : null), write: (r) => r } }),
  ...(search.has('estimate') && { duration: jira.estimate }),
};
const project = { start: minuteFromCivil({ year: 2026, month: 10, day: 19 }) };
const store = createStore({ getId: (r) => r.key, records: contract.issues, historyLimit: 20 });
const scheduler = search.has('scheduler') ? autoSchedule(store, fields, { project, calendar, zone: 'UTC' }) : undefined;
const gantt = createGantt(document.getElementById('root'), {
  store,
  fields,
  calendar,
  zone: 'UTC',
  project,
  today: false,
  label: 'Issues',
  ...(!search.has('fit') && { gridWidth: 300 }),
  columns: [
    { id: 'key', header: 'Key', value: (r) => r.key, width: 80 },
    { id: 'summary', header: 'Summary', value: (r) => r.fields.summary, width: 200 },
  ],
  ...(scheduler && { scheduler }),
});
Object.assign(window, { gantt, store });
