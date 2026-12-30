/**
 * `?messages=custom` replaces part of each component's message table on its vanilla and wrapper pages, so a test
 * can find the replaced texts in the UI and the live region while the rest stays default. It also replaces the texts
 * of the time editors each component opens (`TIME`), and gives the Grid and Kanban time editors a work calendar
 * (`CALENDAR`) whose weekends are days off.
 */
import type { GanttMessages } from '@flowact/gantt';
import type { GraphMessages, PertMessages } from '@flowact/graph';
import type { GridMessages } from '@flowact/grid';
import type { KanbanMessages } from '@flowact/kanban';
import type { SchedulerMessages } from '@flowact/scheduler';
import { WorkCalendar } from '@flowact/scheduling';
import type { DateTextOptions } from '@flowact/time';
import type { TimeEditorMessages } from '@flowact/time-editor';
import type { TimelineViewMessages } from '@flowact/timeline-view';

export const customMessages = new URLSearchParams(location.search).get('messages') === 'custom';

const params = new URLSearchParams(location.search);
/** `?locale=`, `?hourCycle=`, `?calendarSystem=`: the date and number text options a page passes on, only those given. */
export const LOCALE: Omit<DateTextOptions, 'timeZone'> = Object.fromEntries(
  (['locale', 'hourCycle', 'calendarSystem'] as const).flatMap((k) => (params.has(k) ? [[k, params.get(k)]] : [])),
);

const GERMAN = new Intl.PluralRules('de');

export const GRID: Partial<GridMessages> = {
  filterPlaceholder: 'Filtern',
  columnMenu: (header) => `Menü ${header}`,
  rowsSelected: (rows) => `${rows} ${GERMAN.select(rows) === 'one' ? 'Zeile' : 'Zeilen'} gewählt`,
  groupRow: (label) => `Gruppe ${label}`,
};

export const GANTT: Partial<GanttMessages> = {
  timeline: 'Zeitleiste',
  history: (kind) => (kind === 'undo' ? 'Rückgängig gemacht' : 'Wiederhergestellt'),
};

export const SCHEDULER: Partial<SchedulerMessages> = {
  today: 'Heute',
  viewShown: (view, title) => `Ansicht ${view}, ${title}`,
};

export const KANBAN: Partial<KanbanMessages> = {
  toggleColumn: (collapsed, label) => `${label} ${collapsed ? 'aufklappen' : 'zuklappen'}`,
  moveCancelled: 'Verschieben abgebrochen.',
};

export const TIMELINE: Partial<TimelineViewMessages> = {
  next: (preset) => `Weiter ${preset}`,
  loadError: (message) => `Nicht geladen: ${message}`,
};

const mark = (m: string): string => (m === 'critical' ? 'kritisch' : m);
export const GRAPH: Partial<GraphMessages> = {
  zoom: (percent) => `Zoom auf ${percent}`,
  edge: (source, target, kind, marks = []) =>
    `${source} nach ${target}${kind === undefined ? '' : ` (${kind})`}${marks.map((m) => `, ${mark(m)}`).join('')}`,
  saved: (edge) => `Gespeichert: ${edge}`,
  moving: (node, x, y) => `${node} wird verschoben, ${x}; ${y}`,
  moved: (node, x, y) => `${node} verschoben nach ${x}; ${y}`,
  moveCancelled: 'Verschieben abgebrochen',
  collapsed: (group, hidden) => `${group} eingeklappt, ${hidden} Knoten darin`,
  save: 'Speichern',
  remove: 'Löschen',
  cancel: 'Abbrechen',
  table: 'Datentabelle',
  node: 'Knoten',
  values: 'Werte',
  incoming: 'Eingehende Verbindungen',
  outgoing: 'Ausgehende Verbindungen',
  end: (e) => {
    const more = [e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) =>
    [incoming.length ? `Verbindungen von ${incoming.join(', ')}.` : '', outgoing.length ? `Verbindungen zu ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
};

export const PERT: Partial<PertMessages> = {
  duration: (work) => `${work} Min.`,
  values: (t) => (t.scheduled ? `Puffer ${t.totalSlack}, frei ${t.freeSlack}` : 'nicht geplant'),
};

export const TIME: Partial<TimeEditorMessages> = {
  zone: (name) => `Zone ${name}`,
  floating: 'Überall gleich',
  nonWorking: 'Ruhetag',
};

const day = [[540, 1020]] as const;
export const CALENDAR = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
