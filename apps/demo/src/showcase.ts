/**
 * showcase.html: three projects that share four teams, on one screen that is laid out as an app would be. A Gantt, a
 * workload timeline and a chart read one local store, so a bar dragged in the Gantt moves the tasks that wait for it
 * and the other two views follow. The README pictures are shot from this page (tools/readme-showcase.mjs).
 * `?theme=` and the other theme keys of theme-query.ts pick the opening look; the header changes it.
 */
import { bar, createPlot } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { createGantt, type GanttFields } from '@flowact/gantt';
import { assignmentField, autoSchedule, type Minute } from '@flowact/scheduling';
import { applyPreset, type Display } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { keyField, minutes, type TimeField, type WallTime } from '@flowact/time';
import { assignmentLanes, ZOOM_LEVELS } from '@flowact/timeline';
import { createTimelineView } from '@flowact/timeline-view';
import { adoptStyle, BASE_CSS, FIELD_CSS, SURFACE_CSS, TABS_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { calendar, NEXT_MONTH, PROJECTS, START, TASKS, TEAMS, TODAY, weeksOf, type Task } from './showcase-data.ts';
import { queried } from './theme-query.ts';

for (const css of [TOKENS_CSS, BASE_CSS, FIELD_CSS, TABS_CSS, SURFACE_CSS]) adoptStyle(document.documentElement, css);
const el = (id: string): HTMLElement => document.getElementById(id)!;

let preset = queried?.preset ?? PRESETS[0]!;
let mode: Display['mode'] = queried?.display.mode ?? 'light';
if (!queried) applyPreset(document.documentElement, preset, { mode });

performance.mark('fs:render-start');
const store = createStore<Task>({ getId: (t) => t.id, records: TASKS });
const fields: GanttFields<Task> = { name: 'name', kind: 'kind', parent: 'parent', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds', assignments: 'team' };
const scheduler = autoSchedule(store, fields, { project: { start: START }, calendar });
const assigned = assignmentField<Task>('team');
/** The text of a task nobody took yet, in the Team column and as the name of its lane in the workload. */
const OPEN = 'No team yet';
const teamOf = (t: Task): string | null => TEAMS.find((x) => x.id === t.team?.[0]?.resource)?.name ?? (t.kind === 'task' ? OPEN : null);

const at = (key: 'start' | 'end') => keyField<Task>(key, minutes);
/** The project's chart color in front of its name, so the three views share one key. */
function nameCell(cell: HTMLElement, value: unknown, t: Task): void {
  const dot = document.createElement('span');
  dot.className = 'sc-dot';
  dot.dataset.project = t.project;
  cell.replaceChildren(...(t.kind === 'summary' ? [dot] : []), String(value));
}
/** Days narrower and weeks wider than the default levels, so a project of six weeks fills the pane. */
const PX_PER_DAY: Readonly<Record<string, number>> = { day: 24, week: 14.5 };
const gantt = createGantt(el('gantt'), {
  store,
  fields,
  calendar,
  scheduler,
  summaryDates: 'rollup',
  columns: [
    { id: 'name', header: 'Task', value: (t) => t.name, render: nameCell, width: 200 },
    { id: 'team', header: 'Team', value: teamOf, width: 112 },
    { id: 'start', header: 'Start', time: at('start'), dateFormat: { month: 'short', day: 'numeric' }, width: 84 },
    { id: 'end', header: 'End', time: at('end'), dateFormat: { month: 'short', day: 'numeric' }, width: 84 },
  ],
  // On a narrow window the pane shows the task names; the other columns scroll.
  gridWidth: innerWidth < 1100 ? 200 : 480,
  rowHeight: 26,
  zoom: 'week',
  zoomLevels: ZOOM_LEVELS.map((z) => ({ ...z, pxPerDay: PX_PER_DAY[z.name] ?? z.pxPerDay })),
  onZoomChange: () => syncZoom(),
  hideNonWorking: true,
  critical: true,
  /** A bar in its project's chart color, so the three views share one key. The Gantt tints the body and keeps the rest. */
  barColor: (t) => `var(--fs-chart-${PROJECTS.findIndex((p) => p.id === t.project) + 1})`,
  now: () => TODAY,
  locale: 'en-US',
  zone: 'UTC',
  label: 'Schedule',
});
gantt.scrollToTime((START - 4 * 1440) as Minute);

/** A project's own dates come from its tasks, so the workload leaves the three summary rows out. */
const ofTask = (key: 'start' | 'end'): TimeField<Task> => ({ ...at(key), read: (t, zone) => (t.kind === 'summary' ? undefined : at(key).read(t, zone)) });
const load = createTimelineView(el('load'), {
  store,
  fields: { start: ofTask('start'), end: ofTask('end') },
  title: (t) => t.name,
  lanes: { records: { ids: () => TEAMS.map((t) => t.id), get: (id) => TEAMS.find((t) => t.id === id) }, name: (t) => t.name, field: assignmentLanes(assigned), capacity: () => 1 },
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
  messages: { lane: 'Team', none: OPEN },
});

const tasks = (): Task[] => store.ids().map((id) => store.get(id)!);
const chart = createPlot(el('chart'), {
  label: 'Planned days per week',
  dataset: weeksOf(tasks()),
  x: [{ field: 'week' }],
  y: [{ label: 'Days' }],
  series: PROJECTS.map((p) => bar({ value: p.id, label: p.name, stack: 'projects', radius: 3 })),
  locale: 'en-US',
});
performance.mark('fs:first-render');

const undo = el('undo') as HTMLButtonElement;
const redo = el('redo') as HTMLButtonElement;
undo.addEventListener('click', () => store.undo());
redo.addEventListener('click', () => store.redo());
const changed = (): void => {
  undo.disabled = !store.canUndo;
  redo.disabled = !store.canRedo;
};
changed();
store.subscribe(() => {
  chart.setDataset(weeksOf(tasks()));
  changed();
});

/** Fills `host` with one button per `[value, label]`, pressed when `now()` is its value. Returns the redraw. */
function segmented(host: HTMLElement, items: readonly (readonly [string, string])[], now: () => string | undefined, pick: (value: string) => void): () => void {
  const buttons = items.map(([value, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fs-seg-item';
    b.textContent = text;
    b.addEventListener('click', () => {
      pick(value);
      sync();
    });
    return b;
  });
  const sync = (): void => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(items[i]![0] === now())));
  host.append(...buttons);
  sync();
  return sync;
}
const syncZoom = segmented(el('zoom'), [['day', 'Day'], ['week', 'Week'], ['month', 'Month']], () => gantt.getZoom(), (zoom) => gantt.setZoom(zoom));

const look = (): void => void applyPreset(document.documentElement, preset, { ...queried?.display, mode });
segmented(el('mode'), [['light', 'Light'], ['dark', 'Dark']], () => mode, (next) => {
  mode = next as Display['mode'];
  look();
});
const picker = el('preset') as HTMLSelectElement;
picker.append(...PRESETS.map((p) => new Option(p.name[0]!.toUpperCase() + p.name.slice(1).replaceAll('-', ' '), p.name, false, p.name === preset.name)));
picker.addEventListener('change', () => {
  preset = PRESETS.find((p) => p.name === picker.value)!;
  look();
});
Object.assign(window, { store, gantt, load, chart });
