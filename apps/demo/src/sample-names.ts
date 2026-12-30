/**
 * Names for the generated demo data, so the pages read like a team's projects instead of "Task 1.1.1" and "item 10".
 * Every name comes from the service fixtures (`fixtures/contracts`: Asana, ClickUp, Jira, monday, iCalendar,
 * MSPDI). Domain names live here and in the pages only; no package sees them. Each name is a function of an index, so a
 * page draws the same data every run and a test can name the row it reads. No name holds a regular expression
 * metacharacter, as tests build patterns from them, and none is longer than a PERT card shows with a round number.
 */

const PEOPLE = ['Hana Seo', 'Ola Berg', 'Mirela Dobos', 'Tomas Lindqvist', 'Ines Varga', 'Kenji Arai', 'Paulo Reis', 'Ruth Okafor', 'Rhea Lind', 'Tomas Ueda', 'Minji Kim', 'Seoyun Han'];
const PROJECTS = ['Greenhouse retrofit', 'Field season logistics', 'Import pipeline', 'Data platform'];
const PHASES = ['Discovery', 'Plan', 'Design', 'Sourcing', 'Build', 'Install', 'Test', 'Review', 'Release'];
const TASKS = [
  'Sign-off and freeze', 'Pick vent supplier', 'Order glazing panels', 'Site safety walk', 'Pour foundation', 'Book vehicle rentals',
  'Compare rental quotes', 'Collect driver licences', 'Approve travel budget', 'Route plan per site', 'Mark fuel stops', 'Renew the depot lease',
  'Inspect', 'Collect field list', 'Draft record schema', 'Map to target fields', 'Parse source rows', 'Build import job',
  'Build export job', 'Wire retry policy', 'Backoff table', 'Fix flaky upload test', 'Load test', 'Draft spec', 'Review spec',
  'Prepare environment', 'Design sign-off', 'Collect feedback', 'Write changelog', 'Write release notes', 'Tag build', 'Sign artifacts',
  'Publish release notes', 'Post-release review', 'Handover notes', 'Sign venue contract', 'Backlog grooming', 'Retrospective',
  'Glazing installed', 'Release gate', 'Draft the import spec', 'Customer webinar',
];
/** Numbers a task tracks, then hours per week. */
const MEASURES = ['Estimate h', 'Spent h', 'Remaining h', 'Effort', 'Points', 'Cost'];
const EVENTS = [
  'Standup', 'Weekly design review', 'Planning offsite', 'Release branch cut', 'Monthly demo', 'Support rotation', 'Kickoff',
  'Retrospective', 'Backlog grooming', 'Customer webinar', 'Design sign-off', 'Site safety walk', 'Load test', 'Post-release review',
  'Draft the import spec', 'Year-end freeze',
];

/** `list[i]`, and past the end the list again with a round number (`Hana Seo 2`), so no two indexes share a name. */
const nth = (list: readonly string[], i: number): string => `${list[i % list.length]}${i < list.length ? '' : ` ${Math.floor(i / list.length) + 1}`}`;
/** `list[i]`, wrapping: names repeat, as task and event titles do in real data. */
const wrap = (list: readonly string[], i: number): string => list[i % list.length] as string;

export const person = (i: number): string => nth(PEOPLE, i);
export const project = (i: number): string => nth(PROJECTS, i);
export const phase = (i: number): string => nth(PHASES, i);
export const task = (i: number): string => wrap(TASKS, i);
/** A task name no other index has: Gantt and Kanban tests name rows and cards by it. */
export const uniqueTask = (i: number): string => nth(TASKS, i);
export const event = (i: number): string => wrap(EVENTS, i);
export const measure = (j: number): string => MEASURES[j] ?? `Week ${j - MEASURES.length + 1}`;
