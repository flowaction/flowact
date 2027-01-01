/**
 * The chart pages' data and options. The vanilla page and its React, Vue, Angular, and Svelte pages show the same chart
 * from this module. By default its records are the status changes a `recordChanges` recorder took from a task store,
 * one an hour over 2026-03-08 (the DST start day in America/New_York), placed by their instants. `?dates` shows the
 * tasks placed by their date-only due dates instead. `?zone=` (default America/New_York), `?locale=` (default en-US),
 * `?hourCycle=`, `?calendarSystem=`, `?weekStart=` and `?label=` pass through. `record()` adds one change on 2026-03-09
 * (by default) or a task due 2026-04-02 (`?dates`); each page passes the new data to the chart through `onData`.
 * `?marks` adds a today line and three half-open periods, the first two as reference areas and range buttons: six-hour
 * periods from 2026-03-08 00:00 with today at 03:00, or (`?dates`) weeks from 2026-03-03 with today at 2026-03-12 12:00.
 * `addPeriod()` adds the third; each page passes the new list as both props through `onPeriods`. `?zoom` turns on zoom
 * and the zoom slider, and `?brush` the brush, whose selections each page passes to `onBrush` (the `brush` event of
 * Vue and Angular), which keeps them in `window.brushes`. `?dir=rtl` puts `dir="rtl"` on the root before the chart is
 * made, as chart-rtl.html does for the vanilla cumulative flow page. `?press` reports each press on a point to
 * `onPress` (the `press` event of Vue and Angular), which keeps them in `window.presses`, and each menu asked for to
 * `onMenu`, which keeps them in `window.chartMenus`.
 *
 * The cumulative flow pages (`chart-flow.html` and `chart-flow-<fw>.html`, `<html data-recipe="flow">`) show the recipe
 * of chart-flow.ts instead: Jira issues by status per week (`?unit=` for another bucket size), with the dated sprints as
 * reference areas and range buttons. `record()` moves ORB-3 to In Progress on 2026-11-17. The burndown and burnup pages
 * (`chart-burn.html` and `chart-burn-<fw>.html`, `data-recipe="burn"`) show chart-burn.ts: the remaining and done
 * estimate hours of a ClickUp sprint per day (`?unit=` too). `record()` closes Tag build on 2026-11-10. The throughput
 * pages (`chart-throughput.html` and `chart-throughput-<fw>.html`, `data-recipe="throughput"`) show the bars of
 * chart-resolved.ts: Jira issues resolved per week (`?unit=` too), with the dated sprints as reference areas and range
 * buttons. The lead time pages (`chart-lead-time.html` and `chart-lead-time-<fw>.html`, `data-recipe="lead-time"`) show
 * its histogram of the time from creation to resolution (`?measure=`, `?bin=`), with the sprints as range buttons that
 * keep the issues resolved in them. On both, `record()` resolves ORB-7 on 2026-11-10. The calendar heatmap pages
 * (`chart-heatmap.html` and `chart-heatmap-<fw>.html`, `data-recipe="heatmap"`) show chart-heatmap.ts: the estimate hours
 * of the Jira issues due on each day (`?time=created` for issues created per day), with the sprints as range buttons.
 * `record()` makes ORB-3 due on 2026-11-13. On these five recipe pages `?generate=N` swaps the fixture issues for N
 * generated ones over 26 weeks (chart-generated.ts). The server pages (`chart-server.html` and `chart-server-<fw>.html`,
 * `data-recipe="server"`) show the buckets a server computed (chart-server.ts, which lists its own parameters): a
 * fixture's planned minutes per week (`?unit=` too), with two ranges as range buttons. `record()` asks the server again
 * after an edit there; the page passes the answer when it comes.
 */
import type { ChartData, ChartMessages, ChartOptions, ChartRange, MarkMenuInfo, PressInfo } from '@flowact/chart';
import { createStore, recordChanges, type BucketUnit, type FieldChange } from '@flowact/data';
import type { Instant, WallRange } from '@flowact/recurrence';
import type { JiraIssue } from '@flowact/reference';
import { epochMs, isoDate, keyField, type WallTime } from '@flowact/time';
import { burnData, burnMessages, onBurn, recordBurn } from './chart-burn.ts';
import { flowData, flowMessages, onFlow, recordFlow, sprints } from './chart-flow.ts';
import { heatmapData, heatmapLabel, heatmapMessages, onHeatmap, recordHeatmap } from './chart-heatmap.ts';
import { leadTimeData, onResolved, recordResolved, throughputData, throughputMessages } from './chart-resolved.ts';
import { loadServer, onServer, recordServer, serverData, serverPeriods } from './chart-server.ts';

interface Task {
  readonly id: string;
  readonly status: string;
  readonly due: string;
}
export type Row = FieldChange | Task | JiraIssue;

/** What a page does for the chart test. */
export interface ChartDemo {
  /** Adds a change or a task; the page passes the new data as a prop. */
  record(): void;
  /** Sets the `zone` prop. */
  setZone(zone: string): void;
  /** Adds a period; the page passes the new list as the `areas` and `rangeButtons` props. */
  addPeriod(): void;
  unmount(): void;
}

const HOUR = 3_600_000;
const STATUSES = ['todo', 'doing', 'done'];
const params = new URLSearchParams(location.search);
if (params.get('dir') === 'rtl') document.getElementById('root')!.dir = 'rtl';
const dates = params.has('dates');

/** A recipe page's chart, picked by `<html data-recipe>`. */
interface Recipe {
  /** The chart's data, in buckets of `unit` where it has buckets. */
  data(unit: BucketUnit): ChartData<Row>;
  onData(listener: () => void): () => void;
  record(): void;
  readonly unit: BucketUnit;
  readonly label: string;
  readonly messages: Partial<ChartMessages>;
  readonly periods: readonly ChartRange[];
}
const RECIPES: Readonly<Record<string, Recipe>> = {
  flow: { data: flowData, onData: onFlow, record: recordFlow, unit: 'week', label: 'Issues by status', messages: flowMessages, periods: sprints },
  burn: { data: burnData, onData: onBurn, record: recordBurn, unit: 'day', label: 'Sprint hours', messages: burnMessages, periods: [] },
  throughput: { data: throughputData, onData: onResolved, record: recordResolved, unit: 'week', label: 'Issues resolved', messages: throughputMessages, periods: sprints },
  'lead-time': { data: leadTimeData, onData: onResolved, record: recordResolved, unit: 'day', label: 'Lead time', messages: {}, periods: sprints },
  server: { data: serverData, onData: onServer, record: recordServer, unit: 'week', label: 'Planned minutes', messages: {}, periods: serverPeriods },
  heatmap: { data: heatmapData, onData: onHeatmap, record: recordHeatmap, unit: 'day', label: heatmapLabel, messages: heatmapMessages, periods: sprints },
};
const recipe = RECIPES[document.documentElement.dataset.recipe ?? ''];
const unit = params.get('unit') as BucketUnit | null;

export const store = createStore<Task>({
  getId: (t) => t.id,
  records: Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, status: 'todo', due: `2026-03-${String(3 + i * 3).padStart(2, '0')}` })),
});
let clock = Date.parse('2026-03-08T00:30:00-05:00');
const recorder = recordChanges(store, { fields: { status: (t) => t.status }, now: () => clock as Instant });
const advance = (id: string): void => void store.transact((d) => d.update(id, (t) => ({ ...t, status: STATUSES[(STATUSES.indexOf(t.status) + 1) % STATUSES.length]! })));
for (let h = 0; h < 23; h++, clock += HOUR) advance(`t${h % 6}`);

const at = keyField<Row>('at', epochMs);
const due = keyField<Row>('due', isoDate);

export const data = (): ChartData<Row> =>
  recipe ? recipe.data(unit ?? recipe.unit) : dates ? { kind: 'records', records: store.ids().map((id) => store.get(id)!), time: due } : { kind: 'records', records: recorder.changes, time: at };

/** Calls `listener` with the new data after each `record()`. */
export function onData(listener: (data: ChartData<Row>) => void): () => void {
  const update = (): void => listener(data());
  return recipe ? recipe.onData(update) : dates ? store.subscribe(update) : recorder.subscribe(update);
}

export function record(): void {
  if (recipe) return recipe.record();
  clock = Date.parse('2026-03-09T09:00:00-04:00');
  if (dates) store.transact((d) => d.add({ id: 't6', status: 'todo', due: '2026-04-02' }));
  else advance('t0');
}

const wall = (iso: string): WallTime => Date.parse(`${iso}Z`) as WallTime;
const PERIOD_STARTS = dates ? ['2026-03-03T00:00', '2026-03-10T00:00', '2026-03-17T00:00', '2026-03-24T00:00'] : ['2026-03-08T00:00', '2026-03-08T06:00', '2026-03-08T12:00', '2026-03-08T18:00'];
const allPeriods: readonly ChartRange[] = PERIOD_STARTS.slice(1).map((to, i) => ({ from: wall(PERIOD_STARTS[i]!), to: wall(to), label: `Period ${i + 1}` }));
let periodCount = 2;
const periodListeners = new Set<(periods: readonly ChartRange[]) => void>();

/** The periods shown now, a new array after each `addPeriod()`. */
export const periods = (): readonly ChartRange[] => (recipe ? recipe.periods : allPeriods.slice(0, periodCount));

/** Calls `listener` with the new periods after each `addPeriod()`. */
export const onPeriods = (listener: (periods: readonly ChartRange[]) => void): void => void periodListeners.add(listener);

export function addPeriod(): void {
  periodCount = 3;
  for (const l of periodListeners) l(periods());
}

const marks = params.has('marks');
/** Each brush selection a page's chart reported, null for a cleared one. */
const brushes: (WallRange | null)[] = [];
/** Each press a page's chart reported: the point's place in the chart's table, and its record's id where it has one. */
const presses: { readonly index: number; readonly id: string | null }[] = [];
/** Each menu a page's chart asked for, as `presses` holds the presses. */
const chartMenus: { readonly index: number; readonly id: string | null; readonly type: string; readonly x: number; readonly y: number }[] = [];
Object.assign(window, { brushes, presses, chartMenus });
export const zone = params.get('zone') ?? 'America/New_York';
const hourCycle = params.get('hourCycle') as ChartOptions<Row>['hourCycle'] | null;
const calendarSystem = params.get('calendarSystem');
const weekStart = params.get('weekStart');

/**
 * Settles once the page's data is in: when the server answers on the server pages, at once on the others. Each page
 * awaits it before it reads `data()`. Not a top-level await here: vite writes each chunk of these pages as its own module
 * script, and WebKit runs a later script that imports this module before an await in this module settles.
 */
export const ready: Promise<void> = recipe === RECIPES.server ? loadServer({ unit: unit ?? 'week', zone, weekStart: Number(weekStart ?? 1), ...(calendarSystem && { calendarSystem }) }) : Promise.resolve();

/** Every chart option but `data`, which each page reads from `data()` after `ready`. */
export const options: Omit<ChartOptions<Row>, 'data'> & Required<Pick<ChartOptions<Row>, 'zone' | 'areas' | 'rangeButtons'>> = {
  zone,
  locale: params.get('locale') ?? 'en-US',
  label: params.get('label') ?? (recipe ? recipe.label : dates ? 'Due dates' : 'Status changes'),
  ...(recipe && { messages: recipe.messages }),
  ...(hourCycle && { hourCycle }),
  ...(calendarSystem && { calendarSystem }),
  ...(weekStart && { weekStart: Number(weekStart) }),
  areas: marks || recipe ? periods() : [],
  rangeButtons: marks || recipe ? periods() : [],
  ...(marks && { now: () => wall(dates ? '2026-03-12T12:00' : '2026-03-08T03:00') }),
  ...(params.has('zoom') && { zoom: true }),
  ...(params.has('brush') && { brush: true, onBrush: (range: WallRange | null) => void brushes.push(range) }),
  ...(params.has('press') && { onPress: (press: PressInfo<Row>) => void presses.push({ index: press.index, id: rowId(press.row) }), onMenu: (menu: MarkMenuInfo<Row>) => void chartMenus.push({ index: menu.index, id: rowId(menu.row), type: menu.event.type, x: menu.x, y: menu.y }) }),
};

/** A pressed record's id, for the press log: a change's record, a task, or a Jira issue. */
function rowId(row: Row | undefined): string | null {
  if (!row) return null;
  if ('key' in row) return row.key;
  return String(row.id);
}
