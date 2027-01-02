import type { DerivedRows, Id, Store } from '@flowact/data';
import type { PlainGrid } from '@flowact/grid';
import type { Minute, ScheduledTask } from '@flowact/scheduling';
import type { DateTextOptions } from '@flowact/time';
import type { TimeScale, TimeSpan, UnitStep, ZoomLevel } from '@flowact/timeline';
import type { GanttBaseline } from './baseline.ts';
import type { BarInfo, Gantt, GanttLayer, GanttMarker, GanttOptions } from './gantt.ts';
import type { LoadRow } from './load.ts';
import type { GanttMessages } from './messages.ts';
import type { GanttFields, GanttLink, StatusRun, TaskReader, TaskSpan } from './tasks.ts';
import type { GanttTotalsPart } from './totals.ts';

/**
 * What the output functions (`ganttSheet`, `ganttScene`) read of a Gantt and its public API does not give, the values
 * of the moment of the call. By position, since names would cost
 * `createGantt` the bytes of each key.
 */
export type GanttState<R> = readonly [
  grid: PlainGrid<R>,
  rows: DerivedRows,
  store: Store<R>,
  fields: GanttFields<R>,
  reader: TaskReader<R>,
  spans: ReadonlyMap<Id, TaskSpan>,
  rollups: ReadonlyMap<Id, readonly Id[]>,
  links: readonly GanttLink[],
  critical: { readonly tasks: ReadonlyMap<Id, ScheduledTask<string>>; readonly links: ReadonlySet<string>; readonly conflicts: ReadonlySet<Id> } | null,
  groupSpan: (key: string) => { readonly start: Minute; readonly end: Minute } | undefined,
  scale: TimeScale,
  headHeight: number,
  levels: readonly ZoomLevel[],
  zoom: ZoomLevel,
  zone: string,
  headText: (unit: UnitStep, cell: TimeSpan) => string,
  dates: Omit<DateTextOptions, 'timeZone'> | undefined,
  messages: Required<GanttMessages>,
  today: Minute | null,
  markers: readonly GanttMarker[],
  layers: readonly GanttLayer[],
  alternative: ReadonlyMap<Id, { readonly start: Minute; readonly end: Minute }> | null,
  collapsedGroups: ReadonlySet<string>,
  rowHeight: number,
  barHeight: number,
  barTop: number,
  summaryHeight: number,
  milestoneSize: number,
  loads: readonly LoadRow[],
  rtl: boolean,
  root: HTMLElement,
  /** As given to `createGantt`, but the calendars in force: the flags and calendar the screen draws with (`critical`, `slack`, `hideNonWorking`, `calendar`). */
  options: GanttOptions<R>,
  /** What a bar's accessible name is made from, as the screen reads it. */
  barInfo: (id: Id, span: TaskSpan) => BarInfo,
  /** The baselines a row draws under its bar, how tall each is, and the dates each has on a record. */
  baselines: {
    readonly list: readonly GanttBaseline[];
    readonly height: number;
    of(record: R, baseline: GanttBaseline): { readonly start: Minute; readonly end: Minute } | undefined;
  },
  /**
   * Where the panes are scrolled to now, in content px: the x at the start edge of the timeline viewport and the y
   * of the first row of the row area. Past the length a browser lays out, the panes hold a window of the content,
   * so these are not the element's `scrollLeft` and `scrollTop`.
   */
  view: { readonly x: number; readonly y: number },
  /** The status date of a record, and of the rows `[from, to)` in runs (`statusDate`, `statusDates`). */
  status: { of(id: Id): Minute | null; runs(from: number, to: number): readonly StatusRun[] },
  /** The rows of `options.totals`. */
  totals: GanttTotalsPart | undefined,
  /** The id of the input row (`create`), which no output shows. */
  inputRow: Id,
];

/** Registered by `createGantt`. The records read as unknown: one map holds every Gantt. */
export const STATE = new WeakMap<Gantt, () => GanttState<unknown>>();
