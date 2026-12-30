/**
 * showcase-views.html: tiles of one plan, each drawn whole at the size of a tile. Four show views that
 * showcase.html leaves out and four show one board, each in a preset of its own, for the README pictures; four more
 * carry the views the row on the documentation site's home page needs. Both sets are shot by
 * tools/readme-showcase.mjs.
 *
 * `?theme=` and the other theme keys of theme-query.ts put every tile in one look instead, which is how the
 * documentation site's home page shows the views side by side. Without a query nothing changes, so the README
 * pictures stay as they are.
 */
import { bar, createPlot, sankey } from '@flowact/chart';
import { createStore, type Relation } from '@flowact/data';
import { createGantt, type GanttFields } from '@flowact/gantt';
import { createGraph, listEdges, orthogonal, tree } from '@flowact/graph';
import { createGrid, type ColumnDef } from '@flowact/grid';
import { createKanban, kanbanCard } from '@flowact/kanban';
import { createScheduler } from '@flowact/scheduler';
import { assignmentField, autoSchedule, type Minute } from '@flowact/scheduling';
import { applyPreset, type Display } from '@flowact/theme';
import { graphite, ocean, pastel, plum, retro, sand } from '@flowact/theme/presets';
import { keyField, minutes, type WallTime } from '@flowact/time';
import { assignmentLanes, valueLanes, ZOOM_LEVELS } from '@flowact/timeline';
import { createTimeEditor, dateGrid } from '@flowact/time-editor';
import { createTimelineView } from '@flowact/timeline-view';
import { adoptStyle, BASE_CSS, FIELD_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { calendar, DAY, NEXT_MONTH, PROJECTS, START, TASKS, TEAMS, TODAY, weeksOf, type Task } from './showcase-data.ts';
import { queried } from './theme-query.ts';

for (const css of [TOKENS_CSS, BASE_CSS, FIELD_CSS]) adoptStyle(document.documentElement, css);

type Look = readonly [preset: Parameters<typeof applyPreset>[1], mode: Display['mode']];
/** The host of a tile, in the look the query asks for, or in its own. */
function tile(host: HTMLElement, [preset, mode]: Look): HTMLElement {
  if (queried) applyPreset(host.parentElement!, queried.preset, queried.display);
  else applyPreset(host.parentElement!, preset, { mode });
  return host;
}
const byId = (id: string, look: Look): HTMLElement => tile(document.getElementById(id)!, look);

/** One working week of a team. `[title, day of January 2027, start hour, hours, kind]` */
interface Meeting {
  readonly id: string;
  readonly title: string;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly kind: string;
  readonly allDay?: boolean;
}
const hour = (day: number, h: number): WallTime => Date.UTC(2027, 0, day, 0, h * 60) as WallTime;
const WEEK: readonly (readonly [string, number, number, number, string])[] = [
  ['Weekly plan', 25, 9, 1, 'plan'],
  ['Floor drawings', 25, 10.5, 2, 'work'],
  ['Budget check', 25, 14, 1, 'plan'],
  ['Cable delivery', 26, 9, 1.5, 'site'],
  ['Portal demo', 26, 13, 1, 'review'],
  ['Write help page', 26, 14.5, 2, 'work'],
  ['Site walk', 27, 9.5, 2, 'site'],
  ['Order history', 27, 13, 3, 'work'],
  ['Interview', 28, 9, 1, 'review'],
  ['Electrical test', 28, 10.5, 2, 'site'],
  ['Risk review', 28, 14, 1, 'plan'],
  ['Course outline', 29, 9, 2, 'work'],
  ['Team lunch', 29, 12, 1, 'plan'],
  ['Release review', 29, 14, 1.5, 'review'],
];
const week = createStore<Meeting>({
  getId: (m) => m.id,
  records: [
    { id: 'visit', title: 'Installers on site', start: hour(27, 0), end: hour(29, 0), kind: 'site', allDay: true },
    ...WEEK.map(([title, day, from, hours, kind]) => ({ id: title, title, start: hour(day, from), end: hour(day, from + hours), kind })),
  ],
});
createScheduler(byId('week', [ocean, 'light']), {
  store: week,
  fields: { start: (m) => m.start, end: (m) => m.end, allDay: (m) => m.allDay ?? false },
  writer: { newId: () => crypto.randomUUID(), write: (m, change) => ({ ...m, ...change }) as Meeting },
  title: (m) => m.title,
  groups: {
    field: valueLanes<Meeting, string>('kind'),
    list: [
      { key: 'plan', name: 'Planning', color: 'var(--fs-item-blue)' },
      { key: 'work', name: 'Focus time', color: 'var(--fs-item-green)' },
      { key: 'site', name: 'On site', color: 'var(--fs-item-orange)' },
      { key: 'review', name: 'Review', color: 'var(--fs-item-violet)' },
    ],
  },
  view: 'week',
  hiddenWeekdays: ['SA', 'SU'],
  date: hour(27, 0),
  now: () => hour(27, 11.75),
  hours: { from: 8, to: 17 },
  hourHeight: 36,
  toolbar: false,
  locale: 'en-US',
  hourCycle: 'h23',
  zone: 'UTC',
  label: 'Team calendar',
});

interface Topic {
  readonly id: string;
  readonly text: string;
  readonly parent?: string;
  /** The branch it hangs on, for its color. The branches of `LEFT` grow to the left. */
  readonly kind: string;
  readonly from: readonly Relation[];
}
const LEFT = ['people', 'money'];
const BRANCHES: Readonly<Record<string, readonly string[]>> = {
  Space: ['Floor plan', 'Power', 'Parking'],
  Dates: ['Test day', 'Move', 'Unpacking'],
  People: ['Desk plan', 'Training', 'First aid'],
  Money: ['Quotes', 'Deposit', 'Insurance'],
};
const topics = createStore<Topic>({
  getId: (t) => t.id,
  records: [
    { id: 'root', text: 'Office move', kind: 'root', from: [] },
    ...Object.entries(BRANCHES).flatMap(([text, leaves]) => {
      const kind = text.toLowerCase();
      return [{ id: kind, text, parent: 'root', kind, from: [{ source: 'root' }] }, ...leaves.map((leaf) => ({ id: leaf, text: leaf, parent: kind, kind, from: [{ source: kind }] }))];
    }),
  ],
});
createGraph(byId('map', [plum, 'light']), {
  store: topics,
  fields: { id: (t) => t.id, parent: 'parent', kind: 'kind', size: { read: (t) => (t.kind === 'root' ? { width: 124, height: 46 } : undefined), write: (t) => t }, edges: listEdges(topics, (t) => t.id, 'from') },
  layout: (g) => orthogonal(g, tree(g, { direction: 'right', nodeGap: 16, layerGap: 24, opposite: (id) => LEFT.includes(String(id)) }), { sides: 'left-right', margin: 8 }),
  node: (el) => ({ update: (t) => void (el.textContent = t.text), destroy: () => {} }),
  nodeSize: { width: 94, height: 38 },
  locale: 'en-US',
  label: 'Mind map of an office move',
});

/** What a day of each team costs, for the cost columns. */
const RATE: Readonly<Record<string, number>> = { design: 640, engineering: 720, field: 540, operations: 480 };
const money = (n: number | null | undefined): string => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n ?? 0);
const projectName = (id: unknown): string => PROJECTS.find((p) => p.id === id)?.name ?? '';
const days = (t: Task): number => (t.duration ?? 0) / DAY;
const budget = (t: Task): number => days(t) * (RATE[t.team?.[0]?.resource ?? ''] ?? 500);
const column = (id: string, header: string, width: number, value: (t: Task) => number): ColumnDef<Task> => ({ id, header, width, value, type: 'number', align: 'end', aggregate: 'sum' });
const tasks = createStore<Task>({ getId: (t) => t.id, records: TASKS.filter((t) => t.kind === 'task' && t.project !== 'training') });
createGrid(byId('cost', [graphite, 'dark']), {
  source: tasks,
  query: { groupBy: [{ value: (t) => t.project, order: ['warehouse', 'portal'], label: projectName }] },
  columns: [
    { id: 'name', header: 'Task', value: (t) => t.name, width: 196 },
    { id: 'team', header: 'Team', value: (t) => TEAMS.find((x) => x.id === t.team?.[0]?.resource)?.name ?? '', width: 112 },
    column('days', 'Days', 84, days),
    column('budget', 'Budget, $', 112, budget),
    column('spent', 'Spent, $', 112, (t) => Math.round(budget(t) * (t.progress ?? 0))),
  ],
  messages: {
    aggregate: () => '',
    groupRow: (_, { value, aggregates: a }) => `${projectName(value)}, ${a.days} days, ${money(a.spent)} of ${money(a.budget)} spent`,
  },
  rowHeight: 27,
  locale: 'en-US',
  label: 'Cost by project',
});

/** Planned days of the three projects per team, as in showcase-data.ts, and the kind of work they go to. */
const FLOW: readonly (readonly [from: string, to: string, days: number])[] = [
  ['Warehouse', 'Field crew', 28], ['Warehouse', 'Design', 4], ['Warehouse', 'Engineering', 6],
  ['Portal', 'Design', 11], ['Portal', 'Engineering', 19], ['Portal', 'Operations', 6],
  ['Training', 'Design', 17], ['Training', 'Operations', 4],
  ['Field crew', 'Plan', 6], ['Field crew', 'Build', 22],
  ['Design', 'Plan', 14], ['Design', 'Build', 14], ['Design', 'Review', 4],
  ['Engineering', 'Build', 21], ['Engineering', 'Review', 4],
  ['Operations', 'Plan', 4], ['Operations', 'Review', 6],
];
createPlot(byId('flow', [sand, 'light']), {
  label: 'Planned days by project, team, and kind of work',
  dataset: FLOW.map(([from, to, days]) => ({ from, to, days })),
  series: [sankey({ source: 'from', target: 'to', value: 'days', label: 'Days', labels: 'both', nodeGap: 16 })],
  locale: 'en-US',
});

interface Card {
  readonly id: number;
  readonly title: string;
  readonly status: string;
  readonly order: string;
  readonly label: readonly [text: string, color: string];
  readonly due: string;
  readonly done?: number;
  readonly people: readonly (readonly [name: string, color: string])[];
}
const [MK, JS, AL, RS] = [['Mina Kang', 'orange'], ['Jon Silva', 'blue'], ['Ada Lin', 'green'], ['Ravi Shah', 'violet']] as const;
const [SITE, PORTAL, COURSE] = [['Site', 'pink'], ['Portal', 'blue'], ['Course', 'violet']] as const;
const CARDS: readonly Omit<Card, 'id' | 'order'>[] = [
  { title: 'Book a room for the first course', status: 'todo', label: COURSE, due: 'Feb 4', people: [AL] },
  { title: 'Order the new pallet racks', status: 'todo', label: SITE, due: 'Feb 5', people: [MK, RS] },
  { title: 'Wire the packing area', status: 'doing', label: SITE, due: 'Feb 4', done: 0.45, people: [MK] },
  { title: 'Show past orders by month', status: 'doing', label: PORTAL, due: 'Feb 10', done: 0.6, people: [JS, AL] },
  { title: 'Survey the loading dock', status: 'done', label: SITE, due: 'Jan 18', done: 1, people: [MK, JS] },
  { title: 'Sign in with a work account', status: 'done', label: PORTAL, due: 'Jan 26', done: 1, people: [AL] },
];
const boards = document.getElementById('boards')!;
for (const look of [[ocean, 'light'], [graphite, 'dark'], [retro, 'dark'], [pastel, 'light']] as const) {
  const host = document.createElement('div');
  boards.appendChild(document.createElement('div')).append(host);
  createKanban(tile(host, look), {
    store: createStore<Card>({ getId: (c) => c.id, records: CARDS.map((c, i) => ({ ...c, id: i + 1, order: `a${i}` })) }),
    column: 'status',
    columns: [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'In progress' }, { id: 'done', label: 'Done' }],
    rank: 'order',
    cardHeight: 158,
    columnWidth: 196,
    card: kanbanCard<Card>({
      title: (c) => c.title,
      key: (c) => `P-${100 + c.id}`,
      labels: (c) => [{ text: c.label[0], color: c.label[1] }],
      progress: (c) => c.done,
      due: (c) => ({ text: c.due }),
      people: (c) => c.people.map(([name, color]) => ({ name, color })),
    }),
    locale: 'en-US',
    label: `Board, ${look[0].name}`,
  });
}

/*
 * Four more tiles, for the row of views on the documentation site's home page. Each is a small scene of the same
 * plan, drawn whole in one tile so it stays readable where the site shows it at about half this size.
 */

/** One project: six tasks, a handover, and the dependencies that make its critical path. */
const warehouse = createStore<Task>({ getId: (t) => t.id, records: TASKS.filter((t) => t.project === 'warehouse') });
const planFields: GanttFields<Task> = { name: 'name', kind: 'kind', parent: 'parent', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds', assignments: 'team' };
const plan = createGantt(byId('plan', [ocean, 'light']), {
  store: warehouse,
  fields: planFields,
  calendar,
  scheduler: autoSchedule(warehouse, planFields, { project: { start: START }, calendar }),
  summaryDates: 'rollup',
  columns: [{ id: 'name', header: 'Task', value: (t) => t.name, width: 164 }],
  gridWidth: 164,
  rowHeight: 42,
  zoom: 'week',
  // The whole project across the 450 px of bars this tile has, rather than the default levels, drawn for a window.
  zoomLevels: ZOOM_LEVELS.map((z) => (z.name === 'week' ? { ...z, pxPerDay: 10 } : z)),
  hideNonWorking: true,
  critical: true,
  today: TODAY,
  locale: 'en-US',
  zone: 'UTC',
  label: 'Warehouse fit-out',
});
plan.scrollToTime((START - 1440) as Minute);

/** The same tasks against the four teams, so one lane shows more work than its capacity. */
const assigned = assignmentField<Task>('team');
// Only the tasks a team took: an empty lane for the rest would be a fifth of the tile saying nothing.
const staffed = createStore<Task>({ getId: (t) => t.id, records: TASKS.filter((t) => t.kind === 'task' && t.project !== 'training' && t.team?.length) });
createTimelineView(byId('lanes', [ocean, 'light']), {
  store: staffed,
  fields: { start: keyField<Task>('start', minutes), end: keyField<Task>('end', minutes) },
  title: (t) => t.name,
  lanes: { records: { ids: () => TEAMS.map((t) => t.id), get: (id) => TEAMS.find((x) => x.id === id) }, name: (t) => t.name, field: assignmentLanes(assigned), capacity: () => 1 },
  load: { assignments: assigned },
  calendar,
  hideNonWorking: true,
  preset: 'month',
  date: (NEXT_MONTH * 60_000) as WallTime,
  zone: 'UTC',
  locale: 'en-US',
  toolbar: false,
  undated: false,
  label: 'Team workload',
  messages: { lane: 'Team' },
});

/** The dates of one task, with the grid the date field opens. */
const wall = (day: number, hour = 0): WallTime => Date.UTC(2027, 0, day, hour) as WallTime;
const dates = byId('dates', [ocean, 'light']);
for (const [label, value] of [['Start', { wall: wall(11), dateOnly: true }], ['End', { wall: wall(18), dateOnly: true }], ['Review', { wall: wall(19, 14), dateOnly: false }]] as const) {
  const row = dates.appendChild(document.createElement('div'));
  row.appendChild(document.createElement('span')).textContent = label;
  createTimeEditor(row, { label, value, dateGrid, locale: 'en-US', hourCycle: 'h23', zone: 'UTC' });
}

/** The three projects' planned days, week by week: a chart whose labels are still readable at a tile's size. */
createPlot(byId('weeks', [ocean, 'light']), {
  label: 'Planned days per week',
  dataset: weeksOf(TASKS),
  x: [{ field: 'week' }],
  y: [{ label: 'Days' }],
  series: PROJECTS.map((p) => bar({ value: p.id, label: p.name, stack: 'projects', radius: 3 })),
  locale: 'en-US',
});
