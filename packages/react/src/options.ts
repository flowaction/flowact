/**
 * How the wrapper passes each core option, one table per component and editor. A table names every key of its core
 * options type and no other, so an option the core adds fails `tsc` until it is classified here. The wrapper's lists
 * (the options whose change recreates, the ones it passes at creation) are read from these tables.
 */
import type { ChartOptions, PlotOptions } from '@flowact/chart';
import type { GanttOptions } from '@flowact/gantt';
import type { GraphOptions } from '@flowact/graph';
import type { ColumnPanelOptions, FilterPanelOptions, GridOptions, PivotPanelOptions } from '@flowact/grid';
import type { KanbanOptions } from '@flowact/kanban';
import type { SchedulerOptions } from '@flowact/scheduler';
import type { DurationEditorOptions, RecurrenceEditorOptions, TimeEditorOptions, TimeRangeEditorOptions, WorkCalendarEditorOptions } from '@flowact/time-editor';
import type { TimelineViewOptions } from '@flowact/timeline-view';

/**
 * `recreate`: a change makes the component again. `setter`: a change goes through the component's setter. `update`: a
 * change goes through the component's `update`, which applies it in place. `live`: a function option, or one that
 * takes a value or a function, that the wrapper passes once as a stable function calling the prop as it is now, so a
 * new inline function is no redraw and no recreate; setting it, unsetting it and a changed value still make the
 * component again. `callback`: the wrapper passes its own handler, which forwards to
 * its event or prop. `initial`: read when the component is created. `value`: an editor's value, bound as one
 * controlled pair.
 */
export type Kind = 'recreate' | 'setter' | 'update' | 'live' | 'callback' | 'initial' | 'value';

/** Every key of every member, so a union of options needs the keys of each branch. */
type Keys<O> = O extends unknown ? keyof O : never;
type Table<O> = Readonly<Record<Keys<O>, Kind>>;
type KeysOf<T, K> = { [P in keyof T]: T[P] extends K ? P : never }[keyof T];

/** The keys `table` gives one of `kinds`, in table order. */
export function keysOf<T extends Readonly<Record<string, Kind>>, K extends Kind>(table: T, ...kinds: readonly K[]): KeysOf<T, K>[] {
  return Object.keys(table).filter((k) => kinds.some((kind) => table[k] === kind)) as KeysOf<T, K>[];
}

/**
 * The values `keys` name in `source` that are not undefined, each with its own type, so passing the result as core
 * options checks every wrapper prop's type against its option.
 */
export function defined<T, K extends keyof T>(source: T, keys: readonly K[]): { [P in K]: Exclude<T[P], undefined> } {
  return Object.fromEntries(keys.filter((k) => source[k] !== undefined).map((k) => [k, source[k]])) as { [P in K]: Exclude<T[P], undefined> };
}

/**
 * The values `keys` name in `source`, undefined ones too, each with its own type: one batch for a core `update`, which
 * reads an undefined value as the option's default.
 */
export function picked<T, K extends keyof T>(source: T, keys: readonly K[]): { [P in K]: T[P] } {
  return Object.fromEntries(keys.map((k) => [k, source[k]])) as { [P in K]: T[P] };
}

/**
 * What a `live` key puts in the recreate list, in place of a function's identity: `true` for a function, the value
 * itself for anything else. So a new inline function recreates nothing, while a changed value, and setting or
 * unsetting the key, still do. An option that takes a value or a function is live either way.
 */
export function liveKey(value: unknown): unknown {
  return typeof value === 'function' ? true : value;
}

/**
 * What the caller has set for each `live` key: a function as one stable function calling that prop as `latest` reads
 * it at the call, any other value as it is, so the component validates and reads the value itself. Whether a key is
 * set is part of the recreate list, so the prop behind a passed function is never undefined.
 */
export function live<T, K extends keyof T>(latest: () => T, keys: readonly K[]): { [P in K]?: Exclude<T[P], undefined> } {
  const source = latest();
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const value = source[k];
    if (value === undefined) continue;
    out[k as string] = typeof value === 'function' ? (...args: readonly unknown[]) => (latest()[k] as (...a: readonly unknown[]) => unknown)(...args) : value;
  }
  return out as { [P in K]?: Exclude<T[P], undefined> };
}

/** The `liveKey` of each of `keys` in `source`: the part of the recreate list the `live` options hold. */
export function given<T>(source: T, keys: readonly (keyof T)[]): unknown[] {
  return keys.map((k) => liveKey(source[k]));
}

/**
 * Values one `same` call reads before it gives up and answers `false`. It bounds what a render spends on the
 * comparison, and ends a value that holds a cycle. `false` is what comparing by identity alone answered, so a value
 * past the bound costs no more than it did before.
 */
const BUDGET = 1000;
let budget = 0;

/** Whether `v` is an object written in place, not an instance of a class: its prototype is `Object.prototype` or none. */
function plain(v: object): boolean {
  const proto = Object.getPrototypeOf(v) as object | null;
  return proto === Object.prototype || proto === null;
}

function alike(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (budget-- <= 0) return false;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => alike(v, b[i]));
  if (!plain(a) || !plain(b)) return false;
  const keys = Object.keys(a);
  const other = b as Record<string, unknown>;
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(other, k) && alike((a as Record<string, unknown>)[k], other[k]));
}

/**
 * Whether an option holds the value it held before, so a change of identity alone is no change. A plain array and a
 * plain object are compared by content, so `views={[...]}` and `hours={{...}}` written in an app's markup pass the
 * same option on every render. Everything else is compared by identity: a class instance such as a store, a work
 * calendar or a connection, a Map, a Set, a Date, a DOM node, and a function. So a store is never walked, and a
 * function inside a compared value, a column's `render` or a `fields` accessor, has to keep its identity for the
 * value around it to count as unchanged. An object changed in place keeps its identity, so it is unchanged here too.
 */
export function same(a: unknown, b: unknown): boolean {
  budget = BUDGET;
  return alike(a, b);
}

/**
 * `next`, with each value `same` finds unchanged replaced by the one from the render before, and `prev` itself when
 * none changed. So the identity comparison a wrapper already makes, a React dependency list among them, sees no
 * change for an option the parent built again with the content it had.
 */
export function keep(prev: readonly unknown[], next: readonly unknown[]): readonly unknown[] {
  if (prev.length !== next.length) return next;
  let changed = false;
  const out = next.map((v, i) => (same(prev[i], v) ? (prev[i] as unknown) : ((changed = true), v)));
  return changed ? out : prev;
}

export const GRID = {
  source: 'recreate',
  columns: 'setter',
  query: 'setter',
  rowHeight: 'recreate',
  headerWrap: 'recreate',
  // A cap the host shares with a pane of its own beside the grid, as the Gantt does: no wrapper passes one.
  label: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  treeColumn: 'recreate',
  headerFilters: 'recreate',
  rowClass: 'setter',
  rowHeights: 'setter',
  search: 'setter',
  columnState: 'setter',
  view: 'recreate',
  onColumnStateChange: 'callback',
  onFocusChange: 'callback',
  rowSelection: 'recreate',
  checkboxSelection: 'recreate',
  cellSelection: 'recreate',
  clipboard: 'recreate',
  selectionSummary: 'recreate',
  selectAll: 'recreate',
  selection: 'setter',
  page: 'setter',
  openDetails: 'setter',
  stickyGroups: 'recreate',
  rowEditing: 'recreate',
  rowNumbers: 'recreate',
  flashChanges: 'recreate',
  notes: 'recreate',
  calculatedColumns: 'recreate',
  formatRules: 'recreate',
  bands: 'recreate',
  groupTotals: 'recreate',
  autoHeight: 'recreate',
  pinnedRows: 'setter',
  rowOrder: 'recreate',
  onSelectionChange: 'callback',
  onOpen: 'callback',
  onMenu: 'callback',
  onPaste: 'callback',
  onPageChange: 'callback',
  onSelectionSummaryChange: 'callback',
  onOpenDetailsChange: 'callback',
  editors: 'initial',
  rowDetail: 'initial',
  onRowsChange: 'callback',
  onQueryChange: 'callback',
  zone: 'recreate',
  calendar: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  timeEditorMessages: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  weekStart: 'recreate',
  connection: 'recreate',
  support: 'recreate',
  pivot: 'recreate',
  pivotResize: 'recreate',
  pivotEngine: 'recreate',
  loadComputed: 'recreate',
} as const satisfies Table<GridOptions<unknown>>;

export const PIVOT_PANEL = {
  columns: 'setter',
  pivot: 'setter',
  onPivotChange: 'callback',
  columnState: 'setter',
  onColumnStateChange: 'callback',
  locale: 'recreate',
  calendarSystem: 'recreate',
  moreValues: 'recreate',
  topMembers: 'recreate',
  calculatedColumns: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
} as const satisfies Table<PivotPanelOptions<unknown>>;

export const FILTER_PANEL = {
  columns: 'setter',
  where: 'setter',
  onWhereChange: 'callback',
  support: 'recreate',
  apply: 'recreate',
  locale: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
} as const satisfies Table<FilterPanelOptions<unknown>>;

export const COLUMN_PANEL = {
  columns: 'setter',
  columnState: 'setter',
  onColumnStateChange: 'callback',
  firstState: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
} as const satisfies Table<ColumnPanelOptions<unknown>>;

export const GANTT = {
  store: 'recreate',
  fields: 'recreate',
  calendar: 'setter',
  calendars: 'setter',
  resources: 'recreate',
  inheritCalendar: 'recreate',
  columns: 'recreate',
  treeColumn: 'recreate',
  headerFilters: 'recreate',
  columnState: 'setter',
  calculatedColumns: 'recreate',
  bands: 'recreate',
  onColumnStateChange: 'callback',
  selection: 'setter',
  onSelectionChange: 'callback',
  onLinkSelectionChange: 'callback',
  onLoadSelectionChange: 'callback',
  collapsed: 'setter',
  onCollapsedChange: 'callback',
  onOpen: 'callback',
  onMenu: 'callback',
  editor: 'initial',
  label: 'recreate',
  rowHeight: 'recreate',
  zoom: 'setter',
  onZoomChange: 'callback',
  zoomLevels: 'recreate',
  scaleText: 'live',
  fiscalYearStart: 'recreate',
  weekStart: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  hideNonWorking: 'update',
  decimalDuration: 'recreate',
  workDay: 'recreate',
  gridWidth: 'recreate',
  critical: 'update',
  slack: 'update',
  constraints: 'update',
  unloaded: 'update',
  conflictChoices: 'update',
  project: 'update',
  now: 'live',
  today: 'update',
  statusDate: 'setter',
  statusDates: 'update',
  progressLine: 'update',
  rowShading: 'update',
  timeRange: 'update',
  stickyParents: 'recreate',
  linkSelection: 'update',
  loadSelection: 'update',
  markers: 'setter',
  layers: 'setter',
  alternative: 'setter',
  baselines: 'setter',
  zone: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  gridMessages: 'recreate',
  timeEditorMessages: 'recreate',
  readOnly: 'update',
  canDrop: 'live',
  dropIn: 'live',
  scheduler: 'recreate',
  summaryDates: 'recreate',
  defaultDuration: 'recreate',
  groupBy: 'recreate',
  create: 'live',
  barJumps: 'recreate',
  stickyContent: 'recreate',
  overview: 'recreate',
  totals: 'recreate',
  clipboard: 'recreate',
  createCopy: 'live',
  connection: 'recreate',
  barColor: 'live',
  barContent: 'initial',
  tooltip: 'initial',
} as const satisfies Table<GanttOptions<unknown>>;

export const SCHEDULER = {
  store: 'recreate',
  fields: 'recreate',
  writer: 'recreate',
  title: 'live',
  editor: 'initial',
  timeEditorMessages: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  eventContent: 'initial',
  resourceContent: 'initial',
  tooltip: 'initial',
  create: 'live',
  view: 'setter',
  views: 'recreate',
  date: 'setter',
  weekStart: 'recreate',
  hiddenWeekdays: 'recreate',
  period: 'recreate',
  resourcePeriod: 'recreate',
  unitsPeriod: 'recreate',
  zone: 'recreate',
  now: 'live',
  snapMinutes: 'recreate',
  hourHeight: 'recreate',
  minEventWidth: 'recreate',
  scrollHour: 'recreate',
  hours: 'recreate',
  narrow: 'recreate',
  calendar: 'setter',
  blocked: 'live',
  readOnly: 'live',
  canDrop: 'live',
  canLink: 'live',
  dropIn: 'live',
  maxLanes: 'recreate',
  maxAllDayLanes: 'recreate',
  agendaDays: 'recreate',
  monthWeeks: 'recreate',
  turnAtEdge: 'recreate',
  gridView: 'recreate',
  monthList: 'recreate',
  monthScroll: 'recreate',
  links: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  toolbar: 'recreate',
  label: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  resources: 'recreate',
  collapsed: 'setter',
  groups: 'recreate',
  member: 'recreate',
  filter: 'setter',
  connection: 'recreate',
  selection: 'setter',
  onSelectionChange: 'callback',
  onLinkSelectionChange: 'callback',
  onOpen: 'callback',
  onMenu: 'callback',
  onViewChange: 'callback',
  onDateChange: 'callback',
  onCollapsedChange: 'callback',
} as const satisfies Table<SchedulerOptions<unknown>>;

export const KANBAN = {
  store: 'recreate',
  card: 'initial',
  collapsed: 'setter',
  cardHeight: 'setter',
  laneHeight: 'recreate',
  columnWidth: 'recreate',
  label: 'recreate',
  selection: 'setter',
  onOpen: 'callback',
  onMenu: 'callback',
  messages: 'recreate',
  icons: 'recreate',
  fields: 'recreate',
  editor: 'initial',
  zone: 'recreate',
  calendar: 'recreate',
  timeEditorMessages: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  weekStart: 'recreate',
  cardDate: 'recreate',
  cardEnd: 'recreate',
  overdue: 'update',
  readOnly: 'live',
  canDrop: 'live',
  canChangeColumn: 'live',
  now: 'live',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  relations: 'recreate',
  column: 'recreate',
  columns: 'setter',
  columnEdit: 'recreate',
  lane: 'recreate',
  lanes: 'setter',
  rank: 'recreate',
  filter: 'setter',
  sort: 'setter',
  onSelectionChange: 'callback',
  onFocusChange: 'callback',
  onDragStart: 'callback',
  onDragCancel: 'callback',
  onMove: 'callback',
  onMoveRefused: 'callback',
  onCollapsedChange: 'callback',
  onColumnChange: 'callback',
} as const satisfies Table<KanbanOptions<unknown>>;

export const TIMELINE_VIEW = {
  store: 'recreate',
  fields: 'recreate',
  title: 'live',
  itemContent: 'initial',
  tooltip: 'initial',
  lanes: 'recreate',
  periods: 'recreate',
  preset: 'setter',
  date: 'setter',
  scaleText: 'live',
  fiscalYearStart: 'recreate',
  weekStart: 'recreate',
  zone: 'recreate',
  now: 'live',
  calendar: 'setter',
  hideNonWorking: 'update',
  load: 'recreate',
  maxStack: 'recreate',
  defaultDuration: 'live',
  itemColor: 'live',
  readOnly: 'live',
  canDrop: 'live',
  dropIn: 'live',
  undated: 'recreate',
  filter: 'setter',
  connection: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  toolbar: 'recreate',
  label: 'recreate',
  messages: 'recreate',
  timeEditorMessages: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  icons: 'recreate',
  selection: 'setter',
  onSelectionChange: 'callback',
  onOpen: 'callback',
  onMenu: 'callback',
  onPresetChange: 'callback',
  onDateChange: 'callback',
} as const satisfies Table<TimelineViewOptions<unknown>>;

export const CHART = {
  data: 'setter',
  zone: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  weekStart: 'recreate',
  label: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  now: 'live',
  today: 'recreate',
  areas: 'setter',
  rangeButtons: 'setter',
  zoom: 'recreate',
  brush: 'recreate',
  onBrush: 'callback',
  onPress: 'callback',
  onMenu: 'callback',
} as const satisfies Table<ChartOptions<unknown>>;

export const PLOT = {
  series: 'setter',
  dataset: 'setter',
  x: 'setter',
  y: 'setter',
  rotation: 'setter',
  radius: 'setter',
  label: 'recreate',
  locale: 'recreate',
  messages: 'recreate',
  partMessages: 'recreate',
  icons: 'recreate',
  loading: 'setter',
  legend: 'recreate',
  overlay: 'callback',
  hidden: 'setter',
  onHiddenChange: 'callback',
  onLegendClick: 'callback',
  references: 'setter',
  toolbar: 'recreate',
  renderer: 'recreate',
  zoom: 'recreate',
  zoomed: 'setter',
  onZoomChange: 'callback',
  onBrush: 'callback',
  highlight: 'recreate',
  highlighted: 'setter',
  onHighlightChange: 'callback',
  tooltip: 'recreate',
  tooltipContent: 'initial',
  tooltipItem: 'setter',
  cursor: 'setter',
  onTooltipItemChange: 'callback',
  animation: 'setter',
  onPress: 'callback',
  drill: 'recreate',
  drilled: 'setter',
  onDrillChange: 'callback',
  onMenu: 'callback',
} as const satisfies Table<PlotOptions<unknown>>;

export const GRAPH = {
  store: 'recreate',
  fields: 'recreate',
  node: 'initial',
  nodeSize: 'recreate',
  maxNodeSize: 'recreate',
  label: 'recreate',
  fit: 'recreate',
  readOnly: 'recreate',
  locale: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  kinds: 'recreate',
  marks: 'recreate',
  edgeEditor: 'recreate',
  nodeEditor: 'recreate',
  palette: 'recreate',
  nodeText: 'recreate',
  undrawn: 'recreate',
  container: 'recreate',
  layout: 'recreate',
  edgeLabel: 'recreate',
  minimap: 'recreate',
  resizeHandles: 'recreate',
  ports: 'recreate',
  minNodeSize: 'recreate',
  canResize: 'recreate',
  history: 'recreate',
  removal: 'recreate',
  canRemove: 'recreate',
  clipboard: 'recreate',
  reconnect: 'recreate',
  snap: 'recreate',
  nodeToolbar: 'recreate',
  insert: 'recreate',
  animation: 'recreate',
  canConnect: 'recreate',
  selection: 'setter',
  collapsed: 'setter',
  boxSelection: 'recreate',
  filter: 'setter',
  view: 'setter',
  onViewChange: 'callback',
  onSelectionChange: 'callback',
  onCollapsedChange: 'callback',
  onOpen: 'callback',
  onMenu: 'callback',
} as const satisfies Table<GraphOptions<unknown>>;

export const TIME_EDITOR = {
  label: 'recreate',
  value: 'value',
  dateOnly: 'recreate',
  zone: 'recreate',
  recordZone: 'recreate',
  readOnly: 'recreate',
  step: 'recreate',
  picker: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  decorate: 'recreate',
  shortcuts: 'recreate',
  floating: 'recreate',
  calendar: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  weekStart: 'recreate',
  weekNumbering: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  onChange: 'callback',
} as const satisfies Table<TimeEditorOptions>;

export const TIME_RANGE_EDITOR = {
  label: 'recreate',
  start: 'value',
  end: 'value',
  dateOnly: 'recreate',
  zone: 'recreate',
  recordZone: 'recreate',
  readOnly: 'recreate',
  step: 'recreate',
  picker: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  decorate: 'recreate',
  months: 'recreate',
  shortcuts: 'recreate',
  floating: 'recreate',
  calendar: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  weekStart: 'recreate',
  weekNumbering: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  onChange: 'callback',
} as const satisfies Table<TimeRangeEditorOptions>;

export const DURATION_EDITOR = {
  label: 'recreate',
  value: 'value',
  basis: 'recreate',
  hoursPerDay: 'recreate',
  daysPerWeek: 'recreate',
  readOnly: 'recreate',
  messages: 'recreate',
  onChange: 'callback',
} as const satisfies Table<DurationEditorOptions>;

export const RECURRENCE_EDITOR = {
  label: 'recreate',
  value: 'value',
  start: 'recreate',
  zone: 'recreate',
  floating: 'recreate',
  calendar: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  locale: 'recreate',
  calendarSystem: 'recreate',
  weekStart: 'recreate',
  readOnly: 'recreate',
  messages: 'recreate',
  icons: 'recreate',
  onChange: 'callback',
} as const satisfies Table<RecurrenceEditorOptions>;

export const WORK_CALENDAR_EDITOR = {
  label: 'recreate',
  value: 'value',
  readOnly: 'recreate',
  locale: 'recreate',
  hourCycle: 'recreate',
  calendarSystem: 'recreate',
  weekStart: 'recreate',
  weekNumbering: 'recreate',
  dateGrid: 'recreate',
  segmentedInput: 'recreate',
  icons: 'recreate',
  messages: 'recreate',
  onChange: 'callback',
} as const satisfies Table<WorkCalendarEditorOptions>;
