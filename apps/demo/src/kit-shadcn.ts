/**
 * An app themed by shadcn/ui, with our Gantt, Scheduler and Grid inside it. The published theme in
 * `fixtures/shadcn/` is put on the page as it ships, and the same text goes through `shadcnPreset`, whose two
 * `presetCss` blocks are added after it. Nothing else connects them: the header and the cards read the theme's own
 * variables, the views read ours, and the Dark button only toggles the `dark` class the theme already defines, which
 * is the point of writing a block per brightness instead of applying a preset at run time.
 *
 * `?shadcn=<name>` picks another theme of the folder, `?mode=dark|light|system` the brightness to open at.
 */
import { createStore } from '@flowact/data';
import { createGantt, type GanttFields } from '@flowact/gantt';
import { createGrid, type ColumnDef } from '@flowact/grid';
import { createScheduler } from '@flowact/scheduler';
import { type Minute } from '@flowact/scheduling';
import { presetCss, shadcnPreset } from '@flowact/theme';
import { type WallTime } from '@flowact/time';
import { calendar, PROJECTS, START, TASKS, TEAMS, TODAY, type Task } from './showcase-data.ts';

const THEMES = import.meta.glob<string>('../../../fixtures/shadcn/*.css', { query: '?raw', import: 'default', eager: true });
const query = new URLSearchParams(location.search);
const name = query.get('shadcn') ?? 'default';
const css = THEMES[`../../../fixtures/shadcn/${name}.css`];
if (!css) throw new RangeError(`no theme ${name}: ${Object.keys(THEMES).map((k) => k.replace(/.*\/|\.css/g, '')).join(', ')}`);

const style = (text: string): void => void document.head.append(Object.assign(document.createElement('style'), { textContent: text }));
// The app's own theme first, then ours. The dark block of each comes after its light one, so `.dark` wins the tie
// with `:root` that equal specificity leaves.
// A bundler resolves the theme's imports of Tailwind in an app. This page has no Tailwind, and would ask for the files.
style(css.replace(/^@import .*$/gm, ''));
const preset = shadcnPreset(css);
style(`${presetCss(preset, { mode: 'light' }, ':root')}\n${presetCss(preset, { mode: 'dark' }, '.dark')}`);

const asked = query.get('mode');
const dark = asked === 'dark' || ((!asked || asked === 'system') && matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.classList.toggle('dark', dark);
document.getElementById('theme-name')!.textContent = name;
const button = document.getElementById('mode') as HTMLButtonElement;
const label = (): void => void (button.textContent = document.documentElement.classList.contains('dark') ? 'Light' : 'Dark');
label();
button.addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
  label();
});

const store = createStore<Task>({ getId: (t) => t.id, records: TASKS });
const fields: GanttFields<Task> = { name: 'name', kind: 'kind', parent: 'parent', projectKey: 'project', start: 'start', end: 'end', duration: 'duration', progress: 'progress', predecessors: 'preds', assignments: 'team' };
const team = (t: Task): string => TEAMS.find((x) => x.id === t.team?.[0]?.resource)?.name ?? '';
const project = (t: Task): string => PROJECTS.find((p) => p.id === t.project)?.name ?? '';
const day = (t: Minute | undefined): string => (t === undefined ? '' : new Date(t * 60_000).toISOString().slice(0, 10));

const gantt = createGantt(document.getElementById('gantt') as HTMLElement, {
  store,
  fields,
  calendar,
  columns: [{ id: 'name', header: 'Task', value: (t) => t.name, width: 200 }, { id: 'team', header: 'Team', value: team, width: 110 }],
  gridWidth: 310,
  zoom: 'week',
  critical: true,
  slack: true,
  today: TODAY,
  locale: 'en-US',
  zone: 'UTC',
  label: 'Schedule of three projects',
});
gantt.scrollToTime((START - 1440) as Minute);

const scheduler = createScheduler<Task>(document.getElementById('scheduler') as HTMLElement, {
  store,
  fields: { start: (t) => ((t.start ?? START) * 60_000) as WallTime, end: (t) => ((t.end ?? START) * 60_000) as WallTime },
  // A drag writes the minutes back, so the page is a working view and not a picture of one.
  writer: {
    newId: () => `n${store.size}`,
    write: (t, { start, end }) => ({ ...t, ...(start !== undefined && { start: Math.round(start / 60_000) as Minute }), ...(end !== undefined && { end: Math.round(end / 60_000) as Minute }) }),
  },
  title: (t) => t.name,
  view: 'week',
  date: (TODAY * 60_000) as WallTime,
  now: () => (TODAY * 60_000) as WallTime,
  hours: { from: 8, to: 18 },
  hiddenWeekdays: ['SA', 'SU'],
  locale: 'en-US',
  zone: 'UTC',
  label: 'The same tasks as a week',
});

const grid = createGrid(document.getElementById('grid') as HTMLElement, {
  source: store,
  columns: [
    { id: 'name', header: 'Task', value: (t) => t.name, width: 220 },
    { id: 'project', header: 'Project', value: project, width: 150 },
    { id: 'team', header: 'Team', value: team, width: 120 },
    { id: 'start', header: 'Start', value: (t) => day(t.start), width: 120, type: 'date' },
    { id: 'end', header: 'End', value: (t) => day(t.end), width: 120, type: 'date' },
  ],
  locale: 'en-US',
  label: 'The same tasks as rows',
});

performance.mark('fs:first-render');
Object.assign(window, { gantt, scheduler, grid, store, preset, shadcnTheme: name });
