/**
 * Two versions of a plan: the changes as rows of a Grid, the other version as the baseline of a Gantt, and the way back
 * to all of it or to the selected tasks. Versions are JSON the page keeps in its session storage. `?rtl`, `?mode=dark`,
 * and `?lang=ko` work as on the other pages.
 */
import { createStore, type Id } from '@flowact/data';
import { createGantt, planRestore, planSpans, planTable, type GanttFields, type PlanOptions, type PlanRow, type PlanTable, type TaskSpan } from '@flowact/gantt';
import { createGrid, type Grid } from '@flowact/grid';
import { ko } from '@flowact/locales/ko';
import { autoSchedule, minuteFromCivil, WorkCalendar, type Assignment, type DayHours, type Minute, type Predecessor, type TaskKind } from '@flowact/scheduling';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';
if (params.get('mode') === 'dark') applyPreset(document.documentElement, PRESETS[0]!, { mode: 'dark' });
const lang = params.get('lang') === 'ko' ? ko : undefined;

interface Task {
  readonly id: string;
  readonly name: string;
  readonly kind?: TaskKind;
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly duration?: number;
  readonly progress?: number;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
}
const office: DayHours = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });
const at = (day: number, hour = 8): Minute => minuteFromCivil({ year: 2026, month: 11, day: 2 + day, hour });
const task = (id: string, name: string, day: number, days: number, who: string, after?: string): Task => ({ id, name, parent: 'plan', start: at(day), end: calendar.add(at(day), days * 480), duration: days * 480, progress: 0, team: [{ resource: who }], ...(after && { preds: [{ source: after }] }) });
const AGREED: readonly Task[] = [
  { id: 'plan', name: 'Office move', kind: 'summary', start: at(0), end: at(14, 17) },
  task('draft', 'Draft the floor plan', 0, 3, 'ann'),
  task('order', 'Order furniture', 3, 2, 'bo', 'draft'),
  task('wire', 'Wire the network', 3, 4, 'cy', 'draft'),
  task('paint', 'Paint the walls', 9, 2, 'bo', 'wire'),
  task('carry', 'Carry the boxes', 11, 2, 'cy', 'paint'),
];
const store = createStore<Task>({ getId: (r) => r.id, records: AGREED });
const people = createStore({ getId: (r: { id: string; name: string }) => r.id, records: [{ id: 'ann', name: 'Ann' }, { id: 'bo', name: 'Bo' }, { id: 'cy', name: 'Cy' }] });
const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', name: 'name', progress: 'progress', assignments: 'team', baselines: (r) => [...spans].flatMap(([key, dates]) => { const at = dates.get(r.id); return at ? [{ key, start: at.start, end: at.end }] : []; }) };
const resources = { records: people, name: (r: { name: string }) => r.name };
const scheduler = autoSchedule(store, fields, { project: { start: at(0) }, calendar, resources });
const options: PlanOptions<Task, { id: string; name: string }> = { fields, getId: (r) => r.id, calendar, resources, zone: 'UTC', locale: lang?.locale ?? 'en-US', ...(lang && { messages: lang.gantt }) };

interface Kept {
  readonly name: string;
  readonly records: readonly Task[];
}
const KEY = 'plan-compare';
const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const list = (): Task[] => store.ids().map((id) => store.get(id)!);
/** What the page kept before a reload, else the plan as agreed, with a few days of edits since. */
const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { versions: Kept[]; now: Task[] } | null;
const versions: Kept[] = saved?.versions ?? [{ name: 'As agreed', records: AGREED }];
store.transact(
  (d) => {
    for (const id of store.ids()) d.remove(id);
    for (const r of saved?.now ?? AGREED) d.add(r);
  },
  { origin: 'load' },
);
if (!saved) {
  store.transact((d) => d.update('draft', { duration: 4 * 480 }));
  store.transact((d) => d.remove('order'));
  store.transact((d) => d.add(task('permit', 'Get the permit', 9, 1, 'ann', 'wire')));
  store.transact((d) => d.update('paint', { name: 'Paint the walls twice', duration: 3 * 480, team: [{ resource: 'bo', units: 0.5 }] }));
}

let shown = 0;
/** The dates of the version compared with. */
const spans = new Map<number, ReadonlyMap<Id, TaskSpan>>();

performance.mark('fs:render-start');
const gantt = createGantt<Task, { id: string; name: string }>(el('root'), {
  store,
  fields,
  calendar,
  scheduler,
  resources,
  columns: [{ id: 'name', header: lang?.gantt.taskField ?? 'Task', value: (r) => r.name, width: 180 }],
  gridWidth: matchMedia('(max-width: 600px)').matches ? 140 : 180,
  label: 'Plan',
  baselines: [],
  today: false,
  zone: 'UTC',
  locale: options.locale!,
  ...(lang && { messages: lang.gantt, gridMessages: lang.grid }),
});
let grid: Grid<PlanRow> | undefined;
let table: PlanTable<Task>;
/** Compares again: after an edit, and with another version. The Grid takes its rows at creation, so it is made anew. */
function compare(): void {
  const kept = versions[shown]!;
  table = planTable(kept.records, list(), options);
  spans.clear();
  spans.set(shown, planSpans(kept.records, options));
  gantt.setBaselines([{ key: shown, name: kept.name }]);
  grid?.destroy();
  grid = createGrid(el('changes'), {
    source: table.source,
    query: table.query,
    columns: table.columns,
    checkboxSelection: true,
    label: 'Changes',
    onOpen: ({ record, event }) => {
      // Ctrl/Cmd+Enter goes to the task, and the row stays as open as it is.
      event.preventDefault();
      gantt.focusBar(record.task);
    },
    ...(lang && { messages: lang.grid, locale: lang.locale }),
  });
  sessionStorage.setItem(KEY, JSON.stringify({ versions, now: list() }));
  Object.assign(window, { grid, table });
}
function pick(): void {
  el<HTMLSelectElement>('version').replaceChildren(...versions.map(({ name }, i) => new Option(name, String(i), false, i === shown)));
}
function restore(ids?: Iterable<Id>): void {
  const result = planRestore(store, versions[shown]!.records, { ...options, ...(ids && { ids }) });
  el('said').textContent = result.text;
  el('left').replaceChildren(...(result.ok ? result.left : []).map(({ text }) => Object.assign(document.createElement('li'), { textContent: text })));
}
el('version').addEventListener('change', () => ((shown = Number(el<HTMLSelectElement>('version').value)), compare()));
el('keep').addEventListener('click', () => {
  versions.push({ name: `Version ${versions.length + 1}`, records: list() });
  shown = versions.length - 1;
  pick();
  compare();
  el('said').textContent = `Kept as ${versions[shown]!.name}`;
});
el('some').addEventListener('click', () => {
  const chosen = new Set((grid!.getSelection().ids ?? []).map((id) => table.rows.find((r) => r.id === id)!.task));
  restore(chosen);
});
el('all').addEventListener('click', () => restore());
el('undo').addEventListener('click', () => void store.undo());
pick();
compare();
store.subscribe(compare);
performance.mark('fs:first-render');
Object.assign(window, { store, gantt, versions });
