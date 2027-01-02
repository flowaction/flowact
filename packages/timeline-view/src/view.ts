import { deriveBuckets, type Connection, type Id, type RowSource, type Store } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { assignmentSpan, freeRuns, loadItems, MINUTES_PER_DAY, overAllocated, overlapOf, OverlapRefusal, resourceLoad, WorkCalendar, type AssignmentField, type LoadItem, type Minute } from '@flowact/scheduling';
import { createVirtualList, onThemeChange, readDensity, type DragItem, type DropIn, type DropPlace, type DropQuery, type MenuInfo, type OpenInfo, type OpenPart, type ReadOnly, type SelectionChange, type TooltipFactory, type VirtualList } from '@flowact/dom';
import { activeIn, announce as sayIn, arrowMarker, createTooltip, dropZone, edgeScroll, holdPan, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, reportFault, rootOf, watchMenu, type Tooltip, dropFirstView, keyArea } from '@flowact/dom/internal';
import { adoptStyle, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TABS_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { axisExtent, createScrollAxis, fixedAxis, itemStart, measuredAxis, mountIndices, ROW_OVERSCAN_PX, type IndexRange } from '@flowact/virtual';
import { AmbiguousTimeError, dateText, readBound, type DateFields, type DateTextOptions, type TimeField, type TimeValue } from '@flowact/time';
import { createPlainRangeEditor, createPlainTimeEditor, type TimeEditorMessages, type TimeEditorOptions, type TimeRange } from '@flowact/time-editor';
import { addUnits, cellsIn, dragStep, IDLE, minuteAt, nonWorkingRuns, scaleWidth, spanX, timeAt, timeScale, unitStart, xOf, type DragConfig, type DragState, type ItemDragMode, type ItemGrab, type LaneField, type ScaleTextCell, type TickCell, type TimeScale, type TimeSpan, type UnitStep } from '@flowact/timeline';
import { readLinks, type ItemLink, type LinkLine } from '@flowact/timeline/internal';
import { clearTimes, dropSpan, itemGrab, stepSpan, undatedTimes, writeSpan, type Span } from './edit.ts';
import { bandItems, bandMove, inRange, itemBox, itemTimes, LANE_SIZE, laneItems, laneLinks, MIN_ITEM_PX, NARROW_PX, placeLanes, stackRows, type Item, type ItemTimes, type LaneLayout, type LaneSize, type MoreGroup, type PlacedItem, type PlaceOptions, type TimelineFields } from './layout.ts';
import { icon, ICON_STYLE, type IconMap } from './icons.ts';
import { DEFAULT_MESSAGES, type TimelineViewMessages } from './messages.ts';
import { PRESET_NAMES, presetCalendar, presetRange, presetsOf, presetSnap, presetZoom, shiftDate, type TimelinePreset } from './range.ts';
import { timelineViewState } from './state.ts';

/**
 * A column of the lane header beside the lane name, such as a role, a skill or a rate. Text only, so the screen, the
 * PNG, the PDF and the print all read it from here.
 */
export interface TimelineLaneColumn<L> {
  /** The column's head, in the time axis head row. */
  readonly header: string;
  /** Its width in px. Default 80. */
  readonly width?: number;
  /** The cell's text in this lane. The "None" lane gets no call and stays empty. */
  text(lane: L): string;
}

/** The lane list and the lanes a record sits in. A lane's key is its id in `records`. */
export interface TimelineLanes<R, L> {
  /** In display order. A `Store` is subscribed to, so the view redraws when it changes. */
  readonly records: RowSource<L> | Store<L>;
  name(lane: L): string;
  readonly field: LaneField<R, Id>;
  /**
   * Columns drawn after the lane name, in order, which widen the lane header by their widths. The name stays the row's
   * `rowheader` and each column cell is a `gridcell`, so a reader hears the name first. The list and the widths are
   * read when the view is created, `text` at each draw.
   */
  readonly columns?: readonly TimelineLaneColumn<L>[];
  /** The calendar whose non-working time the lane shades. Default the view's `calendar`. */
  calendar?(lane: L): WorkCalendar | undefined;
  /** Units the lane's resource can give at once. Default 1. Read only with `TimelineViewOptions.load`. */
  capacity?(lane: L): number | undefined;
}

/** Workload mode: a row of load cells under each resource lane. */
export interface TimelineLoad<R> {
  /** The assignment field `lanes.field` was made from. Its units and assignment spans make the load. */
  readonly assignments: AssignmentField<R>;
  /** The task calendar whose working minutes count. Default the view's `calendar`, else around the clock. */
  calendar?(record: R): WorkCalendar | undefined;
  /**
   * Shades the free time of each resource lane: where its calendar works and `need` units are left of its capacity at
   * that instant. Display only. Default false.
   */
  readonly slots?: boolean;
  /**
   * Refuses a drop whose new times would book a resource lane of the record past its capacity at an instant, on top of
   * the other records' assignments; a day cell can hold two tasks that still overlap. The drop box shows `data-refused`
   * before the drop. Other writes to the store are not checked. Default false, which shows over-allocation only.
   */
  readonly refuseOverlap?: boolean;
  /** The units `slots` leaves free. Default 1. */
  readonly need?: number;
  /**
   * Cells show the sum of this value instead of the booked work minutes: a dated record counts, whole, in the cell
   * its item is drawn from, in each resource lane it is assigned to; with `hideNonWorking` a start in hidden time counts
   * in the next drawn cell. A null value is skipped. A cell no record starts in is not drawn. Capacity and
   * over-allocation are not shown; `slots` and `refuseOverlap` still read the work minutes.
   */
  readonly sum?: (record: R) => number | null;
}

/** Period groups drawn as bands above the lanes. The view reads only their name, their start and end, and `member`. */
export interface TimelinePeriods<P, R = unknown> {
  /** Subscribed to like `TimelineLanes.records`. */
  readonly records: RowSource<P> | Store<P>;
  name(period: P): string;
  readonly start: TimeField<P>;
  /** A date-only end is the last day the period covers. */
  readonly end: TimeField<P>;
  /** The periods a record is in, by their ids in `records`. With it, an item dragged onto a band writes this field only. */
  readonly member?: LaneField<R, Id>;
}

/** What `itemContent` gets: the item's record and what the view drew of it. */
export interface ItemContentContext<R> {
  readonly record: R;
  /** The record in the lane it is drawn in, with the times drawn. */
  readonly item: Item<R>;
}

export interface ItemContent<R> {
  /** The element now shows another item or a changed record: a recycled box. */
  update(ctx: ItemContentContext<R>): void;
  /** Called once, when the element stops showing an item: a redraw, a scroll out of the window, or the view destroyed. */
  destroy(): void;
}

/**
 * Fills `el` with the visible content of one drawn item. `el` is not yet in the document. The content is hidden from the
 * accessibility tree; the item's accessible name stays the view's description of it.
 */
export type ItemContentFactory<R> = (el: HTMLElement, ctx: ItemContentContext<R>) => ItemContent<R>;

/** What `tooltip` gets: what `itemContent` gets, and the drawn item box the box stands beside. */
export interface TimelineViewTooltipContext<R> extends ItemContentContext<R> {
  /** The item box the pointer or the keyboard is on. */
  readonly anchor: HTMLElement;
}

export interface TimelineViewOptions<R, L = unknown, P = unknown> {
  readonly store: Store<R>;
  readonly fields: TimelineFields<R>;
  readonly title: (record: R) => string;
  /**
   * Replaces the drawn content of each item box, its title, with the app's own. The item keeps its box, its color, its
   * resize handles and its accessible name; only what is seen inside changes. A box that shows no title shows no
   * content either: one too narrow for a word (`data-narrow`) and a milestone. `TimelineViewSceneOptions.item` draws
   * the same content in the export scene, where the same two draw none. Read when the view is created.
   */
  readonly itemContent?: ItemContentFactory<R>;
  /**
   * Draws a description box for the item the pointer rests on or the keyboard focuses, in the view's own popover. Off
   * without it, and then nothing changes, a narrow item's `title` attribute and the items' accessible names included.
   * A touch opens no box: a 0.5 s press picks the item up.
   */
  readonly tooltip?: TooltipFactory<TimelineViewTooltipContext<R>>;
  readonly lanes: TimelineLanes<R, L>;
  /** A band row above the lanes, overlapping bands stacked in rows up to `maxStack`. A period without a readable start and end is not drawn. */
  readonly periods?: TimelinePeriods<P, R>;
  /**
   * The time unit shown: a day of hours, a week or a month of days, a quarter of weeks. Default 'month'. Under a
   * `calendarSystem` with no quarters there is no quarter preset, and 'quarter' throws RangeError.
   */
  readonly preset?: TimelinePreset;
  /** A wall time in the range to show. Default today. */
  readonly date?: WallTime;
  /** 0 is Sunday. The week preset and week cells start on this day. Default 1. */
  readonly weekStart?: number;
  /**
   * The text of a header cell in place of the view's own, for a project week or a sprint: called with the cell's unit,
   * its start and end in minutes, and the text it would show. Undefined keeps that text. A load cell is named by the
   * same text, and the output writes it too.
   */
  readonly scaleText?: (cell: ScaleTextCell) => string | undefined;
  /**
   * The month the fiscal year starts with, 1 January to 12 December: the quarter preset shows a quarter of that year.
   * Default 1. Past 1 it takes the Gregorian calendar only and throws RangeError with another.
   */
  readonly fiscalYearStart?: number;
  /** The zone times are read and shown in. Default the browser's. */
  readonly zone?: string;
  /** The current wall time, for the today line, the Today button and the first range. Default: the clock, in `zone`. */
  readonly now?: () => WallTime;
  /**
   * Shades the cells with no working minute of this calendar, in the lanes with no calendar of their own, the "None"
   * lane included. Display only: drags do not snap to it, unless `hideNonWorking`. A cell is a header cell, as in the Gantt.
   * `setCalendars` replaces it later.
   */
  readonly calendar?: WorkCalendar;
  /**
   * Draws the cells with no working minute on `calendar` zero wide, as the Gantt's `hideNonWorking`. A drag then
   * aligns to `calendar`: the start to the next working time, the end to the previous working end.
   */
  readonly hideNonWorking?: boolean;
  /**
   * Workload mode. Each resource lane, not None, gets a row of cells, one per bottom tick cell, with the load, the
   * available minutes, and over-allocation from `resourceLoad` on the lane calendar and `lanes.capacity`.
   */
  readonly load?: TimelineLoad<R>;
  /** Item rows drawn per lane and band rows drawn; the ones in higher rows go to "+K". Default 3. */
  readonly maxStack?: number;
  /**
   * Wall minutes from the start to the end a record with no dates gets when dropped on a lane, with `fields.end` mapped.
   * Default 1440. A function gives each record its own length, which the drop box shows; one that is not a finite number
   * above 0 is 1440.
   */
  readonly defaultDuration?: number | ((record: R) => number);
  /**
   * An item's color, by the rule of the Gantt's `barColor`: an item color name (`--fs-item-<color>`) or any CSS color,
   * undefined for the theme's. It reaches the item's fill, a tint of it, its leading bar or dot, a one-value item's
   * border, a milestone, its entry in the list of records with no dates, and the export scene. The load keeps its own.
   */
  readonly itemColor?: (record: R) => string | undefined;
  /**
   * A list of the records with no dates at the start side, shown while there is one. An item dropped on it, or the
   * editor's "Remove dates", empties the record's time fields and takes it out of every lane. Default true.
   */
  readonly undated?: boolean;
  /**
   * Records that fail it are not shown: no item, no line to one, no entry in the list of records with no dates, and none
   * in the export scene. They still count in the load and in `TimelineLoad.refuseOverlap`. The bands are not records of
   * the store and stay. `setFilter` replaces it later.
   */
  readonly filter?: (record: R) => boolean;
  /**
   * Period mode, when the connection's provider has `loadPeriod`: the view asks `connection.period` for the shown range
   * on creation and after each range or preset change, then for one range of the preset on each side. A record overlaps
   * a range when its item, read as drawn, is in it; a record with no dates overlaps none, so a period answer never
   * removes it. The header shows a busy state while the shown range loads, and its error with a retry.
   */
  readonly connection?: Connection<R>;
  /** BCP 47 locale of the title, header cells, and the dates and numbers in names. Default: the runtime's. */
  readonly locale?: string;
  /** Hour cycle of the hour cells and the times in names. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /**
   * `Intl` calendar id, such as `persian`, of the dates shown and of the month and quarter presets, which show a month
   * or quarter of this calendar; previous and next then go to the start of the month or quarter. A calendar whose months
   * are not always 1 to 12 has no quarter preset. Values stay Gregorian. An id Intl does not know throws RangeError.
   * Default: the default calendar of `locale`, so `fa-IR` shows Persian months.
   */
  readonly calendarSystem?: string;
  /**
   * Draws the built-in toolbar. Default true. False leaves out its navigation and preset controls, for an app that
   * draws its own with its UI kit and drives the view through `today`, `previous`, `next`, `setPreset`, `setDate` and
   * `getRangeTitle()`. The range title stays in the DOM as the grid's accessible name, hidden from the screen, and the
   * loading, error and Retry line still shows: no option replaces it. Read when the view is created.
   */
  readonly toolbar?: boolean;
  readonly label?: string;
  readonly messages?: Partial<TimelineViewMessages>;
  /** Replaces some or all of the texts of the editor's time inputs (`@flowact/time-editor` `DEFAULT_MESSAGES`). */
  readonly timeEditorMessages?: Partial<TimeEditorMessages>;
  /**
   * Adds a date grid to the editor's date and date-and-time inputs: pass `dateGrid` from `@flowact/time-editor`. The grid
   * shows `locale`, `calendarSystem` and `weekStart`. Default: none, so its code is left out of a bundle that does not import it.
   */
  readonly dateGrid?: TimeEditorOptions['dateGrid'];
  /**
   * Shows the date and time inputs of the editor as sections of the suite's own, the same in every browser: pass
   * `segmentedInput` from `@flowact/time-editor`. They follow `locale`, `hourCycle` and `calendarSystem`.
   * Default: the browser's own inputs, so its code is left out of a bundle that does not import it.
   */
  readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
  /** Replaces the previous and next buttons' `chevron-left` and `chevron-right` with SVG path data or markup. Read when the view is created. */
  readonly icons?: IconMap;
  /**
   * Controlled selection: the view shows these records and reports gestures through `onSelectionChange` without
   * applying them; call `setSelection` to apply. Ids it does not hold are not drawn and not reported as a change.
   */
  readonly selection?: readonly Id[];
  /** Fires after every user change to the selection, on the items and on the undated list; never from `setSelection`. */
  readonly onSelectionChange?: (change: SelectionChange) => void;
  /**
   * The user asked to open a record: a double click or Ctrl/Cmd+Enter on an item (`part` `item`), on an entry of the
   * undated list (`part` `undated`), or on an entry of a "+K" list (`part` `more`), once per gesture. `start` is the
   * minute the box hit starts at, left out for a record with no dates. `preventDefault()` in the handler stops what
   * the view itself does with that gesture; without the handler nothing changes. Read when the view is created.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asked for a menu on a record, with the `part` and `start` of `onOpen`: a right click, a long press lifted in place, or Shift+F10 or the menu key on
   * the focused one. The app draws its own at `x`, `y` (client pixels). `preventDefault()` on `event` stops the built-in menu.
   * Whether it is set is read when the view is created.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
  /**
   * Which records may not be edited: `true` for the whole view, or a rule asked about each record. A locked item
   * draws no resize handle and takes no move or resize, by pointer, touch or keyboard, reading `messages.readOnly`
   * instead; it is still selected, opened and read out as any other, and is not marked disabled.
   */
  readonly readOnly?: ReadOnly<R>;
  /**
   * Whether the record may be dropped on that place, asked while a drag runs and at each keyboard step, and only
   * when the place changes. A place this refuses is drawn refused and writes nothing. `to` carries the lane and the
   * wall-clock minutes the item would take.
   */
  readonly canDrop?: (drop: DropQuery<R>) => boolean;
  /**
   * Takes an element of the app dragged in from outside, one `dragSource` of `@flowact/dom` watches. Returns the record
   * for `data` at the place `to`, or null for something that cannot go there. Store nothing in it: it is asked for each
   * place the drag comes over, and the view writes the times and the lane into the last answer and stores that one, in
   * one undo step. A record the store already holds, returned as it is, moves instead. `canDrop`, `readOnly` and
   * `refuseOverlap` are asked as for any drop. Without a `duration` of its own the item lasts `defaultDuration`, a day
   * when that is a function.
   */
  readonly dropIn?: (drop: DropIn) => R | null;
  /** The user picked another preset with a preset button or `+`, `=`, `-`. The setters and methods do not fire it. */
  readonly onPresetChange?: (preset: TimelinePreset) => void;
  /** The user moved the date with Today, previous, next, or a preset change that moved it. The setters and methods do not fire it. */
  readonly onDateChange?: (date: WallTime) => void;
}

/**
 * The calendars `TimelineView.setCalendars` shows from now on: `calendar` replaces `TimelineViewOptions.calendar`,
 * and an absent one is no calendar, not the one shown. There is no map here, as the Scheduler's `SchedulerCalendars`
 * has: a lane's own calendar comes from `TimelineLanes.calendar` and a record's from `TimelineLoad.calendar`, which
 * the same draw reads again.
 */
export interface TimelineCalendars {
  readonly calendar?: WorkCalendar;
}

/** The options `TimelineView.update` changes on a view already on screen. */
export type TimelineViewUpdate = { readonly [K in 'hideNonWorking']?: TimelineViewOptions<unknown>[K] | undefined };

export interface TimelineView<R = unknown> {
  getPreset(): TimelinePreset;
  getDate(): WallTime;
  getRange(): WallRange;
  /**
   * The toolbar's range title as it reads now, such as `March 2026`: what an app that hides the toolbar draws in its
   * own. Read it again after each call that moves the preset or the date, which it follows at once.
   */
  getRangeTitle(): string;
  /**
   * Applies `next` and draws the view again, keeping its scroll and focus: what an app that toggles `hideNonWorking`,
   * or whose `title` or `tooltip` now answers differently, needs. With no argument it only draws again. A key `next`
   * leaves out keeps the value the view has; a key set to `undefined` reads as the option's default, as creation does.
   */
  update(next?: TimelineViewUpdate): void;
  /** Shows `preset`, the time at the middle of the viewport staying in the middle. */
  setPreset(preset: TimelinePreset): void;
  setDate(date: WallTime): void;
  /**
   * Shows `next.calendar` in place of the calendar the view was made with, and reads `lanes.calendar` and
   * `load.calendar` again, keeping the scroll and the focus: the shades, the hidden non-working cells, the load and
   * free cells, what `load.refuseOverlap` reads, and the scene. Calendars holding the same working time as the ones
   * shown are not a change, so an app that builds a `WorkCalendar` from the same spec on every render redraws
   * nothing. A change cancels a drag or keyboard move in progress and closes an open "+K" list.
   */
  setCalendars(next: TimelineCalendars): void;
  /**
   * Shows the records that pass `filter` from now on, every record when undefined. The scroll stays, and the load is not
   * counted again. Focus on an item that goes moves to the grid, and on a list entry to the first one left, and a drag or keyboard
   * move of a record that goes ends without a write.
   */
  setFilter(filter: ((record: R) => boolean) | undefined): void;
  /** The selected records, as the view holds them: what the last `onSelectionChange` reported, or what was applied. */
  getSelection(): readonly Id[];
  /**
   * Shows these records as selected, on every box of each and on its undated list entry, dropping ids the view does
   * not hold and repeats. Does not fire `onSelectionChange`, and the same ids again change nothing.
   */
  setSelection(ids: readonly Id[]): void;
  /**
   * Takes `item` as a drop from outside does, without a drag: opens the editor on the record `dropIn` returns, on today
   * when the range shows it, else at the range start, and Save writes it. An app calls it from the click or the Enter
   * key of the element it drags. False, and nothing happens, without `dropIn`, while an editor is open, or when the
   * record is refused.
   */
  dropIn(item: DragItem): boolean;
  today(): void;
  next(): void;
  previous(): void;
  destroy(): void;
}

/**
 * Whether two calendars hold the same working time. A calendar is a class instance, so an app that builds one from
 * the same spec on every render passes a new object; the setter reads what it holds, not which object it is. The text
 * of each instance is kept, as the wrappers compare the same pair over and over.
 */
const calendarTexts = new WeakMap<WorkCalendar, string>();
const textOf = (c: WorkCalendar): string => {
  let text = calendarTexts.get(c);
  if (text === undefined) calendarTexts.set(c, (text = JSON.stringify(c.spec)));
  return text;
};
const sameCalendar = (a: WorkCalendar | undefined, b: WorkCalendar | undefined): boolean => a === b || (a !== undefined && b !== undefined && textOf(a) === textOf(b));

/**
 * What `timelineViewScene` reads of a view and its public API does not give, read at each call so it is the state on
 * screen: the options, texts, the scale and box placement of the last draw, every lane of the
 * shown range with its layout, the dependency lines, the load and free cells and assigned spans of a lane, the zone,
 * the direction and the root. A tuple, as minify cannot shorten keys. Registered in `timelineViewState`.
 */
export type TimelineViewState<R> = readonly [
  options: TimelineViewOptions<R, unknown, unknown>,
  msgs: Required<TimelineViewMessages>,
  fmt: Formats,
  scale: TimeScale,
  place: PlaceOptions,
  lanes: readonly LaneView<R>[],
  lines: readonly LinkLine[],
  loadCells: (lane: LaneView<R>) => readonly LoadCell[],
  freeCells: (lane: LaneView<R>, left: number, right: number) => readonly TickCell[],
  assignedSpans: (item: Item<R>, lane: LaneView<R>) => readonly Span[],
  zone: string,
  rtl: boolean,
  root: HTMLElement,
  /** The today line's x on the time axis at the last draw; null outside the range. */
  todayX: number | null,
  /** The lane header columns with their widths resolved, in order; empty without `TimelineLanes.columns`. */
  columns: readonly { readonly header: string; readonly width: number }[],
  /** The box of the day `now` falls in, which `--fs-time-today-band` tints; null outside the range. */
  todayDay: { readonly x: number; readonly width: number } | null,
];

const MINUTE = 60_000;
const SVG_NS = 'http://www.w3.org/2000/svg';
const DAY = 86_400_000;
const NAME_PX = 160;
/** A lane header column with no width of its own. */
const LANE_COL_PX = 80;
const TICKS_PX = 28;
const LIST_PX = 120;
const LIST_ROW_PX = 28;
const LOAD_PX = 18;
/** The time axis is drawn in windows of whole tiles, so a horizontal scroll redraws only when a tile enters or leaves. */
const TILE_PX = 200;
/** The unit the today band covers, whatever the preset's cells are. */
const DAY_UNIT: UnitStep = { unit: 'day' };
/** The keys that move focus among the items and "+K" buttons. */
const NAV_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

// Toolbar buttons, the preset segmented control and the "+K" list are `@flowact/ui-css` primitives;
// the rules here place them. Items, bands and undated entries follow the UI kit event rule: a fill of the
// item color mixed into the card surface, a leading bar or a dot by interface style, the title in 600.
const STYLE = `
.fs-tl{--fs-tl-line:var(--fs-border,#d0d7de);--fs-tl-accent:var(--fs-primary,#2563eb);display:flex;flex-direction:column;height:100%;font:calc(13px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-fg,#1f2328);background:var(--fs-tl-bg,var(--fs-bg,#fff))}
.fs-tl-bar.fs-toolbar{flex-wrap:wrap;box-sizing:border-box;width:auto;margin:8px;row-gap:4px}
.fs-tl-bar[data-toolbar=off]:has(.fs-tl-load:not(:empty)){margin:8px}
.fs-tl-bar h2{flex:1 1 0;min-width:min(8em,100%);margin:0;overflow:hidden;text-overflow:ellipsis;font-family:var(--fs-font-heading,inherit)}
.fs-tl-load{font-size:12px;color:var(--fs-muted-fg,#57606a);font-variant-numeric:tabular-nums}
.fs-tl-load:empty{display:none}
.fs-tl-bar .fs-seg{box-sizing:border-box;flex:none;margin-inline-start:auto}
.fs-tl-body{flex:1;min-height:0;display:flex;border-top:1px solid var(--fs-tl-line)}
.fs-tl-grid{--fs-tl-nw:${NAME_PX}px;position:relative;flex:1;min-width:0;overflow:auto;scroll-padding-inline-start:var(--fs-tl-nw);scroll-padding-block-start:calc(${TICKS_PX}px * var(--fs-tl-rows,1) * var(--fs-density,1))}
.fs-tl-undated{position:relative;flex:0 0 ${LIST_PX}px;display:flex;flex-direction:column;border-inline-end:1px solid var(--fs-tl-line)}
.fs-tl-undated[hidden]{display:none}
/* The drop place for an item dragged out of a lane: the whole list, with the drop box at its foot. */
.fs-tl-undated[data-over]{outline:2px solid var(--fs-time-drop,var(--fs-tl-accent));outline-offset:-2px}
.fs-tl-undated h3{margin:0;padding:0 8px;height:calc(${TICKS_PX}px * var(--fs-tl-rows,1) * var(--fs-density,1));box-sizing:border-box;line-height:calc(${TICKS_PX}px * var(--fs-density,1) - 1px);font-size:12px;font-weight:500;color:var(--fs-muted-fg,#57606a);border-bottom:1px solid var(--fs-tl-line);background:var(--fs-surface-1,var(--fs-tl-bg,#fff))}
.fs-tl-ud-list{flex:1;min-height:0}
/* No touch-action: a finger scrolls the list, and only the long press (holdPan) takes its moves. */
.fs-tl-ud{box-sizing:border-box;height:calc(var(--fs-tl-lr) - 4px);margin:2px 6px;line-height:calc(var(--fs-tl-lr) - 4px);cursor:grab;-webkit-user-select:none;user-select:none}
.fs-tl-ud[data-drag],.fs-tl-more[data-drag]{outline:1px dashed var(--fs-tl-accent);outline-offset:-1px;background:var(--fs-selection,#dbeafe)}
.fs-tl-head,.fs-tl-row,.fs-tl-periods{display:flex;width:var(--fs-tl-w);box-sizing:border-box;border-bottom:1px solid var(--fs-tl-line)}
.fs-tl-head{position:sticky;top:0;z-index:4;height:calc(${TICKS_PX}px * var(--fs-tl-rows,1) * var(--fs-density,1));background:var(--fs-surface-1,var(--fs-tl-bg,#fff));color:var(--fs-muted-fg,#57606a)}
.fs-tl-name{flex:0 0 ${NAME_PX}px;box-sizing:border-box;position:sticky;inset-inline-start:0;z-index:3;padding:4px 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:500;background:var(--fs-tl-bg,var(--fs-bg,#fff));border-inline-end:1px solid var(--fs-tl-line)}
.fs-tl-head>.fs-tl-name{background:inherit}
.fs-tl-name>span{display:block;overflow:hidden;text-overflow:ellipsis}
/* A lane header column: its own sticky stop after the name cell, the head row's cell in the same place. */
.fs-tl-col{box-sizing:border-box;position:sticky;z-index:3;padding:4px 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;background:var(--fs-tl-bg,var(--fs-bg,#fff));border-inline-end:1px solid var(--fs-tl-line)}
.fs-tl-head>.fs-tl-col{background:inherit;padding-block:0;font-weight:500;line-height:calc(${TICKS_PX}px * var(--fs-density,1) - 1px)}
.fs-tl-head>.fs-tl-name,.fs-tl-tick,.fs-tl-up{padding-block:0;line-height:calc(${TICKS_PX}px * var(--fs-density,1) - 1px)}
.fs-tl-lanes{position:relative;width:var(--fs-tl-w)}
.fs-tl-lanes>.fs-tl-row{position:absolute;inset-inline-start:0}
.fs-tl-ticks,.fs-tl-lane{position:relative;flex:1 0 auto}
.fs-tl-cells{position:absolute;left:0;right:0;bottom:0;height:var(--fs-tl-loadh);border-top:1px dashed var(--fs-tl-line)}
.fs-tl-cell{position:absolute;top:2px;bottom:2px;box-sizing:border-box;overflow:hidden;font-size:11px;line-height:14px;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;background:linear-gradient(to top,var(--fs-tl-load,var(--fs-border-strong,#9ca3af)) calc(var(--fs-tl-fill) * 100%),var(--fs-tl-capacity,var(--fs-muted,#eef2f7)) 0)}
.fs-tl-cell[data-over]{background:var(--fs-status-pattern,none),var(--fs-tl-over,var(--fs-time-overallocated,#f87171))}
.fs-tl-as{position:absolute;bottom:1px;height:3px;background:var(--fs-tl-assigned,var(--fs-accent,#1d4ed8));pointer-events:none}
.fs-tl-shade{position:absolute;top:0;bottom:0;background:var(--fs-time-nonworking-pattern,none),var(--fs-tl-shade,var(--fs-time-nonworking,rgba(87,96,106,.12)));pointer-events:none}
.fs-tl-free{position:absolute;top:0;bottom:0;background:var(--fs-tl-free,color-mix(in srgb,var(--fs-success,#16a34a) 12%,transparent));pointer-events:none}
.fs-tl-lane{background:repeating-linear-gradient(to right,var(--fs-tl-line) 0 1px,transparent 1px var(--fs-tl-cw)) var(--fs-tl-cx,0) 0/calc(100% - var(--fs-tl-cx,0px)) 100% no-repeat}
.fs-tl[dir=rtl] .fs-tl-lane{background-image:repeating-linear-gradient(to left,var(--fs-tl-line) 0 1px,transparent 1px var(--fs-tl-cw));background-position:right var(--fs-tl-cx,0) top 0}
.fs-tl-tick{position:absolute;bottom:0;height:calc(${TICKS_PX}px * var(--fs-density,1) - 1px);box-sizing:border-box;padding:0 4px;overflow:hidden;border-inline-start:1px solid var(--fs-tl-line);font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
/* The upper header row (month and quarter): out of the head's flex flow over the tick row; a label sticks past the lane
   names and its cell's border and padding, the cell clipping without being a scroll container, which would hold it. */
.fs-tl-upper{position:absolute;top:0;inset-inline-start:var(--fs-tl-nw);width:calc(var(--fs-tl-w) - var(--fs-tl-nw));height:calc(${TICKS_PX}px * var(--fs-density,1))}
.fs-tl-up{position:absolute;top:0;bottom:0;box-sizing:border-box;padding:0 4px;overflow:clip;border-inline-start:1px solid var(--fs-tl-line);border-bottom:1px solid var(--fs-tl-line);font-size:11px;font-weight:600;color:var(--fs-fg,#1f2328);font-variant-numeric:tabular-nums;white-space:nowrap}
.fs-tl-up>span{position:sticky;inset-inline-start:calc(var(--fs-tl-nw) + 5px)}
.fs-tl-dialog>form,.fs-tl-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.fs-tl-fields :is(.fs-time-editor,.fs-time-range){flex-wrap:wrap}
.fs-tl-field{display:grid;gap:4px}
.fs-tl-dialog [role=alert]{margin:0;color:color-mix(in oklab,var(--fs-danger,#a40e26) 72%,var(--fs-fg,#000))}
.fs-tl-dialog [role=alert]:empty{display:none}
.fs-tl-today{position:absolute;z-index:0;top:0;width:var(--fs-time-today-width,2px);margin-left:calc(var(--fs-time-today-width,2px) / -2);background:var(--fs-time-today,#dc2626);pointer-events:none}
/* The dot is four times the line's width, so the theme's 0 px line (time.today 'none') leaves no dot either. */
.fs-tl-today-dot{position:absolute;z-index:1;bottom:calc(var(--fs-time-today-width,2px) * -2);width:calc(var(--fs-time-today-width,2px) * 4);height:calc(var(--fs-time-today-width,2px) * 4);margin-left:calc(var(--fs-time-today-width,2px) * -2);border-radius:50%;background:var(--fs-time-today,#dc2626);pointer-events:none}
/* The day of now: over the shades and under the boxes, where the today line sits. Transparent unless the theme tints it. */
.fs-tl-today-band{position:absolute;z-index:0;background:var(--fs-time-today-band,transparent);pointer-events:none}
.fs-tl-item,.fs-tl-band,.fs-tl-ud{--_c:var(--fs-item-blue,#2563eb);--_bar:var(--fs-event-bar,3px);display:block;box-sizing:border-box;padding:0 5px 0 calc(var(--_bar) + 5px);border:0;border-radius:var(--fs-radius-event,4px);background:color-mix(in srgb,var(--_c) var(--fs-event-mix,16%),var(--fs-card-bg,var(--fs-bg,#fff)));color:var(--fs-event-fg,var(--fs-fg,#1f2328));box-shadow:inset var(--_bar) 0 0 0 var(--_c),inset 0 0 0 var(--fs-event-outline,0px) var(--_c),var(--fs-event-shadow,0 0 #0000);font-size:12px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
/* Physical sides from the view direction: a box takes its own text direction (dir=auto), the bar stays at the view start. */
.fs-tl[dir=rtl] :is(.fs-tl-item,.fs-tl-band,.fs-tl-ud){padding:0 calc(var(--_bar) + 5px) 0 5px;box-shadow:inset calc(-1 * var(--_bar)) 0 0 0 var(--_c),inset 0 0 0 var(--fs-event-outline,0px) var(--_c),var(--fs-event-shadow,0 0 #0000)}
/* The style's dot (soft) sits in the start padding, so a title gets the same width as with the leading bar (13 px of padding). */
.fs-tl[data-dot] :is(.fs-tl-item[data-shape=bar],.fs-tl-band,.fs-tl-ud){padding:0 3px 0 10px}
.fs-tl[data-dot][dir=rtl] :is(.fs-tl-item[data-shape=bar],.fs-tl-band,.fs-tl-ud){padding:0 10px 0 3px}
.fs-tl[data-dot] .fs-tl-ud{position:relative}
.fs-tl[data-dot] :is(.fs-tl-item[data-shape=bar],.fs-tl-band,.fs-tl-ud)::before{content:"";position:absolute;left:2px;top:50%;width:5px;height:5px;margin-top:-2.5px;border-radius:50%;background:var(--_c)}
.fs-tl[data-dot][dir=rtl] :is(.fs-tl-item[data-shape=bar],.fs-tl-band,.fs-tl-ud)::before{left:auto;right:2px}
.fs-tl-item,.fs-tl-band{position:absolute;height:var(--fs-tl-ih);line-height:var(--fs-tl-ih)}
.fs-tl-band{--_c:var(--fs-item-violet,#7c3aed);z-index:1}
.fs-tl-band[data-over]{outline:2px solid var(--fs-time-drop,#7c3aed);outline-offset:1px}
.fs-tl-item{z-index:1;cursor:grab;-webkit-user-select:none;user-select:none}
/* A locked item: nothing to grab and nothing to pull, in one rule rather than a guard at each drawing. */
.fs-tl-item[data-locked],.fs-tl-ud[data-locked]{cursor:default}
.fs-tl-item[data-locked] .fs-tl-rs{display:none}
.fs-tl-item[data-narrow]{color:transparent}
/* The app's item content in a box that shows no title, so the screen, the scene and the print read the same line. */
.fs-tl-item:is([data-narrow],[data-shape=milestone])>.fs-tl-c{display:none}
.fs-tl-item[data-drag]{z-index:2;pointer-events:none;opacity:.6}
.fs-tl-rs{position:absolute;top:0;bottom:0;width:min(6px,33.3%);cursor:ew-resize}
.fs-tl[dir=ltr] .fs-tl-rs[data-edge=start],.fs-tl[dir=rtl] .fs-tl-rs[data-edge=end]{left:0}
.fs-tl[dir=ltr] .fs-tl-rs[data-edge=end],.fs-tl[dir=rtl] .fs-tl-rs[data-edge=start]{right:0}
.fs-tl [dir=auto]{text-align:left}
.fs-tl[dir=rtl] [dir=auto]{text-align:right}
.fs-tl-ghost{position:absolute;z-index:2;box-sizing:border-box;height:var(--fs-tl-ih);padding:0 4px;border:2px dashed var(--fs-time-drop,var(--fs-tl-accent));border-radius:var(--fs-radius-event,4px);background:var(--fs-muted,#eff6ff);font-size:12px;font-weight:600;line-height:calc(var(--fs-tl-ih) - 4px);overflow:hidden;white-space:nowrap;pointer-events:none}
.fs-tl-ghost[data-refused]{border-color:var(--fs-tl-over,var(--fs-danger,#dc2626));background:var(--fs-muted,#fef2f2)}
.fs-tl .fs-tl-item[data-shape=point]{border:1px dashed var(--_c);background:var(--fs-card-bg,var(--fs-bg,#fff));box-shadow:none;padding:0 5px;line-height:calc(var(--fs-tl-ih) - 2px)}
.fs-tl .fs-tl-item[data-shape=milestone]{padding:0;background:none;box-shadow:none;font-size:0}
.fs-tl-item[data-shape=milestone]::before{content:'';position:absolute;left:50%;top:50%;width:10px;height:10px;border-radius:min(var(--fs-radius-check,4px),2px);transform:translate(-50%,-50%) rotate(45deg);background:var(--fs-time-milestone,var(--fs-tl-accent))}
/* Selected: a ring inside the box, over the leading bar, so it shows beside the focus outline and on every shape. */
.fs-tl :is(.fs-tl-item,.fs-tl-ud)[data-selected]{box-shadow:inset 0 0 0 2px var(--fs-selection-line,var(--fs-tl-accent)),inset var(--_bar) 0 0 0 var(--_c),var(--fs-event-shadow,0 0 #0000)}
.fs-tl[dir=rtl] :is(.fs-tl-item,.fs-tl-ud)[data-selected]{box-shadow:inset 0 0 0 2px var(--fs-selection-line,var(--fs-tl-accent)),inset calc(-1 * var(--_bar)) 0 0 0 var(--_c),var(--fs-event-shadow,0 0 #0000)}
@media (forced-colors:active){.fs-tl :is(.fs-tl-item,.fs-tl-ud)[data-selected]{forced-color-adjust:none;border:2px solid Highlight}
/* A line for the fill, which takes the color of the page. An outline moves no text and gives way to the ones that say more. */
:where(.fs-tl-item[data-shape=bar],.fs-tl-band,.fs-tl-ud,.fs-tl-more){outline:1px solid CanvasText;outline-offset:-1px}
.fs-tl-item[data-shape=milestone]::before,.fs-tl-as{background:CanvasText;forced-color-adjust:none}
.fs-tl-today,.fs-tl-today-dot{background:Highlight;forced-color-adjust:none}
.fs-tl-today-band{background:none}
.fs-tl-shade{background:repeating-linear-gradient(-45deg,GrayText 0 1px,transparent 1px 8px);forced-color-adjust:none}}
.fs-tl-more{position:absolute;z-index:1;box-sizing:border-box;min-width:24px;height:var(--fs-tl-ih);margin:0;padding:0 2px;border:0;border-radius:var(--fs-radius-event,4px);background:var(--fs-muted,#eef2f7);color:var(--fs-fg,#1f2328);font:inherit;font-size:12px;font-weight:600;line-height:var(--fs-tl-ih);font-variant-numeric:tabular-nums;overflow:hidden;cursor:pointer}
.fs-tl-more:hover{background:var(--fs-surface-3,#e2e8f0)}
.fs-tl-item:focus-visible,.fs-tl-cell:focus-visible,.fs-tl-ud:focus-visible,.fs-tl-more:focus-visible,.fs-tl-pop:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-tl-accent));outline-offset:var(--fs-focus-offset,1px)}
.fs-tl-pop{inset:auto;margin:0;min-width:200px;max-height:320px;overflow:auto;font:inherit}
.fs-tl-pop h3{margin:0;padding:8px 8px 4px;color:var(--fs-muted-fg,#57606a);font-size:12px;font-weight:500}
.fs-tl-pop ul{margin:0;padding:0;list-style:none}
.fs-tl-pop li:not(:has(button)){padding:6px 8px;font-size:13px}
.fs-tl-pop .fs-item{width:100%;margin:0;border:0;background:none;font:inherit;font-size:var(--fs-control-font-size);text-align:start;cursor:pointer}
.fs-tl-pop .fs-item:is(:hover,:focus-visible){background:var(--fs-item-active-bg);outline:none}
.fs-tl-links{position:absolute;z-index:0;pointer-events:none}
.fs-tl-links path{fill:none;stroke:var(--fs-tl-link,var(--fs-time-dependency,#57606a));stroke-width:1.5}
.fs-tl-links marker path{fill:var(--fs-tl-link,var(--fs-time-dependency,#57606a));stroke:none}
.fs-tl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;
/** An item color name of the theme, as the Gantt's `barColor` takes it. */
const ITEM_COLOR = /^[a-z]+$/;
let instances = 0;

/** The period load of the shown range: settled, in flight, or failed with the provider's error. */
type Load = { readonly kind: 'idle' } | { readonly kind: 'loading' } | { readonly kind: 'failed'; readonly error: unknown };

/**
 * Where a drop puts an item: new times in a lane, a band, which writes the membership only, or the list of records
 * with no dates, which empties the time fields and the lane. A keyboard move walks the lanes and the bands
 * (`MoveTarget`); the list is reached from the editor, which F2 opens, rather than from a move.
 */
type MoveTarget = LaneTarget | { readonly kind: 'band'; readonly band: HTMLElement };
type Target = MoveTarget | { readonly kind: 'undated' };
type LaneTarget = { readonly kind: 'lane'; readonly lane: number; readonly span: Span };

/** What a drop did, and the one line that says it: nothing to write, written, or written nothing and why. */
type DropResult = { readonly kind: 'none' } | { readonly kind: 'moved' | 'refused'; readonly said: string };
const NOTHING: DropResult = { kind: 'none' };
const refusal = (said: string): DropResult => ({ kind: 'refused', said });

const localZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The browser's current wall time in `zone`. */
export function wallNow(zone: string): WallTime {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const p: Partial<Record<string, number>> = {};
  for (const part of f.formatToParts(Date.now())) p[part.type] = Number(part.value);
  return Date.UTC(p.year ?? 1970, (p.month ?? 1) - 1, p.day ?? 1, p.hour ?? 0, p.minute ?? 0) as WallTime;
}

/** Formatters read wall times on the UTC axis, which is how WallTime is defined. */
export function formats(text: Omit<DateTextOptions, 'timeZone'>, scaleText?: TimelineViewOptions<never>['scaleText']) {
  const f = (o: DateFields) => dateText(text, o);
  /** Per preset: the title, over the range when `span`, and the header cell text. */
  const shown: Record<TimelinePreset, { title: Intl.DateTimeFormat; span: boolean; cell: Intl.DateTimeFormat }> = {
    day: { title: f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), span: false, cell: f({ hour: 'numeric' }) },
    week: { title: f({ month: 'short', day: 'numeric', year: 'numeric' }), span: true, cell: f({ weekday: 'short', day: 'numeric' }) },
    month: { title: f({ month: 'long', year: 'numeric' }), span: false, cell: f({ day: 'numeric' }) },
    quarter: { title: f({ month: 'long', year: 'numeric' }), span: true, cell: f({ month: 'short', day: 'numeric' }) },
  };
  const monthName = f({ month: 'long' });
  const date = f({ month: 'short', day: 'numeric', year: 'numeric' });
  const number = new Intl.NumberFormat(text.locale);
  const dateTime = f({ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  // Limit: unbounded, one entry per distinct span drawn; formatRange is the slowest step of drawing an item.
  const spans = new Map<string, string>();
  /** `own`, or the app's text for the cell. */
  const cellText = ({ unit }: UnitStep, { start, end }: TimeSpan, own: string): string => scaleText?.({ unit, start, end, text: own }) ?? own;
  return {
    /** The shown range, its last day for a range. */
    title(preset: TimelinePreset, r: WallRange): string {
      const s = shown[preset];
      return s.span ? s.title.formatRange(r.from, r.to - DAY) : s.title.format(r.from);
    },
    cell: (preset: TimelinePreset, u: UnitStep, c: TimeSpan) => cellText(u, c, shown[preset].cell.format(c.start * MINUTE)),
    /** An upper header cell's text: a month's name, or a week's first and last day. */
    upper: (u: UnitStep, c: TimeSpan) => cellText(u, c, u.unit === 'month' ? monthName.format(c.start * MINUTE) : shown.quarter.cell.formatRange(c.start * MINUTE, c.end * MINUTE - DAY)),
    number: (n: number) => number.format(n),
    /** An item's dates as the record has them: a date-only end is the last day it covers. */
    when(t: ItemTimes): string {
      const key = `${t.start} ${t.end} ${t.dateOnly}`;
      let text = spans.get(key);
      if (text === undefined) {
        const from = t.start * MINUTE;
        const last = Math.max(from, t.end * MINUTE - DAY);
        if (t.dateOnly) text = last === from ? date.format(from) : date.formatRange(from, last);
        else text = t.end === t.start ? dateTime.format(from) : dateTime.formatRange(from, t.end * MINUTE);
        spans.set(key, text);
      }
      return text;
    },
  };
}

export type Formats = ReturnType<typeof formats>;

/** A lane of the shown range: its index, row key, name, header column texts, layout, and the calendar it shades. */
export interface LaneView<R> {
  readonly i: number;
  readonly key: string;
  readonly name: string;
  /** Its `TimelineLanes.columns` cells, one text per column, empty for the "None" lane. */
  readonly cols: readonly string[];
  readonly layout: LaneLayout<R>;
  readonly calendar: WorkCalendar | undefined;
  readonly capacity: number;
}

/** A load cell of a lane: a bottom tick cell with the lane's booked and available work minutes in it, or with `TimelineLoad.sum` the sum of its records. */
export type LoadCell = TickCell & ({ readonly load: number; readonly available: number } | { readonly sum: number });

/** A record of a lane as `TimelineLoad.sum` counts it: its item start in minutes and its value. */
interface Summed {
  readonly start: number;
  readonly value: number | null;
}

/** A load item of a lane with the record it comes from. */
type Owned = LoadItem & { readonly id: Id };

const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, MINUTES_PER_DAY]] as const) });

/** A line of a "+K" list: its text, the record and start it stands for, and what picking it up from the "+K" `anchor` does. */
interface Entry {
  readonly text: string;
  readonly box?: { readonly id: Id; readonly start: Minute };
  readonly pick?: (anchor: HTMLElement) => void;
}

/** A run of free time a lane cell shades with `TimelineLoad.slots`. */
interface Free {
  readonly free: TickCell;
}

/** What a lane cell draws: an item, a "+K" button, a run of non-working cells, or a run of free time. */
type Box<R> = PlacedItem<R> | MoreGroup<R> | TickCell | Free;

/** The value each kept node was last drawn from. */
const drawnFrom = new WeakMap<Element, unknown>();

/**
 * Makes the keyed children of `parent` the nodes of `want`, in order: the node of a key in `have` stays and
 * is drawn again only when its value changed, a new key gets a node from `make`, and the other nodes of `have` are
 * removed. Children not in `have` (the drop box) stay. Returns the nodes by key.
 */
function patch<V, E extends Element = HTMLElement>(parent: Element, have: ReadonlyMap<string, E>, want: readonly (readonly [string, V])[], make: (v: V) => E, draw: (e: E, v: V) => void): Map<string, E> {
  // Removed first, so a kept node in the same order is not moved: moving a focused node takes its focus away.
  const keys = new Set(want.map(([key]) => key));
  for (const [key, e] of have) if (!keys.has(key)) e.remove();
  const next = new Map<string, E>();
  let at = parent.firstChild;
  for (const [key, v] of want) {
    const e = have.get(key) ?? make(v);
    if (drawnFrom.get(e) !== v) {
      draw(e, v);
      drawnFrom.set(e, v);
    }
    next.set(key, e);
    if (e === at) at = e.nextSibling;
    else parent.insertBefore(e, at);
  }
  return next;
}

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * A lane timeline over a day, a week, a month, or a quarter: a row per lane of `lanes` after a "None" row, the records'
 * items placed in their lanes and stacked in rows where they overlap.
 */
export function createTimelineView<R, L = unknown, P = unknown>(container: HTMLElement, options: TimelineViewOptions<R, L, P>): TimelineView<R> {
  const doc = container.ownerDocument;
  // Default control tokens on the document (a preset on any element wins), then the primitives, then this view's rules.
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [BASE_CSS, TABS_CSS, FIELD_CSS, SURFACE_CSS, MENU_CSS, STYLE, ICON_STYLE]) adoptStyle(container, css);
  if ('timeMessages' in options) throw new TypeError('timeMessages is now timeEditorMessages');
  const maxStack = options.maxStack ?? 3;
  if (!(Number.isInteger(maxStack) && maxStack > 0)) throw new RangeError(`maxStack must be a positive integer: ${maxStack}`);
  const defaultDuration = options.defaultDuration ?? 1440;
  if (typeof defaultDuration === 'number' && !(Number.isFinite(defaultDuration) && defaultDuration >= 0)) throw new RangeError(`defaultDuration must be a finite number of minutes, 0 or more: ${defaultDuration}`);
  const { store, lanes, periods, load } = options;
  /** The lane header columns, read when the view is created: their widths set the header's width and every sticky stop. */
  const columns = (lanes.columns ?? []).map((c) => ({ ...c, width: c.width !== undefined && Number.isFinite(c.width) && c.width > 0 ? c.width : LANE_COL_PX }));
  /** Where each column starts in the lane header, and past them the header's whole width, which the time axis starts at. */
  const colAt: number[] = [];
  let headWidth = NAME_PX;
  for (const c of columns) {
    colAt.push(headWidth);
    headWidth += c.width;
  }
  /** The view calendar shown: the option at creation, then whatever `setCalendars` was last given. */
  let calendar = options.calendar;
  const msgs = { ...DEFAULT_MESSAGES, ...options.messages };
  const zone = options.zone ?? localZone();
  const calendarSystem = presetCalendar(options);
  const fmt = formats(options, (cell) => options.scaleText?.(cell));
  const times = itemTimes(options.fields, zone);
  const id = ++instances;
  const weekStart = options.weekStart ?? 1;
  const presets = presetsOf(calendarSystem);
  const checked = (p: TimelinePreset): TimelinePreset => {
    if (!PRESET_NAMES.includes(p)) throw new RangeError(`preset must be one of ${PRESET_NAMES.join(', ')}: ${p}`);
    if (!presets.includes(p)) throw new RangeError(`calendar ${calendarSystem} has no ${p} preset`);
    return p;
  };
  let preset = checked(options.preset ?? 'month');
  const nowAt = options.now ?? (() => wallNow(zone));
  let date = options.date ?? nowAt();
  let range = presetRange(preset, date, weekStart, calendarSystem, options.fiscalYearStart);
  let snap = presetSnap(preset);

  const root = el(doc, 'div', 'fs-tl');
  // Lane, load strip, tick row and list row heights follow `--fs-density`; the list keeps the one read here.
  let density = readDensity(container);
  const sized = (d: number): LaneSize & { load: number } => ({ itemHeight: Math.round(LANE_SIZE.itemHeight * d), gap: Math.round(LANE_SIZE.gap * d), padding: Math.round(LANE_SIZE.padding * d), minHeight: Math.round(LANE_SIZE.minHeight * d), load: Math.round(LOAD_PX * d) });
  let size = sized(density);
  const listRow = Math.round(LIST_ROW_PX * density);
  root.style.setProperty('--fs-tl-ih', `${size.itemHeight}px`);
  root.style.setProperty('--fs-tl-loadh', `${size.load}px`);
  root.style.setProperty('--fs-tl-lr', `${listRow}px`);
  // The host's direction at creation, pinned so a later change cannot flip the layout under the arrow keys.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  root.dir = rtl ? 'rtl' : 'ltr';
  /** The arrow toward earlier times: arrows follow what the user sees, so in `rtl` ArrowLeft goes later. */
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', options.label ?? msgs.timeline);
  // The UI kit toolbar: previous, Today and next joined, the period title, and the presets as a segmented control.
  /** Whether the built-in toolbar is drawn: without it the bar holds the range title, hidden, and the load line alone. */
  const toolbar = options.toolbar !== false;
  const bar = el(doc, 'div', toolbar ? 'fs-tl-bar fs-toolbar' : 'fs-tl-bar');
  if (!toolbar) bar.dataset.toolbar = 'off';
  const button = (text: string, onClick: () => void, className = 'fs-btn'): HTMLButtonElement => {
    const b = el(doc, 'button', className, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const outline = (b: HTMLButtonElement): HTMLButtonElement => {
    b.dataset.variant = 'outline';
    b.dataset.size = 'sm';
    return b;
  };
  const title = el(doc, 'h2', toolbar ? 'fs-toolbar-title' : 'fs-toolbar-title fs-tl-sr');
  title.id = `fs-tl-title-${id}`;
  const prevButton = outline(button('', () => go(shiftDate(preset, date, -1, calendarSystem), true)));
  const nextButton = outline(button('', () => go(shiftDate(preset, date, 1, calendarSystem), true)));
  prevButton.dataset.icon = nextButton.dataset.icon = '';
  prevButton.append(icon(container, 'chevron-left', options.icons));
  nextButton.append(icon(container, 'chevron-right', options.icons));
  const navGroup = el(doc, 'div', 'fs-group');
  navGroup.append(prevButton, outline(button(msgs.today, () => go(nowAt(), true))), nextButton);
  // One radio group: one Tab stop on the shown preset, arrow keys pick the next one (ARIA radio group pattern).
  const presetGroup = el(doc, 'div', 'fs-seg');
  presetGroup.setAttribute('role', 'radiogroup');
  presetGroup.setAttribute('aria-label', msgs.presets);
  const presetButtons = presets.map((p) => {
    const b = button('', () => showPreset(p, true), 'fs-seg-item');
    b.setAttribute('role', 'radio');
    b.dataset.preset = p;
    const check = icon(container, 'check', options.icons);
    check.classList.add('fs-seg-check');
    b.append(check, msgs.preset(p));
    return b;
  });
  presetGroup.append(...presetButtons);
  presetGroup.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    // In rtl the next preset is drawn to the left.
    const dir = rtl && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') ? -step : step;
    const k = (presets.indexOf(preset) + dir + presets.length) % presets.length;
    showPreset(presets[k]!, true);
    presetButtons[k]!.focus();
  });
  const loadEl = el(doc, 'div', 'fs-tl-load');
  bar.append(...(toolbar ? [navGroup] : []), title, loadEl, ...(toolbar ? [presetGroup] : []));
  const grid = el(doc, 'div', 'fs-tl-grid');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-labelledby', title.id);
  grid.setAttribute('aria-colcount', String(2 + columns.length));
  if (headWidth !== NAME_PX) grid.style.setProperty('--fs-tl-nw', `${headWidth}px`);
  grid.tabIndex = -1;
  const help = el(doc, 'div', 'fs-tl-sr', msgs.keys);
  help.id = `fs-tl-keys-${id}`;
  help.hidden = true;
  grid.setAttribute('aria-describedby', help.id);
  const pop = el(doc, 'div', 'fs-tl-pop fs-pop fs-pop-menu');
  pop.popover = 'auto';
  pop.setAttribute('role', 'dialog');
  pop.tabIndex = -1;
  const focusedIn = (): Element | null => activeIn(root);
  let popAnchor: HTMLElement | undefined;
  /** The lane and x of the open list's "+K", to find it again after a redraw. */
  let popAt: { lane: number; x: number } | undefined;
  pop.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState !== 'closed') return;
    const active = focusedIn();
    if (!active || active === doc.body || pop.contains(active)) popAnchor?.focus();
  });
  const live = el(doc, 'div', 'fs-tl-sr');
  live.setAttribute('role', 'status');
  const member = periods?.member;
  const ghost = el(doc, 'div', 'fs-tl-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  const body = el(doc, 'div', 'fs-tl-body');
  keyArea(body, msgs.timeline);
  body.append(grid);
  root.append(bar, body, live, help, pop);
  dropFirstView(container);
  container.append(root);

  /** The records with no times, in store order, and the one Tab stop among them, by id. */
  let undatedIds: Id[] = [];
  let listStop: Id | undefined;
  let listed = -1;
  const keyOf = new WeakMap<Element, Id>();
  const pane = el(doc, 'section', 'fs-tl-undated');
  const list =
    options.undated === false
      ? undefined
      : (() => {
          pane.hidden = true;
          const heading = el(doc, 'h3', undefined, msgs.undated);
          heading.id = `fs-tl-undated-${id}`;
          const box = el(doc, 'div', 'fs-tl-ud-list');
          pane.append(heading, box);
          body.prepend(pane);
          const l = createVirtualList<Id>(box, {
            count: 0,
            rowHeight: listRow,
            item: (i) => undatedIds[i]!,
            row(row) {
              row.setAttribute('role', 'listitem');
              const b = el(doc, 'div', 'fs-tl-ud');
              b.dir = 'auto';
              b.setAttribute('role', 'button');
              row.append(b);
              return {
                update(key) {
                  const record = store.get(key);
                  b.dataset.undated = String(key);
                  keyOf.set(b, key);
                  b.textContent = (record !== undefined && options.title(record)) || msgs.untitled;
                  nameOf.set(b, b.textContent);
                  markSelected(b, key);
                  if (options.itemColor) colorItem(b, record);
                  b.toggleAttribute('data-locked', locked(key));
                  b.tabIndex = key === listStopKey() ? 0 : -1;
                },
                destroy() {},
              };
            },
          });
          // After the list's own scroll listener, which mounts the rows of the new window.
          l.element.addEventListener('scroll', () => placeListStop(l), { passive: true });
          l.element.setAttribute('role', 'list');
          l.element.setAttribute('aria-labelledby', heading.id);
          l.element.setAttribute('aria-describedby', help.id);
          return l;
        })();
  /** The record whose list button is the Tab stop: the last one focused, else the first. */
  function listStopKey(): Id | undefined {
    return listStop !== undefined && undatedIds.includes(listStop) ? listStop : undatedIds[0];
  }
  /** The list itself is the Tab stop while the stop button is not mounted, as the grid is; its keys go to the stop button. */
  function placeListStop(l: VirtualList): void {
    const i = undatedIds.indexOf(listStopKey()!);
    l.element.tabIndex = i >= l.mounted.start && i < l.mounted.end ? -1 : 0;
  }
  // Made after the list's own observer, so it runs after that one mounts the rows of the resized window.
  const listResize = new ResizeObserver(() => list && placeListStop(list));
  if (list) listResize.observe(list.element);
  /** The list button of record `key`, mounted after scrolling to it when it is not. */
  const listButton = (key: Id): HTMLElement | undefined => {
    // A row kept for later use is hidden and still names the record it last showed.
    const find = () => pane.querySelector<HTMLElement>(`:not([hidden]) > [data-undated="${CSS.escape(String(key))}"]`) ?? undefined;
    const found = find();
    if (found || !list) return found;
    list.scrollToIndex(undatedIds.indexOf(key));
    return find();
  };

  /**
   * The items and load items depend on the data only and the item rows on the data and the px per minute only, so all
   * are kept across range moves, and the items and load items across zooms.
   */
  let version = 0;
  let filter = options.filter;
  /** `all` holds the item of every record, `items` those that pass `filter`: the same array without one. */
  let stacked: { readonly version: number; readonly all: Item<R>[]; readonly items: Item<R>[]; readonly links: ItemLink[]; readonly before: ReadonlyMap<Id, Id[]>; rowsAt: unknown; rows: number[] } | undefined;
  let scale: TimeScale;
  /** How the boxes are placed on `scale`: on its `ltr` x, mirrored in `rtl`. */
  let place: PlaceOptions;
  /** Each drawn box's `itemContent` view and the element it fills; dropped when the box leaves or the view is destroyed. */
  const contentOf = new Map<Element, { readonly el: HTMLElement; readonly view: ItemContent<R> }>();
  /**
   * Ends the content views of the boxes a draw took out, whether one box or a whole lane row left the window. Asks the
   * view, not the document: a view drawn while it is out of the document still has its boxes.
   */
  const dropGone = (): void => {
    for (const [e, c] of contentOf)
      if (!root.contains(e)) {
        c.view.destroy();
        contentOf.delete(e);
      }
  };
  /** What the drawn item and band boxes stand for, and the periods with a band (bands of every month). */
  const itemOf = new WeakMap<Element, Item<R>>();
  const bandOf = new WeakMap<Element, Id>();
  /** Each drawn box's and list entry's name without the selected state, so a mark can be set without a redraw. */
  const nameOf = new WeakMap<Element, string>();
  /** The record and box start each open "+K" list entry stands for. */
  const entryOf = new WeakMap<Element, { readonly id: Id; readonly start: Minute }>();

  // Selecting. One record is drawn once per lane it is in, so all its boxes carry the mark and its list entry too.

  /** The app owns the selection: a gesture is reported, not applied, until it calls `setSelection`. */
  const controlled = options.selection !== undefined;
  /** `ids` as the view holds them: without repeats and without ids no record has. */
  const asIds = (ids: readonly Id[]): Id[] => [...new Set(ids)].filter((x) => store.has(x));
  let selected: ReadonlySet<Id> = new Set(asIds(options.selection ?? []));
  const sameSelection = (ids: readonly Id[]): boolean => ids.length === selected.size && ids.every((x) => selected.has(x));
  /** The record a drawn box or undated list entry stands for. */
  const recordAt = (e: Element): Id | undefined => itemOf.get(e)?.id ?? keyOf.get(e);
  /** Writes the mark and the name of one box or list entry; a draw of it calls this last. */
  const markSelected = (e: HTMLElement, id: Id): void => {
    const on = selected.has(id);
    e.toggleAttribute('data-selected', on);
    const name = nameOf.get(e);
    if (name !== undefined) e.setAttribute('aria-label', on ? `${name}, ${msgs.selected}` : name);
  };
  /** Marks every box and list entry drawn now; one that scrolls back in is marked by its own draw. */
  const paintSelected = (): void => {
    for (const e of root.querySelectorAll<HTMLElement>('.fs-tl-item,.fs-tl-ud')) {
      const id = recordAt(e);
      if (id !== undefined) markSelected(e, id);
    }
  };
  /**
   * A gesture's selection: applied to the boxes and the list, then reported. A controlled view only reports it. The
   * same records again do neither.
   */
  const select = (ids: readonly Id[]): void => {
    const next = asIds(ids);
    if (sameSelection(next)) return;
    if (!controlled) {
      selected = new Set(next);
      paintSelected();
    }
    options.onSelectionChange?.({ ids: next });
  };
  const toggled = (id: Id): Id[] => (selected.has(id) ? [...selected].filter((x) => x !== id) : [...selected, id]);
  /** A selected record another write removed leaves the selection, which the app hears about as it would a gesture. */
  const pruneSelected = (): void => {
    const kept = asIds([...selected]);
    if (kept.length === selected.size) return;
    selected = new Set(kept);
    options.onSelectionChange?.({ ids: kept });
  };
  /** The box or list entry a finger pressed, which its tap selects; a swipe sends no click, so the next press drops it. */
  let tapped: Id | undefined;
  let drawn = new Set<Id>();
  /** Each drawn lane's key in `lanes.records`, null for the "None" lane. */
  let laneKeys: (Id | null)[] = [];
  /** The calendar lane `i` shades on its own, read again from `lanes.calendar`; undefined for "None" and a lane with none. */
  const laneCalendar = (i: number): WorkCalendar | undefined => {
    const key = laneKeys[i];
    const lane = key === null || key === undefined ? undefined : lanes.records.get(key);
    return lane === undefined ? undefined : lanes.calendar?.(lane);
  };
  /** Workload mode: the calendar `load.calendar` gave each record when its load was last counted. */
  const taskCalendars = new Map<Id, WorkCalendar | undefined>();
  /** Workload mode: each lane's load items with the record they come from, by lane index. */
  let loadOf: Owned[][] = [];
  /** Workload mode with `TimelineLoad.sum`: each lane's records as the cells sum them, by lane index. */
  let sumOf: Summed[][] = [];
  /** Every lane of the shown range, so each lane's top and the scroll height are known before any is drawn. */
  let laneViews: LaneView<R>[] = [];
  /** Lanes on the vertical axis and tiles of the time axis; what is drawn is their windows. */
  const laneAxis = createScrollAxis(measuredAxis([]), ROW_OVERSCAN_PX);
  const timeAxis = createScrollAxis(fixedAxis(0, TILE_PX), ROW_OVERSCAN_PX);
  let painted: readonly [IndexRange, IndexRange] | undefined;
  let ticksAt: readonly [TimeScale, IndexRange] | undefined;
  /** The drawn lane rows and tick cells by key, and per lane cell its boxes by key and what they were drawn for. */
  let rowEls = new Map<string, HTMLElement>();
  let tickEls = new Map<string, HTMLElement>();
  let upperEls = new Map<string, HTMLElement>();
  const boxesOf = new WeakMap<Element, Map<string, HTMLElement>>();
  const loadEls = new WeakMap<Element, Map<string, HTMLElement>>();
  const cellAt = new WeakMap<Element, readonly [LaneView<R>, IndexRange]>();
  let band: HTMLElement | undefined;
  /** The band row's "+K" groups: its rows past `maxStack`, as in a lane. */
  let bandMore: readonly MoreGroup<unknown>[] = [];
  const lead = periods ? 2 : 1;
  const head = el(doc, 'div', 'fs-tl-head');
  head.setAttribute('role', 'row');
  head.setAttribute('aria-rowindex', '1');
  const ticks = el(doc, 'div', 'fs-tl-ticks');
  ticks.setAttribute('role', 'columnheader');
  const laneHead = el(doc, 'div', 'fs-tl-name', msgs.lane);
  laneHead.setAttribute('role', 'columnheader');
  // The upper row repeats what the column header's name (the range) says, so it is not read.
  const upper = el(doc, 'div', 'fs-tl-upper');
  upper.setAttribute('aria-hidden', 'true');
  head.append(laneHead, ...columns.map((c, k) => colCell(c.header, k, 'columnheader')), upper, ticks);
  const lanesBox = el(doc, 'div', 'fs-tl-lanes');
  // The today line over the band row and lanes, under the boxes; its dot sits on the head's bottom edge, which stays.
  // The day band covers the same rows, before the line, so the line draws over it.
  const todayLine = el(doc, 'div', 'fs-tl-today');
  const todayDot = el(doc, 'div', 'fs-tl-today-dot');
  const todayBand = el(doc, 'div', 'fs-tl-today-band');
  let todayX: number | null = null;
  /** The box of the day `now` falls in, which the band tints; null when today is outside the shown range. */
  let todayDay: { readonly x: number; readonly width: number } | null = null;
  for (const e of [todayLine, todayDot, todayBand]) e.setAttribute('aria-hidden', 'true');
  head.append(todayDot);
  grid.append(head, lanesBox, todayBand, todayLine);
  const predecessors = options.fields.predecessors;
  /** The dependency lines: decorative, after the lane rows, which `patch` keeps before it, and under the boxes (z-index). */
  const linkGroup = predecessors === undefined ? undefined : linkLayer();
  let lines: LinkLine[] = [];
  let lineEls = new Map<string, SVGPathElement>();
  /** The `data-nav` key of the one Tab stop among the items and "+K" buttons, undefined before any has had focus. */
  let stopKey: string | undefined;
  /**
   * The item edit in progress: none, a touch waiting out the long press on the box or list button `el`, a pointer
   * drag of the box `el` by `mode` run through `dragStep` from
   * `grab`, a pointer drag of the undated list button `el` placed where the pointer is, or a keyboard move
   * of the focused box or list button `el`. `target` is what a drop now does: for a pointer, undefined while
   * the press is short of a drag or over no lane. A keyboard move keeps its times in `span` while `target` is a band.
   * The `item` of an undated record has the times a drop gives it (`undatedTimes`) and the one lane it reads, else None.
   * A redraw sets `el`, `item`, and a band `target` to what is drawn now (`hold`). `held`: lifted by a long press, so
   * the drag takes a finger's wobble (`LONG_PRESS_TOLERANCE_PX`) before it moves.
   */
  type Gesture =
    | { readonly kind: 'none' }
    | { readonly kind: 'hold'; readonly pointer: number; el: HTMLElement; readonly x: number; readonly y: number; readonly timer: number }
    | { readonly kind: 'pointer'; readonly pointer: number; el: HTMLElement; item: Item<R>; readonly mode: ItemDragMode; readonly grab: ItemGrab<Id>; readonly held?: true; state: DragState<Id>; target: Target | undefined }
    | { readonly kind: 'list'; readonly pointer: number; el: HTMLElement; item: Item<R>; target: Target | undefined }
    | { readonly kind: 'keys'; el: HTMLElement; item: Item<R>; readonly undated: boolean; span: Span; target: MoveTarget };
  const NONE: Gesture = { kind: 'none' };
  /** The travel that starts a drag, `dragStep`'s own threshold. */
  const TAKE_PX = 4;
  const TAKE_EVENTS = ['pointermove', 'pointerup', 'pointercancel'] as const;
  let gesture: Gesture = NONE;
  /** True while a redraw moves boxes: a focused box moved out and back in fires a focusout the user did not cause. */
  let drawing = false;
  /** The description box, only with `tooltip`; built below, once the panes are mounted. */
  let tip: Tooltip | null = null;

  /**
   * Lists the hidden boxes of a "+K" in the popover. An entry with `pick` is a button that picks its item up to move by
   * keys from `anchor`; a band's entry is its name only, as a band is no button.
   */
  function openList(anchor: HTMLElement, heading: string, entries: readonly Entry[]): void {
    pop.setAttribute('aria-label', heading);
    const ul = el(doc, 'ul', 'fs-menu');
    for (const { text, box, pick } of entries) {
      const li = el(doc, 'li', undefined, pick ? undefined : text);
      if (pick) {
        const b = button(text, () => {
          // Focus moves first, so closing the list does not send it to the body.
          anchor.focus();
          pop.hidePopover();
          if (anchor.isConnected) pick(anchor);
        }, 'fs-item');
        if (box) entryOf.set(b, box);
        li.append(b);
      }
      ul.append(li);
    }
    pop.replaceChildren(el(doc, 'h3', undefined, heading), ul);
    popAnchor = anchor;
    const r = anchor.getBoundingClientRect();
    if (rtl) pop.style.right = `${Math.max(0, doc.documentElement.clientWidth - r.right)}px`;
    else pop.style.left = `${r.left}px`;
    pop.style.top = `${r.bottom + 2}px`;
    pop.showPopover();
    pop.focus();
  }

  function bandRow(p: TimelinePeriods<P, R>, place: PlaceOptions): HTMLElement {
    const bands = bandItems(p.records, p.start, p.end, zone);
    drawn = new Set(bands.map((b) => b.id));
    const [layout] = placeLanes(bands, stackRows(bands, place.x, MIN_ITEM_PX), 1, place);
    bandMore = layout!.more;
    const row = el(doc, 'div', 'fs-tl-periods');
    row.setAttribute('role', 'row');
    row.setAttribute('aria-rowindex', '2');
    const header = el(doc, 'div', 'fs-tl-name', msgs.periods);
    header.setAttribute('role', 'rowheader');
    const cell = el(doc, 'div', 'fs-tl-lane');
    cell.setAttribute('role', 'gridcell');
    cell.style.height = `${layout!.height}px`;
    for (const b of layout!.items) {
      const e = el(doc, 'div', 'fs-tl-band', msgs.period(p.name(b.item.record) || msgs.untitled, fmt.when(b.item.times)));
      e.dir = 'auto';
      e.dataset.key = String(b.item.id);
      bandOf.set(e, b.item.id);
      e.style.cssText = `left:${b.x}px;top:${b.top}px;width:${b.width}px`;
      cell.append(e);
    }
    for (const m of layout!.more) {
      const b = makeMore();
      drawMore(b, m, -1, msgs.periods, (it) => ({ text: msgs.period(p.name(it.record) || msgs.untitled, fmt.when(it.times)) }));
      cell.append(b);
    }
    row.append(header, ...columns.map((_, k) => colCell('', k, 'gridcell')), cell);
    return row;
  }

  /** The row key of lane `lane`, and the `data-nav` keys of its boxes: nodes are kept by record and lane key. */
  const laneId = (lane: number): string => String(laneKeys[lane] ?? '');
  const itemNav = (key: Id, lane: number): string => `${key}/${laneId(lane)}`;
  /** Lane -1 is the band row; its key has no "/", which every lane's box key has. */
  const moreNav = (lane: number, m: MoreGroup<unknown>): string => (lane < 0 ? `^${Math.round(m.x)}` : `+${laneId(lane)}/${Math.round(m.x)}`);
  const cellNav = (lane: number, start: number): string => `#${laneId(lane)}/${start}`;

  function linkLayer(): SVGGElement {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'fs-tl-links');
    svg.setAttribute('aria-hidden', 'true');
    const marker = arrowMarker(doc, `fs-tl-arrow-${id}`);
    const defs = doc.createElementNS(SVG_NS, 'defs');
    defs.append(marker);
    const g = doc.createElementNS(SVG_NS, 'g');
    g.setAttribute('marker-end', `url(#${marker.id})`);
    svg.append(defs, g);
    lanesBox.append(svg);
    return g;
  }

  /**
   * Focus for a list entry whose row now shows another record or is taken away. It goes to the entry that is the Tab
   * stop, the same one while it is listed, or to the grid's stop when the list is empty.
   */
  function focusList(): void {
    const stop = listStopKey();
    if (stop === undefined) placeStop(true);
    else (listButton(stop) ?? list!.element).focus();
  }

  const passing = (items: Item<R>[]): Item<R>[] => (filter ? items.filter((it) => filter!(it.record)) : items);

  function render(): void {
    const was = { range, keys: laneKeys };
    const names = [msgs.none];
    const keys: (Id | null)[] = [null];
    const calendars = [calendar];
    const capacities = [0];
    const cols: string[][] = [columns.map(() => '')];
    const laneIndex = new Map<Id, number>();
    for (const key of lanes.records.ids()) {
      const lane = lanes.records.get(key);
      if (lane === undefined) continue;
      laneIndex.set(key, names.push(lanes.name(lane)) - 1);
      keys.push(key);
      calendars.push(lanes.calendar?.(lane) ?? calendar);
      capacities.push(lanes.capacity?.(lane) ?? 1);
      cols.push(columns.map((c) => c.text(lane)));
    }
    laneKeys = keys;
    if (stacked?.version !== version) {
      const links = predecessors ? readLinks(store, predecessors) : [];
      const before = new Map<Id, Id[]>();
      for (const l of links) {
        const list = before.get(l.target);
        if (list) list.push(l.source);
        else before.set(l.target, [l.source]);
      }
      const all = laneItems(store, lanes.field, laneIndex, times);
      stacked = { version, all, items: passing(all), links, before, rowsAt: undefined, rows: [] };
      if (load) loadOf = laneLoads(laneIndex, names.length);
      if (load?.sum) sumOf = laneSums(laneIndex, names.length, load.sum);
    }
    if (list && listed !== version) {
      // Before the axis is measured: the list shows only while it has a record, which changes the grid width.
      listed = version;
      const dated = new Set(stacked.all.map((it) => it.id));
      undatedIds = store.ids().filter((k) => {
        const record = dated.has(k) ? undefined : store.get(k);
        return record !== undefined && (!filter || filter(record));
      });
      pane.hidden = undatedIds.length === 0;
      list.setCount(undatedIds.length);
      placeListStop(list);
    }
    range = presetRange(preset, date, weekStart, calendarSystem, options.fiscalYearStart);
    snap = presetSnap(preset);
    paneWidth = grid.clientWidth;
    const start = (range.from / MINUTE) as Minute;
    const end = (range.to / MINUTE) as Minute;
    let zoom = presetZoom(preset, range, paneWidth - headWidth);
    const axis = (): TimeScale => timeScale({ start, end, zoom, weekStart, ...(calendarSystem && { calendarSystem }), ...(options.hideNonWorking && calendar && { hideNonWorking: calendar }), ...(rtl && { direction: 'rtl' as const }) });
    scale = axis();
    // The hidden time is known once the axis is made; the shown cells then share the whole pane.
    const folded = scale.hidden?.at(-1)?.shift;
    if (folded) {
      zoom = presetZoom(preset, range, paneWidth - headWidth, folded);
      scale = axis();
    }
    const width = scaleWidth(scale);
    const s = scale;
    const ltr: TimeScale = { ...s, direction: 'ltr' };
    const ltrX = (t: number): number => xOf(ltr, t);
    // Hidden spans move with the range, so the rows follow the scale then; else only the px per minute.
    const rowsAt = s.hidden ? s : s.pxPerMinute;
    if (stacked.rowsAt !== rowsAt) {
      stacked.rowsAt = rowsAt;
      stacked.rows = stackRows(stacked.items, s.hidden ? ltrX : (t) => t * s.pxPerMinute, MIN_ITEM_PX);
    }
    const reopen = pop.matches(':popover-open') ? popAt : undefined;
    place = { start, end, x: ltrX, minWidth: MIN_ITEM_PX, maxStack, size, ...(rtl && { direction: 'rtl' as const }) };
    laneViews = placeLanes(stacked.items, stacked.rows, names.length, place).map((layout, i) => ({ i, key: laneId(i), name: names[i]!, cols: cols[i]!, layout, calendar: calendars[i], capacity: capacities[i]! }));

    title.textContent = fmt.title(preset, range);
    prevButton.title = msgs.previous(preset);
    nextButton.title = msgs.next(preset);
    prevButton.setAttribute('aria-label', prevButton.title);
    nextButton.setAttribute('aria-label', nextButton.title);
    for (const b of presetButtons) {
      const on = b.dataset.preset === preset;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const first = cellsIn(scale, zoom.rows.at(-1)!, 0, 1)[0]!;
    root.style.setProperty('--fs-tl-rows', String(zoom.rows.length));
    grid.style.setProperty('--fs-tl-w', `${headWidth + width}px`);
    grid.style.setProperty('--fs-tl-cw', `${first.width}px`);
    grid.style.setProperty('--fs-tl-cx', `${first.x}px`);
    grid.setAttribute('aria-rowcount', String(names.length + lead));
    ticks.setAttribute('aria-label', title.textContent);
    // Replacing the band row takes focus off its "+K"; it goes back to the Tab stop once drawn.
    const bandFocus = band?.contains(focusedIn()) === true;
    if (periods) {
      const b = bandRow(periods, place);
      if (band) band.replaceWith(b);
      else head.after(b);
      band = b;
    }
    // A row is its lane cell and the row's bottom border.
    laneAxis.setAxis(measuredAxis(laneViews.map((v) => laneHeight(v) + 1)));
    lanesBox.style.height = `${axisExtent(laneAxis.axis)}px`;
    if (linkGroup) lines = laneLinks(stacked.links, laneViews.map((v) => v.layout), (i) => itemStart(laneAxis.axis, i), size, rtl ? width : undefined);
    timeAxis.setAxis(fixedAxis(Math.ceil(width / TILE_PX), TILE_PX));
    // Limit: placed on each draw, not on a timer; a view left open past midnight moves its line on the next draw.
    const now = nowAt() / MINUTE;
    const showToday = now >= start && now < end;
    todayLine.hidden = todayDot.hidden = todayBand.hidden = !showToday;
    todayX = showToday ? xOf(scale, now) : null;
    todayDay = null;
    if (todayX !== null) {
      const x = todayX;
      const from = (rtl ? 0 : headWidth) + x;
      const top = head.offsetHeight;
      const height = lanesBox.offsetTop + axisExtent(laneAxis.axis) - top;
      todayDot.style.left = `${from}px`;
      todayLine.style.cssText = `left:${from}px;top:${top}px;height:${height}px`;
      // The whole day, whatever the cells are: hours under the day preset, weeks under the quarter. A day of hidden
      // non-working time folds to no width and tints nothing.
      const day = unitStart(DAY_UNIT, Math.floor(now) as Minute, weekStart, calendarSystem);
      todayDay = spanX(scale, day, addUnits(DAY_UNIT, day, 1, calendarSystem));
      todayBand.style.cssText = `left:${(rtl ? 0 : headWidth) + todayDay.x}px;top:${top}px;width:${todayDay.width}px;height:${height}px`;
    }
    hold(was.range, was.keys);
    measure();
    drawing = true;
    try {
      paint();
    } finally {
      drawing = false;
    }
    if (bandFocus) placeStop(true);
    if (gesture.kind !== 'none' && gesture.kind !== 'hold') holdBox(gesture);
    if (reopen) {
      // The list may be stale and its "+K" is gone, so close it and return focus to the "+K" now there.
      const more = (reopen.lane < 0 ? bandMore : laneViews[reopen.lane]?.layout.more) ?? [];
      const m = more.find((g) => g.x <= reopen.x && reopen.x < g.x + g.width) ?? more[0];
      popAnchor = (m && grid.querySelector<HTMLElement>(`[data-nav="${CSS.escape(moreNav(reopen.lane, m))}"]`)) || grid;
      pop.hidePopover();
    }
  }

  /**
   * `scrollLeft` against the lane cell x at the left edge of the time axis in view. In `rtl` the lane names are on the
   * right and `scrollLeft` is 0 at the inline start and negative to the left (the CSSOM definition).
   */
  const scrollOrigin = (): number => (rtl ? scaleWidth(scale) + headWidth - grid.clientWidth : 0);
  const viewLeft = (): number => grid.scrollLeft + scrollOrigin();
  const scrollToX = (x: number): void => {
    // Rounded here: WebKit truncates a fractional scrollLeft where Chrome and Firefox round, so repeated zooms drifted.
    grid.scrollLeft = Math.round(x - scrollOrigin());
  };

  /** Reads the scroll window into the lane and time axes. */
  function measure(): void {
    laneAxis.setViewport(grid.clientHeight);
    laneAxis.setScroll(grid.scrollTop - lanesBox.offsetTop);
    timeAxis.setViewport(grid.clientWidth - headWidth);
    timeAxis.setScroll(viewLeft());
  }

  /** Draws again only when a lane or a time tile entered or left the window. */
  function onScroll(): void {
    measure();
    if (laneAxis.range() !== painted?.[0] || timeAxis.range() !== painted[1]) paint();
  }

  /** The item of a drag or keyboard move of a box, drawn wherever the view is scrolled. */
  const heldItem = (): Item<R> | undefined => (gesture.kind === 'pointer' || (gesture.kind === 'keys' && !gesture.undated) ? gesture.item : undefined);

  /**
   * Draws the tick cells, the lane rows, and the items and "+K" buttons in the scroll window, and the
   * held item and its lane wherever they are. Nodes are kept by key; only what entered is made.
   */
  function paint(): void {
    const focused = grid.contains(focusedIn());
    const lanes = laneAxis.range();
    const tiles = timeAxis.range();
    painted = [lanes, tiles];
    const left = tiles.start * TILE_PX;
    const right = tiles.end * TILE_PX;
    if (ticksAt?.[0] !== scale || ticksAt[1] !== tiles) {
      ticksAt = [scale, tiles];
      const cells = cellsIn(scale, scale.rows.at(-1)!, left, right);
      tickEls = patch(ticks, tickEls, cells.map((c) => [String(c.start), c] as const), () => el(doc, 'div', 'fs-tl-tick'), (t, c) => {
        t.textContent = fmt.cell(preset, scale.rows.at(-1)!, c);
        t.style.cssText = `left:${c.x}px;width:${c.width}px`;
      });
      const up = scale.rows.length > 1 ? scale.rows[0]! : undefined;
      // Cut to the range: a week of the month preset can start in the month before.
      const ups = up ? cellsIn(scale, up, left, right).map((c) => ({ ...c, ...spanX(scale, Math.max(c.start, scale.origin), Math.min(c.end, scale.end)) })) : [];
      const upCell = (): HTMLElement => {
        const u = el(doc, 'div', 'fs-tl-up');
        u.append(el(doc, 'span'));
        return u;
      };
      upperEls = patch(upper, upperEls, ups.map((c) => [String(c.start), c] as const), upCell, (u, c) => {
        u.firstChild!.textContent = fmt.upper(up!, c);
        u.style.cssText = `left:${c.x}px;width:${c.width}px`;
      });
    }
    const held = heldItem();
    /** The non-working runs of each lane calendar in the time window, shared by the lanes on one calendar. */
    const shades = new Map<WorkCalendar, readonly TickCell[]>();
    const shadeOf = (calendar: WorkCalendar): readonly TickCell[] => {
      let runs = shades.get(calendar);
      if (!runs) shades.set(calendar, (runs = nonWorkingRuns(scale, calendar, left, right, scale.rows.at(-1))));
      return runs;
    };
    /** Draws the shades and boxes of a lane row in the time window; a new row gets them before it is attached. */
    const fill = (row: HTMLElement, lane: LaneView<R>): void => {
      const cell = row.lastElementChild!;
      const at = cellAt.get(cell);
      if (at?.[0] === lane && at[1] === tiles) return;
      cellAt.set(cell, [lane, tiles]);
      // Shades first, so the boxes paint over them. A run's key has no "/", which every box key has.
      const boxes: (readonly [string, Box<R>])[] = lane.calendar ? shadeOf(lane.calendar).map((run) => [String(run.start), run] as const) : [];
      if (load?.slots && lane.i > 0) for (const free of freeCells(lane, left, right)) boxes.push([`f${free.start}`, { free }]);
      for (const p of lane.layout.items) if ((p.x < right && p.x + p.width > left) || p.item === held) boxes.push([itemNav(p.item.id, lane.i), p]);
      // An item picked up from a "+K" list is held on that "+K", so it stays drawn like a held item.
      for (const m of lane.layout.more) if ((m.x < right && m.x + m.width > left) || (held && m.items.includes(held))) boxes.push([moreNav(lane.i, m), m]);
      // `patch` leaves the boxes in this order, which is the layout's: a lane's items and "+K" by time, the order the
      // arrow keys walk them in. A reader meets them in that order whatever the scroll recycled (WCAG 1.3.2).
      boxesOf.set(cell, patch(cell, boxesOf.get(cell) ?? new Map(), boxes, makeBox, (e, v) => ('item' in v ? drawItem(e, v, lane) : 'items' in v ? drawMore(e as HTMLButtonElement, v, lane.i, lane.name, itemEntry(lane.name)) : drawShade(e, 'free' in v ? v.free : v))));
      if (!load || lane.i === 0) return;
      let strip = cell.querySelector<HTMLElement>(':scope > .fs-tl-cells');
      if (!strip) {
        strip = el(doc, 'div', 'fs-tl-cells');
        cell.append(strip);
      }
      loadEls.set(strip, patch(strip, loadEls.get(strip) ?? new Map(), loadCells(lane, left, right).map((c) => [String(c.start), c] as const), () => {
        const e = el(doc, 'div', 'fs-tl-cell');
        e.setAttribute('role', 'img');
        e.tabIndex = -1;
        return e;
      }, (e, c) => drawLoad(e, c, lane)));
    };
    const shown = mountIndices(lanes, held ? [held.lane] : []).map((i) => [laneViews[i]!.key, laneViews[i]!] as const);
    rowEls = patch(lanesBox, rowEls, shown, makeRow, (row, lane) => {
      drawRow(row, lane);
      fill(row, lane);
    });
    for (const [key, lane] of shown) fill(rowEls.get(key)!, lane);
    if (linkGroup) {
      // Limit: a scan of every line per window change; an interval index (indexIntervals) if links reach the tens of thousands.
      const top = itemStart(laneAxis.axis, lanes.start);
      const bottom = itemStart(laneAxis.axis, lanes.end);
      // The layer covers the drawn window only, inside the lane area, so a line past the range end adds no scroll width.
      const svg = linkGroup.ownerSVGElement!;
      const w = Math.max(0, Math.min(right, scaleWidth(scale)) - left);
      svg.style.cssText = `left:${(rtl ? 0 : headWidth) + left}px;top:${top}px`;
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(bottom - top));
      svg.setAttribute('viewBox', `${left} ${top} ${w} ${bottom - top}`);
      const want = lines.filter((l) => l.left < right && l.right > left && l.top < bottom && l.bottom > top).map((l) => [l.id, l] as const);
      lineEls = patch(linkGroup, lineEls, want, () => doc.createElementNS(SVG_NS, 'path'), (e, l) => {
        let d = '';
        for (let k = 0; k < l.points.length; k += 2) d += `${k ? 'L' : 'M'}${l.points[k]},${l.points[k + 1]}`;
        e.setAttribute('d', d);
        e.dataset.link = l.id;
      });
    }
    if (options.itemContent) dropGone();
    placeStop(focused && !grid.contains(focusedIn()));
    tip?.sync();
  }

  /** A lane header column cell at its own sticky stop: the head's column head, or a row's own cell. */
  function colCell(text: string, k: number, role: 'columnheader' | 'gridcell'): HTMLElement {
    const e = el(doc, 'div', 'fs-tl-col', text);
    e.setAttribute('role', role);
    e.dir = 'auto';
    e.style.cssText = `flex:0 0 ${columns[k]!.width}px;inset-inline-start:${colAt[k]!}px`;
    return e;
  }

  function makeRow(): HTMLElement {
    const row = el(doc, 'div', 'fs-tl-row');
    row.setAttribute('role', 'row');
    const header = el(doc, 'div', 'fs-tl-name');
    header.setAttribute('role', 'rowheader');
    header.appendChild(el(doc, 'span')).dir = 'auto';
    const cell = el(doc, 'div', 'fs-tl-lane');
    cell.setAttribute('role', 'gridcell');
    row.append(header, ...columns.map((_, k) => colCell('', k, 'gridcell')), cell);
    return row;
  }

  function drawRow(row: HTMLElement, lane: LaneView<R>): void {
    row.setAttribute('aria-rowindex', String(lane.i + lead + 1));
    row.style.top = `${itemStart(laneAxis.axis, lane.i)}px`;
    row.firstElementChild!.firstElementChild!.textContent = lane.name;
    for (const [k, text] of lane.cols.entries()) row.children[k + 1]!.textContent = text;
    const cell = row.lastElementChild as HTMLElement;
    cell.dataset.lane = String(lane.i);
    cell.style.height = `${laneHeight(lane)}px`;
  }

  /** The item rows of `lane`, and its load cell row in Workload mode. */
  const laneHeight = (lane: LaneView<R>): number => lane.layout.height + (load && lane.i > 0 ? size.load : 0);

  /**
   * Each lane's load items: every dated record's assignment to the lane's resource, at the times its item reads, on the
   * record's calendar.
   */
  function laneLoads(laneIndex: ReadonlyMap<Id, number>, count: number): Owned[][] {
    const out: Owned[][] = Array.from({ length: count }, () => []);
    for (const key of store.ids()) {
      const record = store.get(key);
      if (record === undefined) continue;
      taskCalendars.set(key, load!.calendar?.(record));
      for (const [i, items] of recordLoads(record, (k) => laneIndex.get(k))) for (const it of items) out[i]!.push({ ...it, id: key });
    }
    return out;
  }

  /** Each lane's dated records assigned to its resource, once per lane, at their item start with their `sum` value. */
  function laneSums(laneIndex: ReadonlyMap<Id, number>, count: number, sum: (record: R) => number | null): Summed[][] {
    const out: Summed[][] = Array.from({ length: count }, () => []);
    for (const key of store.ids()) {
      const record = store.get(key);
      const t = record === undefined ? undefined : times(record);
      if (record === undefined || t === undefined) continue;
      const s: Summed = { start: t.start, value: sum(record) };
      for (const i of new Set(load!.assignments.read(record).map((a) => laneIndex.get(a.resource)))) if (i !== undefined && i > 0) out[i]!.push(s);
    }
    return out;
  }

  /** The load items of `record` at the times its item reads, on its task calendar, by the lane `laneOf` gives each assignment. */
  function recordLoads(record: R, laneOf: (resource: Id) => number | undefined): [number, readonly LoadItem[]][] {
    const t = times(record);
    if (t === undefined || t.end <= t.start) return [];
    const taskCalendar = load!.calendar?.(record) ?? calendar ?? ALWAYS;
    const out: [number, readonly LoadItem[]][] = [];
    for (const a of load!.assignments.read(record)) {
      const i = laneOf(a.resource);
      if (i !== undefined && i > 0) out.push([i, loadItems(t, a, taskCalendar)]);
    }
    return out;
  }

  /** The free runs of resource lane `lane` in the cells from `left` to `right` px. */
  function freeCells(lane: LaneView<R>, left: number, right: number): TickCell[] {
    const cells = cellsIn(scale, scale.rows.at(-1)!, left, right);
    if (cells.length === 0) return [];
    // Limit: a scan of the lane's items per window change; an interval index (indexIntervals) if a lane holds thousands.
    const runs = freeRuns(loadOf[lane.i] ?? [], lane.calendar ?? ALWAYS, lane.capacity, load!.need ?? 1, { start: cells[0]!.start, end: cells.at(-1)!.end });
    return runs.map((r) => ({ ...r, ...spanX(scale, r.start, r.end) }));
  }

  /**
   * With `TimelineLoad.refuseOverlap`, the resource lane `next`, the record of `id` as a drop would write it, books past
   * its capacity at an instant on top of the other records, and where. Each lane the record reads is checked,
   * as its new times move its load in all of them.
   */
  function overlapIn(id: Id, next: R): { readonly lane: number; readonly run: { readonly start: Minute; readonly end: Minute } } | undefined {
    if (!load?.refuseOverlap) return undefined;
    for (const [i, added] of recordLoads(next, (k) => laneKeys.indexOf(k))) {
      const lane = laneViews[i]!;
      const run = overlapOf(loadOf[i]!.filter((it) => it.id !== id), added, lane.calendar ?? ALWAYS, lane.capacity);
      if (run) return { lane: i, run };
    }
    return undefined;
  }

  /** Where `s` is drawn: its start, or the end of the hidden span holding it, so it counts in the cell its item begins in. */
  const drawnAt = (s: Summed): WallTime => (timeAt(scale, xOf(scale, s.start)) * MINUTE) as WallTime;

  /**
   * The load cells of resource lane `lane` from `left` to `right` px, the whole range by default; cells with no load and
   * no time available, or with `sum` no record, are left out.
   */
  function loadCells(lane: LaneView<R>, left = 0, right = scaleWidth(scale)): LoadCell[] {
    const cells = cellsIn(scale, scale.rows.at(-1)!, left, right);
    if (load!.sum) {
      const ranges = cells.map((c) => ({ from: (c.start * MINUTE) as WallTime, to: (c.end * MINUTE) as WallTime }));
      const { buckets } = deriveBuckets(sumOf[lane.i] ?? [], { time: drawnAt, by: { ranges }, aggregates: [{ key: 'sum', fn: 'sum', value: (s) => s.value }] });
      return cells.flatMap((c, k) => (buckets[k]!.count > 0 ? [{ ...c, sum: buckets[k]!.aggregates.sum ?? 0 }] : []));
    }
    const values = resourceLoad(loadOf[lane.i] ?? [], cells, lane.calendar ?? ALWAYS, lane.capacity);
    return cells.map((c, k) => ({ ...c, ...values[k]! })).filter((c) => c.load > 0 || c.available > 0);
  }

  /** The over-allocated load cells of the shown range, by lane; none with `sum`, which shows no capacity. */
  const overCounts = (): number[] => (load?.sum ? [] : laneViews.map((v) => (v.i === 0 ? 0 : loadCells(v).filter((c) => 'load' in c && overAllocated(c.load, c.available)).length)));

  /**
   * In Workload mode, where the assignments of `item` to resource lane `lane` work when that is not the item's span,
   * on the task calendar the load counts.
   */
  function assignedSpans(item: Item<R>, lane: LaneView<R>): Span[] {
    const t = item.times;
    if (!load || lane.i === 0 || t.end <= t.start) return [];
    const taskCalendar = load.calendar?.(item.record) ?? calendar ?? ALWAYS;
    const out: Span[] = [];
    for (const a of load.assignments.read(item.record)) {
      if (a.resource !== laneKeys[lane.i]) continue;
      const s = assignmentSpan(t, a, taskCalendar);
      if (s.start !== t.start || s.end !== t.end) out.push(s);
    }
    return out;
  }

  function drawLoad(e: HTMLElement, c: LoadCell, lane: LaneView<R>): void {
    e.dataset.start = String(c.start);
    e.dataset.end = String(c.end);
    e.dataset.nav = cellNav(lane.i, c.start);
    const when = fmt.cell(preset, scale.rows.at(-1)!, c);
    if ('sum' in c) {
      const text = fmt.number(c.sum);
      e.style.cssText = `left:${c.x}px;width:${c.width}px;--fs-tl-fill:0`;
      e.textContent = text;
      e.dataset.sum = String(c.sum);
      e.setAttribute('aria-label', msgs.sum(lane.name, when, text));
      return;
    }
    const over = overAllocated(c.load, c.available);
    e.style.cssText = `left:${c.x}px;width:${c.width}px;--fs-tl-fill:${c.available > 0 ? Math.min(1, c.load / c.available) : 1}`;
    e.toggleAttribute('data-over', over);
    e.dataset.load = String(c.load);
    e.dataset.available = String(c.available);
    e.setAttribute('aria-label', msgs.load(lane.name, when, c.load, c.available, over));
  }

  function makeBox(v: Box<R>): HTMLElement {
    if ('item' in v) {
      const e = el(doc, 'div', 'fs-tl-item');
      e.dir = 'auto';
      e.setAttribute('role', 'button');
      return e;
    }
    if (!('items' in v)) {
      const e = el(doc, 'div', 'free' in v ? 'fs-tl-free' : 'fs-tl-shade');
      e.setAttribute('aria-hidden', 'true');
      return e;
    }
    return makeMore();
  }

  function makeMore(): HTMLButtonElement {
    const b = el(doc, 'button', 'fs-tl-more');
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog');
    return b;
  }

  const titleOf = (key: Id): string => {
    const record = store.get(key);
    return (record !== undefined && options.title(record)) || msgs.untitled;
  };

  /** Writes `itemColor` onto an item or a list entry; the stylesheet derives every part from the one variable. */
  function colorItem(e: HTMLElement, record: R | undefined, shape?: string): void {
    const own = record === undefined ? undefined : options.itemColor?.(record);
    const c = own === undefined ? '' : ITEM_COLOR.test(own) ? `var(--fs-item-${own},${own})` : own;
    e.style.setProperty('--_c', c);
    if (shape === 'milestone') e.style.setProperty('--fs-time-milestone', c);
  }

  function drawItem(e: HTMLElement, p: PlacedItem<R>, lane: LaneView<R>): void {
    const t = p.item.times;
    const text = options.title(p.item.record) || msgs.untitled;
    e.dataset.key = String(p.item.id);
    e.dataset.nav = itemNav(p.item.id, lane.i);
    e.dataset.shape = t.shape;
    itemOf.set(e, p.item);
    // A box too short for a word shows no clipped letter (the name stays in the label and the tooltip) and has no
    // padding: the 13 px of the leading bar's padding would grow a 12 px box past its end, in rtl past its start.
    const narrow = p.width < NARROW_PX;
    e.style.cssText = `left:${p.x}px;top:${p.top}px;width:${p.width}px${narrow ? ';padding:0' : ''}`;
    if (options.itemColor) colorItem(e, p.item.record, t.shape);
    const assigned = assignedSpans(p.item, lane);
    // The name in an attribute, not a hidden span: a span of text per box was 40% of the layout a scroll step costs.
    nameOf.set(e, [msgs.item(text, fmt.when(t), lane.name), ...assigned.map((a) => msgs.assigned(fmt.when({ ...t, ...a, dateOnly: false })))].join(', '));
    markSelected(e, p.item.id);
    const before = stacked!.before.get(p.item.id);
    if (before) e.setAttribute('aria-description', msgs.predecessors(before.map(titleOf)));
    else e.removeAttribute('aria-description');
    const own = contentOf.get(e);
    if (own) {
      own.view.update({ record: p.item.record, item: p.item });
      e.replaceChildren(own.el);
    } else if (options.itemContent) {
      const box = el(doc, 'span', 'fs-tl-c');
      box.setAttribute('aria-hidden', 'true');
      contentOf.set(e, { el: box, view: options.itemContent(box, { record: p.item.record, item: p.item }) });
      e.replaceChildren(box);
    } else e.textContent = text;
    e.toggleAttribute('data-narrow', narrow);
    e.toggleAttribute('data-locked', locked(p.item.id));
    // With `tooltip` the app's box names a narrow item; the two must not show at once.
    if (narrow && !options.tooltip) e.title = text;
    else e.removeAttribute('title');
    for (const a of assigned) {
      const at = spanX(scale, a.start, a.end);
      const band = el(doc, 'span', 'fs-tl-as');
      band.setAttribute('aria-hidden', 'true');
      band.style.cssText = `left:${at.x - p.x}px;width:${Math.max(1, at.width)}px`;
      e.append(band);
    }
    // Resize handles on the ends of a bar the range does not clip.
    for (const [edge, shownEdge] of [['start', t.start >= scale.origin], ['end', t.end <= scale.end]] as const) {
      if (t.shape !== 'bar' || !shownEdge) continue;
      const h = el(doc, 'span', 'fs-tl-rs');
      h.dataset.edge = edge;
      h.setAttribute('aria-hidden', 'true');
      e.append(h);
    }
  }

  /** A list entry of a lane "+K": the item's name, a button that picks it up. */
  const itemEntry =
    (lane: string) =>
    (item: Item<R>): Entry => ({ text: msgs.item(options.title(item.record) || msgs.untitled, fmt.when(item.times), lane), box: { id: item.id, start: item.times.start }, pick: (anchor) => pickUp(anchor, item) });

  function drawShade(e: HTMLElement, run: TickCell): void {
    e.style.cssText = `left:${run.x}px;width:${run.width}px`;
  }

  /** A "+K" of lane `lane` named `name`, -1 for the band row, whose list shows each of its items as `entry` gives it. */
  function drawMore<T>(b: HTMLButtonElement, m: MoreGroup<T>, lane: number, name: string, entry: (item: Item<T>) => Entry): void {
    const from = Math.min(...m.items.map((it) => it.times.start));
    const to = Math.max(...m.items.map((it) => it.times.end));
    const label = msgs.more(m.items.length, name, fmt.when({ start: from as Minute, end: to as Minute, shape: 'bar', dateOnly: m.items.every((it) => it.times.dateOnly) }));
    b.textContent = `+${m.items.length}`;
    b.dataset.nav = moreNav(lane, m);
    b.setAttribute('aria-label', label);
    // Its CSS min-width grows it toward the inline end, so it is placed from the inline start edge.
    b.style.cssText = `inset-inline-start:${rtl ? scaleWidth(scale) - m.x - m.width : m.x}px;top:${m.top}px;width:${m.width}px`;
    b.onclick = () => {
      popAt = { lane, x: m.x };
      openList(b, label, m.items.map(entry));
    };
  }

  const redraw = (): void => {
    version++;
    render();
    pruneSelected();
  };
  const unsubscribe = [store, lanes.records, periods?.records].map((s) => (s && 'subscribe' in s ? s.subscribe(redraw) : () => {}));
  let paneWidth = grid.clientWidth;
  grid.addEventListener('scroll', onScroll, { passive: true });
  const resize = new ResizeObserver(() => {
    if (grid.clientWidth === paneWidth) return onScroll();
    render();
  });
  resize.observe(grid);
  /** The soft style's dot is a token value, read like density: CSS cannot pick padding from a `display` keyword. */
  const readDot = (): void => {
    root.toggleAttribute('data-dot', !['', 'none'].includes(getComputedStyle(container).getPropertyValue('--fs-event-dot').trim()));
  };
  readDot();
  const offTheme = onThemeChange(container, () => {
    readDot();
    const d = readDensity(container);
    if (d === density) return;
    density = d;
    size = sized(d);
    root.style.setProperty('--fs-tl-ih', `${size.itemHeight}px`);
    root.style.setProperty('--fs-tl-loadh', `${size.load}px`);
    render();
  });

  /** Whether this record is locked now: `readOnly` is read at each use, an app answering differently between draws. */
  const locked = (id: Id): boolean => {
    const rule = options.readOnly;
    if (typeof rule !== 'function') return rule === true;
    const r = store.get(id);
    return r !== undefined && rule(r);
  };
  /** Whether an edit may run: with no `id`, only whether the whole view is editable. */
  const editable = (id?: Id): boolean => options.readOnly !== true && (id === undefined || !locked(id));
  let dropAsked = '';
  let dropRefused = false;
  /**
   * Whether `canDrop` refuses this place. Asked only when the place changes: a drag asks on every pointer move. The
   * list of records with no dates is a place with no times and no lane, which is what `to` says: `lane` null and
   * neither bound.
   */
  const refusesDrop = (id: Id, target: Target): boolean => {
    const ask = options.canDrop;
    if (!ask || target.kind === 'band') return false;
    const key = target.kind === 'undated' ? `${String(id)}:undated` : `${String(id)}:${target.lane}:${target.span.start}:${target.span.end}`;
    if (key !== dropAsked) {
      dropAsked = key;
      const r = store.get(id);
      const to: DropPlace = target.kind === 'undated' ? { lane: null } : { start: target.span.start, end: target.span.end, lane: laneViews[target.lane]?.key ?? null };
      dropRefused = r !== undefined && !ask({ record: r, to });
    }
    return dropRefused;
  };
  const say = (text: string): void => {
    sayIn(live, text);
  };
  /** Says what a drop did, when nothing but the live region shows it. */
  const said = (r: DropResult): void => {
    if (r.kind !== 'none') say(r.said);
  };

  /** What a gesture depends on in the record it holds: the times and the lanes the record reads. */
  const holds = (record: R): string => JSON.stringify([times(record), lanes.field.read(record)]);
  const isUndated = (g: Exclude<Gesture, { kind: 'none' }>): boolean => g.kind === 'list' || (g.kind === 'keys' && g.undated);

  /**
   * Keeps the gesture across a redraw on the item its record has now, before the boxes are drawn. It ends
   * without a write when the shown range changed, the record is gone or reads other times or lanes than at the grab, or
   * a lane the gesture holds or would drop in is now another lane. A band it would drop on that is gone is no target.
   */
  function hold(wasRange: WallRange, wasKeys: readonly (Id | null)[]): void {
    const g = gesture;
    if (g.kind === 'none') return;
    // A redraw while a touch waits out the long press takes the pressed box away; the press ends with it.
    if (g.kind === 'hold') return cancel();
    const record = store.get(g.item.id);
    const item = isUndated(g) ? g.item : stacked!.items.find((it) => it.id === g.item.id && it.lane === g.item.lane);
    const lanesAt = g.target?.kind === 'lane' ? [g.item.lane, g.target.lane] : [g.item.lane];
    if (record === undefined || !item || (filter && !filter(record)) || holds(record) !== holds(g.item.record) || wasRange.from !== range.from || wasRange.to !== range.to || lanesAt.some((i) => wasKeys[i] !== laneKeys[i])) return cancel();
    g.item = item;
    if (g.target?.kind !== 'band') return;
    const band = grid.querySelector<HTMLElement>(`.fs-tl-band[data-key="${CSS.escape(g.target.band.dataset.key!)}"]`);
    if (band) g.target = { kind: 'band', band };
    else if (g.kind === 'keys') g.target = { kind: 'lane', lane: 0, span: g.span };
    else g.target = undefined;
  }

  /**
   * After the boxes are drawn: points an undated gesture at the list button of its record, as a list row may show another
   * record now, and draws the gesture again. A keyboard move whose box is no longer drawn (gone into a "+K") ends, as its
   * focus went with the box; a pointer drag goes on with its drop box.
   */
  function holdBox(g: Exclude<Gesture, { kind: 'none' | 'hold' }>): void {
    if (isUndated(g)) {
      const el = listButton(g.item.id) ?? g.el;
      if (el !== g.el && g.el.hasAttribute('data-drag')) {
        g.el.removeAttribute('data-drag');
        el.dataset.drag = '';
      }
      const focused = focusedIn() === g.el;
      g.el = el;
      if (focused) el.focus();
    } else if (g.kind === 'keys' && !g.el.isConnected) return cancel();
    show();
  }

  /** Ends a gesture without a write, and says so for a keyboard move. */
  function cancel(): void {
    if (gesture.kind === 'keys') say(msgs.moveCancelled);
    endGesture();
  }

  /** Ends a drag or keyboard move without writing. */
  function endGesture(): void {
    const g = gesture;
    if (g.kind === 'none') return;
    gesture = NONE;
    scroller.stop();
    show();
    g.el.removeAttribute('data-drag');
    if (g.kind === 'keys') return;
    if (g.kind === 'hold') doc.defaultView?.clearTimeout(g.timer);
    if (root.hasPointerCapture(g.pointer)) root.releasePointerCapture(g.pointer);
    doc.removeEventListener('keydown', onEscape, true);
    for (const t of TAKE_EVENTS) doc.defaultView?.removeEventListener(t, take, true);
    doc.defaultView?.removeEventListener('blur', endGesture);
  }

  function onEscape(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    endGesture();
  }

  /**
   * Draws what a drop now does: the band highlighted, the new times as a box in the drop lane, or the list of records
   * with no dates marked with a box at its foot, which says what the drop leaves the record with.
   */
  function show(): void {
    const g = gesture;
    const target = g.kind === 'none' || g.kind === 'hold' ? undefined : g.target;
    const band = target?.kind === 'band' ? target.band : null;
    for (const b of grid.querySelectorAll('.fs-tl-band[data-over]')) if (b !== band) b.removeAttribute('data-over');
    band?.setAttribute('data-over', '');
    pane.toggleAttribute('data-over', target?.kind === 'undated');
    if (g.kind !== 'none' && g.kind !== 'hold' && target?.kind === 'undated') {
      // Only `canDrop` is asked before the drop. A time field that will not empty says so on the drop itself, as a
      // store refusal does: asking it here would write through the field on every pointer move.
      const refused = refusesDrop(g.item.id, target);
      ghost.textContent = refused ? msgs.cannotDrop(options.title(g.item.record) || msgs.untitled) : msgs.undated;
      ghost.toggleAttribute('data-refused', refused);
      ghost.style.cssText = 'inset-inline:6px;bottom:6px';
      pane.append(ghost);
      return;
    }
    if (g.kind === 'none' || g.kind === 'hold' || target?.kind !== 'lane') {
      ghost.remove();
      return;
    }
    const { x: left, width: w } = itemBox(target.span, place);
    const cell = (): Element | null => grid.querySelector(`.fs-tl-lane[data-lane="${target.lane}"]`);
    if (!cell() && g.kind === 'keys') reveal(target.lane, left);
    const into = cell();
    if (!into) {
      ghost.remove();
      return;
    }
    // A list button has no top in a lane, so its drop box takes the first row.
    ghost.style.cssText = `left:${left}px;top:${(target.lane === g.item.lane && g.el.style.top) || `${size.padding / 2}px`};width:${w}px`;
    ghost.textContent = fmt.when({ ...g.item.times, ...target.span });
    const record = store.get(g.item.id);
    const next = record === undefined ? undefined : laneWrite(record, g.item, target, isUndated(g));
    const refused = refusesDrop(g.item.id, target);
    ghost.toggleAttribute('data-refused', refused || next instanceof AmbiguousTimeError || (next !== undefined && next !== record && overlapIn(g.item.id, next) !== undefined));
    // The box says why rather than showing a time it will not write.
    if (refused) ghost.textContent = msgs.cannotDrop(options.title(record as R) || msgs.untitled);
    into.append(ghost);
    if (g.kind === 'keys') ghost.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /**
   * Writes a drop of `item` at `target` in one transaction. On a lane, the time fields the new times change, and the
   * lane through `lanes.field` when it changed; on a band, the membership only. An undated record gets its empty time
   * fields. A lane drop that would book a resource past its capacity at once is not written under
   * `TimelineLoad.refuseOverlap`. Returns what to say: `none` when there was nothing to write, `refused` when nothing
   * was written and why, `moved` with the new times. The caller says it; the editor also shows a refusal in its dialog.
   */
  function drop(item: Item<R>, target: Target, undated = false, arrival?: Arrival): DropResult {
    const record = arrival ? item.record : store.get(item.id);
    if (record === undefined) return NOTHING;
    const title = options.title(record) || msgs.untitled;
    let next: R | undefined | AmbiguousTimeError;
    let to: string;
    /** A reason of this target's own, which only `canDrop` comes before. */
    let cannot: string | undefined;
    if (target.kind === 'band') {
      next = bandMove(record, member!, drawn, bandOf.get(target.band)!);
      to = periodName(target.band);
    } else if (target.kind === 'undated') {
      to = msgs.undated;
      let cleared: R | undefined;
      try {
        cleared = clearTimes(options.fields, zone, record);
      } catch (err) {
        // A field that refuses an empty value by throwing says the same as one that keeps its value: nothing is
        // written. The app hears about it as it does about any fault in its own code.
        reportFault(err, doc.defaultView);
      }
      if (cleared === undefined) cannot = msgs.cannotClear(title);
      // The list shows no lane, so the record leaves every lane it reads; a lane field with no `move` keeps it there.
      next = cleared === undefined ? undefined : clearLanes(cleared, record);
    } else {
      next = laneWrite(record, item, target, undated);
      to = laneViews[target.lane]!.name;
    }
    if (arrival ? target.kind === 'lane' && !allows(record, target) : refusesDrop(item.id, target)) return refusal(msgs.cannotDrop(title));
    if (cannot !== undefined) return refusal(cannot);
    if (next instanceof AmbiguousTimeError) return refusal(msgs.ambiguousTime(next.zone));
    if (next === undefined) return refusal(msgs.notMoved(title, to));
    if (next === record && (!arrival || arrival.id !== undefined)) return NOTHING;
    const clash = overlapIn(item.id, next);
    if (clash) return refusal(msgs.overlap(title, laneViews[clash.lane]!.name, fmt.when({ ...clash.run, shape: 'bar', dateOnly: false })));
    const written = next;
    const held = stopKey;
    const overBefore = load ? overCounts() : [];
    // The moved box keeps the Tab stop in its new lane; set before the write, whose redraw reads it. A new record has
    // no box to keep it, so the stop stays where it is.
    if (target.kind === 'lane' && !(arrival && arrival.id === undefined)) stopKey = itemNav(item.id, target.lane);
    try {
      store.transact((d) => (arrival && arrival.id === undefined ? d.add(written) : d.update(item.id, () => written)));
    } catch (err) {
      // A hook such as an auto scheduler or `refuseOverlap` refused the edit: nothing was written.
      stopKey = held;
      reportFault(err, doc.defaultView);
      if (!(err instanceof OverlapRefusal)) return refusal(msgs.refused(title, to));
      return refusal(msgs.overlap(title, laneViews[laneKeys.indexOf(err.resource)]?.name ?? String(err.resource), fmt.when({ start: err.start, end: err.end, shape: 'bar', dateOnly: false })));
    }
    const overAfter = load ? overCounts() : [];
    const changed = overAfter.flatMap((n, i) => (n === overBefore[i] ? [] : [msgs.overCount(laneViews[i]!.name, n)]));
    arrival?.done?.();
    const said = target.kind === 'undated' ? msgs.unscheduled(title) : msgs.moved(title, fmt.when(times(written) ?? item.times), to);
    return { kind: 'moved', said: [said, ...changed].join('. ') };
  }

  /** What a record dropped in from outside brings: the id it is stored under, if it is, and what to call once it is written. */
  interface Arrival {
    readonly id: Id | undefined;
    readonly done: (() => void) | undefined;
  }
  const placeOf = (t: LaneTarget): DropPlace => ({ start: t.span.start, end: t.span.end, lane: laneViews[t.lane]?.key ?? null });
  const allows = (record: R, t: LaneTarget): boolean => options.canDrop?.({ record, to: placeOf(t) }) !== false;

  /** The record `item` becomes at minute `at` of `lane`, asked of the app and of the rules a drop follows, or why it cannot go there. */
  function arrive(item: DragItem, at: Minute, lane: number): { readonly item: Item<R>; readonly target: LaneTarget; readonly arrival: Arrival; readonly refused?: string } | { readonly refused: string } {
    const own = item.duration ?? (typeof defaultDuration === 'number' ? defaultDuration : 1440);
    const times = undatedTimes(options.fields, at, snap, own, aligned() ? calendar : undefined);
    const target: LaneTarget = { kind: 'lane', lane, span: { start: times.start, end: times.end } };
    const record = options.readOnly === true ? null : (options.dropIn?.({ data: item.data, to: placeOf(target), allDay: times.dateOnly }) ?? null);
    if (record === null) return { refused: msgs.cannotDrop(item.label ?? msgs.untitled) };
    const title = options.title(record) || msgs.untitled;
    if (typeof options.readOnly === 'function' && options.readOnly(record)) return { refused: msgs.readOnly(title) };
    const id = store.ids().find((k) => store.get(k) === record);
    return { item: { id: id ?? '', record, lane, times }, target, arrival: { id, done: item.onDrop }, ...(!allows(record, target) && { refused: msgs.cannotDrop(title) }) };
  }
  /** What a dragged item would become from viewport `x`, `y`; null off the lanes' time cells. */
  const landing = (item: DragItem, x: number, y: number): ReturnType<typeof arrive> & { readonly key: string } | null => {
    const cell = rootOf(root).elementFromPoint(x, y)?.closest<HTMLElement>('.fs-tl-lane[data-lane]');
    if (!cell || !grid.contains(cell) || gesture.kind !== 'none' || editing) return null;
    const lane = Number(cell.dataset.lane);
    const at = unitStart(snap, Math.floor(minuteAt(scale, scaleX(x))) as Minute);
    // Asked only when the place changes, as a drag asks on every pointer move.
    const key = `${lane}:${at}`;
    if (arriving?.from !== item || arriving.at.key !== key) arriving = { from: item, at: { ...arrive(item, at, lane), key } };
    return arriving.at;
  };
  let arriving: { readonly from: DragItem; readonly at: ReturnType<typeof arrive> & { readonly key: string } } | null = null;
  /** Draws where `item` would land from viewport `x`, `y`, or why it cannot. */
  function hover(item: DragItem, x: number, y: number): void {
    const at = landing(item, x, y);
    ghost.remove();
    if (!at) return;
    const [lane, minute] = at.key.split(':').map(Number) as [number, number];
    const times = 'item' in at ? at.item.times : { start: minute as Minute, end: (minute + (item.duration ?? 1440)) as Minute };
    const { x: left, width } = itemBox(times, place);
    ghost.style.cssText = `left:${left}px;top:${size.padding / 2}px;width:${width}px`;
    ghost.textContent = at.refused ?? ('item' in at ? fmt.when(at.item.times) : '');
    ghost.toggleAttribute('data-refused', at.refused !== undefined);
    grid.querySelector(`.fs-tl-lane[data-lane="${lane}"]`)?.append(ghost);
  }
  /** The item over the view and where it is, for the edge scroll. */
  let hovering: { readonly item: DragItem; readonly x: number; readonly y: number } | null = null;
  const hoverScroll = options.dropIn && edgeScroll(grid, () => hovering && hover(hovering.item, hovering.x, hovering.y), () => head.offsetHeight);
  const offDrop =
    options.dropIn &&
    dropZone({
      root,
      over(item, x, y) {
        hovering = { item, x, y };
        hover(item, x, y);
        hoverScroll!.move(x, y);
      },
      leave() {
        hovering = arriving = null;
        hoverScroll!.stop();
        if (gesture.kind === 'none') ghost.remove();
      },
      drop(item, x, y) {
        const at = landing(item, x, y);
        arriving = null;
        if (!at) return;
        if (at.refused !== undefined || !('item' in at)) say(at.refused ?? '');
        else said(drop(at.item, at.target, true, at.arrival));
      },
    });

  /** `record` taken out of every lane it reads, as the list of records with no dates shows none; undefined when the lane field refused. */
  function clearLanes(next: R, record: R): R | undefined {
    let out: R | undefined = next;
    for (const i of ownLanes(record)) out = out === undefined ? undefined : lanes.field.move?.(out, laneKeys[i] ?? null, null);
    return out;
  }

  /**
   * `record` as a drop of `item` on lane `target` writes it: the time fields the new times change, and the lane through
   * `lanes.field` when it changed. An undated record moves from the lane it reads that is the
   * drop lane, else from its one lane, else from None. Undefined when the lane field refused, the error when a time field
   * refused the new time.
   */
  function laneWrite(record: R, item: Item<R>, target: LaneTarget, undated: boolean): R | undefined | AmbiguousTimeError {
    let next: R;
    try {
      next = writeSpan(options.fields, zone, record, target.span);
    } catch (err) {
      if (err instanceof AmbiguousTimeError) return err;
      throw err;
    }
    const own = undated ? ownLanes(record) : [];
    const from = !undated ? item.lane : own.includes(target.lane) ? target.lane : own.length === 1 ? own[0]! : 0;
    return target.lane === from ? next : lanes.field.move?.(next, laneKeys[from] ?? null, laneKeys[target.lane] ?? null);
  }

  /** The drawn lanes `record` reads, besides None. */
  const ownLanes = (record: R): number[] => [...new Set(lanes.field.read(record).map((k) => laneKeys.indexOf(k)).filter((i) => i > 0))];

  function periodName(band: HTMLElement): string {
    const period = periods!.records.get(bandOf.get(band)!);
    return (period !== undefined && periods!.name(period)) || msgs.untitled;
  }

  /** The lane of the row under the pointer, or undefined over the head, the band row, or outside the grid. */
  const laneAt = (under: Element | null): number | undefined => {
    const cell = under?.closest('.fs-tl-row')?.querySelector<HTMLElement>('.fs-tl-lane');
    return cell ? Number(cell.dataset.lane) : undefined;
  };

  /** The length undated `record` is dropped with, the same for the pointer, a touch and the keyboard. */
  function lengthOf(record: R): number {
    if (typeof defaultDuration === 'number') return defaultDuration;
    const own = defaultDuration(record);
    return Number.isFinite(own) && own > 0 ? own : 1440;
  }

  /** The gesture item of undated record `key` dropped at minute `at`, in the one lane it reads, else None. */
  function undatedItem(key: Id, at: Minute): Item<R> | undefined {
    const record = store.get(key);
    if (record === undefined) return undefined;
    const own = ownLanes(record);
    return { id: key, record, lane: own.length === 1 ? own[0]! : 0, times: undatedTimes(options.fields, at, snap, lengthOf(record), aligned() ? calendar : undefined) };
  }

  /**
   * Takes the pointer once it has travelled, so a release anywhere ends the drag. Taken at the press, it would give the
   * app's click and dblclick the root for a target instead of the item.
   */
  function take(e: PointerEvent): void {
    const g = gesture;
    if ((g.kind !== 'pointer' && g.kind !== 'list') || e.pointerId !== g.pointer || root.hasPointerCapture(g.pointer)) return;
    if (e.type === 'pointermove') {
      if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) >= TAKE_PX) root.setPointerCapture(g.pointer);
    } else if (!e.composedPath().includes(root)) endGesture();
  }

  /** Watches a press until it ends. A long press has started its drag already, so it takes the pointer now. */
  function watch(pointer: number, now: boolean): void {
    if (now) root.setPointerCapture(pointer);
    pressed = point;
    for (const t of TAKE_EVENTS) doc.defaultView?.addEventListener(t, take, true);
    doc.addEventListener('keydown', onEscape, true);
    doc.defaultView?.addEventListener('blur', endGesture);
  }

  /** Under `hideNonWorking` a drag aligns to the calendar that hides. */
  const aligned = (): boolean => scale.hidden !== undefined;
  const dragConfig = (held = false): DragConfig => ({ scale, snap, ...(aligned() && { calendar: calendar! }), ...(held && { threshold: LONG_PRESS_TOLERANCE_PX }) });
  /** Whether `t` starts in a hidden span or ends inside one; an end at a span's edge draws at its fold. */
  const inHidden = (t: Span): boolean => (scale.hidden ?? []).some((h) => (h.start <= t.start && t.start < h.end) || (h.start < t.end && t.end < h.end));

  /**
   * The scale x under viewport `x`: measured against the time axis as it sits now, so a scroll during a drag counts.
   * The axis head and every lane cell start at the same content x, and `minuteAt` mirrors it in `rtl`.
   */
  const scaleX = (x: number): number => x - ticks.getBoundingClientRect().left;

  /** Where the pointer of a running drag is; the edge auto-scroll replays it after each frame it moves the grid. */
  let point = { x: 0, y: 0 };
  /** Where the press began, to tell a click from a drag. */
  let pressed = point;
  const scroller = edgeScroll(grid, () => dragAt(point.x, point.y), () => head.offsetHeight);

  /** A pointer or list drag with the pointer at viewport `x`, `y`: moves the drag and draws what a drop now does. */
  function dragAt(x: number, y: number): void {
    const g = gesture;
    if (g.kind !== 'pointer' && g.kind !== 'list') return;
    point = { x, y };
    const under = rootOf(root).elementFromPoint(x, y);
    if (g.kind === 'list') {
      // Placed where the pointer is, over a lane's time cells only; a band gives no dates, so it is no target.
      const cell = under?.closest<HTMLElement>('.fs-tl-lane[data-lane]');
      if (cell) {
        const at = Math.floor(minuteAt(scale, scaleX(x))) as Minute;
        const { start, end } = undatedTimes(options.fields, at, snap, lengthOf(g.item.record), aligned() ? calendar : undefined);
        g.target = { kind: 'lane', lane: Number(cell.dataset.lane), span: { start, end } };
        g.el.dataset.drag = '';
      } else g.target = undefined;
      show();
      return;
    }
    const lane = g.mode === 'move' ? laneAt(under) : g.item.lane;
    const state = dragStep(g.state, { type: 'move', x: scaleX(x), y, ...(lane !== undefined && { row: lane }) }, dragConfig(g.held));
    if (state.kind !== 'dragging' || state.preview.kind !== 'item') return;
    g.state = state;
    g.el.dataset.drag = '';
    const band = member && g.mode === 'move' ? under?.closest<HTMLElement>('.fs-tl-band') : null;
    // The list of records with no dates takes a whole item, not an edge being resized.
    const off = g.mode === 'move' && list && under?.closest('.fs-tl-undated');
    g.target = off ? { kind: 'undated' } : band ? { kind: 'band', band } : lane === undefined ? undefined : { kind: 'lane', lane, span: dropSpan(g.item.times, g.mode, snap, g.grab, state.preview, aligned()) };
    show();
  }

  // Any press anywhere drops the box a finger pressed before: a swipe sends no click, so one would otherwise wait
  // there for the next click, wherever that lands.
  root.addEventListener('pointerdown', () => void (tapped = undefined), true);
  root.addEventListener('click', () => {
    const id = tapped;
    tapped = undefined;
    if (id !== undefined && gesture.kind === 'none' && store.has(id)) select([id]);
  });
  root.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    if (gesture.kind !== 'none' || e.button !== 0) return;
    const button = t.closest<HTMLElement>('.fs-tl-ud');
    const key = button ? keyOf.get(button) : undefined;
    const box = button ? null : t.closest<HTMLElement>('.fs-tl-item');
    const boxItem = box ? itemOf.get(box) : undefined;
    const el = button && key !== undefined ? button : boxItem ? (box as HTMLElement) : null;
    if (!el) return;
    // A press picks the record, Ctrl/Cmd adds or drops it. A finger settles it on the tap, as a swipe sends no click
    // and must leave the selection where it was.
    const picked = key ?? boxItem!.id;
    if (e.pointerType === 'touch') tapped = picked;
    else if (e.ctrlKey || e.metaKey) select(toggled(picked));
    else select([picked]);
    /** Picks it up: at the press for a mouse or pen, after the long press for a touch (`slow`). */
    const lift = (slow: boolean): void => {
      // The press has already selected it: only the drag is refused, and the reason is read out.
      if (!editable(key ?? boxItem!.id)) return void say(msgs.readOnly(titleOf(key ?? boxItem!.id)));
      dropAsked = '';
      if (key !== undefined) {
        const item = undatedItem(key, scale.origin);
        if (!item) return endGesture();
        gesture = { kind: 'list', pointer: e.pointerId, el, item, target: undefined };
      } else {
        const item = boxItem!;
        const edge = t.closest<HTMLElement>('.fs-tl-rs')?.dataset.edge;
        const mode: ItemDragMode = edge === 'start' ? 'resize-start' : edge === 'end' ? 'resize-end' : 'move';
        const grab = itemGrab(item, mode, snap, aligned());
        const state = dragStep<Id>(IDLE, { type: 'down', x: scaleX(e.clientX), y: e.clientY, grab }, dragConfig(slow));
        gesture = { kind: 'pointer', pointer: e.pointerId, el, item, mode, grab, state, target: undefined, ...(slow && { held: true as const }) };
      }
      point = { x: e.clientX, y: e.clientY };
      // The long press shows it took: the box dims as a dragged one does, before the finger has moved.
      if (slow) el.dataset.drag = '';
      watch(e.pointerId, slow);
      holdPan(root, e.pointerId, () => gesture.kind === 'pointer' || gesture.kind === 'list', t);
    };
    say('');
    // A box and a chip also scroll under a finger, so a touch picks one up only after a long press; a swipe scrolls.
    if (e.pointerType === 'touch') {
      const timer = doc.defaultView!.setTimeout(() => {
        if (gesture.kind === 'hold') lift(true);
      }, LONG_PRESS_MS);
      gesture = { kind: 'hold', pointer: e.pointerId, el, x: e.clientX, y: e.clientY, timer };
    } else lift(false);
  });
  root.addEventListener('pointermove', (e) => {
    const g = gesture;
    if (g.kind === 'hold') {
      // A finger that travels before the long press is a scroll, not a drag.
      if (e.pointerId === g.pointer && Math.hypot(e.clientX - g.x, e.clientY - g.y) > LONG_PRESS_TOLERANCE_PX) endGesture();
      return;
    }
    if ((g.kind !== 'pointer' && g.kind !== 'list') || e.pointerId !== g.pointer) return;
    dragAt(e.clientX, e.clientY);
    scroller.move(e.clientX, e.clientY);
  });
  root.addEventListener('pointerup', (e) => {
    const g = gesture;
    if (g.kind !== 'hold' && g.kind !== 'pointer' && g.kind !== 'list') return;
    if (e.pointerId !== g.pointer) return;
    endGesture();
    if (g.kind === 'list' && g.target) said(drop(g.item, g.target, true));
    else if (g.kind === 'pointer' && g.state.kind === 'dragging' && g.target) said(drop(g.item, g.target));
  });
  root.addEventListener('pointercancel', endGesture);
  // A touch press holds implicit capture on the pressed box, so taking it to the root fires that box's lostpointercapture here too.
  root.addEventListener('lostpointercapture', (e) => {
    if (e.target === root) endGesture();
  });

  /**
   * Keeps one Tab stop on the items and "+K" buttons: the last one focused, else the first. When it is no
   * longer drawn, the grid itself. Focus goes back to it when focus was in the grid before a redraw.
   */
  function placeStop(refocus: boolean): void {
    const targets = grid.querySelectorAll<HTMLElement>('[data-nav]');
    const stop = stopKey === undefined ? targets[0] : grid.querySelector<HTMLElement>(`[data-nav="${CSS.escape(stopKey)}"]`);
    for (const t of targets) t.tabIndex = t === stop ? 0 : -1;
    grid.tabIndex = stop ? -1 : 0;
    if (refocus) (stop ?? grid).focus();
  }

  grid.addEventListener('focusin', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.nav === undefined || t.tabIndex === 0) return;
    for (const x of grid.querySelectorAll<HTMLElement>('[tabindex="0"]')) x.tabIndex = -1;
    grid.tabIndex = -1;
    t.tabIndex = 0;
    stopKey = t.dataset.nav;
  });
  pane.addEventListener('focusin', (e) => {
    const key = keyOf.get(e.target as Element);
    if (key === undefined || !list) return;
    if (key !== listStop) {
      listStop = key;
      list.refresh();
    }
    placeListStop(list);
  });
  root.addEventListener('focusout', (e) => {
    if (drawing || gesture.kind !== 'keys' || e.target !== gesture.el) return;
    cancel();
  });

  /** A Tab stop target: an item or a "+K" button by its `data-nav` key and box in its lane. */
  type NavTarget = { readonly nav: string; readonly x: number; readonly top: number; readonly width: number };
  /**
   * The items and "+K" buttons of lane `lane` (-1 the band row's "+K") in time order, by the inline start edge (the right
   * edge in `rtl`), from the layout, so the ones out of the DOM count too.
   */
  function laneTargets(lane: number): NavTarget[] {
    if (lane < 0) return bandMore.map((m) => ({ nav: moreNav(lane, m), x: m.x, top: m.top, width: m.width }));
    const l = laneViews[lane]?.layout;
    if (!l) return [];
    const items = l.items.map((p) => ({ nav: itemNav(p.item.id, lane), x: p.x, top: p.top, width: p.width }));
    const more = l.more.map((m) => ({ nav: moreNav(lane, m), x: m.x, top: m.top, width: m.width }));
    const start = (t: NavTarget): number => (rtl ? -(t.x + t.width) : t.x);
    return [...items, ...more].sort((a, b) => start(a) - start(b) || a.top - b.top);
  }
  const centerX = (t: { readonly x: number; readonly width: number }): number => t.x + t.width / 2;
  const boxOf = (e: HTMLElement) => ({ x: e.offsetLeft, width: e.offsetWidth });
  function nearest<T>(list: readonly T[], x: number, center: (t: T) => number): T | undefined {
    let best: T | undefined;
    for (const e of list) if (best === undefined || Math.abs(center(e) - x) < Math.abs(center(best) - x)) best = e;
    return best;
  }

  /** Scrolls lane `lane` and time x `x` into the drawn window when they are out of it, and draws them. */
  function reveal(lane: number, x: number): void {
    const l = laneAxis.range();
    if (lane < l.start || lane >= l.end) grid.scrollTop = lanesBox.offsetTop + itemStart(laneAxis.axis, lane) - grid.clientHeight / 2;
    const t = timeAxis.range();
    if (x < t.start * TILE_PX || x >= t.end * TILE_PX) scrollToX(x - (grid.clientWidth - headWidth) / 2);
    onScroll();
  }

  /**
   * A row of Tab stop targets: the items and "+K" buttons of lane `lane` (-1 the band row), or in Workload mode the load
   * cells of resource lane `lane`.
   */
  type NavRow = { readonly lane: number; readonly cells: boolean };
  /** The target rows from the top: the band row, then per lane its items and, in Workload mode, its load cells. */
  function navRows(): NavRow[] {
    const rows: NavRow[] = [{ lane: -1, cells: false }];
    for (const v of laneViews) {
      rows.push({ lane: v.i, cells: false });
      if (load && v.i > 0) rows.push({ lane: v.i, cells: true });
    }
    return rows;
  }
  /** A row's top in the lanes; the band row's is above every lane's, so a page never stops on it before the top lane. */
  const rowTop = (r: NavRow): number => (r.lane < 0 ? -Infinity : itemStart(laneAxis.axis, r.lane) + (r.cells ? laneViews[r.lane]!.layout.height : 0));
  const rowTargets = (r: NavRow): NavTarget[] => {
    if (!r.cells) return laneTargets(r.lane);
    const v = laneViews[r.lane];
    return v ? loadCells(v).map((c) => ({ nav: cellNav(r.lane, c.start), x: c.x, top: 0, width: c.width })) : [];
  };

  /** Focuses target `nav` of row `row`, drawing it first when it is out of the DOM. */
  function focusTarget(row: NavRow, nav: string): void {
    const t = rowTargets(row).find((x) => x.nav === nav);
    const find = () => grid.querySelector<HTMLElement>(`[data-nav="${CSS.escape(nav)}"]`);
    if (t && !find()) reveal(row.lane, t.x);
    const e = find();
    // WebKit's focus() at times leaves a partly shown target under the sticky lane names; scrollIntoView keeps the
    // grid's scroll-padding.
    e?.focus({ preventScroll: true });
    e?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /**
   * A focus key on a Tab stop target. Left and Right walk its row in the direction they point, Home and End go to the
   * row's first and last in time. Up and Down go to the nearest target of the next row that has one, the band row's "+K"
   * above the top lane. PageUp and PageDown go to the nearest target of the farthest row with one within a grid height,
   * else of the next one past it.
   */
  function navigate(t: HTMLElement, key: string): void {
    const at = t.closest<HTMLElement>('.fs-tl-lane')!.dataset.lane;
    const row: NavRow = { lane: at === undefined ? -1 : Number(at), cells: t.classList.contains('fs-tl-cell') };
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      const list = rowTargets(row);
      const i = list.findIndex((x) => x.nav === t.dataset.nav);
      const next = key === 'Home' ? list[0] : key === 'End' ? list.at(-1) : list[i + (key === back ? -1 : 1)];
      if (next) focusTarget(row, next.nav);
      return;
    }
    const dir = key === 'ArrowUp' || key === 'PageUp' ? -1 : 1;
    const rows = navRows();
    const i = rows.findIndex((r) => r.lane === row.lane && r.cells === row.cells);
    // The rows past this one, nearest first.
    let order = dir > 0 ? rows.slice(i + 1) : rows.slice(0, i).reverse();
    if (key === 'PageUp' || key === 'PageDown') {
      // The rows whose top is at most a grid height from this row's top go first, farthest first.
      const y = Math.max(0, rowTop(row)) + dir * (grid.clientHeight - head.offsetHeight);
      const past = order.findIndex((r) => (rowTop(r) - y) * dir > 0);
      const k = past < 0 ? order.length : past;
      order = [...order.slice(0, k).reverse(), ...order.slice(k)];
    }
    const x = centerX(boxOf(t));
    for (const r of order) {
      const next = nearest(rowTargets(r), x, centerX);
      if (next) return focusTarget(r, next.nav);
    }
  }

  /** Starts a keyboard move of the focused box or list button `el` of `item`. An undated record cannot go to a band. */
  function pickUp(el: HTMLElement, item: Item<R>, undated = false): void {
    if (!editable(item.id)) return void say(msgs.readOnly(options.title(item.record) || msgs.untitled));
    dropAsked = '';
    const span = { start: item.times.start, end: item.times.end };
    gesture = { kind: 'keys', el, item, undated, span, target: { kind: 'lane', lane: item.lane, span } };
    el.dataset.drag = '';
    show();
    say(msgs.moving(options.title(item.record) || msgs.untitled, !undated && !!member && grid.querySelector('.fs-tl-band') !== null));
  }

  /** The editor dialog now open, and how to end it; one at a time. */
  let editing: { readonly dialog: HTMLDialogElement; readonly close: () => void } | null = null;

  /**
   * Opens the dates and lane of one item in a modal dialog (APG dialog pattern), so a move, a resize, a lane change and
   * the dates of a record that has none are done with presses and typing, without a drag. Save writes through the same
   * path as a drop: one transaction, the same `canDrop`, overlap and store refusals, which keep the dialog open and
   * show why. Escape or Cancel closes it without a write. A locked record opens none.
   * `undated` is a record with no dates, whose `item` carries the times a drop would give it. One with `arrival` was
   * dropped in from outside, so the store may not hold it yet.
   */
  function openEditor(item: Item<R>, undated: boolean, arrival?: Arrival): void {
    const record = arrival ? item.record : store.get(item.id);
    if (editing || gesture.kind !== 'none' || record === undefined) return;
    const name = options.title(record) || msgs.untitled;
    if (!editable(item.id)) return void say(msgs.readOnly(name));
    const fields = options.fields;
    const { dateOnly } = item.times;
    /** A drawn minute as the time editor takes it: a date-only end shows the last day it covers, not the day after. */
    const shown = (m: Minute, end: boolean): TimeValue => ({ wall: ((m - (end && dateOnly ? MINUTES_PER_DAY : 0)) * MINUTE) as WallTime, dateOnly });
    const dialog = el(doc, 'dialog', 'fs-dialog fs-dialog-layer fs-tl-dialog');
    const form = el(doc, 'form');
    form.noValidate = true;
    const heading = el(doc, 'h2', 'fs-card-title', msgs.editItem(name));
    heading.id = `fs-tl-edit-${id}`;
    dialog.setAttribute('aria-labelledby', heading.id);
    const body = el(doc, 'div', 'fs-tl-fields');
    const error = el(doc, 'p');
    error.setAttribute('role', 'alert');
    const foot = el(doc, 'div', 'fs-dialog-foot');
    form.append(heading, body, error, foot);
    dialog.append(form);
    root.append(dialog);

    // One input for a record that has one of the two values alone, or has no end field; a range for the rest.
    const has = (t: TimeField<R> | undefined): boolean => !!t && t.read(record, zone) != null;
    const single = !fields.end ? 'start' : has(fields.start) === has(fields.end) ? undefined : has(fields.start) ? 'start' : 'end';
    const times = { label: dateOnly ? msgs.dateField : msgs.timeField, zone, calendar, dateGrid: options.dateGrid, segmentedInput: options.segmentedInput, locale: options.locale, hourCycle: options.hourCycle, calendarSystem, weekStart, dateOnly, ...(options.timeEditorMessages && { messages: options.timeEditorMessages }) };
    const slot = el(doc, 'div');
    body.append(slot);
    const range = single ? createPlainTimeEditor(slot, { ...times, value: shown(item.times[single], single === 'end') }) : createPlainRangeEditor(slot, { ...times, start: shown(item.times.start, false), end: shown(item.times.end, true) });
    // An item keeps its times: an emptied input stops the save, as the browser's required check does.
    // Not the sections of `segmentedInput`: the input behind them holds the value.
    for (const input of range.element.querySelectorAll<HTMLInputElement>('input:not([role=spinbutton])')) input.required = true;

    /** The lane select, left out when the lane field cannot be written. */
    let laneBox: HTMLSelectElement | undefined;
    if (lanes.field.move) {
      const select = doc.createElement('select');
      select.name = 'lane';
      // Named here as well as by its label: a label holding a select is read with the chosen option in it.
      select.setAttribute('aria-label', msgs.lane);
      for (const lane of laneViews) select.add(new Option(lane.name, String(lane.i), false, lane.i === item.lane));
      const group = el(doc, 'div', 'fs-field');
      group.append(select);
      group.appendChild(icon(root, 'chevron-down', options.icons)).classList.add('fs-select-chev');
      const label = el(doc, 'label', 'fs-tl-field');
      label.append(el(doc, 'span', 'fs-label', msgs.lane), group);
      body.append(label);
      laneBox = select;
    }

    // Own flag, not `editing`: the native Escape fires this dialog's `close` event a task later, by when the next
    // editor can be the open one, and that late call must not end it.
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      if (editing?.dialog === dialog) editing = null;
      range.destroy();
      dialog.close();
      dialog.remove();
      // The dialog gives focus back to the box it opened from; a box the save replaced is gone, so the grid takes it.
      if (!root.contains(focusedIn())) (grid.querySelector<HTMLElement>('[tabindex="0"]') ?? grid).focus();
    };
    const save = (): void => {
      error.textContent = '';
      const entered = range.read();
      const value = entered === undefined ? undefined : single ? { start: entered as TimeValue | null, end: entered as TimeValue | null } : (entered as TimeRange);
      if (!value?.start || !value.end) {
        // The shared editors mark a wrong value when focus leaves it; Enter saves without leaving the input.
        focusedIn()?.dispatchEvent(new FocusEvent('blur'));
        const bad = dialog.querySelector<HTMLInputElement>(':invalid');
        error.textContent = bad?.validationMessage ?? '';
        (bad ?? dialog.querySelector('input'))?.focus();
        return;
      }
      const minute = (wall: number): Minute => Math.round(wall / MINUTE) as Minute;
      const length = item.times.end - item.times.start;
      const start = single === 'end' ? ((minute(readBound(value.end, true)) - length) as Minute) : minute(value.start.wall);
      const span = { start, end: single ? ((start + length) as Minute) : minute(readBound(value.end, true)) };
      const dropped = drop(item, { kind: 'lane', lane: laneBox ? Number(laneBox.value) : item.lane, span }, undated, arrival);
      if (dropped.kind === 'refused') {
        error.textContent = dropped.said;
        return;
      }
      close();
      said(dropped);
    };

    /**
     * Empties the dates and the lane, through the same `drop` the list takes by pointer: the way to do it with keys
     * (F2, then the button) and with a pointer that does not drag. A record that has no dates needs it not, and a
     * view with no list has nowhere to show the record afterwards.
     */
    const unschedule = (): void => {
      error.textContent = '';
      const dropped = drop(item, { kind: 'undated' });
      if (dropped.kind === 'refused') {
        error.textContent = dropped.said;
        return;
      }
      close();
      said(dropped);
    };
    const ok = el(doc, 'button', 'fs-btn', msgs.save);
    // A submit button: without one, Enter in a form with more than one text field saves nothing.
    ok.type = 'submit';
    foot.append(...(undated || !list ? [] : [outline(button(msgs.unschedule, unschedule))]), outline(button(msgs.cancel, close)), ok);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
    // The dialog's own Escape fires its close event a task later; this ends the edit at once. A control that uses
    // Escape itself, such as an open picker, prevents its default.
    dialog.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      close();
    });
    // Any other close the view did not make, such as a system back gesture.
    dialog.addEventListener('close', close);
    editing = { dialog, close };
    dialog.showModal();
  }

  /** Where a record with no dates lands: today when the shown range holds it, else the range start. */
  function undatedAt(): Minute {
    const now = Math.floor(nowAt() / MINUTE) as Minute;
    return now >= scale.origin && now < scale.end ? now : scale.origin;
  }

  /** Opens the editor of the record of list key `key`, with the times and lane a drop would give it. */
  function openUndated(key: Id): void {
    const item = undatedItem(key, undatedAt());
    if (item) openEditor(item, true);
  }

  /**
   * A key on a list button: Up and Down walk the list, Home and End go to its ends, PageUp and PageDown a list height
   * away. Space selects the record. Enter picks it up to schedule it, on today when the range shows it, else at the
   * range start, in the one lane it reads, else None.
   */
  function listKey(t: HTMLElement, key: Id, e: KeyboardEvent): void {
    const i = undatedIds.indexOf(key);
    const page = Math.max(1, Math.floor(list!.element.clientHeight / listRow));
    const to: number | undefined = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: undatedIds.length - 1, PageUp: i - page, PageDown: i + page }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      const b = listButton(undatedIds[Math.min(Math.max(to, 0), undatedIds.length - 1)]!);
      // Scrolled just into view: Firefox's focus() would center it, so a page lands elsewhere than in Chrome.
      b?.focus({ preventScroll: true });
      b?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      select(toggled(key));
      return;
    }
    if (e.key === 'F2') {
      e.preventDefault();
      openUndated(key);
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const item = undatedItem(key, undatedAt());
    if (item) pickUp(t, item, true);
  }

  /**
   * A key in a keyboard move. Left and Right move a snap step, with Shift the end only, with Alt the start
   * only; on the band row they pick a band. A step that cannot be taken is announced. Up and Down go to the next lane,
   * Up from the top lane to the band row. Enter or Space drops, Escape cancels.
   */
  function moveKey(g: Extract<Gesture, { kind: 'keys' }>, e: KeyboardEvent): void {
    const dir = e.key === back || e.key === 'ArrowUp' ? -1 : 1;
    const t = g.target;
    const title = options.title(g.item.record) || msgs.untitled;
    const when = fmt.when({ ...g.item.times, ...g.span });
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        e.preventDefault();
        if (t.kind === 'band') {
          const bands = [...grid.querySelectorAll<HTMLElement>('.fs-tl-band')];
          const next = bands[bands.indexOf(t.band) + dir];
          if (!next) return;
          g.target = { kind: 'band', band: next };
          break;
        }
        const edge = e.altKey ? 'start' : e.shiftKey ? 'end' : 'both';
        let span = edge !== 'both' && g.item.times.shape !== 'bar' ? undefined : stepSpan(g.span, snap, dir, edge);
        while (span && inRange(span, scale.origin, scale.end) && inHidden(span)) span = stepSpan(span, snap, dir, edge);
        if (!span) return say(edge === 'start' ? msgs.startUnchanged(title, when) : msgs.endUnchanged(title, when));
        // Not out of the shown range, which a pointer drag cannot do either.
        if (!inRange(span, scale.origin, scale.end)) return say(msgs.edge(dir < 0 ? 'start' : 'end', preset, title, when));
        g.span = span;
        g.target = { kind: 'lane', lane: t.lane, span };
        break;
      }
      case 'ArrowUp':
      case 'ArrowDown': {
        e.preventDefault();
        if (t.kind === 'band') {
          if (dir < 0) return;
          g.target = { kind: 'lane', lane: 0, span: g.span };
          break;
        }
        const lane = t.lane + dir;
        const band = lane < 0 && member && !g.undated ? nearest([...grid.querySelectorAll<HTMLElement>('.fs-tl-band')], centerX(boxOf(g.el)), (b) => centerX(boxOf(b))) : undefined;
        if (band) g.target = { kind: 'band', band };
        else if (lane >= 0 && lane < laneKeys.length) g.target = { kind: 'lane', lane, span: g.span };
        else return;
        break;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        endGesture();
        const dropped = drop(g.item, t, g.undated);
        say(dropped.kind === 'none' ? msgs.moveCancelled : dropped.said);
        if (dropped.kind === 'none') return;
        // From the undated list or a "+K" list, focus follows the record to its item.
        if (filter && !stacked!.items.some((it) => it.id === g.item.id)) g.undated ? focusList() : placeStop(true);
        else if (!itemOf.has(g.el) && t.kind === 'lane') focusTarget({ lane: t.lane, cells: false }, itemNav(g.item.id, t.lane));
        return;
      }
      case 'Escape':
        e.preventDefault();
        endGesture();
        say(msgs.moveCancelled);
        return;
      default:
        return;
    }
    show();
    const to = g.target;
    // `show` has already asked, so this reads the cached answer rather than calling the app again.
    if (refusesDrop(g.item.id, to)) return say(msgs.cannotDrop(title));
    say(to.kind === 'band' ? msgs.item(title, fmt.when(g.item.times), periodName(to.band)) : msgs.item(title, fmt.when({ ...g.item.times, ...to.span }), laneViews[to.lane]!.name));
  }

  root.addEventListener('keydown', (e) => {
    const g = gesture;
    if (g.kind === 'keys') return moveKey(g, e);
    if (g.kind !== 'none' || e.altKey || e.ctrlKey || e.metaKey) return;
    const zoom = e.key === '+' || e.key === '=' ? -1 : e.key === '-' ? 1 : 0;
    if (zoom) {
      e.preventDefault();
      const next = presets[presets.indexOf(preset) + zoom];
      if (next) showPreset(next, true);
      say(msgs.preset(preset));
      return;
    }
    const t = e.target as HTMLElement;
    const key = keyOf.get(t);
    if (key !== undefined) return listKey(t, key, e);
    const nav = NAV_KEYS.has(e.key);
    if (t === grid || t === list?.element) {
      // The Tab stop left the DOM: these keys go to the first target, or in the list to its stop.
      if (!nav && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (t === grid) grid.querySelector<HTMLElement>('[data-nav]')?.focus();
      else listButton(listStopKey()!)?.focus();
      return;
    }
    if (t.dataset.nav === undefined) return;
    if (nav) {
      e.preventDefault();
      navigate(t, e.key);
      return;
    }
    const item = itemOf.get(t);
    if (!item) return;
    // Space picks the record, as on a grid row; Enter picks the box up to move it.
    if (e.key === ' ') {
      e.preventDefault();
      select(toggled(item.id));
      return;
    }
    if (e.key === 'F2') {
      e.preventDefault();
      openEditor(item, false);
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    pickUp(t, item);
  });

  // A double click opens the editor, the view's own answer to an open gesture: `onOpen` runs first, on the root in the
  // capture phase, and its `preventDefault()` stops this listener with the gesture.
  root.addEventListener('dblclick', (e) => {
    if (gesture.kind !== 'none') return;
    const t = e.target as Element;
    const item = itemOf.get(t.closest('.fs-tl-item') as Element);
    if (item) return openEditor(item, false);
    const key = keyOf.get(t.closest('.fs-tl-ud') as Element);
    if (key !== undefined) openUndated(key);
  });

  /**
   * The record a gesture opens, the part it hit and the start of that box: an item in a lane, an entry of the
   * undated list, which has no start, or an entry of an open "+K" list. Null anywhere else.
   */
  const openHit = (t: Element): Omit<OpenInfo<R>, 'event'> | null => {
    const info = (id: Id, part: OpenPart, start?: Minute): Omit<OpenInfo<R>, 'event'> | null => {
      const record = store.get(id);
      return record === undefined ? null : { id, record, part, ...(start !== undefined && { start }) };
    };
    const box = t.closest<HTMLElement>('.fs-tl-item');
    const item = box ? itemOf.get(box) : undefined;
    if (item) return info(item.id, 'item', item.times.start);
    const entry = t.closest<HTMLElement>('.fs-tl-pop .fs-item');
    const listed = entry ? entryOf.get(entry) : undefined;
    if (listed) return info(listed.id, 'more', listed.start);
    const chip = t.closest<HTMLElement>('.fs-tl-ud');
    const key = chip ? keyOf.get(chip) : undefined;
    return key === undefined ? null : info(key, 'undated');
  };
  const offMenu = options.onMenu && watchMenu<R>(root, openHit, options.onMenu);
  if (options.onOpen) {
    const onOpen = options.onOpen;
    /** Reports the open, and keeps the gesture from the view's own handlers for it once the app took it. */
    const open = (hit: ReturnType<typeof openHit>, e: Event): void => {
      if (hit === null) return;
      onOpen({ ...hit, event: e });
      if (e.defaultPrevented) e.stopPropagation();
    };
    // Capture on the root, so one listener answers the lanes, the undated list and the "+K" popover, and runs before
    // what the view itself does with the gesture.
    root.addEventListener('dblclick', (e) => open(openHit(e.target as Element), e), true);
    root.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented) return;
        open(openHit(e.target as Element), e);
      },
      true,
    );
  }

  const period = options.connection?.period?.bind(options.connection);
  /** The records a range shows: those whose item, read in this view's zone, is in it. A record with no dates is in none. */
  const overlaps = (record: R, w: WallRange): boolean => {
    const t = times(record);
    return t !== undefined && inRange(t, w.from / MINUTE, w.to / MINUTE);
  };
  const retry = button(msgs.retry, () => loadRange());
  let loads = 0;
  let destroyed = false;

  function showLoad(load: Load): void {
    const focused = loadEl.contains(focusedIn());
    if (load.kind === 'loading') grid.setAttribute('aria-busy', 'true');
    else grid.removeAttribute('aria-busy');
    if (load.kind === 'idle') loadEl.replaceChildren();
    else if (load.kind === 'loading') loadEl.replaceChildren(msgs.loading);
    else {
      const note = msgs.loadError(load.error instanceof Error ? load.error.message : String(load.error));
      loadEl.replaceChildren(`${note} `, retry);
      say(note);
    }
    // Replacing Retry would drop its focus to the body; the grid's Tab stop is where the loaded items show.
    if (focused && !loadEl.contains(focusedIn())) (grid.querySelector<HTMLElement>('[tabindex="0"]') ?? grid).focus();
  }

  /** Asks for the shown range, then for one range of the preset on each side so a step shows without waiting. */
  function loadRange(): void {
    if (!period) return;
    const asked = ++loads;
    const current = (): boolean => asked === loads && !destroyed;
    showLoad({ kind: 'loading' });
    period(range, zone, overlaps).then(
      () => {
        if (!current()) return;
        showLoad({ kind: 'idle' });
        const from = presetRange(preset, shiftDate(preset, date, -1, calendarSystem), weekStart, calendarSystem, options.fiscalYearStart).from;
        const to = presetRange(preset, shiftDate(preset, date, 1, calendarSystem), weekStart, calendarSystem, options.fiscalYearStart).to;
        // A failed side is asked for again when it shows.
        period({ from, to }, zone, overlaps).catch(() => {});
      },
      (error: unknown) => current() && showLoad({ kind: 'failed', error }),
    );
  }

  /** Shows `next`; `byUser` reports it through `onDateChange`, as Scheduler `navigate` does. */
  function go(next: WallTime, byUser = false): void {
    date = next;
    render();
    loadRange();
    if (byUser) options.onDateChange?.(date);
  }

  /** The time the last preset change kept in the middle, and the view it left. */
  let kept: { readonly center: Minute; readonly date: WallTime; readonly left: Minute } | undefined;
  /** Shows `p`, the time at the middle of the viewport staying in the middle; `byUser` reports what changed. */
  function showPreset(p: TimelinePreset, byUser = false): void {
    if (checked(p) === preset) return;
    const visible = Math.max(0, grid.clientWidth - headWidth);
    // A range that fits the pane has its own middle. Until the view moves, the next preset goes by the same time.
    const center = kept?.date === date && Math.abs(xOf(scale, kept.left) - viewLeft()) < 2 ? kept.center : timeAt(scale, viewLeft() + visible / 2);
    preset = p;
    const before = date;
    date = (center * MINUTE) as WallTime;
    render();
    scrollToX(xOf(scale, center) - visible / 2);
    kept = { center, date, left: timeAt(scale, viewLeft()) };
    onScroll();
    loadRange();
    if (!byUser) return;
    options.onPresetChange?.(preset);
    if (date !== before) options.onDateChange?.(date);
  }
  const view: TimelineView<R> = {
    update(next) {
      // The cast: with `exactOptionalPropertyTypes` an explicit undefined is not an absent key. Here it is the
      // option's default, which is what a caller holding no value for the key passes; an absent key keeps the value.
      if (next) options = { ...options, ...next } as typeof options;
      ticksAt = undefined;
      render();
    },
    getPreset: () => preset,
    getDate: () => date,
    getRange: () => range,
    getRangeTitle: () => title.textContent ?? '',
    setPreset: (p) => showPreset(p),
    setDate: (d) => go(d),
    setCalendars(next) {
      const lanesSame = (): boolean => laneViews.every((v) => sameCalendar(v.calendar, laneCalendar(v.i) ?? next.calendar));
      const tasksSame = (): boolean =>
        !load?.calendar ||
        [...taskCalendars].every(([key, was]) => {
          const record = store.get(key);
          return record === undefined || sameCalendar(was, load.calendar!(record));
        });
      if (sameCalendar(next.calendar, calendar) && lanesSame() && tasksSame()) return;
      calendar = next.calendar;
      // The load items are counted on the task calendars, and `stacked` keeps them until the store changes.
      stacked = undefined;
      // The held times were placed on the old calendar, and under `hideNonWorking` the scale itself is about to move.
      cancel();
      render();
    },
    setFilter(next) {
      if (next === filter) return;
      filter = next;
      if (stacked) stacked = { ...stacked, items: passing(stacked.all), rowsAt: undefined, rows: [] };
      listed = -1;
      const inList = keyOf.has(focusedIn()!);
      render();
      // Always: a row just hidden still is the active element until the browser's next frame.
      if (inList) focusList();
    },
    getSelection: () => [...selected],
    setSelection(ids) {
      const next = asIds(ids);
      if (sameSelection(next)) return;
      selected = new Set(next);
      paintSelected();
    },
    dropIn(item) {
      if (!options.dropIn || editing || gesture.kind !== 'none') return false;
      const at = arrive(item, undatedAt(), 0);
      // The first lane is only where the editor starts: `canDrop` is asked about the one Save writes.
      if (!('item' in at)) {
        say(at.refused);
        return false;
      }
      const own = ownLanes(at.item.record);
      openEditor({ ...at.item, lane: own.length === 1 ? own[0]! : 0 }, true, at.arrival);
      return true;
    },
    today: () => go(nowAt()),
    next: () => go(shiftDate(preset, date, 1, calendarSystem)),
    previous: () => go(shiftDate(preset, date, -1, calendarSystem)),
    destroy() {
      destroyed = true;
      endGesture();
      editing?.close();
      for (const { view } of contentOf.values()) view.destroy();
      contentOf.clear();
      for (const off of unsubscribe) off();
      tip?.destroy();
      offMenu?.();
      offDrop?.();
      hoverScroll?.stop();
      resize.disconnect();
      listResize.disconnect();
      offTheme();
      root.remove();
    },
  };
  timelineViewState.set(view, () => [options, msgs, fmt, scale, place, laneViews, lines, loadCells, freeCells, assignedSpans, zone, rtl, root, todayX, columns, todayDay] satisfies TimelineViewState<R> as unknown as TimelineViewState<unknown>);
  if (options.tooltip) {
    const tooltip = options.tooltip;
    tip = createTooltip<TimelineViewTooltipContext<R>>(root, {
      scroller: grid,
      rtl,
      // `data-nav`, not `data-key`: one record is drawn once per lane it is in, and each box is its own.
      at: (node) => {
        const el = node.closest<HTMLElement>('.fs-tl-item');
        const key = el?.dataset.nav;
        return el && key ? { el, key } : null;
      },
      shown: (key) => grid.querySelector<HTMLElement>(`.fs-tl-item[data-nav="${CSS.escape(key)}"]`),
      context: (anchor) => {
        const item = itemOf.get(anchor);
        return item === undefined ? null : { record: item.record, item, anchor };
      },
      // A drag, a keyboard move, a redraw moving boxes, and the "+K" list each keep Escape and the pointer.
      busy: () => gesture.kind !== 'none' || drawing || pop.matches(':popover-open'),
      draw: tooltip,
    });
  }
  render();
  loadRange();
  return view;
}
