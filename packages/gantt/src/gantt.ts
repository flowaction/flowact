/**
 * Framework-free Gantt view: a tree Grid on the left, the timeline on the right, one row axis. The grid owns
 * its scroll container; the timeline pane owns the other, and the two keep the same scrollTop. Rows come from
 * the grid (`getRows`, then `onRowsChange`), and collapse changes from `onQueryChange`, so both panes always show
 * the same row at the same index.
 */
import { deriveRows, historyKey, type Change, type Connection, type DerivedRows, type Draft, type GroupLevel, type Id, type Row, type RowQuery, type RowWindow, type Scalar, type Store, type Transaction } from '@flowact/data';
import { createPlainGrid, DEFAULT_MESSAGES as GRID_MESSAGES, EDITORS, EMPTY_SELECTION, type ColumnDef, type ColumnState, type EditorFactory, type PlainGrid, type GridOptions, type GridSelection, type GridSource } from '@flowact/grid';
import { isUnscheduled, joinSegments, overAllocated, OverlapRefusal, ScheduleRefusal, shiftSegments, splitSegment, writeField, type Actual, type Conflict, type Constraint, type CriticalMeasure, type DatedConstraintType, type LinkType, type Minute, type Predecessor, type Preview, type ProjectAnchor, type Refusal, type ScheduleCalendars, type ScheduledTask, type ScheduleResult, type Segment, type SegmentWrite, type WorkCalendar } from '@flowact/scheduling';
import {
  addUnits,
  dragStep,
  IDLE,
  barsInView,
  barVisible,
  indexItems,
  indexLinks,
  linksInView,
  nonWorkingRuns,
  roundTo,
  routeLinks,
  scaleWidth,
  spanX,
  ticks,
  timeAt,
  timeScale,
  unitStart,
  minuteAt,
  xOf,
  type ItemIndex,
  type LinkIndex,
  type BarSide,
  type DragConfig,
  type DragKey,
  type DragState,
  type ItemDragMode,
  type LinkHandle,
  type ScaleTextCell,
  type TimeScale,
  type TimeSpan,
  type UnitStep,
  type ZoomLevel,
} from '@flowact/timeline';
import { followLinks, linkEnds, linkProblem, linkType, longestMiddle, nextLink } from '@flowact/timeline/internal';
import { createScrollAxis, createScrollCap, fixedAxis, ROW_OVERSCAN_PX } from '@flowact/virtual';
import { BASELINE_DIM, baselineBarHeight, baselineHeight, baselineLimit, baselineReader, baselineTop, type BaselineDates, type BaselineInfo, type CalendarColumn, type GanttBaseline } from './baseline.ts';
import { EditRefused, type WorkDay } from './predecessors.ts';
import { STATE, type GanttState } from './state.ts';
import type { TaskEditor, TaskEditorFactory, TaskSectionIo } from './task-editor.ts';
import type { TaskClipboard, TaskClipboardPart, TaskCopy, TaskPlace } from './clipboard.ts';
import { clampSpan, dragSegments, dropIndex, fillX, isWithin, shareAt, type GanttRefusal, type RowPlace, type SegmentBox, type SegmentHold, type Span } from './edit.ts';
import { AmbiguousTimeError, dateText, isoDateTime, type DateTextOptions } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type DurationUnits, type TimeEditorOptions } from '@flowact/time-editor';
import { fillLoad, loadIn, loadOf, loadRows, type GanttResources, type LoadRow, type LoadSelection } from './load.ts';
import { DEFAULT_MESSAGES, type GanttMessages, type LengthText } from './messages.ts';
import { ACTUAL_MARK, actualReach, constraintSide, dateOnlyOf, datesToFix, dayBox, fixedRange, formatDecimalDuration, formatWorkDuration, fitZoom, formatMinute, groupText, ownProject, progressLine, projectOf, readGroupSpans, readInactive, readLinks, readRollups, readSpans, scaleLabel, scaleText, scheduleStore, shiftMember, statusRuns, summaryProgress, taskChildren, taskReader, zoomLevelsOn, type GanttFields, type GanttLink, type GroupSpan, type CriticalOptions, type StatusRun, type TaskReader, type TaskSpan, type UnloadedReader, type UnloadedTask, unloadedPredecessors } from './tasks.ts';
import { stickyParents, type StuckRow } from './sticky.ts';
import type { GanttTotals, GanttTotalsPart } from './totals.ts';
import type { GanttOverview, GanttOverviewPart } from './overview.ts';
import type { GanttBarJumps, GanttBarJumpsPart } from './jumps.ts';
import type { GanttJumpMessages, GanttOverviewMessages, GanttTotalMessages } from './strip-messages.ts';
import { adoptStyle } from '@flowact/ui-css';
import { readDensity, type DragItem, type DropIn, type DropPlace, type DropQuery, type MenuInfo, type OpenInfo, type OpenPart, type ReadOnly, type SelectionChange, type TooltipFactory } from '@flowact/dom';
import { activeIn, announce as sayIn, arrowMarker, createTooltip, dropZone, edgeScroll, holdPan, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, watchMenu, type Tooltip, dropFirstView, keyArea } from '@flowact/dom/internal';

/** What a bar's accessible name is made from. */
export interface BarInfo {
  readonly name: string;
  readonly kind: TaskSpan['kind'];
  readonly start: Minute;
  readonly end: Minute;
  /** The record has only this date; `start` and `end` are both that date. */
  readonly single?: TaskSpan['single'];
  /**
   * The task holds dates without a time, a summary its first dated child. `end` stays the minute after its last day, so
   * a text names the day before it, as the grid cell does.
   */
  readonly dateOnly?: boolean;
  /** Work minutes on the task's calendar; a split task's are those of its segments. Clock minutes with `elapsed`. */
  readonly duration: number;
  /**
   * The task's length is clock time (`fields.durationUnit` reads `elapsed`), so `duration` is clock minutes on no
   * calendar. A milestone and a summary never carry it.
   */
  readonly elapsed?: boolean;
  /**
   * Minutes of the task's own time the axis folds away under `hideNonWorking`, from the window the scale covers now.
   * Only time the task works through counts, so a task resting over a hidden cell has none and an elapsed one running
   * through a hidden weekend has all of it. Absent where the axis shows the task's time whole.
   */
  readonly hidden?: number;
  /** How many segments a split task has. */
  readonly segments?: number;
  readonly critical: boolean;
  /** `fields.manual` reads true: the schedule keeps the task's start (`TaskTimes.manual`). */
  readonly manual?: boolean;
  /**
   * `fields.active` reads false on the task or a summary above it (`TaskTimes.active`): the schedule, the summary span
   * and the load leave it out, and it has no critical mark or constraint mark.
   */
  readonly inactive?: boolean;
  /**
   * 0 to 1, with `fields.progress`. A task's as read, or as a progress edit has it. A summary's is read only: the mean of
   * its dated leaf tasks' progress weighted by their work, milestones and undated tasks left out, a missing value as 0.
   */
  readonly progress?: number;
  /**
   * What has happened, as `fields.actualStart`, `actualEnd` and `remaining` read it (`TaskTimes.actual`, the values
   * the scheduler is given). A bar with an `actualEnd` is finished, one with an `actualStart` alone is under way, and
   * `remaining` is the work minutes it has left. A summary's own fields are not read; it rolls up from its children.
   */
  readonly actualStart?: Minute;
  readonly actualEnd?: Minute;
  readonly remaining?: number;
  readonly deadline?: Minute;
  /** Planned dates of the active baseline, the first of `GanttOptions.baselines`, or without that option the `fields.baselineStart` and `fields.baselineEnd` pair. */
  readonly baselineStart?: Minute;
  readonly baselineEnd?: Minute;
  /**
   * With `GanttOptions.baselines`, every baseline of that list the task holds, in list order, the active one first and
   * the ones past the row's limit, which are not drawn, with the rest.
   */
  readonly baselines?: readonly BaselineInfo[];
  /** Dates of the task in the alternative schedule (`setAlternative`). While one is shown, the baseline dates are left out. */
  readonly alternativeStart?: Minute;
  readonly alternativeEnd?: Minute;
  /** The bar ends after its deadline. */
  readonly late: boolean;
  /** With `GanttOptions.constraints`, the task's constraint (`fields.constraint`). */
  readonly constraint?: Constraint;
  /** And its second one (`fields.secondConstraint`). */
  readonly secondConstraint?: Constraint;
  /** With `GanttOptions.constraints`, the full scheduling pass reports a conflict on the task (`ScheduleResult.conflicts`). */
  readonly conflict?: boolean;
  readonly selected: boolean;
  /** On a summary, the tasks and milestones drawn over its bar (`fields.rollup`), in store order. */
  readonly rollup?: readonly RollupInfo[];
  /**
   * Predecessors of this task whose record the store does not hold, in the record's order, each as
   * `GanttOptions.unloaded` answers for it and with the id and link it was read from. Absent when the task waits
   * for none. The id is what the record names, not a task of the store.
   */
  readonly unloaded?: readonly UnloadedInfo[];
}

/** A predecessor whose record the store does not hold, as `BarInfo.unloaded` lists it. */
export interface UnloadedInfo extends UnloadedTask {
  /** What the waiting record names as the predecessor. */
  readonly id: Id;
  readonly type: LinkType;
  /** Work minutes, or clock minutes with `lagUnit`. */
  readonly lag: number;
  readonly lagUnit?: Predecessor['lagUnit'];
}

/** A task or milestone drawn on a summary row. */
export interface RollupInfo {
  readonly name: string;
  readonly kind: TaskSpan['kind'];
  readonly start: Minute;
  readonly end: Minute;
}

/** The record a bar is drawn for and what the Gantt made of it, as `messages.bar` reads it. */
export interface BarContentContext<R> {
  readonly record: R;
  readonly info: BarInfo;
}

/** The content of one bar element, as `EventContent` is one event's in the scheduler. */
export interface BarContent<R> {
  /** The element now shows another task or a changed record: a redraw, a drag step, or a recycled bar. */
  update(ctx: BarContentContext<R>): void;
  /** Called once, when the element stops showing a task: scrolled away, recycled, or the Gantt destroyed. */
  destroy(): void;
}

/**
 * Fills `el` with the visible content of one bar, in place of the empty bar. `el` is already in the document, inside
 * the bar and over its progress fill, and takes no pointer events, so a drag on it still moves the task. The content
 * is hidden from the accessibility tree: a bar's accessible name stays `messages.bar`.
 */
export type BarContentFactory<R> = (el: HTMLElement, ctx: BarContentContext<R>) => BarContent<R>;

/** What `tooltip` gets: the bar's record and `BarInfo`, as `barContent` gets them, and the bar the box stands beside. */
export interface GanttTooltipContext<R> extends BarContentContext<R> {
  /** The bar, or a split task's segment, the pointer or the keyboard is on. */
  readonly anchor: HTMLElement;
}

/** What the accessible name of one segment of a split task is made from. */
export interface SegmentInfo {
  /** From 1. */
  readonly index: number;
  readonly count: number;
  readonly start: Minute;
  readonly end: Minute;
  /** Work minutes on the task's calendar, or clock minutes with `elapsed`. */
  readonly duration: number;
  /** The task's length is clock time (`BarInfo.elapsed`). */
  readonly elapsed?: boolean;
}

/** What a load bucket's accessible name is made from: one resource in one bottom-row scale cell. */
export interface LoadInfo {
  readonly resource: string;
  readonly start: Minute;
  readonly end: Minute;
  /** Booked work minutes, units included. */
  readonly load: number;
  /** Capacity times the resource's working minutes. */
  readonly available: number;
  /** `load` exceeds `available`. */
  readonly over: boolean;
}

export interface LinkInfo {
  readonly name: string;
  readonly type: GanttLink['type'];
  readonly lag: number;
  /** What `lag` counts where it is not work minutes. */
  readonly lagUnit?: GanttLink['lagUnit'];
  /** The task at the other end has no dates, so the link is left out of scheduling. */
  readonly unscheduled?: boolean;
}

/** A project time drawn over every row of the timeline: a line at `at`, or a band from `at` to `end`. */
export interface GanttMarker {
  readonly at: Minute;
  /** A band's end. At or before `at`, the marker is a line at `at`. */
  readonly end?: Minute;
  /** Text shown beside the marker. */
  readonly label?: string;
  /** Text read by screen readers only. */
  readonly description?: string;
  /** Added to the marker element's class. */
  readonly className?: string;
}

/** A task as a layer's `render` gets it, in timeline content px. */
export interface GanttLayerTask {
  readonly id: Id;
  /** The drawn bar's box; a milestone's is its diamond. */
  readonly x: number;
  readonly width: number;
  readonly barTop: number;
  readonly barHeight: number;
  readonly rowTop: number;
}

export interface GanttLayerContext {
  /** The layer's element over the whole timeline body. It is pointer-transparent; children opt in with `pointer-events`. */
  readonly el: HTMLElement;
  /** Tasks with a bar in the rows and the horizontal window being drawn, overscan included. */
  readonly tasks: readonly GanttLayerTask[];
  /** The earliest and latest time of that window: at its left and right edge, the other way round in `rtl`. */
  readonly range: { readonly from: Minute; readonly to: Minute };
  xOf(t: Minute): number;
}

/** Name of a built-in timeline layer, `LAYERS` order, bottom to top. */
export type GanttLayerName = 'shading' | 'lines' | 'baselines' | 'slacks' | 'bars' | 'deadlines' | 'edit' | 'links' | 'markers';

/** A consumer-drawn layer of the timeline body. */
export interface GanttLayer {
  /** The built-in layer it sits right above; layers with the same `after` stack in list order. Default `bars`. */
  readonly after?: GanttLayerName;
  /** Called on every timeline paint: the first frame, a scroll past the drawn rows or window, a zoom, a store change. */
  render(ctx: GanttLayerContext): void;
}

/** The rows a user folded, as plain data an app can save. */
export interface CollapsedRows {
  /** The collapsed records, those hidden under another collapsed one included. */
  readonly ids: readonly Id[];
  /** The keys of the collapsed group rows, with `groupBy`. */
  readonly groups?: readonly string[];
}

export interface GanttOptions<R, U = unknown> {
  readonly store: Store<R>;
  readonly fields: GanttFields<R>;
  /** Calendar of tasks without a calendar key, and the one non-working time is shaded from. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /**
   * The resources `fields.assignments` refers to, read once. A task schedules and is drawn on its own calendar and its
   * resources' calendars, intersected, as `autoSchedule` resolves it. Shows a load panel under the timeline: one row per
   * resource, one bucket per bottom-row scale cell, load from the stored dates of the bars. Its height is the CSS
   * variable `--fs-gantt-load-h` (default 160px).
   */
  readonly resources?: GanttResources<U>;
  /**
   * Bars of tasks with no calendar of their own and none from their resources are drawn and dragged on the calendar of
   * their nearest ancestor summary that has one of its own, as `autoSchedule` with `inheritCalendar` schedules them.
   * Default false.
   */
  readonly inheritCalendar?: boolean;
  /** Grid columns of the left pane. */
  readonly columns: readonly ColumnDef<R>[];
  /** The left pane grid's `icons`: replaces its tree toggle, column menu, and sort icons with SVG path data or markup. */
  readonly icons?: GridOptions<R>['icons'];
  /** Column with the tree toggle. Default: the first column. */
  readonly treeColumn?: string;
  readonly headerFilters?: boolean;
  readonly columnState?: ColumnState;
  /** `gridCalculated()` of `flowact/grid`: lets the user make columns out of the others, kept in `ColumnState.calculated`. See `GridOptions.calculatedColumns`. */
  readonly calculatedColumns?: GridOptions<R>['calculatedColumns'];
  /** `gridBands()` of `flowact/grid`: lets the user collapse and move the header bands of the task table. See `GridOptions.bands`. */
  readonly bands?: GridOptions<R>['bands'];
  readonly onColumnStateChange?: (state: ColumnState) => void;
  /**
   * Controlled selection: the Gantt shows these tasks and reports gestures through `onSelectionChange` without
   * applying them; call `setSelection` to apply. Ids it does not hold are not drawn and not reported as a change.
   */
  readonly selection?: readonly Id[];
  /** Fires after every user change to the selection, on the grid rows and on the bars; never from `setSelection`. */
  readonly onSelectionChange?: (change: SelectionChange) => void;
  /**
   * Lets the user choose dependency lines and delete them: a click, a tap, or K on a focused bar chooses one, Ctrl or
   * Cmd with a click adds one, and Delete or the button on the line removes what is chosen. Default false. Deleting
   * needs `predecessors` as a key or a `RecordField`, and a successor that is not read only.
   */
  readonly linkSelection?: boolean;
  /**
   * After the chosen links changed by a gesture, or by an edit that took one away or gave it another id. `ids` are
   * link ids, `<successor id>:<index in its predecessors>`.
   */
  readonly onLinkSelectionChange?: (change: SelectionChange) => void;
  /**
   * Lets the user choose a cell of the load panel (`resources`), which marks the bars of the tasks that book the
   * resource in its period: a click or a tap, or the arrow keys and Enter in the panel. The same cell again or Escape
   * lets it go. Default false.
   */
  readonly loadSelection?: boolean;
  /** After the user chose a load cell or let it go (null), or an edit changed the load or the tasks of the chosen one. */
  readonly onLoadSelectionChange?: (change: LoadSelection | null) => void;
  /**
   * Keeps an open parent, and the parents and groups it is in, at the top of both panes while its rows scroll under it.
   * The end of its branch pushes it away. Default false.
   */
  readonly stickyParents?: boolean;
  /**
   * The rows collapsed at creation, as `getCollapsed` gave them. Every other branch is open, and one whose children
   * the store does not hold yet (`connection`) loads them. Changed with `setCollapsed`.
   */
  readonly collapsed?: CollapsedRows;
  /** Fires after the user collapses or expands a row, with every collapsed row; never from a method of the Gantt. */
  readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
  /**
   * The user asked to open a task: a double click or Ctrl/Cmd+Enter on a bar (`part` `item`) or on its grid row
   * (`part` `row`), once per gesture, a task with no dates included. `preventDefault()` in the handler stops what the
   * Gantt itself does with that gesture (the split on a double click, the cell editor, a branch toggle); without the
   * handler nothing changes. Read when the Gantt is created.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asked for a menu on a task, with the `part` of `onOpen`: a right click, a long press lifted in place, or
   * Shift+F10 or the menu key on the focused bar or grid cell. The app draws its own at `x`, `y` (client pixels).
   * `preventDefault()` on `event` stops the built-in menu. Whether it is set is read when the Gantt is created.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
  /**
   * Fills the task detail dialog, which F2 on a bar, a double click on one (where it does not split a task) and
   * `openEditor` open. Without it those gestures do what they did before, so the dialog is opt-in and its code stays
   * out of a bundle that does not pass one. `taskEditor` from this package is one form, and `taskSections` one with
   * sections for assignments, links and the calendar; an app's own factory
   * replaces the body of the dialog, never its title, buttons, Escape, focus or save. Read when the Gantt is created.
   */
  readonly editor?: TaskEditorFactory<R>;
  /** Accessible name of the task grid. */
  readonly label?: string;
  /** px, default 32 times `--fs-density` on the container at creation, rounded. */
  readonly rowHeight?: number;
  /** Name of the initial level in `zoomLevels`; RangeError at creation if none has it. Default `day`, or else the first level. */
  readonly zoom?: string;
  /**
   * Default `ZOOM_LEVELS` from `@flowact/timeline`, finest first, without its `quarter` level on a calendar
   * (`calendarSystem` or the locale's) whose months are not always 1 to 12. A level that calendar cannot draw, such as
   * a quarter row there, throws RangeError at creation.
   */
  readonly zoomLevels?: readonly ZoomLevel[];
  /**
   * The user zoomed with `+`, `=`, `-` or Ctrl and the wheel, so an app that draws its own zoom control can follow.
   * Called once per level the zoom lands on, never from `setZoom`, `zoomIn` or `zoomOut`, and never at an end of
   * `zoomLevels`, where the zoom does not move.
   */
  readonly onZoomChange?: (zoom: string) => void;
  /**
   * The text of a header cell in place of the Gantt's own, for a project week or a sprint: called with the cell's unit,
   * its start and end, and the text it would show. Undefined keeps that text. The output writes the same.
   */
  readonly scaleText?: (cell: ScaleTextCell) => string | undefined;
  /**
   * The month the fiscal year starts with, 1 January to 12 December. Quarter and year cells follow it, in the header, in
   * what a drag snaps to, and in the output, and name the two years they span: `2026/27 Q1`. Default 1. Past 1 it takes the
   * Gregorian calendar only and throws RangeError with another.
   */
  readonly fiscalYearStart?: number;
  /** First day of a week cell, and of a row in the task grid's date grid (`dateGrid`): 0 Sunday to 6 Saturday. Default 1, Monday. */
  readonly weekStart?: number;
  /**
   * Adds a date grid to the task grid's date and date-and-time cell editors: pass `dateGrid` from `@flowact/time-editor`.
   * The grid shows `locale`, `calendarSystem` and `weekStart`. Default: none, so its code is left out of a bundle that does not import it.
   */
  readonly dateGrid?: TimeEditorOptions['dateGrid'];
  /**
   * Shows the date and time inputs of the task grid's cell editors and `taskEditor` as sections of the suite's own, the same in every browser: pass
   * `segmentedInput` from `@flowact/time-editor`. They follow `locale`, `hourCycle` and `calendarSystem`.
   * Default: the browser's own inputs, so its code is left out of a bundle that does not import it.
   */
  readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
  /** Draws the bottom-row cells with no working minute on `calendar` zero wide. Dates and scheduling stay the same. */
  readonly hideNonWorking?: boolean;
  /** Initial left pane width, px. Default: the columns' widths, 400 at most. */
  readonly gridWidth?: number;
  /**
   * Highlights critical tasks and links. `true` counts the tasks with no slack, `{ slack: 480 }` those with that many
   * work minutes or less, and `'longest-path'` the chains of links that set the project's end, whatever slack a
   * constraint leaves them.
   */
  readonly critical?: boolean | CriticalMeasure;
  /**
   * A bar's color, as a group gives a scheduler event one: an item color name (`--fs-item-<color>`) or any CSS color,
   * undefined for the theme's. It is the bar's line color and the body is a tint of it, and it reaches the bar's
   * border, its progress fill, a split task's segments, a milestone's diamond, a summary's bracket, a rollup mark, and
   * the export scene. With `time.critical: 'outline'` a critical bar keeps it; `'color'` fills over it.
   */
  readonly barColor?: (record: R) => string | undefined;
  /** Draws the content of every bar, in place of the empty bar. */
  readonly barContent?: BarContentFactory<R>;
  /**
   * Draws a description box for the bar the pointer rests on or the keyboard focuses, in the Gantt's own popover. Off
   * without it, and then nothing changes, the bars' `title` attribute and accessible names included. A touch opens no
   * box: a 0.5 s press picks the task up.
   */
  readonly tooltip?: TooltipFactory<GanttTooltipContext<R>>;
  /** Draws each task's free slack after its bar. */
  readonly slack?: boolean;
  /**
   * Shows constraints: a mark at each dated constraint's date in its row, in the `deadlines` layer, pointing the way it
   * holds the task (`data-side` `after`, `before`, `fixed`), and `data-conflict` on the bars the scheduling pass reports
   * in conflict. Bar names say both (`BarInfo.constraint`, `BarInfo.conflict`). The scale covers the dates. Default false.
   */
  readonly constraints?: boolean;
  /**
   * What the app knows about a predecessor whose record the store does not hold. The option is how the app fills
   * one in; without it such a predecessor is still marked and named by its id.
   *
   * A task waiting for one gets a muted mark in the `deadlines` layer (`.fs-gantt-unloaded`, `data-id` the waiting
   * task) and says so in its bar's accessible name (`BarInfo.unloaded`). An answer with `name` names it there. An
   * answer with `start` and `end` puts the mark at those dates, a muted box in the waiting task's row that the
   * scale covers, instead of `data-mark` at the row's leading edge. An answer with `limit: true` and both dates
   * also joins the Gantt's scheduling pass as a task pinned there, so slack and the critical path count it and a
   * drag putting the waiting task before it is refused. The pass leaves it out of its own answer, so
   * `getSchedule().tasks` holds no id the store does not.
   *
   * `predecessorColumn` shows one only when it is given this option too, and only by a text that reads back as
   * that id alone; see its own `unloaded`.
   *
   * The marks are drawn from a fresh answer, so a redraw shows a name that arrived meanwhile. The schedule is
   * held per store version, so after the answers change call `update({ unloaded })`, with the same function or a
   * new one: the key says the answers moved, and the marks and the pass are both taken again.
   */
  readonly unloaded?: UnloadedReader;
  /**
   * With `scheduler`: a user edit (bar drag, keyboard move, grid row dropped on the timeline, link, segment split or
   * join, grid cell) refused because it pushes tasks past their dated constraints, or puts an edited task past its own,
   * opens an alert dialog (`role="alertdialog"`) after the refusal. Its choices remove those constraints or move their
   * dates to where the edit puts the tasks, each written with the edit in one transaction (one undo). Cancel, focused,
   * keeps the refusal. A choice `scheduler.preview` still refuses is disabled; with both refused no dialog opens. Default
   * false: the refusal alone.
   */
  readonly conflictChoices?: boolean;
  /** Anchor for the critical path computation. Default: forward from the earliest start. */
  readonly project?: ProjectAnchor;
  /** The current wall time, for the today line. Read again each minute and by `update`. Default: the clock, in `zone`. */
  readonly now?: () => Minute;
  /** `false` hides the today line. Default: true. */
  readonly today?: boolean;
  /**
   * Where the work was last reported, drawn as a line in the marker layer, with the work each bar has done. The scale
   * covers it. Give the same value to `autoSchedule`, as `project` is given to both: the Gantt only draws it and
   * writes nothing. Null, the default, draws none. Changed with `setStatusDate`.
   */
  readonly statusDate?: Minute | null;
  /**
   * The status date of each project (`fields.projectKey`), as `AutoScheduleOptions.statusDates`. Each is drawn over the
   * rows of its project only, and the progress line, the work each bar has done and the schedule behind `critical`,
   * `slack` and `constraints` read it. A project left out takes `statusDate`. Changed with `setStatusDate(at, projectKey)`.
   */
  readonly statusDates?: ReadonlyMap<string | number, Minute>;
  /**
   * Draws a line down `statusDate` that goes out, in the row of each task, to where its work has reached: back in time
   * for a task that is behind and on for one that is ahead. Reads `fields.progress`, or the actual dates without it.
   * Default false; draws nothing where there is no status date.
   */
  readonly progressLine?: boolean;
  /**
   * Shades the row of a task by the task's own calendar (`fields.calendar`, or an ancestor's with `inheritCalendar`)
   * instead of the Gantt's `calendar`. Default false, which shades every row by `calendar`.
   */
  readonly rowShading?: boolean;
  /**
   * A fixed start and end of the time axis, in minutes, instead of the range the data gives. Each moves out to the
   * edge of its bottom-row cell. A side left out keeps following the data. What lies outside is cut off, on screen and
   * in the output, and no edit widens the axis past a fixed side.
   */
  readonly timeRange?: { readonly from?: Minute; readonly to?: Minute };
  /** Drawn in the same layer as the today marker. The scale covers their times. */
  readonly markers?: readonly GanttMarker[];
  /** Drawn by the caller into elements between the built-in layers. */
  readonly layers?: readonly GanttLayer[];
  /**
   * An alternative schedule shown over the current one and never written: each task in the map gets a bar at its
   * dates in the baseline layer, under its own bar, and the baseline field bars hide while it is set. `Preview.tasks`
   * and `AutoScheduler.planLevel(...).tasks` fit as they are. The scale covers its dates. Changed with `setAlternative`.
   */
  readonly alternative?: ReadonlyMap<Id, { readonly start: Minute; readonly end: Minute }> | null;
  /**
   * The baselines drawn under every bar, top to bottom in list order; the first is the active one, whose dates
   * `BarInfo.baselineStart` and `baselineEnd` hold. An entry without a `key` is the `fields.baselineStart` and
   * `baselineEnd` pair, one with a key an entry of `fields.baselines`. Left out, the pair alone is drawn and
   * `fields.baselines` is never read, as before this option existed; an empty list draws none. A row draws at most
   * `floor((rowHeight - 4) / 6)` of them, four in a 32 px row, and the bars shrink to make room; the rest are left to
   * the bar names. The scale covers their dates. Changed with `setBaselines`.
   */
  readonly baselines?: readonly GanttBaseline[];
  /**
   * The zone dates are shown, computed and written in, for time fields. Default: the runtime's zone. A project several
   * people edit should fix it to the project's zone, so everyone sees and writes the same wall clock.
   */
  readonly zone?: string;
  /**
   * BCP 47 locale of the scale header text and of the task grid's date and time cells (`time` and `date` columns
   * without a `format`). Given this, `hourCycle`, or `calendarSystem`, those show `Intl` text (`Nov 2026`, `8 AM`);
   * otherwise numeric text (`2026-11`, `08`) and ISO 8601 cells. Screen text only: stored values, copied and pasted
   * cells, and accessible names (`messages`) stay as they are. Default: the runtime's locale once one of the three is given.
   */
  readonly locale?: string;
  /** 12- or 24-hour time in that text. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /**
   * `Intl` calendar id such as `persian` or `japanese`: the calendar of that text, and where month, quarter and year
   * scale cells start (`@flowact/data` `bucketStart`), so a drag that snaps to them snaps there. Dates stay
   * Gregorian wall times. Default: the locale's (`fa-IR` `persian`), for the cells and the text, once `locale` or
   * `hourCycle` is given; Gregorian otherwise.
   */
  readonly calendarSystem?: string;
  /**
   * Writes work lengths as one unit with a decimal fraction (`formatDecimalDuration`): `'d'` days (`1.5d`), `'h'` hours
   * (`12h`). Applies to the cells of work `duration` columns without their own `format`, a day being the column's
   * `workDay`, and to the accessible names and live texts, a day being `GanttOptions.workDay`. The values, the cell editor (which
   * opens on `1d 4h` and reads `1.5d` too) and column aggregates stay as they are. The unit letter is the one of
   * `messages.units` on screen and the English one in copied and exported cells. Default: unit parts (`1d 4h`).
   */
  readonly decimalDuration?: 'd' | 'h';
  /**
   * The work day the accessible names and live texts count a work length's `d` with, and the task detail dialog's
   * length field its `d` and `w`: with `{ hoursPerDay: 6, daysPerWeek: 5 }` a bar of 360 work minutes is `1d` and not
   * `6h`. Give it the length of your calendar's day; it is not read from `calendar`, whose days can differ. A grid
   * column keeps its own `workDay`. Default: 8 hours and 5 days, and in the dialog the duration column's.
   */
  readonly workDay?: WorkDay;
  /** Replaces some or all of `DEFAULT_MESSAGES`, and of `DEFAULT_TOTAL_MESSAGES` with `totals`, `DEFAULT_OVERVIEW_MESSAGES` with `overview` and `DEFAULT_JUMP_MESSAGES` with `barJumps`. */
  readonly messages?: Partial<GanttMessages & GanttTotalMessages & GanttOverviewMessages & GanttJumpMessages>;
  /** Replaces some or all of the task grid's messages, `DEFAULT_MESSAGES` of `@flowact/grid`. A cell edit the scheduler refuses shows `messages.refused`, not `writeFailed`. */
  readonly gridMessages?: GridOptions<R>['messages'];
  /**
   * Replaces some or all of the texts of the task grid's time cell editors (`@flowact/time-editor` `DEFAULT_MESSAGES`).
   * Without `units` they take `messages.units`; `units` here without `messages.units` gives the Gantt's texts the same letters.
   */
  readonly timeEditorMessages?: GridOptions<R>['timeEditorMessages'];
  /**
   * Which tasks may be edited. `true` locks the whole Gantt, a function locks the tasks it answers true for. A locked
   * task draws no resize, link or progress handle, no gesture moves, resizes, splits, joins, links or reparents it,
   * and its grid cells take no editor, paste, fill or clear; a keyboard attempt says `messages.readOnly`. It is still
   * selected, opened, copied and exported. `true` also turns off the input row and Ctrl/Cmd+Z, which a function does
   * not: undo rewinds the store's own history, and the Gantt cannot tell whether a step of it touched a locked task.
   */
  readonly readOnly?: ReadOnly<R>;
  /**
   * Whether the task may take the dates a drag or a keyboard step would give it, asked with the snapped range. False
   * marks the bar refused while the drag runs and refuses the drop, saying `messages.cannotDrop`. Asked only when the
   * range changes, not on every pointer move. Row drags, which change a task's parent and not its dates, do not ask.
   */
  readonly canDrop?: (drop: DropQuery<R>) => boolean;
  /**
   * Takes an element of the app dragged in from outside, one `dragSource` of `@flowact/dom` watches. Returns the record
   * for `data` at the place `to` and `row`, or null for something that cannot go there. Store nothing in it: it is
   * asked for each place the drag comes over, and the Gantt writes the start, the parent and the place among the rows
   * into the last answer and stores that one, in one undo step. A record the store already holds, returned as it is,
   * moves instead. Over the task grid the place has no dates and the record keeps its own, or none. A record without a
   * length gets the item's `duration`, in work minutes here, or `defaultDuration`. `canDrop`, `readOnly` and the
   * scheduler are asked as for any drop.
   */
  readonly dropIn?: (drop: GanttDropIn) => R | null;
  /**
   * Shows where a drag would move the other tasks, and refuses a drop the scheduler would refuse. An `autoSchedule`
   * scheduler on the same store fits; so does anything with its `preview`, sync or async (a worker's copy of it).
   */
  readonly scheduler?: GanttPreviewer<R>;
  /**
   * Where a summary with its own start and end draws its bar. `'rollup'` spans its descendants, so it follows a child
   * edit. `'stored'` draws its stored dates, for summaries a server computes or `autoSchedule` rewrites when an edit
   * moves its children. Default: `'stored'` with `scheduler`, `'rollup'` without.
   */
  readonly summaryDates?: 'stored' | 'rollup';
  /**
   * Work minutes a task with no dates, no duration and no end gets when its grid row is dropped on the timeline or a
   * grid edit gives it a start: written to `fields.duration`, or as the end when only `end` is mapped. Default 480.
   */
  readonly defaultDuration?: number;
  /**
   * Groups rows by these levels, as the Grid's `query.groupBy`. Each group row draws the span of its dated
   * tasks as a band that is not dragged or linked; grid row drag is off while grouped. Never written.
   */
  readonly groupBy?: readonly GroupLevel<R>[];
  /**
   * Turns on the input row under the last task. The cells one grid gesture commits there are written by their
   * columns into an empty object, and `create` gets that object: the typed fields alone, no dates made up. It returns the
   * record to add, with its id and any defaults, or null to add nothing. Off when `readOnly` is `true` or `groupBy` is set.
   */
  readonly create?: (values: Partial<R>) => R | null;
  /**
   * Rows of totals under the chart, one value per day, week or month of the scale: pass `ganttTotals` from this package
   * with a label and a function per row. They count the tasks the filters leave, follow the zoom, and are the last rows
   * of the table for a screen reader and the arrow keys. `ganttScene` draws them and `ganttTotalsSheet` writes them.
   * Without it the code stays out of the bundle. Read when the Gantt is created; `update()` counts every value again.
   */
  readonly totals?: GanttTotals<R>;
  /**
   * A strip over the chart with the whole plan small in it, and a box around the part on the screen to drag, resize, or
   * move by key: pass `ganttOverview` from this package. It marks the tasks the app picks and draws bars from a function.
   * A resize is a zoom, as `fit` is one. Without it the code stays out of the bundle. Read when the Gantt is created;
   * `update()` draws the strip again.
   */
  readonly overview?: GanttOverview<R>;
  /**
   * A button at the edge of the timeline in each row whose bar is out of view, which goes to the bar, and Alt+G for the
   * row with the focus: pass `ganttBarJumps` from this package. Without it the code stays out of the bundle. Read when
   * the Gantt is created.
   */
  readonly barJumps?: GanttBarJumps;
  /**
   * Keeps what `barContent` draws in the part of a bar that is in view while the timeline scrolls, as the labels of the
   * scale are kept. The content is then as wide as what is in it, not as the bar. Default false.
   */
  readonly stickyContent?: boolean;
  /**
   * Copy, cut and paste of whole tasks: pass `taskClipboard` from this package. Ctrl/Cmd+C, X and V then act on the
   * focused bar or the selected tasks, with everything under them and the links between them, and `copyTasks`,
   * `pasteTasks` and `duplicateTasks` do the same from a menu. Without it the code stays out of the bundle, and the
   * task table copies and pastes cell text alone. Read when the Gantt is created.
   */
  readonly clipboard?: TaskClipboard<R>;
  /**
   * The record a paste of `clipboard` adds for a copied one: `{ ...task, id: <a new id> }`, with what a copy should
   * not keep, such as an assignment or the progress, taken out. The Gantt then writes its parent and the links to the
   * other pasted tasks into it, and drops the rest. Null for one task pastes none. Without it only a cut pastes.
   */
  readonly createCopy?: (task: R) => R | null;
  /**
   * Branch loading, with `fields.hasUnloadedChildren`, `fields.parent` and a provider with `loadRows`. A record
   * whose flag is true starts collapsed, over a row that says its subtasks are loading. Expanding it asks
   * `connection.rows` for the filter `parent: { kind: 'set', values: [id] }`, every page, and once it arrived never asks
   * again; after a failure the next expand asks again. Children not loaded are in no schedule, load, critical path or WBS code.
   */
  readonly connection?: Connection<R>;
}

/** What `dropIn` is given: a `DropIn` with the place among the rows. */
export interface GanttDropIn extends DropIn {
  /**
   * The task under the pointer and where the record goes: before it, after it, or into it as its first child. Null for
   * last at the top level: with no task to point at, while the grid is sorted or grouped, and from the `dropIn` method.
   */
  readonly row: { readonly id: Id; readonly place: RowPlace } | null;
}

export interface GanttPreviewer<R> {
  preview(write: (draft: Pick<Draft<R>, 'get' | 'update'>) => void): Preview | PromiseLike<Preview>;
}

/**
 * The options `Gantt.update` changes on a Gantt already on screen. A key the object leaves out keeps the value the
 * Gantt has; a key set to `undefined` reads as the option's default, as creation does. So a caller that holds the
 * whole set may pass it on every change, and one that holds a single option may pass that key alone.
 */
export type GanttUpdate<R = unknown> = {
  readonly [K in 'critical' | 'slack' | 'constraints' | 'unloaded' | 'conflictChoices' | 'hideNonWorking' | 'progressLine' | 'statusDates' | 'rowShading' | 'timeRange' | 'linkSelection' | 'loadSelection' | 'readOnly' | 'today' | 'project']?: GanttOptions<R>[K] | undefined;
};

export interface Gantt<R = unknown> {
  /**
   * Applies `next` and draws the Gantt again, keeping its scroll, selection, collapsed rows, focus and an open cell
   * editor. With no argument it only draws again, which is what an app whose `barColor` or `barContent` now answers
   * differently needs. Several calls in one frame cost one draw.
   */
  update(next?: GanttUpdate<R>): void;
  /** Zooms to the named level, keeping the time at `clientX` (default: the timeline's center) where it is. */
  setZoom(name: string, clientX?: number): void;
  zoomIn(clientX?: number): void;
  zoomOut(clientX?: number): void;
  getZoom(): string;
  /**
   * Shows these tasks, or without `ids` every dated one, across the whole timeline: takes the finest zoom level they fit
   * at and widens its cells to fill the pane, or narrows the last level's where even that is too wide. `getZoom` then
   * names that level, and the next zoom leaves the fitted width. With `ids` the first of them in the rows comes into
   * view. A fixed `timeRange` cuts what lies outside it. False, and nothing moves, when none of them has dates there.
   * It does not follow a later resize or edit: call it again.
   */
  fit(ids?: readonly Id[]): boolean;
  setCollapsed(id: Id, collapsed: boolean): void;
  /** Shows exactly these rows collapsed, from `getCollapsed` or saved data. Ids the Gantt does not hold are kept. */
  setCollapsed(rows: CollapsedRows): void;
  isCollapsed(id: Id): boolean;
  /** Every collapsed row, as plain data for `collapsed` or `setCollapsed`. */
  getCollapsed(): CollapsedRows;
  /** Collapses every branch and group. */
  collapseAll(): void;
  /** Expands every branch and group. A branch whose children the store does not hold stays collapsed and loads nothing. */
  expandAll(): void;
  /** Scrolls the task's bar into view and focuses it. False when the task has no visible row or no dates. */
  focusBar(id: Id): boolean;
  /** Scrolls the row of this task, and the start of its bar, into view. Focus stays. False when no row shows the task. */
  scrollToRecord(id: Id): boolean;
  /**
   * Opens the task detail dialog of `id`, the only way in for a task with no dates and no bar, and says whether it
   * opened. False without an `editor`, with one already open, during a drag or a conflict question, for a task the
   * store does not hold, and for one the app locked.
   */
  openEditor(id: Id): boolean;
  /**
   * Takes `item` as a drop from outside does, without a drag, on today when the timeline reaches it, else on the first
   * date in view: with an `editor` it opens the task detail dialog on the record `dropIn` returns, and Save writes it;
   * without one it writes the record at once and focuses its bar. An app calls it from the click or the Enter key of
   * the element it drags. False, and nothing happens, without `dropIn`, with a dialog open, during a drag, or when the
   * record is refused.
   */
  dropIn(item: DragItem): boolean;
  /**
   * Copies tasks as Ctrl/Cmd+C does, or cuts them as Ctrl/Cmd+X does, for a menu of the app. The system clipboard gets
   * their names and dates where the browser allows it. How many it took, the ones under them included; 0 without `clipboard`.
   */
  copyTasks(copy?: TaskCopy): number;
  /**
   * Pastes the last copy or cut made on this page over the same store, as Ctrl/Cmd+V does, in one undo step: at `at`,
   * else after the focused task, else after the last selected one, else at the end. How many it added or moved; 0
   * without `clipboard` and when it is refused, which the live region says.
   */
  pasteTasks(at?: TaskPlace): number;
  /** Adds a copy of `ids`, the tasks `copyTasks` takes by default, after them, in one undo step, and leaves the clipboard as it is. How many it added. */
  duplicateTasks(ids?: readonly Id[]): number;
  /** Timeline content x of `t`, and its inverse. */
  xOf(t: Minute): number;
  timeAt(x: number): number;
  /** Scrolls the timeline so that `t` is at its left edge, inline start in `rtl`, and holds it inside the scale. */
  scrollToTime(t: Minute): void;
  getColumnState(): ColumnState;
  setColumnState(state: ColumnState): void;
  /** The selected tasks, as the Gantt holds them: what the last `onSelectionChange` reported, or what was applied. */
  getSelection(): readonly Id[];
  /**
   * Shows these tasks as selected, on the grid rows and on the bars, dropping ids the Gantt does not hold and
   * repeats. The last one left becomes the anchor a Shift gesture extends from. Does not fire `onSelectionChange`,
   * and the same ids again change nothing.
   */
  setSelection(ids: readonly Id[]): void;
  /** The ids of the chosen links (`linkSelection`). */
  getLinkSelection(): readonly string[];
  /** Chooses these links; an id no link has is left out. Does not fire `onLinkSelectionChange`. */
  setLinkSelection(ids: readonly string[]): void;
  /** The chosen load cell (`loadSelection`) with its tasks as they are now, or null. */
  getLoadSelection(): LoadSelection | null;
  /**
   * Chooses a period of a resource, a cell of the panel or any other, or null for none. A resource not in `resources`
   * chooses none. Does not fire `onLoadSelectionChange`.
   */
  setLoadSelection(period: Pick<LoadSelection, 'resource' | 'start' | 'end'> | null): void;
  /**
   * Replaces the status date line (`statusDate`), or with `projectKey` the one of that project (`statusDates`), or
   * clears it with null; the next frame draws it. Writes nothing.
   */
  setStatusDate(at: Minute | null, projectKey?: string | number): void;
  /** Replaces the markers; the next frame draws them. */
  setMarkers(markers: readonly GanttMarker[]): void;
  /** Replaces the layers; an element is kept by list position, and one past the new list's end is removed. */
  setLayers(layers: readonly GanttLayer[]): void;
  /**
   * Replaces the alternative schedule (`alternative`), or clears it with null, and announces it. A store change does not
   * clear it: the caller does, when the dates it was computed from change.
   */
  setAlternative(tasks: ReadonlyMap<Id, { readonly start: Minute; readonly end: Minute }> | null): void;
  /**
   * Replaces the baselines drawn (`baselines`), or goes back to the `baselineStart` and `baselineEnd` pair alone with
   * undefined. A list equal to the one shown, entry by entry, changes nothing, so a wrapper that builds a new array on
   * every render keeps the scroll, the focus and an open cell editor.
   */
  setBaselines(list: readonly GanttBaseline[] | undefined): void;
  /**
   * Draws the bars, the shading, `hideNonWorking`, the load and the critical path on these calendars, as
   * `AutoScheduler.setCalendars` and its undo and redo hand them to `onCalendarsChange`. The scheduler owns the dates:
   * this writes no record and makes no undo step. Columns that count work minutes follow it (`CalendarColumn`). A set
   * equal in contents to the one in force changes nothing, so a wrapper that builds a new `WorkCalendar` on every
   * render keeps the scroll, the focus and an open cell editor. An edit being dragged is cancelled.
   */
  setCalendars(next: ScheduleCalendars): void;
  /**
   * The schedule of the store as it stands, the one pass the Gantt runs for `critical`, `slack` and `constraints`:
   * each task's dates, `totalSlack` and `freeSlack`, early and late dates, the cause that placed it and whether it is
   * critical, plus the whole plan's `start`, `finish`, `criticalLinks` and `conflicts`, each naming the bound it
   * violates and the bound that wins. Null when the store holds no dated task, and `ok: false` with the cycles when
   * the links run in a circle. Reading it writes nothing. The result is held until the store changes, so a grid
   * column may call it for every cell; the first call after a change runs the pass. Hand it to `pertGraph` as its
   * `result` for one source and the same numbers in both views.
   *
   * A column that reads it is blank on the first paint, which runs before `createGantt` returns. Call it once after
   * that and the Gantt draws the grid again whenever a later pass changes the schedule.
   */
  getSchedule(): ScheduleResult<Id, string> | null;
  /**
   * Runs a full scheduling pass over the store and writes the dates of every record it places elsewhere, in one store
   * transaction (one undo), and announces how many changed. Other edits rewrite only what they move, so records that
   * disagree with the schedule, such as dates a server sent, change only through this. Returns the number of records
   * the transaction changed: 0 when nothing differs, when the Gantt is read-only, or when the scheduler refuses.
   */
  recalculate(): number;
  destroy(): void;
}

/** The grid row under a branch whose children have not arrived, in the grid source only. */
class Pending {
  readonly parent: Id;
  constructor(parent: Id) {
    this.parent = parent;
  }
}

/** Paint order of the timeline body, bottom to top. Each layer is one element; later layers draw over earlier ones. */
const LAYERS = ['shading', 'lines', 'baselines', 'slacks', 'bars', 'deadlines', 'edit', 'links', 'markers'] as const satisfies readonly GanttLayerName[];
type LayerName = (typeof LAYERS)[number];

/** Horizontal overscan: a wheel step on either axis is 400 px. */
const X_OVERSCAN_PX = 400;
/** The horizontal window moves in steps this wide, so small scrolls do not repaint. */
const X_CHUNK_PX = 200;
/**
 * How far past either end of the body a mark may still be placed: a milestone's half diamond at x 0, a badge past
 * the last day. Under the cap nothing is cut.
 */
const OFF_BODY_PX = 64;
/** Minimum height of one scale header row. */
const SCALE_ROW_PX = 24;
/** What `fit` leaves free at each side: room for a milestone's half diamond and a link's stub. */
const FIT_PAD_PX = 24;
const SPLITTER_PX = 6;
const SPLITTER_STEP_PX = 16;
const MIN_PANE_PX = 80;
/** A marker's line width, and a range marker's end line width. */
const MARKER_START_PX = 2;
const MARKER_END_PX = 1;
/** Width of a bar's resize zone at each end. */
const EDGE_PX = 6;
/** Diameter of the link handles at a hovered bar's ends. */
const HANDLE_PX = 10;
/** Side of a link handle, the progress grip, and a bar's resize zone under a coarse pointer: a target a finger hits. */
const COARSE_PX = 24;
/** The pointer within this many px of a timeline edge scrolls it during a drag. */
const AUTO_SCROLL_PX = 32;
const AUTO_SCROLL_MAX_PX = 20;
/** Pointer travel before a press on a grid row becomes a row drag. */
const ROW_DRAG_PX = 4;
/** Gap between the end of one scheduler preview and the start of the next. */
const PREVIEW_GAP_MS = 100;

// The summary rule follows `[data-critical]`, so a critical summary keeps its band, tinted by `--_s`. A critical bar's
// progress is its own red darkened, not the progress color over red: one hue per bar.
const STYLE = `
.fs-gantt{display:grid;grid-template-columns:var(--fs-gantt-left) ${SPLITTER_PX}px minmax(0,1fr);height:100%;width:100%;overflow:hidden;background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));font-family:var(--fs-font);letter-spacing:var(--fs-letter-spacing)}
.fs-gantt-left{position:relative;overflow:hidden;min-width:0;background:linear-gradient(var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5)),var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5))) top/100% var(--fs-gantt-pad) no-repeat}
.fs-gantt-gridbox{position:absolute;inset-inline-start:0;top:var(--fs-gantt-pad);bottom:0;width:calc(100% + var(--fs-gantt-sb,0px))}
.fs-gantt-left .fs-grid{overflow:scroll}
.fs-gantt-split{cursor:col-resize;background:var(--fs-grid-line,var(--fs-border,#e4e4e7));touch-action:none}
.fs-gantt-split:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:calc(-1 * var(--fs-focus-width,2px))}
.fs-gantt-right{position:relative;overflow:scroll;min-width:0;contain:strict}
.fs-gantt-scale{position:sticky;top:0;z-index:${LAYERS.length + 1};height:var(--fs-gantt-head);width:var(--fs-gantt-w);background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5));color:var(--fs-muted-fg,#475569);font-size:calc(12px * var(--fs-text-scale,1));font-variant-numeric:tabular-nums;user-select:none}
.fs-gantt-cell[data-upper]{color:var(--fs-grid-fg,var(--fs-fg,#1f2328));font-weight:600}
.fs-gantt-cell{position:absolute;box-sizing:border-box;padding:0 4px;overflow:clip;white-space:nowrap;border-inline-start:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));border-bottom:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-gantt-cell>span{position:sticky;inset-inline-start:5px}
/* A drag over the text of \`barContent\` and the marker labels would select it. */
.fs-gantt-body{position:relative;width:var(--fs-gantt-w);-webkit-user-select:none;user-select:none}
.fs-gantt-layer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}
.fs-gantt-layer>*{position:absolute;box-sizing:border-box}
.fs-gantt-rows{left:0;width:100%}
.fs-gantt-rows>*{position:absolute;box-sizing:border-box}
.fs-gantt-stuck{position:sticky;top:var(--fs-gantt-head);height:0}
.fs-gantt-stuck>div{position:absolute;left:0;width:100%;box-sizing:border-box;overflow:clip;background:var(--fs-grid-bg,var(--fs-bg,#fff));border-bottom:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-gantt-stuck>div>*{position:absolute;box-sizing:border-box}
.fs-gantt-off{text-decoration:line-through}
.fs-gantt-new,.fs-gantt-more{color:var(--fs-gantt-new,var(--fs-muted-fg,#475569));font-style:italic}
.fs-gantt-fixed .fs-gantt-body{overflow:clip}
.fs-gantt-rowbase{left:0;width:100%;background:var(--fs-grid-bg,var(--fs-bg,#fff))}
.fs-gantt-shade{top:0;height:100%;background:var(--fs-gantt-shade,var(--fs-time-nonworking,#f4f4f5));background-image:var(--fs-time-nonworking-pattern,none)}
.fs-gantt-vline{top:0;height:100%;border-left:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-gantt[dir=rtl] .fs-gantt-vline{margin-left:-1px}
.fs-gantt-actual{height:4px;pointer-events:none;border-radius:var(--fs-radius-sm,2px);background:var(--fs-gantt-actual,var(--fs-time-actual,#15803d))}
.fs-gantt-actual[data-actual=finished]{border-radius:0;clip-path:polygon(0 0,100% 0,calc(100% - 4px) 100%,0 100%)}
.fs-gantt[dir=rtl] .fs-gantt-actual[data-actual=finished]{clip-path:polygon(0 0,100% 0,100% 100%,4px 100%)}
.fs-gantt-status{top:0;height:100%;width:var(--fs-gantt-status-width,2px);margin-left:calc(var(--fs-gantt-status-width,2px) / -2);background:var(--fs-gantt-status,var(--fs-time-status,#7c3aed))}
@media (forced-colors:active){.fs-gantt-actual{background:Highlight;forced-color-adjust:none}.fs-gantt-status{background:CanvasText;forced-color-adjust:none}}
.fs-gantt-baseline{height:4px;opacity:var(--fs-time-baseline-opacity,1);background:var(--fs-gantt-baseline,var(--fs-time-baseline,#f59e0b));border-radius:var(--fs-radius-sm,2px)}
.fs-gantt-baseline[data-dim]{opacity:calc(var(--fs-time-baseline-opacity,1) * ${BASELINE_DIM})}
.fs-gantt-baseline[data-alt]{background:var(--fs-gantt-alternative,var(--fs-info,#0d9488))}
.fs-gantt-slack{height:2px;border-top:2px var(--fs-time-slack-style,solid) var(--fs-gantt-slack,var(--fs-time-slack,#64748b))}
.fs-gantt-deadline{width:2px;margin-left:-1px;background:var(--fs-gantt-deadline,var(--fs-danger,#b91c1c))}
.fs-gantt-constraint{--_c:var(--fs-gantt-constraint,var(--fs-muted-fg,#475569));width:2px;margin-left:-1px;background:var(--_c)}
.fs-gantt-constraint::before{content:'';position:absolute;top:0;left:2px;width:5px;height:8px;background:var(--_c);clip-path:polygon(0 0,100% 50%,0 100%)}
.fs-gantt-constraint[data-side=before]::before{left:-5px;clip-path:polygon(100% 0,0 50%,100% 100%)}
.fs-gantt-constraint[data-side=fixed]::before{left:-3px;width:8px;height:100%;box-sizing:border-box;border-block:2px solid var(--_c);background:none;clip-path:none}
.fs-gantt[dir=rtl] .fs-gantt-constraint{transform:scaleX(-1)}
.fs-gantt-unloaded{--_u:var(--fs-gantt-unloaded,var(--fs-muted-fg,#475569));border:1px dashed var(--_u);border-radius:3px;background:color-mix(in srgb,var(--_u) 12%,transparent);opacity:.8}
.fs-gantt-unloaded[data-mark]{width:6px;border-style:solid;border-width:0 0 0 3px;border-radius:0;background:none}
.fs-gantt-bar{pointer-events:auto;border-radius:var(--fs-radius-event,4px);background:var(--fs-gantt-bar,var(--fs-primary,#60a5fa));border:1px solid var(--fs-gantt-bar-line,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));overflow:hidden}
/* \`barColor\`: the bar's line color, as an event's is in the scheduler and the timeline view, with the body a tint of
   it over the page. One property per bar, and these rules carry it to every part the bar is drawn from. */
.fs-gantt [data-color]{--fs-gantt-bar:color-mix(in srgb,var(--fs-gantt-color) var(--fs-gantt-bar-mix,38%),var(--fs-grid-bg,var(--fs-bg,#fff)));--fs-gantt-bar-line:var(--fs-gantt-color);--fs-gantt-milestone:var(--fs-gantt-color);--fs-gantt-summary:var(--fs-gantt-color);--fs-gantt-rollup:var(--fs-gantt-color);--fs-gantt-progress:var(--fs-gantt-color)}
.fs-gantt [data-color]>.fs-gantt-progress{opacity:1}
.fs-gantt [data-color][data-kind=summary]>.fs-gantt-progress{opacity:.45}
.fs-gantt-content{position:absolute;pointer-events:none;z-index:1;inset:0;display:flex;align-items:center;gap:4px;padding:0 4px;overflow:hidden;font-size:calc(11px * var(--fs-text-scale,1));white-space:nowrap}
/* \`barContent\` on a bar the theme filled: the page text reads at about 3:1 on the accent, so it takes the accent's
   own foreground. Two bars keep the page text, which already reads on them: a split task's bar is a line with gaps
   the text crosses, and a \`barColor\` body is a tint of the app's color over the page. An app's own color wins: the
   element this colors is the one \`barContent\` is handed. */
.fs-gantt-bar:not([data-split]):not([data-color])>.fs-gantt-content{color:var(--fs-on-primary,var(--fs-grid-bg,var(--fs-bg,#fff)))}
/* A split task's bar is a line under its segments, and a milestone's is turned a quarter: its content is neither. */
.fs-gantt-bar[data-kind=milestone]>.fs-gantt-content{transform:rotate(-45deg)}
.fs-gantt-bar[data-kind=milestone]{border-radius:var(--fs-radius-check,4px);transform:rotate(45deg);background:var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed));border-color:var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed));overflow:visible}
.fs-gantt-bar[data-single=end]:not([data-kind=milestone]){border-radius:var(--fs-radius-event,4px) 0 0 var(--fs-radius-event,4px);border-width:var(--_bw,1px) 3px var(--_bw,1px) 0;--_g:linear-gradient(to right,transparent,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));background:var(--_g)}
.fs-gantt-bar[data-single=start]{border-radius:0 var(--fs-radius-event,4px) var(--fs-radius-event,4px) 0;border-width:var(--_bw,1px) 0 var(--_bw,1px) 3px;--_g:linear-gradient(to left,transparent,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));background:var(--_g)}
.fs-gantt[dir=rtl] .fs-gantt-bar[data-single=end]:not([data-kind=milestone]){border-radius:0 var(--fs-radius-event,4px) var(--fs-radius-event,4px) 0;border-width:var(--_bw,1px) 0 var(--_bw,1px) 3px;--_g:linear-gradient(to left,transparent,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));background:var(--_g)}
.fs-gantt[dir=rtl] .fs-gantt-bar[data-single=start]{border-radius:var(--fs-radius-event,4px) 0 0 var(--fs-radius-event,4px);border-width:var(--_bw,1px) 3px var(--_bw,1px) 0;--_g:linear-gradient(to right,transparent,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));background:var(--_g)}
.fs-gantt{--_cf:var(--fs-gantt-critical-bg,var(--fs-time-critical-fill,var(--fs-time-critical,#fca5a5)))}
.fs-gantt-bar,.fs-gantt-segment{--_cl:none;--_bw:1px}
/* The critical fill is a layer over the bar's own background, so time.critical 'outline', which makes it
   transparent, leaves a bar the color its app gave it and marks it with the thicker border instead. */
.fs-gantt-bar[data-critical],.fs-gantt-bar[data-critical]~.fs-gantt-segment{--_cl:linear-gradient(var(--_cf),var(--_cf))}
.fs-gantt-bar[data-critical]{--_bw:var(--fs-time-critical-width,1px);border-color:var(--fs-gantt-critical,var(--fs-time-critical,#dc2626));border-width:var(--_bw);background-image:var(--_cl),var(--_g,none)}
.fs-gantt-bar[data-kind=summary]{--_s:var(--fs-gantt-summary,var(--fs-muted-fg,#334155));--_sb:calc(1px + 2 * var(--_bw,1px));--_sc:calc(2 * var(--_bw,1px));border:0;border-radius:0;background:linear-gradient(var(--_s),var(--_s)) left bottom/100% var(--_sb) no-repeat,linear-gradient(var(--_s),var(--_s)) left bottom/var(--_sc) 100% no-repeat,linear-gradient(var(--_s),var(--_s)) right bottom/var(--_sc) 100% no-repeat}
.fs-gantt-bar[data-kind=summary]>.fs-gantt-progress{border-radius:0}
.fs-gantt-bar[data-critical][data-kind=milestone]{--_cf:var(--fs-time-critical-fill,var(--fs-gantt-critical,var(--fs-time-critical,#dc2626)));background-color:var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed));background-image:var(--_cl)}
.fs-gantt-bar[data-critical][data-kind=summary]{--_s:var(--fs-gantt-critical,var(--fs-time-critical,#dc2626))}
.fs-gantt-bar[data-cut],.fs-gantt-bar[data-cut]~.fs-gantt-segment{opacity:.5}
.fs-gantt-bar[data-inactive],.fs-gantt-bar[data-inactive]~.fs-gantt-segment{--_x:var(--fs-gantt-inactive,var(--fs-fg,#1f2328));--_h:repeating-linear-gradient(-45deg,var(--_x) 0 1.5px,transparent 1.5px 6px);filter:opacity(.4)}
.fs-gantt-bar[data-inactive]:not([data-split]),.fs-gantt-bar[data-inactive]~.fs-gantt-segment,.fs-gantt .fs-gantt-bar[data-inactive][data-single]:not([data-split]){background-image:var(--_h),var(--_cl),var(--_g,none)}
.fs-gantt-bar[data-inactive][data-kind=summary]{background:var(--_h),linear-gradient(var(--_s),var(--_s)) left bottom/100% var(--_sb) no-repeat,linear-gradient(var(--_s),var(--_s)) left bottom/var(--_sc) 100% no-repeat,linear-gradient(var(--_s),var(--_s)) right bottom/var(--_sc) 100% no-repeat}
.fs-gantt-bar[data-late]{box-shadow:inset 0 -3px 0 var(--fs-gantt-deadline,var(--fs-danger,#b91c1c))}
.fs-gantt-bar[data-selected]{box-shadow:0 0 0 2px var(--fs-grid-focus,var(--fs-selection-line,#2563eb))}
.fs-gantt-bar[data-selected][data-late]{box-shadow:inset 0 -3px 0 var(--fs-gantt-deadline,var(--fs-danger,#b91c1c)),0 0 0 2px var(--fs-grid-focus,var(--fs-selection-line,#2563eb))}
.fs-gantt-group{position:absolute;pointer-events:none;height:6px;border-radius:var(--fs-radius-sm,3px);background:var(--fs-gantt-group,var(--fs-border-strong,#9ca3af))}
.fs-gantt-rollup{pointer-events:auto;cursor:grab;z-index:1;border-radius:var(--fs-radius-event,4px);background:var(--fs-gantt-rollup,var(--fs-primary,#93c5fd));border:1px solid var(--fs-gantt-bar-line,var(--fs-accent,#2563eb))}
.fs-gantt-rollup[data-selected]{box-shadow:0 0 0 2px var(--fs-grid-focus,var(--fs-selection-line,#2563eb))}
.fs-gantt-rollup[data-kind=milestone]{border-radius:var(--fs-radius-check,4px);transform:rotate(45deg);background:var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed));border-color:var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed))}
.fs-gantt-bar[data-conflict]{border:2px solid var(--fs-grid-bg,var(--fs-bg,#fff));outline:2px dashed var(--fs-gantt-critical,var(--fs-time-critical,#dc2626));outline-offset:-2px}
.fs-gantt-bar[data-load],.fs-gantt-rollup[data-load]{outline:2px solid var(--fs-gantt-critical,var(--fs-time-overallocated,#dc2626));outline-offset:2px}
.fs-gantt-bar:focus{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:var(--fs-focus-offset,1px)}
.fs-gantt-sticky .fs-gantt-bar{overflow:clip}
.fs-gantt-sticky .fs-gantt-bar:not([data-kind=milestone])>.fs-gantt-content{position:sticky;box-sizing:border-box;width:max-content;max-width:100%;height:100%}
.fs-gantt-sticky .fs-gantt-bar[data-kind=summary]:not([data-color])>.fs-gantt-content{color:var(--fs-grid-fg,var(--fs-fg,#1f2328))}
.fs-gantt-progress{position:absolute;pointer-events:none;inset-inline-start:0;top:0;bottom:0;border-start-start-radius:calc(var(--fs-radius-event,4px) - 1px);border-end-start-radius:calc(var(--fs-radius-event,4px) - 1px);background:var(--fs-gantt-progress,var(--fs-time-progress,#1d4ed8));background-image:var(--fs-time-progress-pattern,none);opacity:.45}
.fs-gantt-group{left:0;top:0}
.fs-gantt-group>*{position:absolute;box-sizing:border-box}
.fs-gantt-bar[data-split]{border-color:transparent;background:linear-gradient(var(--fs-gantt-bar-line,var(--fs-accent,#2563eb)),var(--fs-gantt-bar-line,var(--fs-accent,#2563eb))) center/100% 2px no-repeat}
.fs-gantt-bar[data-split][data-critical]{border-color:transparent;background:linear-gradient(var(--fs-gantt-critical,var(--fs-time-critical,#dc2626)),var(--fs-gantt-critical,var(--fs-time-critical,#dc2626))) center/100% calc(2 * var(--_bw,1px)) no-repeat}
.fs-gantt-segment{pointer-events:auto;border-radius:var(--fs-radius-event,4px);background:var(--fs-gantt-bar,var(--fs-primary,#60a5fa));border:1px solid var(--fs-gantt-bar-line,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)));overflow:hidden}
.fs-gantt-bar[data-critical]~.fs-gantt-segment{--_bw:var(--fs-time-critical-width,1px);border-color:var(--fs-gantt-critical,var(--fs-time-critical,#dc2626));border-width:var(--_bw);background-image:var(--_cl),var(--_g,none)}
.fs-gantt-segment:focus{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:var(--fs-focus-offset,1px)}
.fs-gantt-links{overflow:hidden}
.fs-gantt-links>svg>g>path{fill:none;stroke:var(--fs-gantt-link,var(--fs-time-dependency,#475569));stroke-width:1.5}
.fs-gantt-critical .fs-gantt-bar:not([data-critical]),.fs-gantt-critical .fs-gantt-bar:not([data-critical])~.fs-gantt-segment,.fs-gantt-critical .fs-gantt-links>svg>g>path:not([data-critical]){opacity:var(--fs-time-noncritical-opacity,1)}
.fs-gantt-links>svg>g>path[data-critical]{stroke:var(--fs-gantt-critical,var(--fs-time-critical,#dc2626))}
.fs-gantt .fs-gantt-links>svg>g>path[data-selected]{stroke:var(--fs-grid-focus,var(--fs-selection-line,#2563eb));stroke-width:3;opacity:1}
.fs-gantt-linkhits{overflow:hidden}
.fs-gantt-linkhits path{fill:none;stroke:transparent;stroke-width:10;pointer-events:stroke;cursor:pointer}
@media (pointer:coarse){.fs-gantt-linkhits path{stroke-width:${COARSE_PX}}}
.fs-gantt-unlink{pointer-events:auto;width:${COARSE_PX}px;height:${COARSE_PX}px;margin:-${COARSE_PX / 2}px 0 0 -${COARSE_PX / 2}px;padding:0;border-radius:50%;border:1px solid var(--fs-grid-focus,var(--fs-selection-line,#2563eb));background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));cursor:pointer}
.fs-gantt-unlink::before,.fs-gantt-unlink::after{content:'';position:absolute;left:50%;top:50%;width:10px;height:2px;margin:-1px 0 0 -5px;background:currentColor;rotate:45deg}
.fs-gantt-unlink::after{rotate:-45deg}
@media (forced-colors:active){.fs-gantt .fs-gantt-links>svg>g>path[data-selected]{stroke:Highlight}.fs-gantt-unlink::before,.fs-gantt-unlink::after{background:ButtonText;forced-color-adjust:none}}
.fs-gantt-progress-line{fill:none;stroke:var(--fs-gantt-progress-line,var(--fs-time-status,#7c3aed));stroke-width:2;stroke-linejoin:round}
@media (forced-colors:active){.fs-gantt-progress-line{stroke:CanvasText}}
.fs-gantt-today-band{top:0;height:100%;background:var(--fs-time-today-band,transparent)}
.fs-gantt-today{top:0;height:100%;width:var(--fs-time-today-width,2px);margin-left:calc(var(--fs-time-today-width,2px) / -2);background:var(--fs-gantt-today,var(--fs-time-today,#ea580c))}
@media (forced-colors:active){.fs-gantt-today{background:Highlight;forced-color-adjust:none}.fs-gantt-deadline{background:CanvasText;forced-color-adjust:none}.fs-gantt-baseline,.fs-gantt-baseline[data-alt],.fs-gantt-group{background:GrayText;forced-color-adjust:none}.fs-gantt-shade{background:repeating-linear-gradient(-45deg,GrayText 0 1px,transparent 1px 8px);forced-color-adjust:none}.fs-gantt-today-band{background:none}}
.fs-gantt-marker{top:0;height:100%;margin-left:-1px;border-inline-start:${MARKER_START_PX}px solid var(--fs-gantt-marker,var(--fs-time-marker,#0f766e))}
.fs-gantt-marker[data-range]{background:color-mix(in srgb,var(--fs-gantt-marker,var(--fs-time-marker,#0f766e)) 12%,transparent);border-inline-end:${MARKER_END_PX}px solid var(--fs-gantt-marker,var(--fs-time-marker,#0f766e))}
.fs-gantt[dir=rtl] .fs-gantt-marker[data-range]{margin-left:1px}
.fs-gantt-marker-label{position:sticky;top:calc(var(--fs-gantt-head) + 2px);width:max-content;padding:0 4px;font-size:calc(12px * var(--fs-text-scale,1));line-height:16px;border-start-end-radius:var(--fs-radius-sm,2px);border-end-end-radius:var(--fs-radius-sm,2px);background:var(--fs-gantt-marker,var(--fs-time-marker,#0f766e));color:var(--fs-gantt-marker-fg,var(--fs-on-info,#fff))}
.fs-gantt-desc{display:none}
dialog.fs-gantt-ask{max-width:calc(100vw - 32px);margin:auto;color:var(--fs-fg,inherit);font:inherit;font-size:calc(14px * var(--fs-text-scale,1))}
dialog.fs-gantt-ask:not([open]){display:none}
.fs-gantt-ask::backdrop{background:rgb(0 0 0/.24)}
.fs-gantt-ask :is(h2,p){margin:0}
.fs-gantt-ask .fs-dialog-foot{flex-direction:column;align-items:stretch}
dialog.fs-gantt-editor{max-width:calc(100vw - 32px);min-width:min(320px,calc(100vw - 32px));margin:auto;color:var(--fs-fg,inherit);font:inherit;font-size:calc(14px * var(--fs-text-scale,1))}
dialog.fs-gantt-editor:not([open]){display:none}
.fs-gantt-editor::backdrop{background:rgb(0 0 0/.24)}
.fs-gantt-editor :is(h2,p){margin:0}
.fs-gantt-editor form,.fs-gantt-fields{display:grid;gap:12px}
.fs-gantt-field{display:grid;gap:4px}
.fs-gantt-time-fields{display:grid;gap:12px}
.fs-gantt-editor [role=alert]{color:var(--fs-gantt-critical,var(--fs-danger,#dc2626))}
.fs-gantt-editor [role=alert]:empty{display:none}
.fs-gantt-live,.fs-gantt-marker-desc{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
/* No touch-action on the bars, the marks, or the rows: a finger scrolls both panes, and only the long press (holdPan) takes its moves. */
.fs-gantt-bar,.fs-gantt-segment{cursor:grab}
.fs-gantt-bar[data-kind=task]::before,.fs-gantt-bar[data-kind=task]::after,.fs-gantt-segment::before,.fs-gantt-segment::after{content:'';position:absolute;top:0;bottom:0;width:${EDGE_PX}px;cursor:ew-resize;z-index:1}
.fs-gantt-bar[data-kind=task]::before,.fs-gantt-segment::before{left:0}
.fs-gantt-bar[data-kind=task]::after,.fs-gantt-segment::after{right:0}
.fs-gantt-bar[data-single]::before,.fs-gantt-bar[data-single]::after,.fs-gantt-bar[data-split]::before,.fs-gantt-bar[data-split]::after{content:none}
.fs-gantt-readonly .fs-gantt-bar,.fs-gantt-readonly .fs-gantt-segment,.fs-gantt-bar[data-locked],.fs-gantt-bar[data-locked]~.fs-gantt-segment{cursor:default}
.fs-gantt-readonly .fs-gantt-rollup,.fs-gantt-rollup[data-locked]{cursor:default}
.fs-gantt-readonly .fs-gantt-bar::before,.fs-gantt-readonly .fs-gantt-bar::after,.fs-gantt-readonly .fs-gantt-segment::before,.fs-gantt-readonly .fs-gantt-segment::after,.fs-gantt-bar[data-locked]::before,.fs-gantt-bar[data-locked]::after,.fs-gantt-bar[data-locked]~.fs-gantt-segment::before,.fs-gantt-bar[data-locked]~.fs-gantt-segment::after{content:none}
.fs-gantt-bar[data-editing]{outline:var(--fs-focus-width,2px) dashed var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:var(--fs-focus-offset,1px)}
.fs-gantt-bar[data-refused]{border-style:dashed;cursor:not-allowed;border-color:var(--fs-gantt-critical,var(--fs-danger,#dc2626));outline-color:var(--fs-gantt-critical,var(--fs-danger,#dc2626))}
.fs-gantt-ghost{border:1px dashed var(--fs-gantt-bar-line,var(--fs-accent,#2563eb));background:color-mix(in srgb,var(--fs-gantt-bar,var(--fs-primary,#60a5fa)) 25%,transparent);border-radius:var(--fs-radius-event,4px)}
.fs-gantt-ghost[data-kind=milestone]{transform:rotate(45deg);border-radius:var(--fs-radius-check,4px)}
.fs-gantt[dir=rtl] .fs-gantt-badge{translate:-100% 0}
.fs-gantt-badge{white-space:nowrap;font-size:calc(12px * var(--fs-text-scale,1));line-height:18px;padding:0 6px;border-radius:var(--fs-radius-pill,9px);background:var(--fs-gantt-badge-bg,var(--fs-fg,#1e293b));color:var(--fs-gantt-badge-fg,var(--fs-bg,#fff))}
.fs-gantt-badge[data-refused]{background:var(--fs-gantt-critical,var(--fs-danger,#dc2626))}
.fs-gantt-handle{pointer-events:auto;width:${HANDLE_PX}px;height:${HANDLE_PX}px;border-radius:50%;background:var(--fs-grid-bg,var(--fs-bg,#fff));border:2px solid var(--fs-gantt-bar-line,var(--fs-accent,#2563eb));cursor:crosshair}
.fs-gantt-grip{pointer-events:auto;z-index:2;width:${HANDLE_PX}px;height:${HANDLE_PX / 2}px;margin-left:-${HANDLE_PX / 2}px;background:var(--fs-gantt-progress,var(--fs-time-progress,#1d4ed8));clip-path:polygon(50% 0,100% 100%,0 100%);cursor:ew-resize}
/* A finger needs 24 px targets (placeHandles reads the same query). The grip's square is centred on the bar's bottom
   edge, half of it below the bar, and draws its arrow with borders, which a square clip-path would cut away. */
@media (pointer:coarse){.fs-gantt-bar[data-kind=task]::before,.fs-gantt-bar[data-kind=task]::after,.fs-gantt-segment::before,.fs-gantt-segment::after{width:min(${COARSE_PX}px,33.33%)}
.fs-gantt-handle{width:${COARSE_PX}px;height:${COARSE_PX}px}
.fs-gantt-grip{width:${COARSE_PX}px;height:${COARSE_PX}px;margin-left:-${COARSE_PX / 2}px;background:none;clip-path:none}
.fs-gantt-grip::before{content:'';position:absolute;left:50%;bottom:50%;translate:-50% 0;border-left:${HANDLE_PX / 2}px solid transparent;border-right:${HANDLE_PX / 2}px solid transparent;border-bottom:${HANDLE_PX / 2}px solid var(--fs-gantt-progress,var(--fs-time-progress,#1d4ed8))}}
.fs-gantt-drop{position:absolute;left:0;right:0;z-index:3;pointer-events:none;border-top:2px solid var(--fs-grid-focus,var(--fs-time-drop,#2563eb))}
.fs-gantt-drop[data-place=into]{border:2px solid var(--fs-grid-focus,var(--fs-time-drop,#2563eb));background:color-mix(in srgb,var(--fs-grid-focus,var(--fs-time-drop,#2563eb)) 10%,transparent)}
.fs-gantt-drop[data-refused]{border-color:var(--fs-gantt-critical,var(--fs-danger,#dc2626))}
.fs-gantt-rowdrag{user-select:none;cursor:grabbing}
.fs-gantt-draft{fill:none;stroke:var(--fs-gantt-link,var(--fs-time-dependency,#475569));stroke-width:1.5;stroke-dasharray:4 3}
.fs-gantt-has-load{grid-template-rows:minmax(0,1fr) var(--fs-gantt-load-h,160px)}
.fs-gantt-has-load .fs-gantt-split{grid-row:1/3}
.fs-gantt-names,.fs-gantt-load{grid-row:2;position:relative;border-top:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7))}
.fs-gantt-names{grid-column:1;overflow:hidden;font-size:calc(12px * var(--fs-text-scale,1))}
.fs-gantt-load{grid-column:3;overflow:hidden scroll;contain:strict}
.fs-gantt-namesbody{position:relative}
.fs-gantt-loadbody{position:relative;width:var(--fs-gantt-w)}
.fs-gantt-name{position:absolute;left:0;right:0;box-sizing:border-box;padding:0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
.fs-gantt[dir=rtl] .fs-gantt-name{text-align:right}
.fs-gantt-bucket{position:absolute;box-sizing:border-box;border-inline-start:1px solid var(--fs-grid-bg,var(--fs-bg,#fff));background:linear-gradient(to top,var(--fs-gantt-load,var(--fs-primary,#60a5fa)) var(--fs-load),var(--fs-gantt-capacity,var(--fs-muted,#e2e8f0)) var(--fs-load))}
.fs-gantt-bucket[data-over]{background:var(--fs-status-pattern,none),var(--fs-gantt-critical,var(--fs-time-overallocated,#dc2626))}
.fs-gantt-bucket[role=button]{cursor:pointer}
.fs-gantt-bucket[data-selected]{border:2px solid var(--fs-grid-fg,var(--fs-fg,#1f2328))}
.fs-gantt-load:focus .fs-gantt-bucket[data-active]{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:1px;z-index:1}
@media (forced-colors:active){.fs-gantt-bar[data-kind=summary],.fs-gantt-bar[data-critical][data-kind=summary]{forced-color-adjust:none;--_s:CanvasText}.fs-gantt-bar[data-inactive],.fs-gantt-bar[data-inactive]~.fs-gantt-segment{forced-color-adjust:none;--_x:CanvasText;--_s:CanvasText;background-color:Canvas;border-color:CanvasText;filter:none}.fs-gantt .fs-gantt-bar[data-inactive][data-single]:not([data-split]){background-image:var(--_h)}.fs-gantt-bar[data-inactive]>*{forced-color-adjust:auto}.fs-gantt-bar[data-selected],.fs-gantt-rollup[data-selected]{border:2px solid Highlight}.fs-gantt-constraint{forced-color-adjust:none;--_c:CanvasText}.fs-gantt-bar[data-conflict]{border-color:Canvas;outline-color:CanvasText}.fs-gantt-bar>.fs-gantt-progress,.fs-gantt-segment>.fs-gantt-progress,.fs-gantt-bar[data-critical]>.fs-gantt-progress,.fs-gantt-bar[data-critical]~.fs-gantt-segment>.fs-gantt-progress,.fs-gantt [data-color]>.fs-gantt-progress{forced-color-adjust:none;background:CanvasText;opacity:.45}}
`;
const SVG_NS = 'http://www.w3.org/2000/svg';
let instances = 0;

/** Keyed element pool for one layer: `take` per frame, then `end` detaches what was not taken. */
interface Pool<E extends Element> {
  take(key: string): E;
  peek(key: string): E | undefined;
  end(): void;
}

/**
 * `lost` gets the focused element an `end` detaches: Firefox and WebKit fire no focusout for it; Chrome does.
 * `free` gets every detached element, so what an app drew in it is torn down before it is used for another record.
 */
function pool<E extends Element>(parent: Element, make: () => E, lost?: (el: Element) => void, free?: (el: E) => void): Pool<E> {
  let live = new Map<string, E>();
  let next = new Map<string, E>();
  const spare: E[] = [];
  return {
    take(key) {
      let el = live.get(key);
      if (el) live.delete(key);
      else el = next.get(key);
      if (!el) {
        el = spare.pop() ?? make();
        parent.append(el);
      }
      next.set(key, el);
      return el;
    },
    peek: (key) => live.get(key),
    end() {
      for (const el of live.values()) {
        const active = activeIn(el);
        el.remove();
        free?.(el);
        spare.push(el);
        if (lost && active && el.contains(active)) lost(active);
      }
      live = next;
      next = new Map();
    },
  };
}

type Box = 'left' | 'top' | 'width' | 'height';
/** Last written px per element; the CSSOM rounds what it reads back, so it cannot tell an unchanged value. */
const written = new WeakMap<Element, Partial<Record<Box, number>>>();
const topOf = (el: Element): number | undefined => written.get(el)?.top;
/** Writes a style only when it changed, so an unchanged bar costs no DOM write. */
function setStyle(el: HTMLElement | SVGElement, prop: Box, px: number): void {
  let w = written.get(el);
  if (!w) written.set(el, (w = {}));
  if (w[prop] === px) return;
  w[prop] = px;
  el.style[prop] = `${px}px`;
}
function setAttr(el: Element, name: string, value: string | null): void {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** A scheduler preview and the edited span it was asked for. */
interface Shown {
  readonly key: string;
  readonly result: Preview;
  /** Other tasks the edit moves. */
  readonly affected: number;
  /** The project finish, when the edit moves it. */
  readonly finish?: { readonly before: Minute; readonly after: Minute };
  /** Badge text: the count, or why the scheduler refuses. */
  readonly text: string;
}

/**
 * One edit in progress. Pointer edits on bars run through `dragStep`; a keyboard move steps it one key at a time. A
 * `row` session drags a grid row to a new place in the tree.
 */
type Session =
  | {
      readonly kind: 'item';
      readonly id: Id;
      readonly via: 'pointer' | 'keyboard';
      readonly bar: TaskSpan['kind'];
      /** A bar with only an end only moves, and writes only its end. */
      readonly single: TaskSpan['single'];
      /** The last edge moved; a keyboard session switches between move and resize-end. */
      mode: ItemDragMode;
      /** Records the edit writes: the task, or a summary and everything under it. */
      readonly members: readonly Id[];
      /**
       * The summary whose rollup marker of this task the pointer holds. The edit is drawn on that row, which
       * stays shown while the task's own row is collapsed.
       */
      readonly marker?: Id;
      readonly from: Span;
      readonly calendar: WorkCalendar;
      /** Pointer drags hold `drag`'s grab: the bar, or for a split task the span `segments.hold` names. */
      drag: DragState<Id>;
      /** The whole span now. */
      at: Span;
      /** A split task's segments as read, what the edit holds of them, and the list it writes; null for any other bar. */
      segments: SegmentDrag | null;
      /** Key (`writeKey`) of the last edit sent to the scheduler. */
      asked: string;
      shown: Shown | null;
    }
  /**
   * A keyboard link keeps the pointer's shape: `side` and `over` are the source and target ends, `over` starting on the
   * source bar itself; `drag` stays idle and `x`, `y` unused.
   */
  | { readonly kind: 'link'; readonly id: Id; readonly via: 'pointer' | 'keyboard'; side: BarSide; drag: DragState<Id>; over: LinkHandle<Id> | null; x: number; y: number }
  | { readonly kind: 'progress'; readonly id: Id; readonly via: 'pointer' | 'keyboard'; readonly from: number; value: number }
  /**
   * `x0`, `y0`: client point of the press; the drag starts past `ROW_DRAG_PX`, so a click still focuses and edits.
   * `asked` and `shown` preview a date drop as an item edit's.
   */
  | { readonly kind: 'row'; readonly id: Id; readonly x0: number; readonly y0: number; moving: boolean; drop: RowDrop | DateDrop | null; asked: string; shown: Shown | null };

type ItemSession = Extract<Session, { kind: 'item' }>;
type RowSession = Extract<Session, { kind: 'row' }>;
/**
 * A split task edit. Each step moves the held span in `base`, the read list `from` at first; a keyboard edit that
 * changes mode goes on from the list it reached, so its steps add up as the bar steps of other tasks do.
 */
interface SegmentDrag {
  readonly from: readonly Segment[];
  readonly base: SegmentWrite;
  /** The whole bar or one segment of `base`. */
  readonly grip: SegmentHold;
  /** Where the held span is: the whole span for a block. It moves on only when the list does, so a segment stopped at its neighbor stays there. */
  readonly held: Span;
  readonly at: SegmentWrite;
}
const whole = (list: readonly Segment[]): Span => ({ start: list[0]!.start, end: list.at(-1)!.end });
const segmentDrag = (list: readonly Segment[], grip: SegmentHold, span: Span): SegmentDrag => ({ from: list, base: { segments: list }, grip, held: grip.kind === 'segment' ? list[grip.index]! : span, at: { segments: list } });
/** What a step in `mode` holds: a whole bar resizes its last or first segment. */
const holdOf = (grip: SegmentHold, mode: ItemDragMode, count: number): SegmentHold =>
  grip.kind === 'segment' || mode === 'move' ? grip : { kind: 'segment', index: mode === 'resize-end' ? count - 1 : 0 };
/** The index in `d.at` of the segment `d.grip` holds, merged or not. */
const heldIndex = (d: SegmentDrag, index: number): number => {
  const read = d.base.from?.[index]?.start ?? index;
  return d.at.from ? d.at.from.findIndex((f) => f.start <= read && read <= f.end) : read;
};
/** `w`, a list made from `base.segments`, with its sources in the read list. */
const fromRead = (base: SegmentWrite, w: SegmentWrite): SegmentWrite => {
  const map = base.from;
  if (!map) return w;
  return { segments: w.segments, from: w.segments.map((_, i) => ({ start: map[w.from?.[i]?.start ?? i]!.start, end: map[w.from?.[i]?.end ?? i]!.end })) };
};
/** A keyboard edit changing to `mode` goes on from the list it reached, holding what `mode` moves of the same bar or segment. */
function rebase(d: SegmentDrag, mode: ItemDragMode): SegmentDrag {
  const list = d.at.segments;
  const grip: SegmentHold = d.grip.kind === 'segment' ? { kind: 'segment', index: heldIndex(d, d.grip.index) } : d.grip;
  const hold = holdOf(grip, mode, list.length);
  return { from: d.from, base: d.at, grip, held: hold.kind === 'segment' ? list[hold.index]! : whole(list), at: d.at };
}
/** Which segment of its task a segment bar is; -1 for any other element. */
const segmentIndex = (el: Element): number => (el.classList.contains('fs-gantt-segment') ? [...el.parentElement!.children].indexOf(el) - 1 : -1);
/** A row with no dates over the timeline: the dates a drop there gives it, drawn as a ghost in its row. */
interface DateDrop {
  readonly kind: 'dates';
  readonly start: Minute;
  readonly end: Minute;
}
/** A row drop target, the content y of its marker, and whether the drop would be refused. */
interface RowDrop {
  readonly kind: 'row';
  readonly target: Id;
  readonly place: RowPlace;
  readonly y: number;
  readonly refused: boolean;
}

/** A place among the rows, and the content y of its marker. */
type RowSpot = Pick<RowDrop, 'target' | 'place' | 'y'>;
/** A record coming in from outside, as it will be written, and where. */
interface Arrival<R> {
  /** The id it is stored under, if it is. */
  readonly id: Id | undefined;
  readonly record: R;
  /** The record the app gave. */
  readonly raw: R;
  readonly at: Span | null;
  readonly row: RowSpot | null;
  /** Why it cannot go there. */
  readonly refused?: string;
  readonly allows: (record: R) => boolean;
  readonly done: (() => void) | undefined;
}

const keyOf = (s: Span): string => `${s.start}:${s.end}`;
/** What an item edit writes, as a key: its span, or a split task's segments. */
const writeKey = (at: Span, segments: readonly Segment[] | undefined): string => (segments ? segments.map(keyOf).join() : keyOf(at));
/** The segments of a pressed split task bar (`.fs-gantt-segment`) let the pointer edit them too. */
const BAR_SELECTOR = '.fs-gantt-bar,.fs-gantt-segment';
/** The lower-case keys that start a keyboard edit of a bar: move, link, progress, split, join. */
const EDIT_KEYS = new Set(['enter', 'p', 's', 'j']);
/** Where the task detail dialog puts what `taskEditor` needs; shared by name, as the grid's `cancelEdit` hook is. */
const EDITOR_PORT: symbol = Symbol.for('flowact.gantt.taskEditor');
/** Keyboard progress steps: an arrow key, and Shift with an arrow key. */
const PROGRESS_STEP = 0.1;
const PROGRESS_FINE_STEP = 0.01;

/** The wall-clock minute now in `zone`. */
function nowMinute(zone: string): Minute {
  return Math.floor(isoDateTime.parse(new Date().toISOString(), zone)!.wall / 60_000) as Minute;
}

export function createGantt<R, U = unknown>(container: HTMLElement, options: GanttOptions<R, U>): Gantt<R> {
  // `update` replaces this object, so every `options.` read below takes the options as they are now. Only the keys of
  // `GanttUpdate` and the function options change: the rest are read into the bindings just below, at creation.
  const { store, fields } = options;
  /** The calendars in force, which `setCalendars` replaces. */
  let { calendar, calendars } = options;
  const localized = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined;
  const locale = options.locale !== undefined ? { locale: options.locale } : {};
  /**
   * Locale, hour cycle and calendar of the scale and grid text. The calendar is also the one of the month, quarter and
   * year cells: `calendarSystem`, or else the locale's default.
   */
  const dates: Omit<DateTextOptions, 'timeZone'> | undefined = localized
    ? { ...locale, ...(options.hourCycle !== undefined && { hourCycle: options.hourCycle }), calendarSystem: options.calendarSystem ?? dateText(locale, { year: 'numeric' }).resolvedOptions().calendar }
    : undefined;
  /** That calendar as timeline takes it: none for Gregorian dates, whose cells start and step as without one. */
  const calendarSystem = dates?.calendarSystem === 'gregory' || dates?.calendarSystem === 'iso8601' ? undefined : dates?.calendarSystem;
  const levels = zoomLevelsOn(options.zoomLevels, calendarSystem, options.fiscalYearStart);
  const cellText = dates ? scaleText(dates, options.messages?.quarter) : scaleLabel;
  const headText = ({ unit, step, fiscalYearStart }: UnitStep, { start, end }: TimeSpan): string => {
    const text = cellText(unit, start, fiscalYearStart);
    return options.scaleText?.({ unit, ...(step && { step }), ...(fiscalYearStart && { fiscalYearStart }), start, end, text }) ?? text;
  };
  const doc = container.ownerDocument;
  adoptStyle(container, STYLE);
  const uid = `fs-gantt-${++instances}`;
  const decimal = options.decimalDuration;
  /** The letters of every work length the Gantt shows, given in either table. */
  const units = options.messages?.units ?? options.timeEditorMessages?.units;
  const dayMinutes = (options.workDay?.hoursPerDay ?? 8) * 60;
  const lengths: LengthText = {
    work: decimal ? (work) => formatDecimalDuration(work, decimal, dayMinutes, units) : (work) => formatWorkDuration(work, dayMinutes, units),
    clock: (m) => formatWorkDuration(m, 24 * 60, units),
  };
  const texts: Required<GanttMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const msg: Required<GanttMessages> = {
    ...texts,
    bar: (b) => texts.bar(b, lengths),
    segment: (s) => texts.segment(s, lengths),
    links: (p, s) => texts.links(p, s, lengths),
    editAt: (b, n, mode) => texts.editAt(b, n, mode, lengths),
    load: (l) => texts.load(l, lengths),
  };
  const weekStart = options.weekStart ?? 1;
  const timeEditorMessages = units || options.timeEditorMessages ? { ...(units && { units }), ...options.timeEditorMessages } : undefined;
  // Limit: density is read once here; a later fs-themechange keeps this height (grid and axes take it at creation).
  const rh = options.rowHeight ?? Math.round(32 * readDensity(container));
  // The task table's header rows, which the chart head covers: a row per `headerBands` level, the column headers, the
  // filter row. The Gantt never calls the grid's `setColumns`, so the count holds for its life.
  const gridHead = options.columns.reduce((n, c) => Math.max(n, c.headerBands?.length ?? 0), 0) + (options.headerFilters ? 2 : 1);
  /** The density `fit` gave the level, in place of its own, until the next zoom. */
  let fitted: number | undefined;
  /** The level on screen. */
  const zoomNow = (): ZoomLevel => (fitted === undefined ? levels[zoomAt]! : { ...levels[zoomAt]!, pxPerDay: fitted });
  let zoomAt = Math.max(0, levels.findIndex((z) => z.name === (options.zoom ?? 'day')));
  if (options.zoom !== undefined && levels[zoomAt]!.name !== options.zoom) throw new RangeError(`unknown zoom level ${options.zoom}`);
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const readToday = (): Minute | null => {
    const { today = true, now } = options;
    if (typeof today !== 'boolean') throw new TypeError('today is true or false: pass the time as now: () => time');
    return today ? (now ? now() : nowMinute(zone)) : null;
  };
  let today = readToday();
  let markers = options.markers ?? [];
  /** Where the work was last reported, drawn as a line and never written. */
  let statusDate: Minute | null = options.statusDate ?? null;
  /** The status date record `id` is measured against, with its project where the date is the project's own. */
  const statusFor = (id: Id | undefined): { readonly at: Minute | null; readonly project?: string | number } => {
    const project = id === undefined || !options.statusDates?.size ? undefined : projectOf(store, reader, id);
    const own = project === undefined ? undefined : options.statusDates!.get(project);
    return own === undefined ? { at: statusDate } : { at: own, project: project! };
  };
  const statusIn = (from: number, to: number): StatusRun[] =>
    options.statusDates?.size ? statusRuns(from, to, (i) => statusFor(idAt(i))) : statusDate === null ? [] : [{ from, to, at: statusDate }];
  /** What the scheduling pass reads of the status dates: nothing without the ones per project. */
  const statusInput = (): Pick<CriticalOptions, 'statusDate' | 'statusDates'> =>
    options.statusDates?.size ? { statusDates: options.statusDates, ...(statusDate !== null && { statusDate }) } : {};
  let layers = options.layers ?? [];
  let alternative = options.alternative ?? null;
  const defaultDuration = options.defaultDuration ?? 480;
  const reader = taskReader(fields, calendar, calendars, zone, options.resources, options.inheritCalendar ? store.get : undefined);
  /** A set of calendars as text, by contents and not by key order, as `AutoScheduler.setCalendars` compares them. */
  const written = (c: ScheduleCalendars): string =>
    JSON.stringify([c.calendar.spec, [...(c.calendars ?? [])].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, v.spec])]);
  /** What the calendars in force say, so `setCalendars` reads a set equal to them as no change. */
  let inForce = written({ calendar, ...(calendars && { calendars }) });
  /**
   * Adds the length a drop gives to `after` when the write from `before` gave a task with no dates its
   * start alone: `defaultDuration` in its duration field, or else as its end. Returns any other write as it is.
   */
  const withLength = (before: R, after: R): R => {
    const { times } = reader;
    const start = times.start(after);
    if (start === undefined || reader.kind(after) !== 'task' || times.start(before) !== undefined || times.end(before) !== undefined) return after;
    if (times.end(after) !== undefined || times.duration(after) !== undefined) return after;
    return times.write(after, fields.duration !== undefined ? { duration: defaultDuration } : { end: reader.calendarOf(after).add(start, defaultDuration) });
  };
  // Links are drawn from any predecessors field; new ones can be written to a key or a RecordField, not a function.
  const linkable = fields.predecessors !== undefined && typeof fields.predecessors !== 'function';
  const pair = fields.baselineStart !== undefined && fields.baselineEnd !== undefined;
  /** The one baseline of a Gantt without the `baselines` option: the date pair, drawn as it was before the option existed. */
  const PAIR: readonly GanttBaseline[] = pair ? [{}] : [];
  const baselineOf = baselineReader(reader, zone);
  let wanted = options.baselines;
  /** True once the `baselines` option has been used: only then is a baseline's height written inline. */
  let sized = wanted !== undefined;
  /** The baselines a row draws, in order: at most as many as the row holds, the rest left to the bar names. */
  let baselines: readonly GanttBaseline[] = (wanted ?? PAIR).slice(0, baselineLimit(rh));
  // Bars sit centered in the row so link routes, which run through row middles, meet them; the baselines sit below.
  let baseH = baselineHeight(baselines.length);
  let barH = baselineBarHeight(rh, baselines.length);
  let barTop = Math.round((rh - barH) / 2);
  let summaryH = Math.max(4, Math.round(barH * 0.6));
  let milestoneSize = Math.round(barH * 0.75);
  /** Recomputes the bar and baseline geometry after `setBaselines`; the next paint writes it. */
  const relayout = (): void => {
    baselines = (wanted ?? PAIR).slice(0, baselineLimit(rh));
    baseH = baselineHeight(baselines.length);
    barH = baselineBarHeight(rh, baselines.length);
    barTop = Math.round((rh - barH) / 2);
    summaryH = Math.max(4, Math.round(barH * 0.6));
    milestoneSize = Math.round(barH * 0.75);
  };

  /**
   * The two lengths a browser will not lay out: the rows, which the task grid and the timeline pane share, and the
   * scale, which the timeline pane holds alone. Each pane gives its scroller `extent` and draws what it holds at
   * `content - offset`, so past the cap the pane holds a window of the content and slides it; under the cap the
   * offset is 0 and every place is the one it always was. The grid owns the row cap: it alone resizes, reads and
   * moves it, and this file reads `offset` and `position` off it and writes `element` to the timeline pane.
   */
  const rowCap = createScrollCap();
  const xCap = createScrollCap();
  /** A content x, and a content y, as the body px it sits at now. */
  const bodyX = (x: number): number => x - xCap.offset;
  const bodyY = (y: number): number => y - rowCap.offset;
  /** Whether the scale, and the rows, are longer than a body may be. Until then no mark is cut: one may go past the end. */
  const longX = (): boolean => scaleWidth(scale) > xCap.extent;
  const longY = (): boolean => rows.rows.length * rh > rowCap.extent;
  /**
   * A content span as the body px it covers. Under the cap that is the span itself, which a drop past the last day
   * takes over the end of the scale. Past the cap the body is a window of the scale, and a span wider than the
   * window, as a summary bar over a hundred years is, is cut to what the body holds: the same pixels are drawn, and
   * a place past the body would lengthen the scrollbar instead. `width` 0 means the body holds none of it.
   */
  const bodySpan = (x: number, width: number): { readonly left: number; readonly width: number } => {
    if (!longX()) return { left: x, width };
    const left = Math.max(bodyX(x), -OFF_BODY_PX);
    return { left, width: Math.max(0, Math.min(bodyX(x + width), xCap.extent + OFF_BODY_PX) - left) };
  };
  /** Whether the body holds content y now. Under the cap it holds every row; past it, the rows of its window. */
  const holdsY = (y: number): boolean => !longY() || (bodyY(y) >= -rh && bodyY(y) <= rowCap.extent);
  /** Whether the body holds the point (x, y) now, for a mark that follows a bar wherever it is. */
  const holds = (x: number, y: number): boolean => holdsY(y) && (!longX() || (bodyX(x) >= -OFF_BODY_PX && bodyX(x) <= xCap.extent + OFF_BODY_PX));
  // The host's direction at creation, pinned so a later change cannot flip the layout under the arrow keys.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  // Arrows follow what the user sees: in `rtl` ArrowLeft leads to the timeline and goes later in time.
  const ltrKey = (key: string): string => (!rtl ? key : key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key);
  const root = doc.createElement('div');
  root.className = 'fs-gantt';
  root.dir = rtl ? 'rtl' : 'ltr';
  root.style.setProperty('--fs-gantt-left', `${options.gridWidth ?? 400}px`);
  const left = doc.createElement('div');
  left.className = 'fs-gantt-left';
  const gridBox = doc.createElement('div');
  gridBox.className = 'fs-gantt-gridbox';
  left.append(gridBox);
  const split = doc.createElement('div');
  split.className = 'fs-gantt-split';
  split.tabIndex = 0;
  split.setAttribute('role', 'separator');
  split.setAttribute('aria-orientation', 'vertical');
  split.setAttribute('aria-label', msg.splitter);
  split.setAttribute('aria-valuemin', String(MIN_PANE_PX));
  const right = doc.createElement('div');
  right.className = 'fs-gantt-right';
  keyArea(right, msg.timeline);
  right.setAttribute('aria-label', options.label ? `${options.label} ${msg.timeline.toLowerCase()}` : msg.timeline);
  const scaleEl = doc.createElement('div');
  scaleEl.className = 'fs-gantt-scale';
  scaleEl.setAttribute('aria-hidden', 'true');
  const body = doc.createElement('div');
  body.className = 'fs-gantt-body';
  const layer = {} as Record<LayerName, HTMLElement>;
  for (const name of LAYERS) {
    const el = doc.createElement('div');
    el.className = `fs-gantt-layer fs-gantt-${name}`;
    el.dataset.layer = name;
    body.append(el);
    layer[name] = el;
  }
  const userLayers: HTMLElement[] = [];
  const mountLayers = (): void => {
    const last = new Map<LayerName, Element>();
    layers.forEach((l, k) => {
      const el = (userLayers[k] ??= doc.createElement('div'));
      el.className = 'fs-gantt-layer';
      const after = l.after ?? 'bars';
      (last.get(after) ?? layer[after]).after(el);
      last.set(after, el);
    });
    for (const el of userLayers.splice(layers.length)) el.remove();
  };
  mountLayers();
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  const defs = doc.createElementNS(SVG_NS, 'defs');
  defs.append(arrowMarker(doc, `${uid}-arrow`, 'var(--fs-gantt-link,var(--fs-time-dependency,#475569))'), arrowMarker(doc, `${uid}-arrow-c`, 'var(--fs-gantt-critical,var(--fs-time-critical,#dc2626))'), arrowMarker(doc, `${uid}-arrow-s`, 'var(--fs-grid-focus,var(--fs-selection-line,#2563eb))'));
  // Two groups, plain first: SVG paints in document order, so a plain link crossing a critical one no longer hides it.
  const plainLinks = doc.createElementNS(SVG_NS, 'g');
  const criticalLinks = doc.createElementNS(SVG_NS, 'g');
  // Out of the groups, whose paths are links.
  const progressPath = doc.createElementNS(SVG_NS, 'path');
  progressPath.setAttribute('class', 'fs-gantt-progress-line');
  svg.append(defs, plainLinks, criticalLinks);
  layer.links.append(svg);
  // Under the bars, so a bar a line crosses keeps every press on it.
  const hitSvg = doc.createElementNS(SVG_NS, 'svg');
  hitSvg.setAttribute('class', 'fs-gantt-linkhits');
  hitSvg.setAttribute('aria-hidden', 'true');
  const unlinkButton = doc.createElement('button');
  unlinkButton.type = 'button';
  unlinkButton.className = 'fs-gantt-unlink';
  // Delete does the same from the bar that holds the focus.
  unlinkButton.tabIndex = -1;
  unlinkButton.setAttribute('aria-label', msg.unlink);
  const descBox = doc.createElement('div');
  descBox.className = 'fs-gantt-desc';
  right.append(scaleEl, body, descBox);
  root.append(left, split, right);
  // The load panel: resource names under the grid, buckets under the timeline. It scrolls rows on its own and follows
  // the timeline's horizontal scroll.
  const loads: LoadRow[] = options.resources ? loadRows(options.resources, calendar, calendars) : [];
  const loadPane = doc.createElement('div');
  const loadBody = doc.createElement('div');
  const namesPane = doc.createElement('div');
  const namesBody = doc.createElement('div');
  if (options.resources) {
    root.classList.add('fs-gantt-has-load');
    namesPane.className = 'fs-gantt-names';
    namesPane.setAttribute('aria-hidden', 'true');
    namesBody.className = 'fs-gantt-namesbody';
    namesPane.append(namesBody);
    loadPane.className = 'fs-gantt-load';
    loadPane.setAttribute('role', 'group');
    loadPane.setAttribute('aria-label', msg.loadPanel);
    // Its buckets take no focus, so the panel itself does, for keyboard scrolling and to name the cell the keys are on.
    loadPane.tabIndex = 0;
    loadBody.className = 'fs-gantt-loadbody';
    loadPane.append(loadBody);
    root.append(namesPane, loadPane);
  }
  dropFirstView(container);
  container.append(root);

  /** The grid's selected rows; the grid owns the selection, so its keys and clicks select tasks too. */
  let selected: ReadonlySet<Id> = new Set();
  /** The app owns the selection: a gesture is reported, not applied, until it calls `setSelection`. */
  const controlled = options.selection !== undefined;
  /** `ids` as a grid selection: without repeats and ids no task has, the last one left as the anchor. */
  const asSelection = (ids: readonly Id[]): GridSelection => {
    const held = [...new Set(ids)].filter((id) => store.has(id));
    return { ...EMPTY_SELECTION, ids: held, anchor: held.at(-1) ?? null };
  };
  const sameSelection = (ids: readonly Id[]): boolean => ids.length === selected.size && ids.every((id) => selected.has(id));
  /**
   * Whether the app locked this task. Read at each use, not once: `readOnly` is an option `update` changes, and a
   * function may answer differently between draws.
   */
  const locked = (id: Id): boolean => {
    const rule = options.readOnly;
    if (typeof rule !== 'function') return rule === true;
    const record = store.get(id);
    return record !== undefined && rule(record);
  };
  /** Whether an edit may run: with no `id`, only whether the whole Gantt is editable. */
  const editable = (id?: Id): boolean => options.readOnly !== true && (id === undefined || !locked(id));
  /**
   * Whether `canDrop` refuses this place for `id`. Asked only when the place changes, so a drag that moves the
   * pointer without moving the bar or crossing into another parent asks nothing, as the scheduler preview does
   * with `asked`. One slot is enough: only one drag runs at a time.
   */
  let dropAsked = '';
  let dropRefused = false;
  const refuses = (id: Id, key: string, to: DropPlace): boolean => {
    const ask = options.canDrop;
    if (!ask) return false;
    if (key !== dropAsked) {
      dropAsked = key;
      const record = store.get(id);
      dropRefused = record !== undefined && !ask({ record, to });
    }
    return dropRefused;
  };
  /** Whether `canDrop` refuses the range `at` would give `id`. A bar moves on its own row, so no `parent`. */
  const refusesDrop = (id: Id, at: Span): boolean => refuses(id, `${String(id)}:${at.start}:${at.end}`, { start: at.start, end: at.end });
  /**
   * Whether `canDrop` refuses `parent` as the new tree parent of `id`, `undefined` meaning the top level. Asked by
   * the row drag and Alt+Arrow, and only when the parent would change: a reorder among siblings writes the order,
   * not the parent, and `DropPlace` has nothing to say about it.
   */
  const refusesParent = (id: Id, parent: Id | undefined): boolean =>
    parent !== parentIdOf(id) && refuses(id, `${String(id)}:parent:${String(parent)}`, { parent: parent ?? null });
  const parentOf = fields.parent === undefined ? undefined : (r: R) => reader.read<Id>(r, fields.parent);
  const unloaded = fields.hasUnloadedChildren;
  const openRows = options.connection?.rows?.bind(options.connection);
  const branching = unloaded !== undefined && openRows !== undefined && parentOf !== undefined;
  const flagged = (r: R | undefined): boolean => r !== undefined && (typeof unloaded === 'function' ? unloaded(r) : reader.read<boolean>(r, unloaded)) === true;
  /** A branch asked for: its window while it loads, then whether its children arrived. Absent until first expanded. */
  const branches = new Map<Id, RowWindow | 'loaded' | 'failed'>();
  const held = new Map<Id, Pending>();
  /** The ids of the `Pending` rows, one under each flagged record whose children have not arrived. */
  const pendingIds = (): Id[] =>
    store.ids().flatMap((parent) => {
      if (branches.get(parent) === 'loaded' || !flagged(store.get(parent))) return [];
      const id = `${uid}-more-${String(parent)}`;
      if (!held.has(id)) held.set(id, new Pending(parent));
      return [id];
    });
  let collapsed: ReadonlySet<Id> = new Set(options.collapsed?.ids ?? (branching ? store.ids().filter((id) => flagged(store.get(id))) : []));
  let collapsedGroups: ReadonlySet<string> = new Set(options.collapsed?.groups);
  /** The branches a `CollapsedRows` opened: their children keep its answer when they arrive, not the folded start. */
  const reopened = new Set<Id>();
  const collapsedRows = (): CollapsedRows => ({ ids: [...collapsed], ...(groupBy && { groups: [...collapsedGroups] }) });
  const groupBy = options.groupBy?.length ? options.groupBy : undefined;
  // A `Pending` row sits under its branch, in its group.
  const gridParent = branching ? (r: R) => (r instanceof Pending ? r.parent : parentOf!(r)) : parentOf;
  const gridGroups = branching ? groupBy?.map((l) => ({ ...l, value: (r: R) => l.value(r instanceof Pending ? (store.get(r.parent) as R) : r) })) : groupBy;
  const baseQuery = (): RowQuery<R> => ({ ...(gridParent && { parent: gridParent }), collapsed, ...(gridGroups && { groupBy: gridGroups, collapsedGroups }) });
  const summaryDates = options.summaryDates ?? (options.scheduler ? 'stored' : 'rollup');
  // The grid draws group rows inside its store listener, before the frame that rereads `spans`, so group spans keep
  // their own staleness, set by every transaction the grid hears.
  let groupSpans = new Map<string, GroupSpan>();
  let groupsStale = true;
  const groupSpanOf = (key: string): GroupSpan | undefined => {
    if (groupsStale && groupBy) {
      groupSpans = readGroupSpans(store, reader, readSpans(store, reader, summaryDates), groupBy);
      groupsStale = false;
    }
    return groupSpans.get(key);
  };
  // The input row is a grid row with no store record: the grid reads it as `blank`, and a gesture's writes to it
  // become one new record. Grouped rows read their group from the record, which the input row cannot write, so it is off.
  // Read at each use, not once: `readOnly` is an option `update` changes, and the input row goes with it. A
  // per-record `readOnly` keeps the row: the record it would make does not exist yet, so no rule of the app locks it.
  const create = (): GanttOptions<R, U>['create'] => (options.readOnly !== true && !groupBy ? options.create : undefined);
  const newRow: Id = `${uid}-new`;
  const blank = {} as R;
  // On whether the Gantt was made with `create`, not on whether it makes the row now, so the grid columns and the
  // source hold their guards for the row while `readOnly` is on and the row is gone.
  const virtual = options.create !== undefined || branching;
  /** Asks for the children of a flagged branch, unless they arrived or are on the way. */
  const expand = (id: Id): void => {
    const b = branches.get(id);
    if ((b && b !== 'failed') || !flagged(store.get(id))) return;
    const win = openRows!({ sort: [], filters: { parent: { kind: 'set', values: [id] } }, zone });
    branches.set(id, win);
    win.subscribe(() => {
      const failed = win.error(win.length - 1) !== undefined;
      if (!win.end && !failed) return;
      win.dispose();
      branches.set(id, failed ? 'failed' : 'loaded');
      grid.setQuery(baseQuery());
      if (failed) announce(msg.branchFailed);
    });
    win.show(0, Infinity);
  };
  const reopen = (id: Id): void => {
    if (!flagged(store.get(id))) return;
    reopened.add(id);
    expand(id);
  };
  // A date cell notes the days off of the calendar the task schedules on, its own and its resources', as a drag snaps to.
  const onTaskCalendar = (editor: EditorFactory<R>): EditorFactory<R> => (ctx) => editor({ ...ctx, time: { ...ctx.time, calendar: reader.calendarOf(ctx.record) } });
  // A grid start cell is the keyboard way to give a task its dates, so a grid gesture takes the drop's
  // length too. It is added once the gesture has written all its cells, so a pasted end or duration wins.
  const gridSource: GridSource<R> = {
    ids: virtual ? () => [...store.ids(), ...(branching ? pendingIds() : []), ...(create() ? [newRow] : [])] : () => store.ids(),
    get: virtual ? (id) => (id === newRow ? blank : (store.get(id) ?? (held.get(id) as R | undefined))) : (id) => store.get(id),
    subscribe: (listener) =>
      store.subscribe((tx) => {
        groupsStale = true;
        // A record that turns up flagged starts collapsed.
        const fold = branching ? tx.changes.filter((c) => flagged(c.after) && !flagged(c.before) && !branches.has(c.id)) : [];
        if (!fold.length) return listener();
        const open = fold.filter((c) => !collapsed.has(c.id) && reopened.has(parentOf!(c.after as R) as Id));
        collapsed = new Set([...collapsed, ...fold.filter((c) => !open.includes(c)).map((c) => c.id)]);
        for (const c of open) reopen(c.id);
        grid.setQuery(baseQuery());
      }),
    transact(write) {
      let typed = blank;
      /** The grid's write on the store's records, with their lengths; the ids it wrote. */
      const cells = (d: Pick<Draft<R>, 'update'>, typing?: (patch: (r: R) => R) => void): Id[] => {
        const before = new Map<Id, R>();
        const ids = new Set<Id>();
        write({
          update(id, patch) {
            if (id === newRow) typing?.(patch);
            else if (store.has(id) && ids.add(id))
              d.update(id, (r) => {
                if (!before.has(id)) before.set(id, r);
                return patch(r);
              });
          },
        });
        for (const [id, r] of before) d.update(id, (after) => withLength(r, after));
        return [...ids];
      };
      // The grid shows the refusal in its cell; with `conflictChoices` a date cell asks as a drop does.
      const edit: Write = (d) => void cells(d);
      const asked = (refusal: Refusal): void => {
        const id = cells({ update() {} })[0];
        // A saved choice closes the cell editor that shows the refusal; a refused one keeps it (grid internal, no public API).
        const close = (grid as unknown as Record<symbol, (() => void) | undefined>)[Symbol.for('flowact.grid.cancelEdit')];
        if (id !== undefined && typed === blank) ask(id, refusal, edit, (changes) => msg.saved(barInfo(id, spans.get(id)!), changes.filter((c) => c.id !== id).length), close);
      };
      const own = ownBreaks(edit);
      if (own) {
        asked(own);
        throw new ScheduleRefusal(own);
      }
      // A cell edit moves successors as a drag does, so it can reach a locked task the same way. The grid reads the
      // thrown message out (`messages.writeFailed`), and a paste or fill that trips it writes none of its cells.
      const pushed = lockPushedBy(edit);
      if (pushed !== undefined) throw new Error(msg.readOnly(nameOf(pushed)));
      let tx: Transaction<R> | null;
      try {
        tx = store.transact((d) => {
          cells(d, (patch) => (typed = patch(typed)));
          // Only the typed fields: no `withLength` length, which would be a date the user did not give. With
          // `readOnly` turned on between the typing and the commit there is no `create` and the row makes nothing.
          const make = create();
          const made = typed === blank || !make ? null : make(typed as Partial<R>);
          if (made) d.add(made);
        });
      } catch (err) {
        if (err instanceof ScheduleRefusal) asked(err.refusal);
        throw err;
      }
      const added = typed === blank ? undefined : tx?.changes.find((c) => c.before === undefined)?.id;
      // The grid moves focus after this returns, to the input row; the new task's row takes it from there.
      if (added !== undefined) queueMicrotask(() => focusCreated(added));
      return tx;
    },
    // A whole-view lock takes the history keys of the task grid too, as it takes the timeline's: nothing on this
    // screen wrote, so there is nothing of its own to rewind. A per-record lock leaves them, because a history step
    // belongs to the store and the Gantt cannot tell whether it touched a locked task.
    undo: () => (editable() ? store.undo() : undefined),
    redo: () => (editable() ? store.redo() : undefined),
    // The input row and the loading rows are no tasks: never selected, and a loading row has nothing to write to.
    ...(virtual && { selectable: (id: Id) => store.has(id) }),
    // What the grid asks before it opens a cell editor and before every pasted, filled or cleared cell.
    editable: (id: Id) => !held.has(id) && editable(id),
  };
  const treeColumn = options.treeColumn ?? options.columns[0]?.id;
  function gridColumn(c: ColumnDef<R>): ColumnDef<R> {
    const day = decimal && c.duration?.basis === 'work' && !c.format ? c.workDay : undefined;
    if (day) {
      const text = (letters?: DurationUnits) => (v: Scalar) => (typeof v === 'number' ? formatDecimalDuration(v, decimal!, day.hoursPerDay * 60, letters) : '');
      // The table letters are screen text, as the grid's own duration cells; copy and export keep the English letters.
      const shown = units && !c.render && !c.mount ? text(units) : undefined;
      return { ...c, format: text(), ...(shown && { render: (el: HTMLElement, v: Scalar) => void (el.textContent = shown(v)) }) };
    }
    const { value, render, format } = c;
    if (!virtual || !value || c.time || c.duration) return c;
    // Null sorts last either way and keeps the input row's empty object out of the consumer's `value`.
    const col = { ...c, value: (r: R) => (r === blank || r instanceof Pending ? null : value(r)) };
    if (c.id !== treeColumn || c.mount) return col;
    return {
      ...col,
      render(el, v, r) {
        el.classList.toggle('fs-gantt-new', r === blank);
        el.classList.toggle('fs-gantt-more', r instanceof Pending);
        if (r === blank) el.textContent = msg.newTask;
        else if (r instanceof Pending) {
          const failed = branches.get(r.parent) === 'failed';
          el.textContent = failed ? msg.branchFailed : msg.branchLoading;
        }
        else if (render) render(el, v, r);
        else el.textContent = format ? format(v, r) : v === null ? '' : String(v);
      },
    };
  }
  /** The tree column strikes through the name of an inactive task, as its bar is hatched. */
  function struck(c: ColumnDef<R>): ColumnDef<R> {
    if (fields.active === undefined || c.id !== treeColumn || c.mount) return c;
    const { render, format } = c;
    return {
      ...c,
      render(el, v, r) {
        if (render) render(el, v, r);
        else el.textContent = format ? format(v, r) : v === null ? '' : String(v);
        el.classList.toggle('fs-gantt-off', r !== blank && !(r instanceof Pending) && !reader.times.active(r, (id) => store.get(id)));
      },
    };
  }
  let stuck: ReturnType<typeof stickyParents> | undefined;
  const grid: PlainGrid<R> = createPlainGrid(gridBox, {
    source: gridSource,
    // `groupBy` alone groups a Gantt, since its group rows draw spans: a state that groups, or a menu item that would, is off.
    columns: options.columns.map((c) => ({ ...(decimal || virtual || fields.active !== undefined ? struck(gridColumn(c)) : c), groupable: false })),
    query: baseQuery(),
    rowHeight: rh,
    // The timeline pane draws the same rows beside the grid's, so the two slide them by the one cap's offset and
    // show the same rows at every scroll position.
    [Symbol.for('flowact.grid.rowCap')]: rowCap,
    ...(options.stickyParents && { [Symbol.for('flowact.grid.sticky')]: (core: Parameters<typeof stickyParents>[0]) => (stuck = stickyParents(core)) }),
    ...(options.totals && { [Symbol.for('flowact.grid.rowsAfter')]: options.totals.rows.length }),
    zone,
    ...dates,
    weekStart,
    ...(options.dateGrid && { dateGrid: options.dateGrid }),
    ...(options.segmentedInput && { segmentedInput: options.segmentedInput }),
    editors: { date: onTaskCalendar(EDITORS.date!), datetime: onTaskCalendar(EDITORS.datetime!) },
    ...(timeEditorMessages && { timeEditorMessages }),
    ...(options.label !== undefined && { label: options.label }),
    ...(options.icons && { icons: options.icons }),
    messages: {
      ...options.gridMessages,
      writeFailed: (err) =>
        err instanceof ScheduleRefusal || err instanceof EditRefused
          ? msg.refused(err.refusal, nameOf)
          : err instanceof OverlapRefusal
            ? overlapText(err)
            : (options.gridMessages?.writeFailed ?? GRID_MESSAGES.writeFailed)(err),
      groupRow(label, row) {
        const text = (options.gridMessages?.groupRow ?? GRID_MESSAGES.groupRow)(label, row);
        const g = groupSpanOf(row.key);
        return g ? `${text} · ${msg.groupDates(...groupText(g))}` : text;
      },
    },
    ...(options.treeColumn !== undefined && { treeColumn: options.treeColumn }),
    ...(options.headerFilters !== undefined && { headerFilters: options.headerFilters }),
    ...(options.columnState !== undefined && { columnState: options.columnState }),
    ...(options.calculatedColumns && { calculatedColumns: options.calculatedColumns }),
    ...(options.bands && { bands: options.bands }),
    onColumnStateChange(state) {
      paint();
      options.onColumnStateChange?.(state);
    },
    rowSelection: true,
    // Controlled, the grid reports a gesture without applying it, so the Gantt passes it on and draws nothing new.
    ...(options.selection !== undefined && { selection: asSelection(options.selection) }),
    onSelectionChange(s) {
      // The Gantt gives the grid no `selectAll: 'query'`, so its selection is an id list; a query selection names none.
      const ids = s.ids ?? [];
      if (!controlled) {
        selected = new Set(ids);
        paint();
      }
      options.onSelectionChange?.({ ids });
    },
    onRowsChange: (next) => followRows(next),
    onQueryChange(q) {
      const next = q.collapsed ?? new Set();
      if (branching) for (const id of collapsed) if (!next.has(id)) expand(id);
      collapsed = next;
      collapsedGroups = q.collapsedGroups ?? new Set();
      paint();
      options.onCollapsedChange?.(collapsedRows());
    },
  });
  const gridEl = gridBox.querySelector<HTMLElement>('.fs-grid')!;
  selected = new Set(grid.getSelection().ids ?? []);
  if (branching && options.collapsed) for (const id of store.ids()) if (!collapsed.has(id)) reopen(id);
  let rows: DerivedRows = grid.getRows();
  const rowAxis = createScrollAxis(fixedAxis(rows.rows.length, rh), ROW_OVERSCAN_PX);
  const rowOf = (id: Id): number => rows.indexOf(id);
  const idAt = (i: number): Id | undefined => {
    const r = rows.rows[i];
    return r?.kind === 'record' && (!virtual || store.has(r.id)) ? r.id : undefined;
  };

  let inactive = readInactive(store, reader);
  let spans = readSpans(store, reader, summaryDates, inactive);
  let rollups = readRollups(store, reader, spans, inactive);
  /** Summary progress of the summaries counted since spans or progress last changed, and which those are. */
  let rolled = new Map<Id, number>();
  let rolledFor = new Set<Id>();
  /** Each record's children, for counting one summary without reading every record. Kept until the tree changes. */
  let kids: Map<Id, Id[]> | undefined;
  /** The summaries the paint now running draws, so one pass counts them together. Cleared outside a paint. */
  let painting: ReadonlySet<Id> | undefined;
  /**
   * One summary's progress, counted once and kept. A paint counts the summaries it draws in one pass; anything else,
   * an export scene or the name of a summary off screen, counts that summary alone. Either way only the tasks under
   * the summaries asked for are read, so a Gantt of 100,000 tasks pays for the handful a redraw shows.
   */
  const rolledOf = (id: Id): number | undefined => {
    if (!rolledFor.has(id)) {
      const wanted = painting?.has(id) ? painting : new Set([id]);
      kids ??= taskChildren(store, reader);
      for (const [k, v] of summaryProgress(store, reader, spans, inactive, { wanted, children: kids })) rolled.set(k, v);
      for (const k of wanted) rolledFor.add(k);
    }
    return rolled.get(id);
  };
  fillLoad(loads, store, reader, spans, inactive);
  let links: GanttLink[] = readLinks(store, reader);
  /** The chosen links by id (`linkSelection`). */
  let chosen = new Map<string, GanttLink>();
  /** The chosen load cell (`loadSelection`) and its tasks, whose bars are marked. */
  let loadChosen: LoadSelection | null = null;
  let loadTasks: ReadonlySet<Id> = new Set();
  const setLoad = (next: LoadSelection | null): void => {
    loadChosen = next;
    loadTasks = new Set(next?.ids);
  };
  /** The load cell the keys are on. */
  let loadAt: { readonly row: number; readonly start: Minute } | undefined;
  /** Predecessors with no record, read with the links. The app is asked afresh each time, so a later answer shows. */
  let waiting = unloadedPredecessors(store, reader);
  const waitsFor = (id: Id): readonly UnloadedInfo[] | undefined =>
    waiting
      .get(id)
      ?.map(({ predecessor: p }) => ({ ...options.unloaded?.(p.source), id: p.source, type: p.type ?? 'FS', lag: p.lag ?? 0, ...(p.lag && p.lagUnit && p.lagUnit !== 'work' && { lagUnit: p.lagUnit }) }));
  let successors = new Map<Id, GanttLink[]>();
  let predecessors = new Map<Id, GanttLink[]>();
  let items!: ItemIndex<Id, Id>;
  let linkIndex!: LinkIndex<GanttLink>;
  /**
   * Every link's route, spread over the whole chart (`routeLinks`) so a run keeps its x as links scroll in and out and
   * the output scene draws the same routes. Dropped when links, spans, rows or the scale change; built at the next paint.
   * A build runs in its own task after the frame that shows the change (on 100,000 links it costs about half a first
   * render), as the engine pass does; until then the links in view are drawn on their routes unspread.
   */
  let routes: Map<GanttLink, number[]> | null = null;
  let routesFrame = 0;
  let routesTimer: ReturnType<typeof setTimeout> | 0 = 0;
  const buildRoutes = (): void => {
    if (routesFrame || routesTimer) return;
    routesFrame = requestAnimationFrame(() => {
      routesFrame = 0;
      routesTimer = setTimeout(() => {
        routesTimer = 0;
        if (destroyed) return;
        routes = routeLinks(links, itemOf, scale, rowAxis.axis);
        paint();
      });
    });
  };
  let critical: { readonly tasks: ReadonlyMap<Id, ScheduledTask<string>>; readonly links: ReadonlySet<string>; readonly conflicts: ReadonlySet<Id> } | null = null;
  const indexEnds = (): void => {
    successors = new Map();
    predecessors = new Map();
    const push = (m: Map<Id, GanttLink[]>, k: Id, l: GanttLink): void => {
      const list = m.get(k);
      if (list) list.push(l);
      else m.set(k, [l]);
    };
    for (const l of links) {
      push(successors, l.source, l);
      push(predecessors, l.target, l);
    }
  };
  /** A link end: links leave and enter a milestone at its diamond's tips, not under it. */
  const itemOf = (id: Id) => {
    const s = spans.get(id);
    const row = rowOf(id);
    return s && row >= 0 ? { start: s.start, end: s.end, row, reach: s.kind === 'milestone' ? milestoneSize * Math.SQRT1_2 : 0 } : undefined;
  };
  const reindexItems = (): void => {
    routes = null;
    items = indexItems<Id, Id>(spans.keys(), { id: (id) => id, start: (id) => spans.get(id)!.start, end: (id) => spans.get(id)!.end, row: rowOf });
  };
  const reindexLinks = (): void => {
    routes = null;
    linkIndex = indexLinks(links, rowOf);
  };
  // The engine pass costs about as much as the rest of a first render on 10,000 tasks, so it runs in its own task
  // after the frame that shows the bars, and the timeline is aria-busy until its marks are drawn. The old marks are
  // dropped meanwhile: after an edit they would name tasks critical, or not, by a schedule the store no longer has.
  let criticalTimer: ReturnType<typeof setTimeout> | 0 = 0;
  let criticalFrame = 0;
  /** The last pass and the store version it read, so `getSchedule` runs one pass per change however often it is called. */
  let schedule: ScheduleResult<Id, string> | null = null;
  let scheduleAt = -1;
  /** An app has read the schedule, so a pass that changes it draws the grid again for the columns built on it. */
  let asked = false;
  /** The store version whose schedule the grid cells were drawn with, so each pass costs at most one more draw. */
  let shownAt = -1;
  const runSchedule = (): void => {
    scheduleAt = store.version;
    // Links are read here and not taken from the drawn ones: the grid hears of a store change first, so a column's
    // `getSchedule` runs this before the Gantt knows its links moved, and the drawn ones follow a frame later.
    const measure = typeof options.critical === 'boolean' ? undefined : options.critical;
    schedule = scheduleStore(store, reader, readLinks(store, reader), { calendar, ...(options.project && { project: options.project }), ...(options.unloaded && { unloaded: options.unloaded }), ...(measure && { critical: measure }), ...statusInput() });
    critical = schedule?.ok ? { tasks: schedule.tasks, links: schedule.criticalLinks, conflicts: new Set(schedule.conflicts.map((c) => c.task)) } : null;
  };
  const computeCritical = (): void => {
    // Calendars change without the store, so the version alone does not say the last pass still holds.
    scheduleAt = -1;
    if (!options.critical && !options.slack && !options.constraints && !asked) return;
    cancelAnimationFrame(criticalFrame);
    clearTimeout(criticalTimer);
    critical = null;
    right.setAttribute('aria-busy', 'true');
    criticalFrame = requestAnimationFrame(() => {
      criticalTimer = setTimeout(() => {
        criticalTimer = 0;
        if (destroyed) return;
        // Not fresh only when `getSchedule` ran the pass meanwhile, which set the marks too.
        if (scheduleAt !== store.version) runSchedule();
        right.removeAttribute('aria-busy');
        paint();
        // The grid drew its cells before this pass, so a column reading `getSchedule` has the schedule before it.
        if (asked && shownAt !== scheduleAt) {
          shownAt = scheduleAt;
          grid.setQuery(baseQuery());
        }
      });
    });
  };
  indexEnds();
  reindexItems();
  reindexLinks();

  let session: Session | null = null;
  let scale!: TimeScale;
  let headH = 0;
  const dateOf = (c: Constraint | undefined): Minute | undefined => (c && 'date' in c ? c.date : undefined);
  /** Whether any actual field is mapped, so what has happened is read and drawn at all. */
  const actuals = fields.actualStart !== undefined || fields.actualEnd !== undefined;
  /**
   * What the record says has happened. A summary's own fields are not read, as the engine does not read them: its
   * children carry what happened. Nothing without an actual field, so a Gantt that maps none reads no record.
   */
  const actualOf = (r: R): Actual | undefined => (actuals && reader.kind(r) !== 'summary' ? reader.times.actual(r) : undefined);
  /** The constraint fields the store maps. */
  const constraintFields = [fields.constraint, fields.secondConstraint].filter((f) => f !== undefined);
  /** Deadline, baseline, actual and shown constraint times of a record, which the scale covers so they can be scrolled to. */
  const markTimes = (r: R): (Minute | undefined)[] => [
    fields.deadline === undefined ? undefined : reader.times.minute(fields.deadline, r, true),
    actualOf(r)?.start,
    actualOf(r)?.end,
    ...baselines.flatMap((b) => {
      const at = baselineOf(r, b);
      return [at?.start, at?.end];
    }),
    ...(options.constraints ? constraintFields.map((f) => dateOf(reader.read<Constraint>(r, f))) : []),
  ];
  /** The earliest and latest deadline, baseline, or marker time, read when the store or the markers change, not on every drag step. */
  let markRange = { lo: Infinity, hi: -Infinity };
  const readMarks = (): void => {
    let lo = Infinity;
    let hi = -Infinity;
    if (fields.deadline !== undefined || baselines.length > 0 || options.constraints || actuals) {
      for (const id of store.ids()) {
        for (const m of markTimes(store.get(id)!)) {
          if (m === undefined) continue;
          lo = Math.min(lo, m);
          hi = Math.max(hi, m);
        }
      }
    }
    // The dates of an unloaded predecessor, so its muted box is inside the scale and can be scrolled to.
    if (options.unloaded) {
      for (const id of waiting.keys()) {
        for (const u of waitsFor(id)!) {
          if (u.start === undefined || u.end === undefined) continue;
          lo = Math.min(lo, u.start);
          hi = Math.max(hi, u.end);
        }
      }
    }
    for (const m of markers) {
      lo = Math.min(lo, m.at);
      hi = Math.max(hi, m.at, m.end ?? m.at);
    }
    for (const at of [statusDate, ...(options.statusDates?.values() ?? [])]) {
      if (at === null) continue;
      lo = Math.min(lo, at);
      hi = Math.max(hi, at);
    }
    for (const a of alternative?.values() ?? []) {
      lo = Math.min(lo, a.start);
      hi = Math.max(hi, a.end);
    }
    markRange = { lo, hi };
  };
  readMarks();
  /**
   * The data range, with deadlines and baselines, padded by two bottom-row cells on each side. A bar dragged past
   * either end widens it after the edit, so the bar never sits where the pane cannot scroll.
   */
  const buildScale = (): void => {
    routes = null;
    const zoom = zoomNow();
    const bottom = zoom.rows.at(-1) ?? { unit: 'day' as const };
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of spans.values()) {
      lo = Math.min(lo, s.start);
      hi = Math.max(hi, s.end);
    }
    lo = Math.min(lo, markRange.lo);
    hi = Math.max(hi, markRange.hi);
    if (session?.kind === 'item') {
      lo = Math.min(lo, session.at.start);
      hi = Math.max(hi, session.at.end);
    }
    if (!(lo <= hi)) lo = hi = today ?? nowMinute(zone);
    const first = addUnits(bottom, unitStart(bottom, lo as Minute, weekStart, calendarSystem), -2, calendarSystem);
    const endCell = unitStart(bottom, hi as Minute, weekStart, calendarSystem);
    const last = addUnits(bottom, endCell === hi ? endCell : addUnits(bottom, endCell, 1, calendarSystem), 2, calendarSystem);
    const { start, end } = fixedRange({ start: first, end: last }, options.timeRange, bottom, weekStart, calendarSystem);
    root.classList.toggle('fs-gantt-fixed', start !== first || end !== last);
    scale = timeScale({ start, end, zoom, weekStart, ...(calendarSystem !== undefined && { calendarSystem }), ...(options.hideNonWorking && { hideNonWorking: calendar }), ...(rtl && { direction: 'rtl' as const }) });
    headH = Math.max(gridHead * rh, zoom.rows.length * SCALE_ROW_PX);
    xCap.resize(scaleWidth(scale), right.clientWidth);
    root.style.setProperty('--fs-gantt-w', `${xCap.extent}px`);
    root.style.setProperty('--fs-gantt-head', `${headH}px`);
    root.style.setProperty('--fs-gantt-pad', `${headH - gridHead * rh}px`);
  };
  buildScale();
  /**
   * The body x the pane is scrolled to. CSSOM `scrollLeft` is 0 at the inline start and negative leftward in `rtl`,
   * where the body sits against the right edge, so its x 0 starts `extent - clientWidth` left of the viewport at
   * `scrollLeft` 0. Only `elementX` and `writeX` read or write `scrollLeft`.
   */
  const elementX = (): number => right.scrollLeft + (rtl ? xCap.extent - right.clientWidth : 0);
  // Rounded: WebKit truncates a fractional scroll position where Chrome rounds, and each zoom step reads it back.
  const writeX = (): void => {
    const want = Math.round(xCap.element - (rtl ? xCap.extent - right.clientWidth : 0));
    // Under a px apart is the browser's own fraction: writing it back at each scroll event would stop a smooth scroll.
    if (Math.abs(right.scrollLeft - want) >= 1) right.scrollLeft = want;
  };
  /** The content x at the left edge of the timeline viewport, and the scroll that puts `x` there. */
  const viewX = (): number => xCap.position;
  const scrollToX = (x: number): void => {
    xCap.go(x);
    writeX();
  };
  /** Moves both panes to content y. The cap holds the one scroll position they share and where it belongs. */
  const scrollToY = (y: number): void => {
    rowCap.go(y);
    if (right.scrollTop !== rowCap.element) right.scrollTop = rowCap.element;
    if (gridEl.scrollTop !== rowCap.element) gridEl.scrollTop = rowCap.element;
  };
  /** The start or the end edge of `e`: the start is its right edge in `rtl`. */
  const edgeX = (e: { readonly x0: number; readonly x1: number }, side: BarSide): number => ((side === 'start') !== rtl ? e.x0 : e.x1);
  /** Scrolls content x `x`, a start or an end edge, to two rows' height inside the pane side that edge faces. */
  const scrollEdgeTo = (x: number, side: BarSide): void => scrollToX((side === 'start') !== rtl ? x - 2 * rh : x - right.clientWidth + 2 * rh);
  /** Rebuilds the scale and keeps what is on screen in place when the origin moves. Returns the content shift in px. */
  const rescale = (): number => {
    const old = scale;
    const view = viewX();
    buildScale();
    // Every time both scales show shifts by the same px, so the shift is taken at the later origin. The old origin
    // alone would count hidden time between the origins as px when the scale starts later.
    const t = Math.max(old.origin, scale.origin);
    const dx = xOf(scale, t) - xOf(old, t);
    if (view + dx !== viewX()) scrollToX(view + dx);
    return dx;
  };

  let xWin = { left: 0, right: 0 };
  let focusId: Id | undefined;
  let activeId: Id | undefined;
  /** A refused edit's reason, shown beside the bar until the next edit starts. */
  /** The item over the Gantt, what it would become there, and the content y of the row it is drawn on. */
  let arriving: { readonly item: DragItem; readonly key: string; readonly at: Arrival<R>; readonly y: number } | null = null;
  let notice: { readonly id: Id; readonly text: string; readonly at?: { readonly x0: number; readonly x1: number; readonly y: number } } | null = null;
  let hoverId: Id | undefined;
  let destroyed = false;
  /** Whether the primary pointer is a finger. The STYLE block reads the same query for the sizes this places. */
  const coarse: Pick<MediaQueryList, 'matches'> = doc.defaultView?.matchMedia('(pointer:coarse)') ?? { matches: false };
  /** Side of a link handle, and twice the grip's offset below the bar's bottom edge. */
  const handlePx = (): number => (coarse.matches ? COARSE_PX : HANDLE_PX);
  /**
   * The bar the link handles and the progress grip sit on. A finger has no hover and cannot aim at a mark it has not
   * asked for, so under a coarse pointer they follow the one selected bar; a mouse keeps them on the bar it is over.
   */
  const handleBar = (): Id | undefined => (coarse.matches ? (selected.size === 1 ? selected.values().next().value : undefined) : hoverId);

  const loadAxis = createScrollAxis(fixedAxis(loads.length, rh), ROW_OVERSCAN_PX);
  const readLoadView = (): boolean => {
    if (!loads.length) return false;
    const r0 = loadAxis.range();
    loadAxis.setViewport(loadPane.clientHeight);
    loadAxis.setScroll(loadPane.scrollTop);
    return loadAxis.range() !== r0;
  };
  const readView = (): boolean => {
    const loadMoved = readLoadView();
    const r0 = rowAxis.range();
    const slid = { x: xCap.offset, y: rowCap.offset };
    xCap.read(elementX());
    // Past the cap the bar is pulled back now and then, under a body that does not move with it.
    writeX();
    rowAxis.setViewport(right.clientHeight - headH);
    rowAxis.setScroll(rowCap.position);
    const sl = viewX();
    const w = scaleWidth(scale);
    const next = {
      left: Math.max(0, Math.floor((sl - X_OVERSCAN_PX) / X_CHUNK_PX) * X_CHUNK_PX),
      right: Math.min(w, Math.ceil((sl + right.clientWidth + X_OVERSCAN_PX) / X_CHUNK_PX) * X_CHUNK_PX),
    };
    // A window that slid moves every drawn place by the same px, so the whole body is drawn again.
    const moved = loadMoved || next.left !== xWin.left || next.right !== xWin.right || rowAxis.range() !== r0 || xCap.offset !== slid.x || rowCap.offset !== slid.y;
    xWin = next;
    return moved;
  };

  // The label sticks to the pane's start edge, past the cell's border and padding, so a cell that starts before the
  // scrolled view keeps its label in view; the cell clips without being a scroll container, which would hold the sticky.
  const headCells = pool(scaleEl, () => {
    const c = doc.createElement('div');
    c.className = 'fs-gantt-cell';
    c.append(doc.createElement('span'));
    return c;
  });
  const div = (cls: string) => () => {
    const el = doc.createElement('div');
    el.className = cls;
    return el;
  };
  const rowLayer = (name: LayerName): HTMLElement => {
    const el = doc.createElement('div');
    el.className = 'fs-gantt-rows';
    el.style.position = 'absolute';
    layer[name].append(el);
    return el;
  };
  const shadeBox = rowLayer('shading');
  const lineBox = rowLayer('lines');
  const markBox = rowLayer('markers');
  lineBox.style.backgroundImage = `linear-gradient(to bottom, transparent ${rh - 1}px, var(--fs-grid-line,var(--fs-border,#e4e4e7)) ${rh - 1}px)`;
  lineBox.style.backgroundSize = `100% ${rh}px`;
  const shades = pool(shadeBox, div('fs-gantt-shade'));
  /** With `rowShading`, over the shades of every row: a row on a calendar of its own, blank and then shaded by it. */
  const rowBox = rowLayer('shading');
  const rowBases = pool(rowBox, div('fs-gantt-rowbase'));
  const rowShades = pool(rowBox, div('fs-gantt-shade'));
  /** The whole day of `today`, over the shades: a preset's `time.today: 'band'` tints it, any other leaves it clear. */
  const todayBand = div('fs-gantt-today-band')();
  todayBand.hidden = true;
  const vlines = pool(lineBox, div('fs-gantt-vline'));
  const marks = pool(markBox, div('fs-gantt-today'));
  // The status date line, with the spoken text a marker's description carries, since nothing on it can be read.
  const statusEls = pool(markBox, () => {
    const el = div('fs-gantt-status')();
    el.append(div('fs-gantt-marker-desc')());
    return el;
  });
  const markerEls = pool(markBox, () => {
    const el = div('fs-gantt-marker')();
    el.append(div('fs-gantt-marker-label')(), div('fs-gantt-marker-desc')());
    return el;
  });
  const baseEls = pool(layer.baselines, div('fs-gantt-baseline'));
  const rollupEls = pool(layer.bars, () => {
    const el = div('fs-gantt-rollup')();
    el.setAttribute('aria-hidden', 'true');
    return el;
  });
  const groupEls = pool(layer.bars, () => {
    const el = div('fs-gantt-group')();
    el.setAttribute('aria-hidden', 'true');
    return el;
  });
  const actualEls = pool(layer.bars, () => {
    const el = div('fs-gantt-actual')();
    el.setAttribute('aria-hidden', 'true');
    return el;
  });
  const slackEls = pool(layer.slacks, div('fs-gantt-slack'));
  const deadlineEls = pool(layer.deadlines, div('fs-gantt-deadline'));
  const constraintEls = pool(layer.deadlines, div('fs-gantt-constraint'));
  const unloadedEls = pool(layer.deadlines, div('fs-gantt-unloaded'));
  let descs = 0;
  const descOf = new WeakMap<Element, HTMLElement>();
  const idOf = new WeakMap<Element, Id>();
  const summaryOf = new WeakMap<Element, Id>();
  const bars = pool(layer.bars, () => {
    const el = doc.createElement('div');
    el.className = 'fs-gantt-bar';
    el.tabIndex = -1;
    el.setAttribute('role', 'button');
    const d = doc.createElement('div');
    d.id = `${uid}-d${descs++}`;
    descBox.append(d);
    el.setAttribute('aria-describedby', d.id);
    descOf.set(el, d);
    return el;
  }, focusLost, (el) => dropContent(el));
  // A split task is a group of its whole bar, which draws the line through the gaps, and one bar per segment over it.
  // A press on a segment edits that segment; the whole bar takes the press only in the gaps, and moves the task.
  const groups = pool(
    layer.bars,
    () => {
      const el = div('fs-gantt-group')();
      el.setAttribute('role', 'group');
      return el;
    },
    focusLost,
    (el) => {
      for (const seg of el.children) dropContent(seg);
    },
  );
  const segmentEl = (): HTMLElement => {
    const el = div('fs-gantt-segment')();
    el.tabIndex = -1;
    el.setAttribute('role', 'button');
    return el;
  };
  /** A bar's progress fill, its first child when it has one; `barContent` draws in an element after it. */
  const progressEl = (el: HTMLElement): HTMLElement | null => {
    const p = el.firstElementChild as HTMLElement | null;
    return p?.classList.contains('fs-gantt-progress') ? p : null;
  };
  const progressOf = (el: HTMLElement): HTMLElement => {
    let p = progressEl(el);
    if (!p) {
      p = doc.createElement('div');
      p.className = 'fs-gantt-progress';
      el.prepend(p);
    }
    return p;
  };
  const ITEM_COLOR = /^[a-z]+$/;
  /** An item color name reads the theme's item color, as a Kanban card label's does; any other value is used as written. */
  const itemColor = (c: string): string => (ITEM_COLOR.test(c) ? `var(--fs-item-${c},${c})` : c);
  /** Writes `barColor` onto one bar, segment, or rollup element; the stylesheet derives every part from it. */
  const colorEl = (el: HTMLElement, record: R): void => {
    const c = options.barColor?.(record);
    const v = c === undefined ? '' : itemColor(c);
    if (el.style.getPropertyValue('--fs-gantt-color') !== v) el.style.setProperty('--fs-gantt-color', v);
    setAttr(el, 'data-color', c === undefined ? null : '');
  };

  /** The content view of a bar or segment element, made by `barContent` while the element shows a task. */
  const contentOf = new Map<HTMLElement, { readonly el: HTMLElement; readonly view: BarContent<R> }>();
  const drawContent = (el: HTMLElement, ctx: BarContentContext<R>): void => {
    let held = contentOf.get(el);
    if (!held) {
      const box = doc.createElement('div');
      box.className = 'fs-gantt-content';
      box.setAttribute('aria-hidden', 'true');
      el.append(box);
      held = { el: box, view: options.barContent!(box, ctx) };
      contentOf.set(el, held);
    }
    held.view.update(ctx);
  };
  /** Drops the content view of an element the pool took back, so a wrapper can unmount what it drew. */
  const dropContent = (el: Element): void => {
    const held = contentOf.get(el as HTMLElement);
    if (!held) return;
    contentOf.delete(el as HTMLElement);
    held.view.destroy();
    held.el.remove();
  };
  const makePath = (): SVGPathElement => doc.createElementNS(SVG_NS, 'path');
  const paths = pool(plainLinks, makePath);
  const critPaths = pool(criticalLinks, makePath);
  const hitPaths = pool(hitSvg, makePath);
  const names = pool(namesBody, () => {
    const el = div('fs-gantt-name')();
    el.dir = 'auto';
    el.style.height = el.style.lineHeight = `${rh}px`;
    return el;
  });
  const buckets = pool(loadBody, div('fs-gantt-bucket'));
  /** The load cell a bucket draws. */
  const cellOf = new WeakMap<Element, { readonly row: number; readonly start: Minute; readonly end: Minute }>();
  /** The load rows in view, one bucket per bottom-row cell in the timeline's horizontal window. */
  const paintLoad = (): void => {
    if (!loads.length) return;
    const range = loadAxis.range();
    const cells = ticks(scale, xWin.left, xWin.right).at(-1)?.cells ?? [];
    const choose = !!options.loadSelection;
    let activeCell: string | null = null;
    for (let i = range.start; i < range.end; i++) {
      const row = loads[i]!;
      const nameEl = names.take(String(i));
      setStyle(nameEl, 'top', i * rh);
      if (nameEl.textContent !== row.name) nameEl.textContent = row.name;
      const values = loadIn(row, cells);
      cells.forEach((c, k) => {
        const { load, available } = values[k]!;
        if (load <= 0 && available <= 0) return;
        const over = overAllocated(load, available);
        const el = buckets.take(`${i}:${c.start}`);
        // The panel's body is as wide as the timeline's and follows its scroll, so a bucket takes the same window.
        setStyle(el, 'left', bodyX(c.x));
        setStyle(el, 'width', c.width);
        setStyle(el, 'top', i * rh + 2);
        setStyle(el, 'height', rh - 4);
        setAttr(el, 'data-resource', String(row.id));
        setAttr(el, 'data-start', String(c.start));
        setAttr(el, 'data-over', over ? '' : null);
        const fill = `${Math.round((available > 0 ? Math.min(1, load / available) : 1) * 1000) / 10}%`;
        if (el.style.getPropertyValue('--fs-load') !== fill) el.style.setProperty('--fs-load', fill);
        setAttr(el, 'aria-label', msg.load({ resource: row.name, start: c.start, end: c.end, load, available, over }));
        cellOf.set(el, { row: i, start: c.start, end: c.end });
        // Chosen by time, so after a zoom the cells of the same days stay marked.
        const on = loadChosen?.resource === row.id && c.start < loadChosen.end && c.end > loadChosen.start;
        const active = choose && loadAt?.row === i && c.start <= loadAt.start && c.end > loadAt.start;
        if (active) activeCell = `${uid}-load-${i}-${c.start}`;
        setAttr(el, 'role', choose ? 'button' : 'img');
        setAttr(el, 'aria-pressed', choose ? String(on) : null);
        setAttr(el, 'data-selected', on ? '' : null);
        setAttr(el, 'data-active', active ? '' : null);
        setAttr(el, 'id', active ? activeCell : null);
      });
    }
    names.end();
    buckets.end();
    setAttr(loadPane, 'aria-activedescendant', activeCell);
  };
  /** The content y of the rows drawn off the window because they stay at the top. */
  let keptY: ReadonlySet<number> = new Set();
  // The parents that stay, over the bars and the links and under the today line: copies of what their rows draw.
  const stuckBox = div('fs-gantt-stuck')();
  stuckBox.setAttribute('aria-hidden', 'true');
  let copied: readonly StuckRow[] = [];
  const copyStuck = (): void => {
    if (!stuck) return;
    copied = stuck.stuckNow();
    stuckBox.replaceChildren(
      ...copied.map(({ row }) => {
        const el = div('')();
        el.dataset.row = String(row);
        el.style.height = `${rh}px`;
        /** Copies those of `from` that were drawn in the row whose top is `top` there, less that top. */
        const copyRow = (from: Iterable<Element>, top: number): void => {
          for (const e of from) {
            // An element carries its own place, or is a split task's group, whose bars do.
            const placed = topOf(e) === undefined ? [...e.children] : [e];
            const at = topOf(placed[0] ?? e);
            if (at === undefined || at < top || at >= top + rh) continue;
            const to = e.cloneNode(true) as HTMLElement;
            placed.forEach((p, k) => ((p === e ? to : (to.children[k] as HTMLElement)).style.top = `${topOf(p)! - top}px`));
            for (const c of [to, ...to.querySelectorAll('[id],[data-id]')]) for (const name of ['id', 'data-id']) c.removeAttribute(name);
            to.inert = true;
            el.append(to);
          }
        };
        const y = bodyY(row * rh);
        el.append(...[...shadeBox.children].map((c) => c.cloneNode()));
        copyRow([...rowBox.children].filter((c) => c !== todayBand), y - topOf(shadeBox)!);
        if (todayBand.parentElement) el.append(todayBand.cloneNode());
        el.append(...[...lineBox.children].map((c) => c.cloneNode()));
        for (const name of ['baselines', 'slacks', 'bars', 'deadlines'] as const) copyRow(layer[name].children, y);
        return el;
      }),
    );
    placeStuck();
  };
  /** Moves the copies with the scroll, and draws again once other rows stay. */
  const placeStuck = (): void => {
    if (!stuck) return;
    const now = stuck.stuckNow();
    if (now.length !== copied.length || now.some((s, d) => s.row !== copied[d]!.row)) return paint();
    now.forEach(({ push }, d) => {
      const el = stuckBox.children[d] as HTMLElement;
      el.style.top = `${d * rh + push}px`;
      el.style.zIndex = String(now.length - d);
    });
  };
  if (stuck) layer.links.after(stuckBox);
  stuckBox.addEventListener('click', (e) => {
    const row = Number((e.target as Element).closest<HTMLElement>('[data-row]')?.dataset.row);
    const id = idAt(row);
    if (session || Number.isNaN(row) || (id !== undefined && focusBar(id))) return;
    bringRow(row);
    readView();
    paint();
  });
  /** Content y `y`, or under a parent that stays the same place in that parent's row. */
  const underStuck = (y: number): number => {
    const at = y - rowCap.position;
    const d = copied.findIndex(({ push }, k) => at >= k * rh + push && at < (k + 1) * rh + push);
    return at < 0 || d < 0 ? y : copied[d]!.row * rh + at - d * rh - copied[d]!.push;
  };
  const ghosts = pool(layer.edit, div('fs-gantt-ghost'));
  const badge = div('fs-gantt-badge')();
  badge.setAttribute('aria-hidden', 'true');
  badge.hidden = true;
  const handles = (['start', 'end'] as const).map((side) => {
    const el = div('fs-gantt-handle')();
    el.dataset.side = side;
    el.hidden = true;
    return el;
  });
  const grip = div('fs-gantt-grip')();
  grip.hidden = true;
  layer.edit.append(badge, ...handles, grip);
  const draft = doc.createElementNS(SVG_NS, 'path');
  draft.setAttribute('class', 'fs-gantt-draft');
  svg.append(draft);
  // A row drop marker in each pane, at the same row edge.
  const dropMarks = [left, layer.edit].map((pane) => {
    const el = div('fs-gantt-drop')();
    el.hidden = true;
    pane.append(el);
    return el;
  });
  const liveEl = doc.createElement('div');
  liveEl.className = 'fs-gantt-live';
  liveEl.setAttribute('role', 'status');
  liveEl.setAttribute('aria-live', 'polite');
  root.append(liveEl);
  const announce = (text: string): void => {
    sayIn(liveEl, text);
  };

  /** A record from outside while it is written, which a refusal names before the store holds it. */
  let incoming: R | undefined;
  const nameOf = (id: Id): string => {
    const r = store.get(id) ?? incoming;
    return (r === undefined ? undefined : reader.read<string>(r, fields.name)) ?? String(id);
  };
  /** `messages.overlap` for a write a `refuseOverlap` hook (`@flowact/scheduling`) refused. */
  const overlapText = (err: OverlapRefusal): string => {
    const u = options.resources?.records.get(err.resource);
    return msg.overlap(nameOf(err.record), (u === undefined ? undefined : options.resources!.name?.(u)) ?? String(err.resource), err.start, err.end);
  };
  const linkInfo = (l: GanttLink, end: Id): LinkInfo => ({ name: nameOf(end), type: l.type, lag: l.lag, ...(l.lagUnit && { lagUnit: l.lagUnit }), ...(!spans.has(end) && { unscheduled: true }) });

  /** The span a bar is drawn at, with a split task's segments: the edit's while it is dragged, else the store's. */
  const spanOf = (id: Id): TaskSpan | undefined => {
    const span = spans.get(id);
    const s = session?.kind === 'item' && session.id === id ? session : null;
    return span && s ? { ...span, ...s.at, ...(s.segments && { segments: s.segments.at.segments }) } : span;
  };
  /**
   * Minutes of `[start, end)` that the axis folds away and the task still works through, on its own calendar. Zero
   * without `hideNonWorking`, and zero for a task that rests over every hidden cell, which is every task on the
   * calendar that hides. Limit: a linear walk of the hidden spans, which the scale holds a few hundred of at most.
   */
  const hiddenWork = (cal: WorkCalendar, start: Minute, end: Minute): number => {
    let n = 0;
    for (const h of scale.hidden ?? []) {
      if (h.end <= start) continue;
      if (h.start >= end) break;
      n += cal.workBetween(Math.max(start, h.start) as Minute, Math.min(end, h.end) as Minute);
    }
    return n;
  };
  const barInfo = (id: Id, span: TaskSpan): BarInfo => {
    const r = store.get(id) as R;
    const cal = reader.calendarOf(r);
    const crit = !!options.critical && (critical?.tasks.get(id)?.critical ?? false);
    const work = span.segments?.reduce((sum, s) => sum + cal.workBetween(s.start, s.end), 0);
    const hidden =
      span.kind === 'milestone' || span.single || !scale.hidden?.length
        ? 0
        : span.segments
          ? span.segments.reduce((sum, s) => sum + hiddenWork(cal, s.start, s.end), 0)
          : hiddenWork(cal, span.start, span.end);
    const deadline = reader.times.minute(fields.deadline, r, true);
    const list = alternative ? [] : (wanted ?? PAIR);
    // The whole list, the ones the row has no room for included: they are drawn nowhere, so only the name carries them.
    const plans: BaselineInfo[] = list.flatMap((b) => {
      const at = baselineOf(r, b);
      return at ? [{ ...(b.key !== undefined && { key: b.key }), ...at, ...(b.name !== undefined && { name: b.name }) }] : [];
    });
    // The active baseline is the first of the list, and only that one: a task without it has none, and the rest keep their places.
    const active = list.length > 0 ? baselineOf(r, list[0]!) : undefined;
    const alt = alternative?.get(id);
    const act = actualOf(r);
    const off = inactive.has(id);
    const [constraint, secondConstraint] = off || !options.constraints ? [] : [fields.constraint, fields.secondConstraint].map((f) => reader.read<Constraint>(r, f));
    const progress =
      span.kind === 'summary'
        ? rolledOf(id)
        : span.kind !== 'task'
          ? undefined
          : session?.kind === 'progress' && session.id === id
            ? session.value
            : reader.read<number>(r, fields.progress);
    return {
      name: nameOf(id),
      kind: span.kind,
      start: span.start,
      end: span.end,
      ...(span.single && { single: span.single }),
      ...(dateOnlyOf(id, r, store, reader, spans, () => (kids ??= taskChildren(store, reader))) && { dateOnly: true }),
      duration: span.kind === 'milestone' ? 0 : (work ?? cal.workBetween(span.start, span.end)),
      ...(reader.clocked(r) && { elapsed: true }),
      ...(hidden > 0 && { hidden }),
      ...(span.segments && { segments: span.segments.length }),
      critical: crit,
      ...(reader.times.manual(r) && { manual: true }),
      ...(off && { inactive: true }),
      ...(progress !== undefined && { progress }),
      ...(deadline !== undefined && { deadline }),
      ...(act && { actualStart: act.start, ...(act.end !== undefined && { actualEnd: act.end }), ...(act.remaining !== undefined && { remaining: act.remaining }) }),
      ...(active && { baselineStart: active.start, baselineEnd: active.end }),
      ...(wanted !== undefined && plans.length > 0 && { baselines: plans }),
      ...(alt && { alternativeStart: alt.start, alternativeEnd: alt.end }),
      late: deadline !== undefined && span.end > deadline,
      ...(constraint && { constraint }),
      ...(secondConstraint && { secondConstraint }),
      ...(options.constraints && critical?.conflicts.has(id) && { conflict: true }),
      selected: selected.has(id),
      ...(rollups.has(id) && { rollup: rollups.get(id)!.flatMap((k) => (spans.has(k) ? [{ name: nameOf(k), kind: spans.get(k)!.kind, start: spans.get(k)!.start, end: spans.get(k)!.end }] : [])) }),
      ...(waiting.has(id) && { unloaded: waitsFor(id)! }),
    };
  };

  /**
   * Bar geometry: a milestone is a square around its time, a summary a thinner bar, and a task with one date alone a
   * marker of milestone width that ends at its end or begins at its start. A bar whose time is all hidden is a mark of
   * milestone width around the x it folds to.
   */
  /** The box of `[start, end)`, at least 2px wide; a narrower span grows from its start toward later times. */
  const spanBox = (start: Minute, end: Minute): { x: number; width: number } => {
    const s = spanX(scale, start, end);
    return s.width >= 2 ? s : { x: rtl ? s.x + s.width - 2 : s.x, width: 2 };
  };
  const barBox = (kind: TaskSpan['kind'], start: Minute, end: Minute, y: number, single?: TaskSpan['single']) => {
    const x = xOf(scale, start);
    if (kind === 'milestone') return { x: x - milestoneSize / 2, top: y + (rh - milestoneSize) / 2, width: milestoneSize, height: milestoneSize };
    // The mark of one date reaches from it toward the time it lacks: earlier for an end, later for a start.
    if (single) return { x: (single === 'end') !== rtl ? x - milestoneSize : x, top: y + (rh - barH) / 2, width: milestoneSize, height: barH };
    const h = kind === 'summary' ? summaryH : barH;
    if (end > start && xOf(scale, end) === x) return { x: x - milestoneSize / 2, top: y + (rh - h) / 2, width: milestoneSize, height: h };
    return { ...spanBox(start, end), top: y + (rh - h) / 2, height: h };
  };
  const place = (el: HTMLElement, kind: TaskSpan['kind'], start: Minute, end: Minute, y: number, single?: TaskSpan['single']): void => {
    const b = barBox(kind, start, end, y, single);
    const cut = bodySpan(b.x, b.width);
    // A bar kept mounted outside the window, to hold focus or a drag, goes above the body: its own place is one the
    // browser does not lay out, and a place past the body would lengthen the scrollbar. Above the body it stays
    // behind the sticky scale, whatever the reader has scrolled to. Under the caps the body holds every bar.
    const off = (longX() && cut.width <= 0) || !(holdsY(b.top) || keptY.has(y));
    setStyle(el, 'left', off ? 0 : cut.left);
    setStyle(el, 'top', off ? -b.height - 1 : bodyY(b.top));
    setStyle(el, 'width', off ? 0 : cut.width);
    setStyle(el, 'height', b.height);
  };

  /** A split task's segment bars in its group `g`, each filled by its share of the task's segment work, first to last. */
  const drawSegments = (g: HTMLElement, id: Id, segments: readonly Segment[], y: number, progress: number | undefined): void => {
    const r = store.get(id) as R;
    const cal = reader.calendarOf(r);
    const elapsed = reader.clocked(r);
    const work = segments.map((s) => cal.workBetween(s.start, s.end));
    let done = (progress === undefined ? 0 : Math.min(Math.max(progress, 0), 1)) * work.reduce((a, b) => a + b, 0);
    setAttr(g, 'data-id', String(id));
    setAttr(g, 'aria-label', nameOf(id));
    while (g.childElementCount > segments.length + 1) {
      const el = g.lastElementChild!;
      const had = el === activeIn(el);
      el.remove();
      // As in `pool`: Firefox and WebKit fire no focusout for it.
      if (had) focusLost(el);
    }
    segments.forEach((s, k) => {
      const el = (g.children[k + 1] as HTMLElement | undefined) ?? g.appendChild(segmentEl());
      idOf.set(el, id);
      place(el, 'task', s.start, s.end, y);
      setAttr(el, 'aria-label', msg.segment({ index: k + 1, count: segments.length, start: s.start, end: s.end, duration: work[k]!, ...(elapsed && { elapsed: true }) }));
      if (progress === undefined) return void el.firstElementChild?.remove();
      const p = progressOf(el);
      const v = `${Math.min(Math.max(done / work[k]!, 0), 1) * 100}%`;
      if (p.style.width !== v) p.style.width = v;
      done -= work[k]!;
    });
  };

  /** Draws task `id` in a bar from the pool, or, outside a paint, in its bar `drawn`. */
  const drawBar = (id: Id, y: number, drawn?: HTMLElement): void => {
    const el = drawn ?? bars.take(String(id));
    const span = spanOf(id)!;
    idOf.set(el, id);
    const info = barInfo(id, span);
    setAttr(el, 'data-id', String(id));
    setAttr(el, 'data-kind', span.kind);
    setAttr(el, 'data-single', span.single ?? null);
    setAttr(el, 'data-split', span.segments ? '' : null);
    setAttr(el, 'data-critical', info.critical ? '' : null);
    setAttr(el, 'data-manual', info.manual ? '' : null);
    setAttr(el, 'data-inactive', info.inactive ? '' : null);
    setAttr(el, 'data-late', info.late ? '' : null);
    setAttr(el, 'data-conflict', info.conflict ? '' : null);
    setAttr(el, 'data-selected', info.selected ? '' : null);
    setAttr(el, 'data-load', loadTasks.has(id) ? '' : null);
    setAttr(el, 'data-editing', session?.id === id ? '' : null);
    setAttr(el, 'data-locked', locked(id) ? '' : null);
    setAttr(el, 'data-cut', clip?.isCut(id) ? '' : null);
    setAttr(el, 'data-refused', session?.kind === 'item' && session.id === id && (session.shown?.result.ok === false || refusesDrop(id, session.at) || pushesLock(session) !== undefined) ? '' : null);
    place(el, span.kind, span.start, span.end, y, span.single);
    const { progress } = info;
    if (span.segments) {
      const g = drawn ? groups.peek(String(id)) : groups.take(String(id));
      if (g && el.parentElement !== g) g.prepend(el);
      if (g) drawSegments(g, id, span.segments, y, progress);
    } else if (el.parentElement !== layer.bars) layer.bars.append(el);
    if (progress !== undefined && !span.segments) {
      const p = progressOf(el);
      const v = `${Math.min(Math.max(progress, 0), 1) * 100}%`;
      if (p.style.width !== v) p.style.width = v;
    } else progressEl(el)?.remove();
    if (options.barColor || options.barContent) {
      const record = store.get(id) as R | undefined;
      if (record !== undefined) {
        colorEl(el, record);
        // A split task's segments are siblings of its bar, so each takes the color too.
        if (span.segments) for (const seg of el.parentElement?.children ?? []) if (seg !== el) colorEl(seg as HTMLElement, record);
        if (options.barContent) drawContent(el, { record, info });
      }
    }
    setAttr(el, 'aria-label', msg.bar(info));
    const desc = msg.links(
      (predecessors.get(id) ?? []).map((l) => linkInfo(l, l.source)),
      (successors.get(id) ?? []).map((l) => linkInfo(l, l.target)),
    );
    const d = descOf.get(el)!;
    if (d.textContent !== desc) d.textContent = desc;
    el.tabIndex = id === activeId ? 0 : -1;
  };

  /** The description box, only with `tooltip`; built once the panes are mounted, below. */
  let tip: Tooltip | null = null;
  let clip: TaskClipboardPart | undefined;
  let totals: GanttTotalsPart | undefined;
  let overview: GanttOverviewPart | undefined;
  let jumps: GanttBarJumpsPart | undefined;

  const paint = (): void => {
    if (destroyed) return;
    const range = rowAxis.range();
    const { left: L, right: Rx } = xWin;
    const top = range.start * rh;
    const height = (range.end - range.start) * rh;
    // The rows that stay are drawn in their places too, wherever those are, for `copyStuck` to copy.
    const kept = (stuck?.stuckNow() ?? []).map((s) => s.row).filter((i) => i < range.start || i >= range.end);
    keptY = new Set(kept.map((i) => i * rh));
    const drawnRows = [...kept, ...Array.from({ length: range.end - range.start }, (_, k) => range.start + k)];

    const tickRows = ticks(scale, L, Rx);
    const rowH = headH / tickRows.length;
    const W = scaleWidth(scale);
    const cut: HTMLElement[] = [];
    tickRows.forEach((row, ri) => {
      for (const c of row.cells) {
        const el = headCells.take(`${ri}:${c.start}`);
        // The two-tier head: the upper rows' periods in 600, the bottom row's units muted.
        if (el.hasAttribute('data-upper') !== ri < tickRows.length - 1) el.toggleAttribute('data-upper');
        // A cell reaching past an end of the scale is cut to it, so its label starts inside the scale. There a label too
        // wide for the cell is left out, measured below, rather than show a part.
        const [l, r] = [Math.max(c.x, 0), Math.min(c.x + c.width, W)];
        setStyle(el, 'left', bodyX(l));
        setStyle(el, 'width', r - l);
        const label = el.firstElementChild as HTMLElement;
        if (r - l < c.width) {
          label.hidden = false;
          cut.push(el);
        } else if (label.hidden) label.hidden = false;
        setStyle(el, 'top', ri * rowH);
        setStyle(el, 'height', rowH);
        if (el.style.lineHeight !== `${rowH}px`) el.style.lineHeight = `${rowH}px`;
        const t = headText(row, c);
        if (el.textContent !== t) el.firstChild!.textContent = t;
      }
    });
    headCells.end();
    // Measure all cut cells in one layout, then hide in one write: at most one per scale end per tick row. The 1 px
    // allows for the rounding of both widths.
    const wide = cut.map((el) => el.scrollWidth > el.clientWidth + 1);
    cut.forEach((el, i) => ((el.firstElementChild as HTMLElement).hidden = wide[i]!));
    for (const box of [shadeBox, rowBox, lineBox, markBox]) {
      setStyle(box, 'top', bodyY(top));
      setStyle(box, 'height', height);
    }
    // A grid line marks the start edge of its cell, which is its right edge in `rtl`.
    for (const c of tickRows.at(-1)?.cells ?? []) setStyle(vlines.take(String(c.start)), 'left', bodyX(xOf(scale, c.start)));
    vlines.end();
    for (const run of nonWorkingRuns(scale, calendar, L, Rx)) {
      const el = shades.take(String(run.start));
      setStyle(el, 'left', bodyX(run.x));
      setStyle(el, 'width', run.width);
    }
    shades.end();
    if (options.rowShading) {
      const runs = new Map<WorkCalendar, ReturnType<typeof nonWorkingRuns>>();
      for (const i of drawnRows) {
        const r = idAt(i) === undefined ? undefined : store.get(idAt(i)!);
        const own = r === undefined ? calendar : reader.calendarOf(r as R);
        if (own === calendar) continue;
        const base = rowBases.take(String(i));
        setStyle(base, 'top', i * rh - top);
        setStyle(base, 'height', rh);
        if (!runs.has(own)) runs.set(own, nonWorkingRuns(scale, own, L, Rx));
        for (const run of runs.get(own)!) {
          const el = rowShades.take(`${i}:${run.start}`);
          setStyle(el, 'top', i * rh - top);
          setStyle(el, 'height', rh);
          setStyle(el, 'left', bodyX(run.x));
          setStyle(el, 'width', run.width);
        }
      }
    }
    rowBases.end();
    rowShades.end();
    const day = today === null ? null : dayBox(scale, today);
    todayBand.hidden = day === null || !barVisible(day.x, day.width, L, Rx);
    if (day && !todayBand.hidden) {
      const cut = bodySpan(day.x, day.width);
      setStyle(todayBand, 'left', cut.left);
      setStyle(todayBand, 'width', cut.width);
      // The pools add shades at the end of the layer; the band stays over them.
      if (todayBand.nextSibling || !todayBand.parentElement) rowBox.append(todayBand);
    }
    if (today !== null) {
      const x = xOf(scale, today);
      if (barVisible(x, 0, L, Rx)) setStyle(marks.take('today'), 'left', bodyX(x));
    }
    marks.end();
    const statuses = statusIn(range.start, range.end);
    for (const run of statuses) {
      const x = xOf(scale, run.at);
      if (!barVisible(x, 0, L, Rx)) continue;
      const el = statusEls.take(`status:${run.from}`);
      setStyle(el, 'left', bodyX(x));
      // One date for every row runs down the whole pane, past the last row; a project's stops with its rows.
      const own = Boolean(options.statusDates?.size);
      el.style.top = own ? `${(run.from - range.start) * rh}px` : '';
      el.style.height = own ? `${(run.to - run.from) * rh}px` : '';
      const text = msg.statusDate(run.at, run.project);
      if (el.firstElementChild!.textContent !== text) el.firstElementChild!.textContent = text;
    }
    statusEls.end();
    markers.forEach((m, k) => {
      const { x, width: w } = m.end !== undefined && m.end > m.at ? spanX(scale, m.at, m.end) : { x: xOf(scale, m.at), width: 0 };
      if (!barVisible(x, w, L, Rx)) return;
      const el = markerEls.take(String(k));
      const cls = m.className ? `fs-gantt-marker ${m.className}` : 'fs-gantt-marker';
      if (el.className !== cls) el.className = cls;
      setAttr(el, 'data-range', w ? '' : null);
      // A range narrower than its borders grows rightward from `left`; in `rtl` it grows leftward from its start edge.
      const min = MARKER_START_PX + MARKER_END_PX;
      const cut = bodySpan(rtl && w > 0 && w < min ? x + w - min : x, w);
      setStyle(el, 'left', cut.left);
      setStyle(el, 'width', cut.width);
      const [label, desc] = el.children as unknown as [HTMLElement, HTMLElement];
      if (label.textContent !== (m.label ?? '')) label.textContent = m.label ?? '';
      if (label.hidden !== !m.label) label.hidden = !m.label;
      if (desc.textContent !== (m.description ?? '')) desc.textContent = m.description ?? '';
    });
    markerEls.end();

    // An alternative takes the baseline layer whole, so one layer never mixes the two meanings.
    if (baselines.length > 0 || alternative) {
      // One bar of the alternative, or one per drawn baseline, stacked under the task bar in list order.
      const drawn: readonly (GanttBaseline | null)[] = alternative ? [null] : baselines;
      for (const i of drawnRows) {
        const id = idAt(i);
        const r = id === undefined ? undefined : store.get(id);
        if (r === undefined) continue;
        drawn.forEach((b, k) => {
          const at: BaselineDates = b === null ? alternative!.get(id!) : baselineOf(r, b);
          if (at === undefined) return;
          const { x, width: w } = spanBox(at.start, at.end);
          if (!barVisible(x, w, L, Rx)) return;
          const el = baseEls.take(`${String(id)}:${k}`);
          setAttr(el, 'data-id', String(id));
          setAttr(el, 'data-alt', b === null ? '' : null);
          setAttr(el, 'data-key', b?.key === undefined ? null : String(b.key));
          // Only the active baseline keeps the full token colour, so the ones under it read as older plans.
          setAttr(el, 'data-dim', k > 0 ? '' : null);
          const fill = b?.color ?? '';
          if (el.style.background !== fill) el.style.background = fill;
          const cut = bodySpan(x, w);
          setStyle(el, 'left', cut.left);
          setStyle(el, 'width', cut.width);
          // A Gantt that never took the option keeps the stylesheet's 4 px, and so the DOM it drew before it existed.
          if (sized) setStyle(el, 'height', baseH);
          setStyle(el, 'top', bodyY(i * rh + baselineTop(barTop, barH, baseH, k)));
        });
      }
    }
    baseEls.end();

    if (fields.deadline !== undefined) {
      for (const i of drawnRows) {
        const id = idAt(i);
        const r = id === undefined ? undefined : store.get(id);
        const t = r === undefined ? undefined : reader.times.minute(fields.deadline, r, true);
        if (t === undefined) continue;
        const x = xOf(scale, t);
        if (!barVisible(x, 0, L, Rx)) continue;
        const el = deadlineEls.take(String(id));
        setAttr(el, 'data-id', String(id));
        setStyle(el, 'left', bodyX(x));
        setStyle(el, 'top', bodyY(i * rh + 2));
        setStyle(el, 'height', rh - 4);
      }
    }
    deadlineEls.end();

    if (options.constraints) {
      for (const i of drawnRows) {
        const id = idAt(i);
        if (id === undefined || inactive.has(id)) continue;
        constraintFields.forEach((f, k) => {
          const c = reader.read<Constraint>(store.get(id)!, f);
          if (!c || !('date' in c)) return;
          const x = xOf(scale, c.date);
          if (!barVisible(x, 0, L, Rx)) return;
          const el = constraintEls.take(`${k}:${String(id)}`);
          setAttr(el, 'data-id', String(id));
          setAttr(el, 'data-side', constraintSide(c)!);
          setStyle(el, 'left', bodyX(x));
          setStyle(el, 'top', bodyY(i * rh + 2));
          setStyle(el, 'height', rh - 4);
        });
      }
    }
    constraintEls.end();

    if (waiting.size) {
      for (const i of drawnRows) {
        const id = idAt(i);
        const list = id === undefined ? undefined : waitsFor(id);
        if (!list?.length) continue;
        // Dated ones are drawn where they sit, so the gap the task waits through is visible. The rest are one mark
        // at the row's leading edge, since there is nowhere on the axis to put a task with no dates.
        const dated = list.filter((u) => u.start !== undefined && u.end !== undefined);
        const boxes = dated.length ? dated.map((u) => spanBox(u.start!, u.end!)) : [{ x: rtl ? Rx - 6 : L, width: 6 }];
        boxes.forEach((box, k) => {
          if (!barVisible(box.x, box.width, L, Rx)) return;
          const el = unloadedEls.take(`${String(id)}:${k}`);
          setAttr(el, 'data-id', String(id));
          setAttr(el, 'data-mark', dated.length ? null : '');
          const cut = bodySpan(box.x, box.width);
          setStyle(el, 'left', cut.left);
          setStyle(el, 'width', cut.width);
          setStyle(el, 'top', bodyY(i * rh + 2));
          setStyle(el, 'height', rh - 4);
        });
      }
    }
    unloadedEls.end();

    const inView = barsInView(items, scale, rowAxis.axis, { rows: range, left: L, right: Rx });
    const shown = [...inView, ...kept.flatMap((i) => (idAt(i) !== undefined && spans.has(idAt(i)!) ? [{ id: idAt(i)!, y: i * rh }] : []))];
    if (activeId === undefined || rowOf(activeId) < 0) activeId = inView[0]?.id;
    // The summaries this paint draws, the two kept bars below included, so `rolledOf` counts the tasks under those alone.
    const summaries = new Set<Id>();
    for (const b of shown) if (spanOf(b.id)?.kind === 'summary') summaries.add(b.id);
    for (const id of [focusId, session?.id]) if (id !== undefined && spanOf(id)?.kind === 'summary') summaries.add(id);
    painting = summaries;
    for (const b of shown) drawBar(b.id, b.y);
    // The focused bar stays mounted while it scrolls away, as the grid keeps its focused row; so does a dragged bar.
    for (const id of [focusId, session?.id]) {
      if (id === undefined || shown.some((b) => b.id === id)) continue;
      const row = rowOf(id);
      if (spans.has(id) && row >= 0) drawBar(id, row * rh);
    }
    painting = undefined;
    bars.end();
    groups.end();
    for (const i of drawnRows) {
      const sum = idAt(i);
      for (const id of (sum !== undefined && rollups.get(sum)) || []) {
        const s = spanOf(id);
        if (!s) continue;
        const b = barBox(s.kind, s.start, s.end, i * rh, s.single);
        if (!barVisible(b.x, b.width, L, Rx)) continue;
        const el = rollupEls.take(`${String(sum)}>${String(id)}`);
        idOf.set(el, id);
        summaryOf.set(el, sum!);
        setAttr(el, 'data-id', String(id));
        setAttr(el, 'data-summary', String(sum));
        setAttr(el, 'data-kind', s.kind);
        setAttr(el, 'data-selected', selected.has(id) ? '' : null);
        setAttr(el, 'data-load', loadTasks.has(id) ? '' : null);
        if (options.barColor) {
          const r = store.get(id) as R | undefined;
          if (r !== undefined) colorEl(el, r);
        }
        place(el, s.kind, s.start, s.end, i * rh, s.single);
      }
    }
    rollupEls.end();
    for (const i of groupBy ? drawnRows : []) {
      const row = rows.rows[i];
      if (row?.kind !== 'group') continue;
      const g = groupSpanOf(row.key);
      if (!g) continue;
      const { x, width: w } = spanBox(g.start, g.end);
      if (!barVisible(x, w, L, Rx)) continue;
      const el = groupEls.take(row.key);
      setAttr(el, 'data-group', row.key);
      const cut = bodySpan(x, w);
      setStyle(el, 'left', cut.left);
      setStyle(el, 'width', cut.width);
      setStyle(el, 'top', bodyY(i * rh + (rh - 6) / 2));
    }
    groupEls.end();
    // Without a bar to tab to, the scrolling pane itself is the tab stop.
    // The attribute, not the property, which reads -1 on a div without one: WebKit focuses no element without it.
    const tab = inView.length ? '-1' : '0';
    if (right.getAttribute('tabindex') !== tab) right.setAttribute('tabindex', tab);

    // What each bar has done: a band under it from the actual start to where the work reaches. A finished task
    // reaches its actual end; one under way reaches the work it has done, and with no count of what is left, the
    // status date, which is what the engine does with it (packages/scheduling: a started task with no `remaining`).
    if (actuals) {
      for (const b of shown) {
        const r = store.get(b.id);
        const act = r === undefined ? undefined : actualOf(r);
        const span = spans.get(b.id);
        if (!act || !span) continue;
        const cal = reader.calendarOf(r!);
        const reach = actualReach(act, span, cal, statusFor(b.id).at);
        const box = spanX(scale, act.start, Math.max(act.start, reach.to) as Minute);
        // Nothing says how far it has got: a mark at the start, not a band that would read as the whole bar done.
        const width = reach.known ? box.width : ACTUAL_MARK;
        if (!barVisible(box.x, width, L, Rx)) continue;
        const el = actualEls.take(String(b.id));
        setAttr(el, 'data-id', String(b.id));
        setAttr(el, 'data-actual', act.end !== undefined ? 'finished' : reach.known ? 'started' : 'unknown');
        const cut = bodySpan(rtl ? box.x + box.width - width : box.x, width);
        setStyle(el, 'left', cut.left);
        setStyle(el, 'width', cut.width);
        setStyle(el, 'top', bodyY(b.y + barTop + barH - 1));
      }
    }
    actualEls.end();

    if (options.slack && critical) {
      for (const b of shown) {
        const t = critical.tasks.get(b.id);
        const span = spans.get(b.id)!;
        if (!t || span.kind !== 'task' || t.freeSlack <= 0) continue;
        const r = store.get(b.id) as R;
        const slack = spanX(scale, span.end, reader.calendarOf(r).add(span.end, t.freeSlack));
        const el = slackEls.take(String(b.id));
        setAttr(el, 'data-id', String(b.id));
        const cut = bodySpan(slack.x, slack.width);
        setStyle(el, 'left', cut.left);
        setStyle(el, 'width', cut.width);
        setStyle(el, 'top', bodyY(b.y + barTop + barH - 2));
      }
    }
    slackEls.end();

    svg.setAttribute('width', String(Rx - L));
    svg.setAttribute('height', String(height));
    setStyle(svg, 'left', bodyX(L));
    setStyle(svg, 'top', bodyY(top));
    if (!routes) buildRoutes();
    const choose = !!options.linkSelection;
    if (choose) {
      hitSvg.setAttribute('width', String(Rx - L));
      hitSvg.setAttribute('height', String(height));
      setStyle(hitSvg, 'left', bodyX(L));
      setStyle(hitSvg, 'top', bodyY(top));
      if (!hitSvg.parentElement) layer.slacks.append(hitSvg);
    } else hitSvg.remove();
    let unlinkAt: { x: number; y: number } | undefined;
    const shownLinks = routes ? linkIndex.query(range).map((link) => ({ link, points: routes!.get(link) })) : linksInView(linkIndex, range, itemOf, scale, rowAxis.axis);
    for (const { link, points } of shownLinks) {
      if (!points) continue;
      const crit = !!options.critical && (critical?.links.has(link.id) ?? false);
      const p = (crit ? critPaths : paths).take(link.id);
      let d = '';
      for (let k = 0; k < points.length; k += 2) d += `${k ? 'L' : 'M'}${points[k]! - L},${points[k + 1]! - top}`;
      setAttr(p, 'd', d);
      setAttr(p, 'data-id', link.id);
      setAttr(p, 'data-critical', crit ? '' : null);
      const picked = chosen.has(link.id);
      setAttr(p, 'data-selected', picked ? '' : null);
      setAttr(p, 'marker-end', `url(#${uid}-arrow${picked ? '-s' : crit ? '-c' : ''})`);
      if (!choose) continue;
      const hit = hitPaths.take(link.id);
      setAttr(hit, 'd', d);
      setAttr(hit, 'data-id', link.id);
      if (picked && !unlinkAt && linkable && editable(link.target)) unlinkAt = longestMiddle(points);
    }
    paths.end();
    critPaths.end();
    hitPaths.end();
    if (unlinkAt && !session) {
      setStyle(unlinkButton, 'left', bodyX(unlinkAt.x));
      setStyle(unlinkButton, 'top', bodyY(unlinkAt.y));
      if (!unlinkButton.parentElement) layer.links.append(unlinkButton);
    } else unlinkButton.remove();
    if (options.progressLine && statuses.length) {
      const lines = statuses.map((run) =>
        progressLine(scale, run.at, run.from, run.to, rh, (i) => {
          const id = idAt(i);
          const span = id === undefined ? undefined : spans.get(id);
          return span && { point: { ...barInfo(id!, span), ...(span.segments && { parts: span.segments }) }, calendar: reader.calendarOf(store.get(id!) as R) };
        }),
      );
      setAttr(progressPath, 'd', lines.flatMap((line) => line.map(([x, y], k) => `${k ? 'L' : 'M'}${x - L},${y - top}`)).join(''));
      if (!progressPath.parentElement) svg.append(progressPath);
    } else progressPath.remove();
    if (layers.length) {
      const tasks = inView.map(({ id, y }): GanttLayerTask => {
        const s = spans.get(id)!;
        const b = barBox(s.kind, s.start, s.end, y, s.single);
        return { id, x: b.x, width: b.width, barTop: b.top, barHeight: b.height, rowTop: y };
      });
      const [a, b] = [timeAt(scale, L), timeAt(scale, Rx)];
      const ctx = { tasks, range: { from: Math.min(a, b) as Minute, to: Math.max(a, b) as Minute }, xOf: (t: Minute) => xOf(scale, t) };
      layers.forEach((l, k) => l.render({ ...ctx, el: userLayers[k]! }));
    }
    copyStuck();
    paintLoad();
    paintEdit();
    totals?.paint();
    overview?.paint();
    jumps?.paint();
    tip?.sync();
  };

  const reportLinks = (): void => options.onLinkSelectionChange?.({ ids: [...chosen.keys()] });
  /** Keeps the chosen links chosen after the store changed: an edit can take one away, or move it in its list. */
  function followChosen(): void {
    if (!chosen.size) return;
    const next = followLinks(chosen, (target) => predecessors.get(target));
    const same = next.size === chosen.size && [...next.keys()].every((id) => chosen.has(id));
    chosen = next;
    if (!same) reportLinks();
  }
  /** Chooses `next` for a gesture and says the last one. */
  const chooseLinks = (next: Map<string, GanttLink>): void => {
    chosen = next;
    paint();
    reportLinks();
    const l = [...next.values()].at(-1);
    if (l) announce(msg.linkSelected(nameOf(l.source), nameOf(l.target), l.type));
  };
  const reportLoad = (): void => options.onLoadSelectionChange?.(loadChosen);
  /** Reads the chosen load cell again after the store or the calendars changed. */
  function followLoad(): void {
    const row = loadChosen && loads.find((l) => l.id === loadChosen!.resource);
    if (!row) return;
    const was = JSON.stringify(loadChosen);
    setLoad(loadOf(row, loadChosen!));
    if (JSON.stringify(loadChosen) !== was) reportLoad();
  }
  /** Deletes the chosen links in one undo step, or says which successor is read only and deletes none. */
  const removeChosen = (): void => {
    // Ids of links are places in a list, so a store change since the last frame is read first.
    if (frame) flushNow();
    const picked = [...chosen.values()];
    if (!picked.length || !linkable || !editable()) return;
    const locked = picked.find((l) => !editable(l.target));
    if (locked) return void sayLocked(locked.target);
    const f = fields.predecessors as Exclude<typeof fields.predecessors, undefined | ((r: R) => unknown)>;
    const write: Write = (d) => {
      for (const id of new Set(picked.map((l) => l.target))) {
        d.update(id, (r) => writeField<R, readonly Predecessor[]>(r, f, (reader.times.predecessors(r) ?? []).filter((_, i) => !chosen.has(`${String(id)}:${i}`))));
      }
    };
    const [{ source, target, type }] = picked as [GanttLink];
    save(target, write, () => msg.unlinked(picked.length, nameOf(source), nameOf(target), type), write);
  };

  let frame = 0;
  let dirty = { spans: false, links: false, marks: false, schedule: false };
  const flush = (): void => {
    frame = 0;
    if (destroyed) return;
    const { spans: s, links: l, marks: m, schedule: c } = dirty;
    dirty = { spans: false, links: false, marks: false, schedule: false };
    if (s) {
      inactive = readInactive(store, reader);
      spans = readSpans(store, reader, summaryDates, inactive);
      rollups = readRollups(store, reader, spans, inactive);
      rolled = new Map();
      rolledFor = new Set();
      fillLoad(loads, store, reader, spans, inactive);
      followLoad();
    }
    if (s || m) {
      readMarks();
      rescale();
    }
    if (l) {
      links = readLinks(store, reader);
      waiting = unloadedPredecessors(store, reader);
      indexEnds();
      followChosen();
    }
    if (s) reindexItems();
    if (l) reindexLinks();
    if (s || l || c) computeCritical();
    readView();
    paint();
  };
  const flushNow = (): void => {
    cancelAnimationFrame(frame);
    flush();
  };
  const later = (): void => {
    if (!frame) frame = requestAnimationFrame(flush);
  };
  // Input acts on the store as it is, not as the last frame drew it. An element the store change removed takes no input.
  for (const type of ['keydown', 'pointerdown', 'dblclick']) {
    root.addEventListener(
      type,
      (e) => {
        if (!frame) return;
        flushNow();
        if (!(e.target as Node).isConnected) e.stopPropagation();
      },
      true,
    );
  }

  const rowId = (r: Row | undefined): Id | undefined => (r?.kind === 'record' ? r.id : undefined);
  /** Takes the grid's rows. Bar and link indexes are by row, so they are rebuilt only when the order changed. */
  const followRows = (next: DerivedRows): void => {
    const moved = next.rows.length !== rows.rows.length || next.rows.some((r, i) => rowId(r) !== rowId(rows.rows[i]));
    rows = next;
    if (!moved) return;
    rowAxis.setAxis(fixedAxis(rows.rows.length, rh));
    // The grid sized the cap to the same rows before it reported them, so the body takes the height it may have.
    body.style.height = `${rowCap.extent}px`;
    reindexItems();
    reindexLinks();
    readView();
  };
  const touches = (c: Change<R>, f: Parameters<TaskReader<R>['read']>[1]): boolean => f !== undefined && reader.read(c.before!, f) !== reader.read(c.after!, f);
  // A changed assignment can change a task's calendar, and so its span, and always its load.
  const spanFields = [fields.kind, fields.parent, fields.calendar, fields.assignments as Parameters<TaskReader<R>['read']>[1]];
  const added = (c: Change<R>) => c.before === undefined || c.after === undefined;
  const relinked = (c: Change<R>) => {
    const a = reader.times.predecessors(c.before!);
    const b = reader.times.predecessors(c.after!);
    return a !== b && (a?.length !== b?.length || a!.some((p, i) => p.source !== b![i]!.source || p.type !== b![i]!.type || p.lag !== b![i]!.lag));
  };
  // A changed constraint moves no stored date, only the schedule the critical marks and conflicts come from.
  // Compared by value: an accessor may build a new object on every read.
  const scheduled = (): boolean => (constraintFields.length > 0 || fields.projectKey !== undefined || Boolean(options.statusDates?.size)) && Boolean(options.critical || options.slack || options.constraints || asked);
  /** Whether the pass reads another project from the record, or with `statusDates` other actual dates. */
  const restated = (c: Change<R>): boolean =>
    ownProject(c.before!, reader) !== ownProject(c.after!, reader) ||
    (Boolean(options.statusDates?.size) && JSON.stringify(reader.times.actual(c.before!)) !== JSON.stringify(reader.times.actual(c.after!)));
  const reconstrained = (c: Change<R>): boolean =>
    restated(c) ||
    constraintFields.some((f) => {
      const [a, b] = [c.before!, c.after!].map((r) => reader.read<Constraint>(r, f));
      return a?.type !== b?.type || dateOf(a) !== dateOf(b);
    });
  // Compared by value, as the read is a boolean; the spans pass also runs the deferred engine pass.
  const reactivated = (c: Change<R>): boolean => fields.active !== undefined && reader.times.active(c.before!) !== reader.times.active(c.after!);
  const marksMoved = (c: Change<R>): boolean => {
    if (c.before === undefined || c.after === undefined) return c.after !== undefined;
    const after = markTimes(c.after);
    return markTimes(c.before).some((m, i) => m !== after[i]);
  };
  const unsubscribe = store.subscribe((tx) => {
    // The grid subscribed first, so rows and their indexes already follow; dates and links wait for the frame.
    if (tx.changes.some((c) => added(c) || reader.times.changed(c.before!, c.after!) || spanFields.some((f) => touches(c, f)) || reactivated(c))) dirty.spans = true;
    if (fields.predecessors !== undefined && tx.changes.some((c) => added(c) || relinked(c))) dirty.links = true;
    if (tx.changes.some(marksMoved)) dirty.marks = true;
    if (scheduled() && tx.changes.some((c) => !added(c) && reconstrained(c))) dirty.schedule = true;
    if (tx.changes.some((c) => added(c) || touches(c, fields.progress))) {
      rolled = new Map();
      rolledFor = new Set();
    }
    // The children index outlives an edit of dates or progress; only a new, gone or re-parented record rebuilds it.
    if (tx.changes.some((c) => added(c) || touches(c, fields.parent))) kids = undefined;
    // Names and progress are read while painting; baselines and deadlines too, after the scale covers them.
    later();
  });

  const foldTo = (ids: ReadonlySet<Id>, groups: ReadonlySet<string> = collapsedGroups): void => {
    collapsed = ids;
    collapsedGroups = groups;
    grid.setQuery(baseQuery());
    paint();
  };
  const setCollapsed = (rows: Id | CollapsedRows, value?: boolean): void => {
    if (typeof rows === 'object') {
      const ids = new Set(rows.ids);
      const groups = new Set(rows.groups);
      const same = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean => a.size === b.size && [...a].every((v) => b.has(v));
      // By value: a wrapper hands back what `onCollapsedChange` reported.
      if (same(ids, collapsed) && same(groups, collapsedGroups)) return;
      foldTo(ids, groups);
      if (branching) for (const id of store.ids()) if (!ids.has(id)) reopen(id);
      return;
    }
    if (collapsed.has(rows) === value) return;
    if (!value && branching) expand(rows);
    const next = new Set(collapsed);
    if (value) next.add(rows);
    else next.delete(rows);
    foldTo(next);
  };

  const onRightScroll = (): void => {
    rowCap.read(right.scrollTop);
    // Past the cap the bar is pulled back now and then, under rows that do not move with it; both panes take the
    // place it was pulled to. Under the cap `element` is what the pane already reads, so neither is ever written.
    if (Math.abs(right.scrollTop - rowCap.element) >= 1) right.scrollTop = rowCap.element;
    if (Math.abs(gridEl.scrollTop - rowCap.element) >= 1) gridEl.scrollTop = rowCap.element;
    if (loads.length && loadPane.scrollLeft !== right.scrollLeft) loadPane.scrollLeft = right.scrollLeft;
    if (readView()) paint();
    else {
      placeStuck();
      overview?.paint();
      jumps?.paint();
    }
    totals?.scroll();
  };
  // The grid read its own scroll into the cap before this ran, so the pane follows the cap and not the element.
  const onGridScroll = (): void => {
    if (Math.abs(right.scrollTop - rowCap.element) >= 1) right.scrollTop = rowCap.element;
  };
  right.addEventListener('scroll', onRightScroll, { passive: true });
  gridEl.addEventListener('scroll', onGridScroll, { passive: true });
  const resize = new ResizeObserver(() => {
    root.style.setProperty('--fs-gantt-sb', `${gridEl.offsetWidth - gridEl.clientWidth}px`);
    // A scrollport that changed size moves where the bar belongs for the x the pane is at. The grid does the same
    // for the rows, whose cap it owns. The x is read again first: in `rtl` the pane holds its right edge, so its left
    // edge is at another x now.
    const x = elementX() + xCap.offset;
    xCap.resize(scaleWidth(scale), right.clientWidth);
    xCap.go(x);
    writeX();
    if (readView()) paint();
  });
  resize.observe(right);
  resize.observe(gridEl);
  if (loads.length) {
    resize.observe(loadPane);
    namesBody.style.height = loadBody.style.height = `${loads.length * rh}px`;
    loadPane.addEventListener(
      'scroll',
      () => {
        namesPane.scrollTop = loadPane.scrollTop;
        if (readLoadView()) paintLoad();
      },
      { passive: true },
    );
    // The panel has no horizontal scrollbar of its own; a sideways wheel scrolls the timeline, which it follows.
    loadPane.addEventListener('wheel', (e) => {
      if (e.deltaX && !e.ctrlKey) right.scrollLeft += e.deltaX;
    }, { passive: true });
    loadPane.addEventListener('click', (e) => {
      const cell = cellOf.get(e.target as Element);
      if (options.loadSelection && cell) chooseLoad(cell);
    });
    loadPane.addEventListener('keydown', (e) => {
      if (!options.loadSelection || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'Escape') {
        if (!loadChosen) return;
        chooseLoad(null);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const cell = loadAt && loadCellAt(loadAt.row, loadAt.start);
        if (!cell) return;
        chooseLoad(cell);
      } else if (!e.key.startsWith('Arrow') || !stepLoad(e.key)) return;
      e.preventDefault();
    });
  }

  /** The time the last zoom kept in place, where in the pane, and the time it left at the pane's left edge. */
  let zoomed: { readonly t: number; readonly vx: number; readonly left: number } | undefined;
  /** Zooms to level `i`, clamped; `byUser` reports the level it lands on through `onZoomChange`, as the Scheduler's `navigate` does. */
  const setZoomAt = (i: number, clientX?: number, byUser = false): void => {
    const next = Math.min(Math.max(i, 0), levels.length - 1);
    if (next === zoomAt && fitted === undefined) return;
    const vx = clientX === undefined ? right.clientWidth / 2 : clientX - right.getBoundingClientRect().left - right.clientLeft;
    // An end of the axis can keep `t` off its place. Until the pane is scrolled, the next zoom goes by the same time.
    const t = zoomed?.vx === vx && Math.abs(xOf(scale, zoomed.left) - viewX()) < 2 ? zoomed.t : minuteAt(scale, viewX() + vx);
    zoomAt = next;
    fitted = undefined;
    buildScale();
    scrollToX(xOf(scale, t) - vx);
    readView();
    zoomed = { t, vx, left: minuteAt(scale, viewX()) };
    paint();
    if (byUser) options.onZoomChange?.(levels[zoomAt]!.name);
  };
  /** One step finer (-1) or coarser (1). From a fitted width that is the level's own where it lies that way. */
  const zoomStep = (step: 1 | -1, clientX?: number, byUser = false): void => {
    const own = levels[zoomAt]!.pxPerDay;
    const to = fitted !== undefined && (step < 0 ? own > fitted : own < fitted) ? zoomAt : zoomAt + step;
    // Past the ends nothing moves, a fitted width included.
    if (levels[to]) setZoomAt(to, clientX, byUser);
  };
  right.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || e.deltaY === 0) return;
    e.preventDefault();
    zoomStep(e.deltaY < 0 ? -1 : 1, e.clientX, true);
  });

  const setLeft = (px: number): void => {
    const max = Math.max(MIN_PANE_PX, root.clientWidth - SPLITTER_PX - MIN_PANE_PX);
    const w = Math.round(Math.min(Math.max(px, MIN_PANE_PX), max));
    root.style.setProperty('--fs-gantt-left', `${w}px`);
    split.setAttribute('aria-valuenow', String(w));
    split.setAttribute('aria-valuemax', String(max));
  };
  // No wider than its columns, so a short table leaves no empty strip beside the timeline.
  // A collapsed band hides columns the state does not call hidden, so a table with bands is as wide as the grid laid it out.
  const laidOut = options.bands ? parseFloat(gridBox.querySelector<HTMLElement>('.fs-grid')!.style.getPropertyValue('--fs-grid-w')) : 0;
  setLeft(options.gridWidth ?? Math.min(400, laidOut || grid.getColumnState().columns.reduce((w, c) => w + (c.hidden ? 0 : c.width), 0)));
  split.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = left.getBoundingClientRect().width;
    split.setPointerCapture(e.pointerId);
    // The grid pane is on the right in `rtl`, so it grows as the pointer moves left.
    const move = (ev: PointerEvent): void => setLeft(w0 + (rtl ? x0 - ev.clientX : ev.clientX - x0));
    const up = (): void => {
      split.removeEventListener('pointermove', move);
      split.removeEventListener('pointerup', up);
    };
    split.addEventListener('pointermove', move);
    split.addEventListener('pointerup', up);
  });
  split.addEventListener('keydown', (e) => {
    const w = left.getBoundingClientRect().width;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setLeft(w + (ltrKey(e.key) === 'ArrowRight' ? 1 : -1) * SPLITTER_STEP_PX);
    else if (e.key === 'Home') setLeft(MIN_PANE_PX);
    else if (e.key === 'End') setLeft(Infinity);
    else return;
    e.preventDefault();
  });

  const bodyRowIndex = (el: Element | null): number => {
    const row = el?.closest('[role=row]');
    if (!row?.closest('.fs-grid-body')) return -1;
    return Number(row.getAttribute('aria-rowindex')) - 1 - gridHead;
  };
  /** Moves grid focus from the input row to the same column of task `id`; a commit that left the grid keeps its focus. */
  const focusCreated = (id: Id): void => {
    const cell = activeIn(gridEl);
    const row = cell && gridEl.contains(cell) && cell.getAttribute('role') === 'gridcell' ? rows.rows[bodyRowIndex(cell)] : undefined;
    const at = grid.getRows().indexOf(id);
    if (row?.kind === 'record' && row.id === newRow && at >= 0) grid.focusCell(at, Number(cell!.getAttribute('aria-colindex')) - 1);
  };
  /** Scrolls row `i` into view; the caller draws. */
  const bringRow = (i: number): void => {
    const viewH = right.clientHeight - headH;
    const at = rowCap.position;
    const over = stuck?.stuckOver(i) ?? 0;
    if (i * rh - over < at) scrollToY(i * rh - over);
    else if ((i + 1) * rh > at + viewH) scrollToY((i + 1) * rh - viewH);
  };
  /** Scrolls the content span into view and draws. */
  const showX = (x: number, width: number): void => {
    const w = right.clientWidth;
    if (x < viewX() || width > w) scrollToX(x);
    else if (x + width > viewX() + w) scrollToX(x + width - w);
    readView();
    paint();
  };
  /** The cells of load row `i` with a bucket that touch content x `a` to `b`, in time order. */
  const loadCells = (i: number, a: number, b: number) => {
    const cells = ticks(scale, Math.max(0, a), Math.min(scaleWidth(scale), b)).at(-1)?.cells ?? [];
    const values = loadIn(loads[i]!, cells);
    return cells.flatMap((c, k) => (values[k]!.load > 0 || values[k]!.available > 0 ? [{ ...c, row: i }] : []));
  };
  /** The cell of load row `i` at the time the keys are on. */
  const loadCellAt = (i: number, t: Minute) => loadCells(i, xOf(scale, t) - 1, xOf(scale, t) + 1).find((c) => c.start <= t && c.end > t);
  /** Moves the keys' load cell to the next one with a bucket, or, before any, onto the first in view, an overloaded one before others. False where there is none. */
  const stepLoad = (key: string): boolean => {
    const at = loadAt;
    let next: { row: number; x: number; width: number; start: Minute } | undefined;
    const W = scaleWidth(scale);
    if (!at) {
      const view = { x: viewX(), y: loadPane.scrollTop };
      const shown = [...loadBody.children].flatMap((el) => {
        const cell = cellOf.get(el)!;
        const { x, width } = spanX(scale, cell.start, cell.end);
        const y = cell.row * rh;
        return x + width > view.x + 1 && x < view.x + right.clientWidth - 1 && y >= view.y - 1 && y + rh <= view.y + loadPane.clientHeight + 1 ? [{ ...cell, x, width, over: el.hasAttribute('data-over') }] : [];
      });
      next = shown.sort((a, b) => Number(b.over) - Number(a.over) || a.row - b.row || a.start - b.start)[0];
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const by = key === 'ArrowUp' ? -1 : 1;
      for (let i = at.row + by; !next && i >= 0 && i < loads.length; i += by) next = loadCellAt(i, at.start);
    } else {
      // Screen sides, so the keys need no mirroring in `rtl`.
      const by = key === 'ArrowLeft' ? -X_CHUNK_PX : X_CHUNK_PX;
      const later = by > 0 !== rtl;
      for (let x = xOf(scale, at.start); !next && x >= 0 && x <= W; x += by) {
        const cells = loadCells(at.row, Math.min(x, x + by), Math.max(x, x + by)).filter((c) => (later ? c.start > at.start : c.end <= at.start));
        next = later ? cells[0] : cells.at(-1);
      }
    }
    if (!next) return false;
    loadAt = { row: next.row, start: next.start };
    const y = next.row * rh;
    if (y < loadPane.scrollTop) loadPane.scrollTop = y;
    else if (y + rh > loadPane.scrollTop + loadPane.clientHeight) loadPane.scrollTop = y + rh - loadPane.clientHeight;
    showX(next.x, next.width);
    return true;
  };
  /** Chooses the load cell for a gesture, or lets it go when it is the chosen one, and brings its first task into view where none is. */
  const chooseLoad = (cell: { readonly row: number; readonly start: Minute; readonly end: Minute } | null): void => {
    if (frame) flushNow();
    const row = cell && loads[cell.row]!;
    const again = loadChosen && row && cell && loadChosen.resource === row.id && loadChosen.start === cell.start && loadChosen.end === cell.end;
    if (cell) loadAt = { row: cell.row, start: cell.start };
    setLoad(row && cell && !again ? loadOf(row, cell) : null);
    const at = (loadChosen?.ids ?? []).map(rowOf).filter((i) => i >= 0);
    const seen = (i: number): boolean => i * rh >= rowCap.position && (i + 1) * rh <= rowCap.position + right.clientHeight - headH;
    if (at.length && !at.some(seen)) bringRow(Math.min(...at));
    readView();
    paint();
    reportLoad();
    if (loadChosen) announce(msg.loadSelected(loadChosen.ids.map(nameOf), { ...loadChosen, resource: row!.name }));
  };
  const scrollToTask = (id: Id): boolean => {
    if (frame) flushNow();
    const row = rowOf(id);
    if (row < 0) return false;
    bringRow(row);
    const s = spans.get(id);
    if (s) {
      const { x, width } = spanX(scale, s.start, s.end);
      const view = viewX();
      if (x < view || x + width > view + right.clientWidth) scrollEdgeTo(xOf(scale, s.start), 'start');
    }
    readView();
    paint();
    return true;
  };
  const focusBar = (id: Id): boolean => {
    if (frame) flushNow();
    if (!spans.has(id) || !scrollToTask(id)) return false;
    focusId = activeId = id;
    paint();
    bars.peek(String(id))?.focus({ preventScroll: true });
    return true;
  };
  left.addEventListener(
    'keydown',
    (e) => {
      const cell = e.target as HTMLElement;
      if (!cell.classList?.contains('fs-grid-cell') || cell.getAttribute('role') !== 'gridcell') return;
      const id = idAt(bodyRowIndex(cell));
      if (id === undefined) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && rowKey(id, ltrKey(e.key))) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Past the last column the row continues into its bar.
      if (ltrKey(e.key) !== 'ArrowRight' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || cell.getAttribute('aria-colindex') !== gridEl.getAttribute('aria-colcount')) return;
      if (!focusBar(id)) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  /** Focuses the next bar `step` rows away, skipping rows without one; returns its task. */
  const focusNext = (id: Id, step: 1 | -1): Id | undefined => {
    for (let i = rowOf(id) + step; i >= 0 && i < rows.rows.length; i += step) {
      const next = idAt(i);
      if (next !== undefined && spans.has(next) && focusBar(next)) return next;
    }
    return undefined;
  };
  layer.bars.addEventListener('keydown', (e) => {
    const id = focusId;
    if (id === undefined || e.altKey) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== 'a') return;
      e.preventDefault();
      if (!session) grid.selectAll();
      return;
    }
    const row = rowOf(id);
    if (e.key === ' ' && !session) {
      e.preventDefault();
      select(e.shiftKey ? range(id, false) : toggle(id));
    } else if (ltrKey(e.key) === 'ArrowLeft') {
      e.preventDefault();
      grid.focusCell(row, Number(gridEl.getAttribute('aria-colcount')) - 1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = focusNext(id, e.key === 'ArrowUp' ? -1 : 1);
      if (next !== undefined && e.shiftKey) select(range(next, false, id));
      else if (next === undefined && e.key === 'ArrowDown' && !e.shiftKey) totals?.focus(spans.get(id)?.start);
    } else if ((e.key === '[' || e.key === ']') && !session) {
      // The whole bar and the segments in order make a ring: `]` steps forward, `[` back. The focused element names the
      // segment, so nothing is announced.
      const n = spans.get(id)?.segments?.length ?? 0;
      if (!n) return;
      e.preventDefault();
      focusPart(id, ((segmentIndex(e.target as Element) + 1 + (e.key === ']' ? 1 : n)) % (n + 1)) - 1);
    }
  });
  layer.bars.addEventListener('focusin', (e) => {
    const id = idOf.get(e.target as Element);
    if (id !== undefined) focusId = activeId = id;
  });
  // Checked after the event, as the grid's editor is: a paint that unmounts the focused bar fires this focusout from
  // inside the paint, and focusBar gives focus to the next bar only after that paint.
  layer.bars.addEventListener('focusout', (e) => focusLost(e.target as Element));
  function focusLost(lost: Element): void {
    queueMicrotask(() => {
      const now = activeIn(layer.bars);
      if (layer.bars.contains(now)) return;
      // A segment that an edit merged away hands focus to its task's bar.
      const id = lost.isConnected ? undefined : idOf.get(lost);
      const bar = id === undefined ? undefined : bars.peek(String(id));
      if (bar?.isConnected && (now === null || now === doc.body)) return bar.focus({ preventScroll: true });
      if (session && session.kind !== 'row' && session.via === 'keyboard') cancelEdit();
      focusId = undefined;
      paint();
    });
  }

  // Editing: bar drag modes (move, resize, progress, link) and a keyboard move mode. `editable` and `locked` are
  // defined with the grid source above, which asks them for every cell edit, paste, fill and clear.
  // The second class is the hook for --fs-time-noncritical-opacity: only a Gantt that marks critical bars fades the others.
  const markClasses = (): void => {
    root.classList.toggle('fs-gantt-readonly', !editable());
    root.classList.toggle('fs-gantt-critical', Boolean(options.critical));
    root.classList.toggle('fs-gantt-sticky', Boolean(options.stickyContent));
  };
  markClasses();
  // The grid pane handles the same keys itself; here the timeline does, outside an edit in progress.
  right.addEventListener('keydown', (e) => {
    const zoom = e.altKey || e.ctrlKey || e.metaKey ? 0 : e.key === '+' || e.key === '=' ? -1 : e.key === '-' ? 1 : 0;
    if (zoom) {
      if (session) return;
      e.preventDefault();
      const span = focusId === undefined ? undefined : spans.get(focusId);
      const start = span?.segments?.[segmentIndex(e.target as Element)]?.start ?? span?.start;
      zoomStep(zoom, start === undefined ? undefined : right.getBoundingClientRect().left + right.clientLeft + xOf(scale, start) - viewX(), true);
      announce(msg.zoom(levels[zoomAt]!.name));
      return;
    }
    const history = historyKey(e);
    if (!history || !editable() || session) return;
    e.preventDefault();
    if (store[history]()) announce(msg.history(history));
  });
  const snapUnit = (): UnitStep => scale.rows.at(-1) ?? { unit: 'day' };
  const configOf = (calendar?: WorkCalendar): DragConfig => ({ scale, snap: snapUnit(), ...(calendar && { calendar }) });
  /** A record with only an end is unscheduled, so it moves in calendar time, snapped to the scale only. */
  const itemConfig = (s: Pick<ItemSession, 'single' | 'calendar'>): DragConfig => configOf(s.single ? undefined : s.calendar);
  /** The pointer of a drag and the element that captures it: the timeline body, or the grid for a row drag. */
  let pointer: { readonly id: number; readonly el: HTMLElement; cx: number; cy: number } | null = null;
  /** Where a long press landed, while the drag it picked up runs; null under a mouse, a pen, or no drag at all. */
  let heldAt: { readonly x: number; readonly y: number } | null = null;
  let offDoc = (): void => {};

  /** The row a bar's edit is drawn on: the held marker's summary row, else its own. */
  const editRow = (id: Id): number => {
    const s = session?.kind === 'item' && session.id === id ? session : null;
    return rowOf(s?.marker ?? id);
  };
  /** A drawn bar's ends in content px (a milestone's diamond corners) and its row top. */
  const extent = (id: Id): { x0: number; x1: number; y: number; span: TaskSpan } | null => {
    const span = spanOf(id);
    const row = editRow(id);
    if (!span || row < 0) return null;
    if (span.kind === 'milestone') {
      const x = xOf(scale, span.start);
      const half = Math.ceil(milestoneSize * Math.SQRT1_2);
      return { x0: x - half, x1: x + half, y: row * rh, span };
    }
    const b = barBox(span.kind, span.start, span.end, 0, span.single);
    return { x0: b.x, x1: b.x + b.width, y: row * rh, span };
  };
  /** A split task's segments as drawn (`drawSegments`), in content px, with their work. */
  const boxesOf = (id: Id, segments: readonly Segment[]): SegmentBox[] => {
    const cal = reader.calendarOf(store.get(id) as R);
    return segments.map((s) => {
      const b = barBox('task', s.start, s.end, 0);
      return { x0: b.x, x1: b.x + b.width, work: cal.workBetween(s.start, s.end) };
    });
  };
  const ltrBoxes = (boxes: readonly SegmentBox[]): readonly SegmentBox[] => {
    const w = scaleWidth(scale);
    return rtl ? boxes.map((b) => ({ ...b, x0: w - b.x1, x1: w - b.x0 })) : boxes;
  };
  const ltrX = (x: number): number => (rtl ? scaleWidth(scale) - x : x);
  /** Where a split task's fill ends (`fillX`), measured from its start edge: the right one in `rtl`. */
  const gripX = (boxes: readonly SegmentBox[], share: number): number => ltrX(fillX(ltrBoxes(boxes), share));
  const point = (cx: number, cy: number): { x: number; y: number } => {
    const r = right.getBoundingClientRect();
    // Off the element and over the window the caps hold, not off `position`: a drag's edge scroll moves the pane
    // and asks for the point under the pointer in the same frame, before the scroll event has run.
    return { x: cx - r.left - right.clientLeft + elementX() + xCap.offset, y: cy - r.top - headH + right.scrollTop + rowCap.offset };
  };
  /** The link end under content point (x, y): the near half of the bar in that row, handles included. */
  const handleAt = (x: number, y: number): LinkHandle<Id> | null => {
    const id = idAt(Math.floor(underStuck(y) / rh));
    const e = id === undefined ? null : extent(id);
    if (id === undefined || !e || x < e.x0 - handlePx() || x > e.x1 + handlePx()) return null;
    return { id, side: x < (e.x0 + e.x1) / 2 !== rtl ? 'start' : 'end' };
  };

  /** Where a date drop puts its row: the engine's span once the preview of this drop is in, else the snapped one. */
  const dropSpan = (s: RowSession): Span | null => {
    if (s.drop?.kind !== 'dates') return null;
    const shown = s.shown?.key === keyOf(s.drop) ? s.shown.result : undefined;
    return (shown?.ok && shown.tasks.get(s.id)) || s.drop;
  };
  /** The end of a date drop's ghost, a milestone's diamond corners around it, and its row top; null off the timeline. */
  const dropExtent = (s: RowSession): { x0: number; x1: number; y: number } | null => {
    const row = rowOf(s.id);
    const span = dropSpan(s);
    if (!span || row < 0) return null;
    const half = reader.kind(store.get(s.id) as R) === 'milestone' ? Math.ceil(milestoneSize * Math.SQRT1_2) : 0;
    const x = xOf(scale, span.end);
    return { x0: x - half, x1: x + half, y: row * rh };
  };
  const placeBadge = (): void => {
    const s = session?.kind === 'item' || session?.kind === 'row' ? session : null;
    const mark = s ? (s.shown?.text ? { id: s.id, text: s.shown.text, refused: !s.shown.result.ok } : null) : arriving ? { id: '', text: arriving.at.refused ?? '', refused: true } : notice && { ...notice, refused: true };
    const e = !mark?.text ? null : s?.kind === 'row' ? dropExtent(s) : arriving ? arrivalExtent(arriving) : (notice?.at ?? extent(mark.id));
    // Past the end edge; in `rtl` the badge's right edge sits there. A mark for a bar the body no longer holds is
    // left out: its place is outside the window, which the browser does not lay out.
    const x = e === null ? 0 : edgeX(e, 'end') + (rtl ? -6 : 6);
    badge.hidden = !e || !holds(x, e.y);
    if (!mark || !e || badge.hidden) return;
    if (badge.textContent !== mark.text) badge.textContent = mark.text;
    setAttr(badge, 'data-refused', mark.refused ? '' : null);
    setStyle(badge, 'left', bodyX(x));
    setStyle(badge, 'top', bodyY(e.y + (rh - 18) / 2));
  };
  const placeHandles = (): void => {
    const on = handleBar();
    const px = handlePx();
    // The link handles stay on a locked bar, since a link writes the successor; `readOnly: true` takes them all.
    const e = on !== undefined && editable() && !session ? extent(on) : null;
    for (const [i, el] of handles.entries()) {
      const x = e === null ? 0 : (i === 0) !== rtl ? e.x0 - px + 1 : e.x1 - 1;
      el.hidden = !e || !linkable || !holds(x, e.y);
      if (el.hidden || !e) continue;
      setStyle(el, 'left', bodyX(x));
      setStyle(el, 'top', bodyY(e.y + (rh - px) / 2));
    }
    const progress = e?.span.kind === 'task' && fields.progress !== undefined && editable(on!) ? (reader.read<number>(store.get(on!) as R, fields.progress) ?? 0) : undefined;
    // A split task's grip sits where its fill ends, a share of its segment work.
    const gx = !e || progress === undefined ? 0 : e.span.segments ? gripX(boxesOf(on!, e.span.segments), progress) : edgeX(e, 'start') + (rtl ? -1 : 1) * (e.x1 - e.x0) * Math.min(Math.max(progress, 0), 1);
    grip.hidden = progress === undefined || !e || !holds(gx, e.y);
    if (!e || progress === undefined || grip.hidden) return;
    setStyle(grip, 'left', bodyX(gx));
    setStyle(grip, 'top', bodyY(e.y + barTop + barH - px / 2));
  };
  /** The dashed line of a link being made: to the pointer, or to the chosen end of the target bar. */
  const drawDraft = (): void => {
    const s = session?.kind === 'link' ? session : null;
    const e = s ? extent(s.id) : null;
    let to: { x: number; y: number } | null = null;
    if (s?.via === 'pointer' && s.drag.kind === 'dragging') to = { x: s.x, y: s.y };
    else if (s?.via === 'keyboard' && s.over && s.over.id !== s.id) {
      const t = extent(s.over.id);
      if (t) to = { x: edgeX(t, s.over.side), y: t.y + rh / 2 };
    }
    if (!s || !e || !to) return setAttr(draft, 'd', null);
    const L = xWin.left;
    const top = rowAxis.range().start * rh;
    setAttr(draft, 'd', `M${edgeX(e, s.side) - L},${e.y + rh / 2 - top}L${to.x - L},${to.y - top}`);
  };
  /** Ghosts of the tasks the latest preview moves, in the rows on screen, and the edit marks. */
  function paintEdit(): void {
    const s = session?.kind === 'item' || session?.kind === 'row' ? session : null;
    const own = s?.kind === 'row' ? dropSpan(s) : null;
    const result = s?.kind === 'row' && !own ? undefined : s?.shown?.result;
    const tasks = result?.ok ? result.tasks : undefined;
    if (s && (tasks || own)) {
      const ghost = (id: Id, i: number): void => {
        const span = spanOf(id);
        const g = own && id === s.id ? own : tasks?.get(id);
        if (!g || (!span && g !== own) || (s.kind === 'item' && id === s.id && g.start === s.at.start && g.end === s.at.end)) return;
        const kind = span?.kind ?? reader.kind(store.get(id) as R);
        // A split task's ghost is a box per segment. The scheduler moves it as one block, so its segments as drawn
        // move by the work its start moved.
        const cal = reader.calendarOf(store.get(id) as R);
        const parts = span?.segments && shiftSegments(cal, span.segments, cal.workBetween(span.start, g.start));
        (parts ?? [g]).forEach((p, k) => {
          const el = ghosts.take(parts ? `${String(id)}:${k}` : String(id));
          setAttr(el, 'data-id', String(id));
          setAttr(el, 'data-kind', kind);
          place(el, kind, p.start, p.end, i * rh);
        });
      };
      const range = rowAxis.range();
      // A held marker's task is ghosted on the marker's row, which a collapse does not hide, not on its own.
      const held = s.kind === 'item' && s.marker !== undefined;
      for (let i = range.start; i < range.end; i++) {
        const id = idAt(i);
        if (id !== undefined && !(held && id === s.id)) ghost(id, i);
      }
      const row = editRow(s.id);
      if (held && row >= range.start && row < range.end) ghost(s.id, row);
    }
    if (arriving?.at.at) {
      const el = ghosts.take(`${uid}-in`);
      const kind = reader.kind(arriving.at.record);
      setAttr(el, 'data-kind', kind);
      place(el, kind, arriving.at.at.start, arriving.at.at.end, arriving.y);
    }
    ghosts.end();
    placeBadge();
    placeHandles();
    drawDraft();
    placeDrop();
  }

  // Scheduler previews: one at a time, only for a span not yet asked, and PREVIEW_GAP_MS after the last one ended,
  // so a drag runs the engine a bounded number of times however fast the pointer moves.
  let pumpTimer: ReturnType<typeof setTimeout> | 0 = 0;
  let inFlight = false;
  let lastPreview = -Infinity;
  /**
   * Writes the edited span. A task or milestone takes it; a summary or a selection moves every dated member, the
   * dragged record included, by the work its bar moved, so durations and the work between linked tasks stay as they were.
   */
  const writeEdit = (d: Pick<Draft<R>, 'get' | 'update'>, s: ItemSession, at: Span, segments: SegmentDrag | null): void => {
    const { times } = reader;
    // A dragged task or milestone lands where its bar was dropped; the rest of a selection moves by the same work.
    if (s.single) d.update(s.id, (r) => times.write(r, s.single === 'end' ? { end: at.end } : { start: at.start }));
    else if (segments) writeSegments(d, s.id, s.calendar, segments.at);
    else if (s.bar !== 'summary') {
      const task = s.bar === 'task';
      d.update(s.id, (r) =>
        times.write(r, {
          ...(times.start(r) !== undefined && { start: at.start }),
          ...(times.end(r) !== undefined && { end: at.end }),
          ...(task && times.duration(r) !== undefined && { duration: s.calendar.workBetween(at.start, at.end) }),
        }),
      );
    }
    const work = s.calendar.workBetween(s.from.start, at.start);
    for (const id of s.members) {
      if (id === s.id && s.bar !== 'summary') continue;
      const r = d.get(id);
      const next = r === undefined ? r : shiftMember(reader, r, work);
      if (next !== r) d.update(id, () => next!);
    }
  };
  /** A split task's segments, and its start, end and duration fields where they hold a value. */
  const writeSegments = (d: Pick<Draft<R>, 'update'>, id: Id, cal: WorkCalendar, w: SegmentWrite): void => {
    const duration = w.segments.reduce((sum, p) => sum + cal.workBetween(p.start, p.end), 0);
    d.update(id, (r) => reader.times.write(r, { segments: w, start: w.segments[0]!.start, end: w.segments.at(-1)!.end, duration }));
  };
  /** The records and, for each summary among them, every record under it. */
  const membersOf = (roots: readonly Id[]): Id[] => {
    const out = [...new Set(roots)].filter((id) => store.get(id) !== undefined);
    const summaries = out.filter((id) => reader.kind(store.get(id) as R) === 'summary');
    if (!summaries.length || fields.parent === undefined) return out;
    const children = new Map<Id, Id[]>();
    for (const c of store.ids()) {
      const p = reader.read<Id>(store.get(c) as R, fields.parent);
      if (p === undefined || p === c) continue;
      const list = children.get(p);
      if (list) list.push(c);
      else children.set(p, [c]);
    }
    const seen = new Set(out);
    for (let k = 0; k < summaries.length; k++) {
      for (const c of children.get(summaries[k]!) ?? []) {
        if (seen.has(c)) continue;
        seen.add(c);
        out.push(c);
        summaries.push(c);
      }
    }
    return out;
  };
  /** What a move of `id` takes along: the whole selection when `id` is one of several selected tasks. */
  const movedWith = (id: Id): Id[] => (selected.has(id) && selected.size > 1 ? [...selected].filter((x) => x === id || editable(x)) : [id]);
  /**
   * A gesture's selection: applied to the grid, which announces its size, and repainted on the bars, then reported.
   * A controlled Gantt only reports it. The same tasks again do neither.
   */
  const select = (change: (sel: GridSelection) => GridSelection): void => {
    // The task grid holds every record, so its selection is an id list: `selectAll: 'query'` is range mode only and
    // the Gantt passes no such option. A query selection could only come from outside, and holds no ids to take.
    const now = grid.getSelection();
    const next = change(now.all ? { ids: [], anchor: now.anchor, ranges: now.ranges } : now);
    if (sameSelection(next.ids)) return;
    if (!controlled) {
      grid.setSelection(next);
      selected = new Set(grid.getSelection().ids ?? []);
      paint();
    }
    options.onSelectionChange?.({ ids: controlled ? next.ids : [...selected] });
  };
  const only = (id: Id) => (sel: GridSelection): GridSelection => ({ ...sel, ids: [id], anchor: id });
  const toggle = (id: Id) => (sel: GridSelection): GridSelection => ({ ...sel, ids: selected.has(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id], anchor: id });
  /** The rows from the anchor (or `from` without a shown one) to `id` in display order, added to the selection when `add`. */
  const range = (id: Id, add: boolean, from = id) => (sel: GridSelection): GridSelection => {
    const anchor = sel.anchor !== null && rowOf(sel.anchor) >= 0 ? sel.anchor : from;
    const [a, b] = [rowOf(anchor), rowOf(id)].sort((x, y) => x - y);
    const ids: Id[] = [];
    for (let i = a!; i <= b!; i++) {
      const r = idAt(i);
      if (r !== undefined) ids.push(r);
    }
    return { ...sel, ids: add ? [...new Set([...sel.ids, ...ids])] : ids, anchor };
  };
  /** What a keyboard step announces: the task, or the segment it holds with that segment's dates. */
  const stepInfo = (s: ItemSession): BarInfo => {
    const info = barInfo(s.id, spanOf(s.id)!);
    const d = s.segments;
    if (d?.grip.kind !== 'segment') return info;
    const p = d.at.segments[heldIndex(d, d.grip.index)]!;
    return { ...info, start: p.start, end: p.end, duration: s.calendar.workBetween(p.start, p.end) };
  };
  /**
   * The latest end of the dated tasks, with `moved` dates over the drawn ones, and of the tasks `moved` dates. A summary
   * spans its tasks, so only a childless one, which schedules as a task, counts.
   */
  const finishOf = (moved?: ReadonlyMap<Id, { readonly end: Minute }>): Minute => {
    const parents = new Set(Array.from(spans.keys(), parentIdOf));
    let max = -Infinity;
    for (const [id, span] of spans) if (span.kind !== 'summary' || !parents.has(id)) max = Math.max(max, moved?.get(id)?.end ?? span.end);
    for (const [id, at] of moved ?? []) {
      const r = spans.has(id) ? undefined : store.get(id);
      if (r !== undefined && reader.kind(r) !== 'summary') max = Math.max(max, at.end);
    }
    return max as Minute;
  };
  const finishText = (finish: Shown['finish']): string => (finish ? `, ${msg.finishMoved(formatMinute(finish.before), formatMinute(finish.after))}` : '');
  const finishMoved = (before: Minute, after: Minute): Shown['finish'] => (before !== after && Number.isFinite(before) && Number.isFinite(after) ? { before, after } : undefined);
  /**
   * The first locked task a preview would write that the edit did not touch itself, if any. `autoSchedule` moves a
   * task's successors in the same transaction, so moving an open task can write a record the app locked. Summaries
   * are left out: their dates follow from their children, so nothing of their own is written. Only asked of a
   * function `readOnly`; `true` has already stopped the edit.
   */
  const pushedLock = (result: Preview, own: ReadonlySet<Id>): Id | undefined => {
    if (!result.ok || typeof options.readOnly !== 'function') return undefined;
    for (const id of result.tasks.keys()) {
      const r = own.has(id) ? undefined : store.get(id);
      if (r !== undefined && reader.kind(r) !== 'summary' && locked(id)) return id;
    }
    return undefined;
  };
  /** `pushedLock` of the preview a session is showing, cached on that preview: `paint` reads it once a frame. */
  let pushAsked: Shown | null = null;
  let pushLocked: Id | undefined;
  const pushesLock = (s: ItemSession | RowSession): Id | undefined => {
    const shown = s.shown;
    if (!shown) return undefined;
    if (shown !== pushAsked) {
      pushAsked = shown;
      pushLocked = pushedLock(shown.result, new Set(s.kind === 'item' ? s.members : [s.id]));
    }
    return pushLocked;
  };
  /**
   * What a keyboard step reads: why `canDrop` refuses the place it reached, else which locked task the schedule
   * would push, else the scheduler's refusal, else where the step landed. One function, so the step itself and the
   * preview that answers later read the same thing.
   */
  const stepText = (s: ItemSession, shown: Shown | null): string => {
    const pushed = shown ? pushedLock(shown.result, new Set(s.members)) : undefined;
    return refusesDrop(s.id, s.at)
      ? msg.cannotDrop(nameOf(s.id))
      : pushed !== undefined
        ? msg.readOnly(nameOf(pushed))
        : shown && !shown.result.ok
          ? shown.text
          : msg.editAt(stepInfo(s), shown?.affected ?? 0, s.mode) + finishText(shown?.finish);
  };
  const showPreview = (s: ItemSession | RowSession, key: string, result: Preview): void => {
    const affected = result.ok ? result.tasks.size - (result.tasks.has(s.id) ? 1 : 0) : 0;
    const text = result.ok ? (affected ? msg.affected(affected) : '') : msg.refused(result.refusal, nameOf);
    const finish = result.ok && s.kind === 'item' && s.via === 'keyboard' ? finishMoved(finishOf(), finishOf(result.tasks)) : undefined;
    s.shown = { key, result, affected, text, ...(finish && { finish }) };
    paint();
    if (s.kind === 'item' && s.via === 'keyboard' && key === writeKey(s.at, s.segments?.at.segments)) announce(stepText(s, s.shown));
  };
  const pump = (): void => {
    pumpTimer = 0;
    const s = session;
    const scheduler = options.scheduler;
    if (!scheduler || inFlight || !s) return;
    let key: string;
    let write: (d: Pick<Draft<R>, 'get' | 'update'>) => void;
    if (s.kind === 'item') {
      const { at, segments } = s;
      key = writeKey(at, segments?.at.segments);
      write = (d) => writeEdit(d, s, at, segments);
    } else if (s.kind === 'row' && s.drop?.kind === 'dates') {
      const drop = s.drop;
      key = keyOf(drop);
      write = (d) => writeDates(d, s.id, drop);
    } else return;
    if (key === s.asked) return;
    const wait = lastPreview + PREVIEW_GAP_MS - performance.now();
    if (wait > 0) {
      pumpTimer = setTimeout(pump, wait);
      return;
    }
    s.asked = key;
    inFlight = true;
    const done = (result: Preview | null): void => {
      inFlight = false;
      lastPreview = performance.now();
      if (result && session === s && !destroyed) showPreview(s, key, result);
      kick();
    };
    const own = ownBreaks(write);
    if (own) return done({ ok: false, refusal: own });
    try {
      Promise.resolve(scheduler.preview(write)).then(done, () => done(null));
    } catch {
      done(null);
    }
  };
  const kick = (): void => {
    if (!pumpTimer && !destroyed) pumpTimer = setTimeout(pump);
  };

  /**
   * Moves the held span to `p` (clamped for a resize), a split task's segments with it, redrawing only that bar unless
   * the scale has to widen.
   */
  const moveTo = (s: ItemSession, p: Span, mode: ItemDragMode): void => {
    const held = s.bar === 'task' ? clampSpan(mode, p, snapUnit(), s.calendar, scale.weekStart, scale.calendarSystem) : p;
    const d = s.segments;
    const segments = d && { ...d, held, at: fromRead(d.base, dragSegments(s.calendar, d.base.segments, holdOf(d.grip, mode, d.base.segments.length), mode, held)) };
    const list = segments?.at.segments;
    const at = list ? { start: list[0]!.start, end: list.at(-1)!.end } : held;
    if (writeKey(at, list) === writeKey(s.at, s.segments?.at.segments)) return;
    s.at = { start: at.start, end: at.end };
    s.segments = segments;
    const out = at.start < scale.origin || at.end > scale.end;
    if (out) {
      const dx = rescale();
      // The grab x is in content px, which just shifted under the pointer.
      if (s.drag.kind === 'dragging') s.drag = { ...s.drag, x: s.drag.x + dx };
      readView();
    }
    // A held marker is one of the task's markers, which only a paint redraws.
    if (out || s.marker !== undefined) paint();
    else {
      const el = bars.peek(String(s.id));
      const row = rowOf(s.id);
      if (el && row >= 0) drawBar(s.id, row * rh, el);
      placeBadge();
    }
    kick();
  };

  const endSession = (): void => {
    if (!session) return;
    session = null;
    heldAt = null;
    dropAsked = '';
    if (pointer) {
      const { id, el } = pointer;
      pointer = null;
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    }
    root.classList.remove('fs-gantt-rowdrag');
    doc.removeEventListener('keydown', onDragKey, true);
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    clearTimeout(pumpTimer);
    pumpTimer = 0;
    // Paint from the store now, so a saved bar does not show its old dates for a frame. A cancelled drag that widened
    // the scale gives the room back.
    if (frame) flushNow();
    else {
      rescale();
      readView();
      paint();
    }
  };
  const cancelEdit = (): void => {
    const s = session;
    if (!s) return;
    const moved = s.kind === 'progress' || (s.kind === 'row' ? s.moving : s.drag.kind !== 'pending');
    endSession();
    if (moved) announce(msg.cancelled(nameOf(s.id)));
  };
  /** Ends the edit and shows `text` beside the bar of `id` and in the live region. */
  const notify = (id: Id, text: string): void => {
    endSession();
    notice = { id, text };
    placeBadge();
    announce(text);
  };
  const refuse = (id: Id, refusal: GanttRefusal): void => notify(id, msg.refused(refusal, nameOf));
  /** What the last `notify` said, read through a call so a caller that cleared `notice` first sees the new one. */
  const noticed = (): string | null => notice?.text ?? null;
  /** A keyboard edit a lock refuses: nothing changes, and the live region says why rather than staying silent. */
  const sayLocked = (id: Id): true => {
    announce(msg.readOnly(nameOf(id)));
    return true;
  };
  /** What the task has done: a finished one is not moved at all, one under way only by its end, as the engine has it. */
  const actualMode = (id: Id): 'started' | 'finished' | null => {
    const r = store.get(id);
    const a = r === undefined ? undefined : actualOf(r);
    return a === undefined ? null : a.end === undefined ? 'started' : 'finished';
  };
  /** Whether what the task has done leaves room for a drag of `mode`; it says the engine's own reason when it does not. */
  const movable = (id: Id, mode: ItemDragMode): boolean => {
    const m = actualMode(id);
    if (m === null || (m === 'started' && mode === 'resize-end')) return true;
    announce(msg.refused({ kind: 'actual', tasks: [id] }, nameOf));
    return false;
  };
  type Write = (d: Pick<Draft<R>, 'get' | 'update'>) => void;
  /**
   * One store transaction; `autoSchedule` adds what it moves to it, so one undo reverts all. A user edit passes its write
   * again as `edit`: what breaks its tasks' own constraints is refused, and a refusal may ask (`refuseOrAsk`).
   */
  const save = (id: Id, write: (d: Draft<R>) => void, text: (changes: readonly Change<R>[]) => string, edit?: Write, saved?: () => void): void => {
    let tx: Transaction<R> | null;
    // A store change since the last frame, such as a load before `recalculate()`, is in the spans first.
    if (frame) flushNow();
    const before = finishOf();
    const own = edit && ownBreaks(edit);
    if (own) return refuseOrAsk(id, own, edit!, text, saved);
    // Every edit this view makes passes `edit` and so comes through here: a bar move, resize, split or join, a date
    // drop, a row move that changes a parent, a link, a progress change and a conflict dialog choice. `autoSchedule`
    // writes the successors in the same transaction, so any of them can reach a task the app locked.
    const pushed = edit && lockPushedBy(edit);
    if (pushed !== undefined) return notify(id, msg.readOnly(nameOf(pushed)));
    try {
      tx = store.transact(write);
    } catch (err) {
      if (err instanceof ScheduleRefusal) return edit ? refuseOrAsk(id, err.refusal, edit, text, saved) : refuse(id, err.refusal);
      if (err instanceof OverlapRefusal) return notify(id, overlapText(err));
      if (err instanceof AmbiguousTimeError) return notify(id, (options.timeEditorMessages?.ambiguousTime ?? TIME_MESSAGES.ambiguousTime)(err.zone));
      endSession();
      throw err;
    }
    endSession();
    // Without a session (a dialog choice) the frame is drawn here, so the spans are the saved ones.
    if (frame) flushNow();
    if (tx) announce(text(tx.changes) + finishText(finishMoved(before, finishOf())));
  };
  const commitItem = (s: ItemSession): void => {
    const { id, at, from, segments } = s;
    const key = writeKey(at, segments?.at.segments);
    if (key === writeKey(from, segments?.from)) return endSession();
    if (refusesDrop(id, at)) return notify(id, msg.cannotDrop(nameOf(id)));
    const members = new Set(s.members);
    const write: Write = (d) => writeEdit(d, s, at, segments);
    const text = (changes: readonly Change<R>[]): string => msg.saved(barInfo(id, spans.get(id)!), changes.filter((c) => !members.has(c.id)).length);
    if (s.shown && !s.shown.result.ok && s.shown.key === key) return refuseOrAsk(id, s.shown.result.refusal, write, text);
    save(id, write, text, write);
  };
  /** Whether a task from `start` to `end` on calendar `cal` breaks dated constraint `c`. */
  const breaks = (c: Constraint | undefined, cal: WorkCalendar, start: Minute, end: Minute): boolean => {
    if (!c || !('date' in c)) return false;
    const at = cal.workBetween(c.date, c.type === 'MSO' || c.type[0] === 'S' ? start : end);
    return c.type.endsWith('NET') ? at < 0 : c.type.endsWith('NLT') ? at > 0 : at !== 0;
  };
  /**
   * What `write` makes the tasks it edits break of their own dated constraints: a start or end dragged or typed past its
   * own SNET, SNLT, FNET, FNLT, MSO or MFO, which the engine would put back at the bound without a word. A conflict like
   * one a link makes, so it is refused or asked about the same way. With `unloaded`, also the links to a predecessor
   * the store does not hold that the app holds to its dates, which the scheduler cannot see. Only with a `scheduler`,
   * which says the store is scheduled. A manual or inactive task and a summary are left out, as the engine does not
   * hold them to it.
   */
  const ownBreaks = (write: Write): Refusal | undefined => {
    if (!options.scheduler || (constraintFields.length === 0 && options.unloaded === undefined)) return undefined;
    const { times } = reader;
    const edited = new Map<Id, R>();
    const get = (id: Id): R | undefined => edited.get(id) ?? store.get(id);
    write({
      get,
      update(id, patch) {
        const r = get(id);
        if (r !== undefined) edited.set(id, typeof patch === 'function' ? patch(r) : { ...r, ...patch });
      },
    });
    const conflicts: Conflict<Id, string>[] = [];
    for (const [task, r] of edited) {
      const before = store.get(task);
      const kind = reader.kind(r);
      const [start, end, duration] = [times.start(r), times.end(r), times.duration(r)];
      if (!before || kind === 'summary' || isUnscheduled(kind, start, end, duration) || !times.changed(before, r) || times.manual(r) || !times.active(r, get)) continue;
      const cal = reader.calendarOf(r);
      // A duration is the length unless the edit wrote the end, as autoSchedule reads it.
      const finish = kind === 'milestone' ? start! : duration !== undefined && end === times.end(before) ? cal.add(start!, duration) : end!;
      if (constraintFields.some((f) => breaks(reader.read<Constraint>(r, f), cal, start!, finish))) conflicts.push({ task, violated: { kind: 'constraint' }, by: { kind: 'current' } });
      // A predecessor the store does not hold that the app holds to its dates: the scheduler never sees the link, so
      // the drop is weighed here the way the engine weighs a link it can see.
      if (options.unloaded)
        (times.predecessors(r) ?? []).forEach((p, i) => {
          if (store.get(p.source) !== undefined) return;
          const u = options.unloaded!(p.source);
          if (!u?.limit || u.start === undefined || u.end === undefined) return;
          const type = p.type ?? 'FS';
          const from = type[0] === 'F' ? u.end : u.start;
          const lag = p.lagUnit === 'percent' ? Math.round((cal.workBetween(u.start, u.end) * (p.lag ?? 0)) / 100) : (p.lag ?? 0);
          const bound = p.lagUnit === 'elapsed' ? ((from + lag) as Minute) : cal.add(from, lag);
          if (cal.workBetween(bound, type[1] === 'S' ? start! : finish) < 0) conflicts.push({ task, violated: { kind: 'link', link: `${String(task)}:${i}` }, by: { kind: 'current' } });
        });
    }
    return conflicts.length ? { kind: 'conflict', conflicts } : undefined;
  };
  /** The open `conflictChoices` dialog. */
  let asking: HTMLDialogElement | null = null;
  /**
   * Refuses `write`, then with `conflictChoices` asks to remove the dated constraints `refusal` says it breaks, or move
   * each to the date the drop puts its task (the date without the constraint), as the same write plus the constraint
   * writes. Both are previewed first; a refused one, and a move that keeps every date, is disabled. Nothing is
   * asked when both are refused, or when the store, the edit, or an open dialog changed meanwhile.
   */
  const refuseOrAsk = (id: Id, refusal: GanttRefusal, write: Write, text: (changes: readonly Change<R>[]) => string, saved?: () => void): void => {
    refuse(id, refusal);
    ask(id, refusal, write, text, saved);
  };
  /** The `conflictChoices` question of `refuseOrAsk`, for a refusal already shown. `saved` runs once a choice is saved. */
  const ask = (id: Id, refusal: GanttRefusal, write: Write, text: (changes: readonly Change<R>[]) => string, saved?: () => void): void => {
    const { scheduler } = options;
    if (!options.conflictChoices || !scheduler || refusal.kind !== 'conflict' || constraintFields.length === 0 || asking) return;
    type Held = { readonly task: Id; readonly field: (typeof constraintFields)[number]; readonly c: { readonly type: DatedConstraintType; readonly date: Minute } };
    let held: Held[] = [];
    for (const task of new Set(refusal.conflicts.flatMap((c) => (c.violated.kind === 'constraint' ? [c.task] : [])))) {
      const r = store.get(task);
      if (r === undefined) continue;
      for (const field of constraintFields) {
        const c = reader.read<Constraint>(r, field);
        if (c && 'date' in c) held.push({ task, field, c });
      }
    }
    if (!held.length) return;
    const version = store.version;
    const plus = (to: (h: Held) => Constraint | undefined): Write => (d) => {
      write(d);
      for (const h of held) d.update(h.task, (r) => writeField(r, h.field, to(h)));
    };
    const passes = async (w: Write): Promise<Preview | null> => {
      try {
        return await scheduler.preview(w);
      } catch {
        return null;
      }
    };
    const remove = plus(() => undefined);
    void (async () => {
      let removed = await passes(remove);
      // Of a task held twice, only the constraint the edit breaks is asked about, and the other stays.
      const free = removed?.ok ? removed.tasks : undefined;
      const kept = held.filter((h) => {
        if (!held.some((x) => x.task === h.task && x !== h)) return true;
        const at = free?.get(h.task);
        return !at || breaks(h.c, reader.calendarOf(store.get(h.task)!), at.start, at.end);
      });
      if (kept.length && kept.length < held.length) {
        held = kept;
        removed = await passes(remove);
      }
      const to = new Map<Held, Minute>();
      for (const h of held) {
        const at = removed?.ok ? removed.tasks.get(h.task) : undefined;
        to.set(h, (h.c.type === 'MSO' || h.c.type[0] === 'S' ? at?.start : at?.end) ?? h.c.date);
      }
      const move = plus((h) => ({ ...h.c, date: to.get(h)! }));
      // A move that keeps every date is the refused edit again.
      const moves = held.some((h) => to.get(h) !== h.c.date);
      const ok = [removed?.ok === true, moves && (await passes(move))?.ok === true];
      if (destroyed || session || asking || store.version !== version || !ok.includes(true)) return;
      const dialog = doc.createElement('dialog');
      dialog.className = 'fs-dialog fs-gantt-ask';
      dialog.setAttribute('role', 'alertdialog');
      dialog.setAttribute('aria-modal', 'true');
      const title = doc.createElement('h2');
      title.className = 'fs-card-title';
      title.id = `${uid}-ask`;
      title.textContent = msg.conflictTitle;
      const desc = doc.createElement('p');
      desc.className = 'fs-card-desc';
      desc.id = `${uid}-ask-text`;
      desc.textContent = held.map((h) => msg.conflictText(nameOf(h.task), h.c, to.get(h)!)).join(' ');
      dialog.setAttribute('aria-labelledby', title.id);
      dialog.setAttribute('aria-describedby', desc.id);
      const button = (label: string, choice?: Write, enabled = true): HTMLButtonElement => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'fs-btn';
        // Cancel is the filled default; the writes are outline.
        if (choice) b.dataset.variant = 'outline';
        b.disabled = !enabled;
        b.textContent = label;
        b.addEventListener('click', () => {
          dialog.close();
          if (!choice) return;
          notice = null;
          placeBadge();
          const was = store.version;
          save(id, choice, text, choice);
          if (store.version !== was) saved?.();
        });
        return b;
      };
      const cancel = button(msg.conflictCancel);
      const foot = doc.createElement('div');
      foot.className = 'fs-dialog-foot';
      foot.append(button(msg.conflictRemove(held.length), remove, ok[0]), button(msg.conflictMove(held.length), move, ok[1]), cancel);
      dialog.append(title, desc, foot);
      // Closing returns the focus to where it was (the bar after a keyboard move).
      dialog.addEventListener('close', () => {
        dialog.remove();
        asking = null;
      });
      root.append(dialog);
      asking = dialog;
      dialog.showModal();
      cancel.focus();
    })();
  };
  /** What a saved task reads as: its bar when it has one, and how many others moved. */
  const savedText = (id: Id) => (changes: readonly Change<R>[]): string => {
    const n = changes.filter((c) => c.id !== id).length;
    const s = spans.get(id);
    return s ? msg.saved(barInfo(id, s), n) : msg.editSaved(nameOf(id), n);
  };
  const titleOf = (r: R): string => reader.read<string>(r, fields.name) ?? '';
  /** The open task detail dialog, at most one, with the way to close it: `destroy` and a conflict choice both use it. */
  let editing: { readonly id: Id; readonly close: () => void } | null = null;
  /** The work day the dialog's length field counts `d` and `w` with: the option's, the duration column's, or the usual one. */
  const editorDay = options.workDay ?? options.columns.find((c) => c.duration?.basis === 'work')?.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  /**
   * Opens the task detail dialog of `id` and says whether it opened. Nothing opens without `editor`, with one already
   * open, during a drag, a keyboard edit or a conflict question, for a task the store does not hold, or for one the
   * app locked: the dialog writes the record, and a locked one takes no write.
   */
  const openEditor = (id: Id, arrival?: Arrival<R>): boolean => {
    const make = options.editor;
    const record = arrival ? arrival.record : store.get(id);
    if (!make || editing || asking || session || destroyed || record === undefined || (!arrival && !editable(id))) return false;
    const span = arrival ? undefined : spans.get(id);
    const box = doc.createElement('dialog');
    box.className = 'fs-dialog fs-gantt-editor';
    const form = doc.createElement('form');
    form.noValidate = true;
    const title = doc.createElement('h2');
    title.className = 'fs-card-title';
    title.id = `${uid}-edit`;
    title.textContent = msg.editTask(arrival ? titleOf(record) : nameOf(id));
    box.setAttribute('aria-labelledby', title.id);
    const body = doc.createElement('div');
    body.className = 'fs-gantt-fields';
    const alert = doc.createElement('p');
    alert.setAttribute('role', 'alert');
    const button = (label: string, submit: boolean): HTMLButtonElement => {
      const b = doc.createElement('button');
      b.type = submit ? 'submit' : 'button';
      b.className = 'fs-btn';
      if (!submit) b.dataset.variant = 'outline';
      b.textContent = label;
      return b;
    };
    const cancel = button(msg.conflictCancel, false);
    const ok = button(msg.save, true);
    const foot = doc.createElement('div');
    foot.className = 'fs-dialog-foot';
    foot.append(cancel, ok);
    form.append(title, body, alert, foot);
    box.append(form);
    root.append(box);
    const io: TaskSectionIo<R> = {
      id: arrival ? undefined : id,
      reader,
      span,
      store,
      resources: options.resources,
      scheduler: options.scheduler,
      unloaded: options.unloaded,
      nameOf,
      editable,
      finish: (tasks) => finishMoved(finishOf(), finishOf(tasks)),
      fields,
      kind: reader.kind(record),
      // The record's own times, not the bar's: a summary's bar may be a rollup and a one-date bar draws at that date.
      start: reader.times.start(record),
      end: reader.times.end(record),
      duration: reader.times.duration(record),
      dateOnly: reader.dateOnlyStart(record),
      elapsed: reader.clocked(record),
      workDay: editorDay,
      messages: msg,
      timeEditorMessages: options.timeEditorMessages,
      // By the id `predecessorColumn` gives its column, so the cell and the dialog name tasks the same way.
      predecessors: options.columns.find((c) => c.id === 'predecessors'),
      zone,
      calendar: reader.calendarOf(record),
      ...(options.dateGrid !== undefined && { dateGrid: options.dateGrid }),
      ...(options.segmentedInput !== undefined && { segmentedInput: options.segmentedInput }),
      ...(options.locale !== undefined && { locale: options.locale }),
      ...(options.hourCycle !== undefined && { hourCycle: options.hourCycle }),
      ...(options.calendarSystem !== undefined && { calendarSystem: options.calendarSystem }),
      ...(options.weekStart !== undefined && { weekStart: options.weekStart }),
      // The same write a drop makes, so a task that gains a start alone gains the length a drop would give it.
      write: (at, onto = record) => withLength(record, reader.times.write(onto, at)),
    };
    let view: TaskEditor<R>;
    try {
      view = make(body, { record, bar: span ? barInfo(id, span) : null, [EDITOR_PORT]: io });
    } catch (err) {
      box.remove();
      throw err;
    }
    const was = activeIn(root) as HTMLElement | null;
    // This dialog's own flag, not `editing`: `close()` closes the box, whose `close` event comes in a later task, by
    // which time another dialog may be the open one. Guarding on `editing` would let that late call end the new one.
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      if (editing?.close === close) editing = null;
      view.destroy?.();
      box.close();
      box.remove();
      // WebKit keeps the dialog's focus for a frame; a reflow first lands the restore on the bar and not on the body.
      void root.offsetWidth;
      // Safari gives a pressed button no focus, so the body had it.
      if (was?.isConnected && was !== doc.body) was.focus();
      else focusBar(added ?? id);
    };
    let added: Id | undefined;
    const commit = (): void => {
      alert.textContent = '';
      let next: R;
      try {
        next = { ...record, ...view.read() };
      } catch (err) {
        alert.textContent = err instanceof EditRefused ? msg.refused(err.refusal, nameOf) : err instanceof Error ? err.message : String(err);
        return;
      }
      // Only the keys the draft changed, so an untouched task saves nothing and takes no undo step. A key the draft
      // gives as undefined is one it cleared: the record loses it, as a grid cell edit of the same field leaves it.
      const patch = Object.fromEntries(Object.entries(next as Record<string, unknown>).filter(([k, v]) => !Object.is(v, (record as Record<string, unknown>)[k]))) as Partial<R>;
      const cleared = Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] === undefined);
      const edited = Object.keys(patch).length > 0;
      const related = [...(view.related?.() ?? [])];
      if (!edited && !related.length && !arrival) return close();
      const held = related.find(([other]) => !editable(other));
      if (held) return void (alert.textContent = msg.readOnly(nameOf(held[0])));
      const patched = (r: R): R => {
        const out = { ...r, ...patch } as Record<string, unknown>;
        for (const k of cleared) delete out[k];
        return out as R;
      };
      const write: Write = (d) => {
        if (edited) d.update(id, patched);
        for (const [other, change] of related) d.update(other, change);
      };
      const { times } = reader;
      const at = { start: times.start(next), end: times.end(next) };
      const moved = at.start !== times.start(record) || at.end !== times.end(record);
      if (arrival ? !arrival.allows(next) : moved && at.start !== undefined && at.end !== undefined && refusesDrop(id, at as Span)) {
        alert.textContent = msg.cannotDrop(arrival ? titleOf(next) : nameOf(id));
        return void ok.focus();
      }
      // The one funnel a drag and a cell edit take: the scheduler's own moves, the conflicts, the locks it pushes
      // and the undo step are all the same. A refusal sets `notice`, which the dialog shows in place of the badge.
      notice = null;
      if (arrival) saveArrival({ ...arrival, record: patched(record) }, (now) => ((added = now), close()));
      else save(id, write, savedText(id), write, close);
      const said = noticed();
      if (said === null) return arrival ? undefined : close();
      alert.textContent = said;
      notice = null;
      placeBadge();
      ok.focus();
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      commit();
    });
    cancel.addEventListener('click', () => box.close());
    // The dialog's own Escape fires `close` in a later task, so a key right after it would meet the dialog still
    // registered as open. Taken here instead, as the scheduler's editor takes it, which ends it in this one.
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      close();
    });
    // Anything else that closes the dialog, a form's own `method=dialog` among them, ends it here.
    box.addEventListener('close', close);
    editing = { id, close };
    // `showModal` puts the focus on the `autofocus` control, or else the first one the editor made.
    box.showModal();
    return true;
  };
  const commitProgress = (s: Extract<Session, { kind: 'progress' }>): void => {
    const f = fields.progress;
    if (s.value === s.from || f === undefined) return endSession();
    const write: Write = (d) => d.update(s.id, typeof f === 'object' ? (r) => f.write(r, s.value) : ({ [f]: s.value } as unknown as Partial<R>));
    save(s.id, write, () => msg.progressSaved(nameOf(s.id), s.value), write);
  };
  /** A link is written on the successor, so that is the record a lock stops: a locked task may still be a predecessor. */
  const commitLink = (source: Id, target: Id, type: GanttLink['type']): void => {
    if (!editable(target)) return void sayLocked(target);
    const f = fields.predecessors as Exclude<typeof fields.predecessors, undefined | ((r: R) => unknown)>;
    const preds = reader.times.predecessors(store.get(target) as R) ?? [];
    const problem = linkProblem(source, target, type, preds, (id) => (successors.get(id) ?? []).map((l) => l.target));
    if (problem) return refuse(target, problem.kind === 'cycle' ? { kind: 'cycle', cycles: [{ tasks: problem.path, links: [] }] } : { kind: problem.kind });
    const write: Write = (d) => d.update(target, (r) => writeField<R, readonly Predecessor[]>(r, f, [...preds, { source, type }]));
    save(target, write, () => msg.linked(nameOf(source), nameOf(target), type), write);
  };
  const parentIdOf = (id: Id): Id | undefined => {
    const r = store.get(id);
    return r === undefined ? undefined : reader.read<Id>(r, fields.parent);
  };
  const newParent = (target: Id, place: RowPlace): Id | undefined => (place === 'into' ? target : parentIdOf(target));
  /** Moves a row `place` the target row: one store move, with the new parent, so one undo puts it back. */
  const commitRow = (id: Id, target: Id, place: RowPlace): void => {
    const parent = newParent(target, place);
    if (target === id) return endSession();
    if (isWithin(parentIdOf, parent, id)) return refuse(id, { kind: 'subtree' });
    if (refusesParent(id, parent)) return notify(id, msg.cannotDrop(nameOf(id)));
    const ids = store.ids();
    const index = dropIndex(ids, id, target, place, parentIdOf);
    const reparent = fields.parent !== undefined && parent !== parentIdOf(id);
    if (!reparent && index === ids.indexOf(id)) return endSession();
    save(
      id,
      (d) => {
        let r = d.get(id) as R;
        if (reparent) r = writeField(r, fields.parent!, parent);
        d.remove(id);
        d.add(r, index);
      },
      () => msg.moved(nameOf(id), place, nameOf(target)),
      // Only the parent write, not the reorder: `remove` and `add` are not what a preview takes, and the order is
      // not what moves a date. A reorder alone writes no field, so it needs no preview at all.
      reparent ? (d) => void d.update(id, (r) => writeField(r, fields.parent!, parent)) : undefined,
    );
  };
  /**
   * The drop under content y: the upper half of a row goes before it, the lower half after it. A summary takes its
   * upper quarter as before and the rest as into, so a row can enter a collapsed or empty summary. Below the last
   * row is after the last top-level row.
   */
  const rowSpotAt = (at: number): RowSpot | null => {
    const y = underStuck(at);
    // A drop on the input row goes after the last top-level row, as one below it does.
    const n = rows.rows.length - (rows.indexOf(newRow) >= 0 ? 1 : 0);
    const i = Math.min(Math.max(Math.floor(y / rh), 0), n - 1);
    let target = idAt(i);
    if (target === undefined) return null;
    let place: RowPlace;
    let markY: number;
    if (y >= n * rh) {
      for (let p = parentIdOf(target), seen = 0; p !== undefined && seen < n; p = parentIdOf(p), seen++) target = p;
      place = 'after';
      markY = n * rh;
    } else {
      const frac = y / rh - i;
      const summary = fields.parent !== undefined && reader.kind(store.get(target) as R) === 'summary';
      place = summary ? (frac < 0.25 ? 'before' : 'into') : frac < 0.5 ? 'before' : 'after';
      markY = (place === 'after' ? i + 1 : i) * rh;
    }
    return { target, place, y: markY + at - y };
  };
  const rowDropAt = (id: Id, y: number): RowDrop | null => {
    const spot = rowSpotAt(y);
    if (!spot) return null;
    const into = newParent(spot.target, spot.place);
    return { kind: 'row', ...spot, refused: spot.target !== id && (isWithin(parentIdOf, into, id) || refusesParent(id, into)) };
  };
  /** The drop under a client point; none off the grid pane, where only a row with no dates has a drop (`dateDropUnder`). */
  const rowDropUnder = (id: Id, cx: number, cy: number): RowDrop | null => {
    const r = left.getBoundingClientRect();
    return cx >= r.left && cx < r.right ? rowDropAt(id, point(cx, cy).y) : null;
  };
  const snappedAt = (cx: number, cy: number): Minute => roundTo(snapUnit(), Math.round(minuteAt(scale, point(cx, cy).x)) as Minute, scale.weekStart, scale.calendarSystem);
  /**
   * Where a task or milestone with no dates lands under a client point over the timeline: the start snapped
   * as a bar move snaps it, and the end its duration or `defaultDuration` gives. None for a dated row or a summary.
   */
  const dateDropUnder = (id: Id, cx: number, cy: number): DateDrop | null => {
    const r = store.get(id);
    const box = right.getBoundingClientRect();
    if (r === undefined || cx < box.left || cx >= box.right || cy < box.top || cy >= box.bottom) return null;
    const { times } = reader;
    const kind = reader.kind(r);
    if (kind === 'summary' || times.start(r) !== undefined || times.end(r) !== undefined) return null;
    const cal = reader.calendarOf(r);
    const start = cal.next(snappedAt(cx, cy));
    return { kind: 'dates', start, end: kind === 'milestone' ? start : cal.add(start, times.duration(r) ?? defaultDuration) };
  };
  /** Gives a record with no dates the start of `at` and, by `withLength`, a length when it has none. */
  const writeDates = (d: Pick<Draft<R>, 'update'>, id: Id, at: DateDrop): void => {
    d.update(id, (r) => withLength(r, reader.times.write(r, { start: at.start })));
  };
  /**
   * The locked task `write` would push, or undefined for none. The records the edit writes itself are read off the
   * write, since a lock on one of those has already stopped the gesture. A drag that has previewed the place it is
   * saving reuses that answer, so a drop does not preview twice; otherwise a scheduler that answers at once is
   * asked for this write, and one that answers later leaves the gap the README calls out. Only a Gantt whose
   * `readOnly` is a function pays for any of it.
   */
  const lockPushedBy = (write: Write): Id | undefined => {
    if (typeof options.readOnly !== 'function') return undefined;
    const own = new Set<Id>();
    write({ get: (id) => store.get(id), update: (id) => void own.add(id) });
    const s = session;
    const shown = (s?.kind === 'item' || s?.kind === 'row') && s.shown?.key === s.asked ? s.shown.result : undefined;
    if (shown) return pushedLock(shown, own);
    const { scheduler } = options;
    if (!scheduler) return undefined;
    try {
      const result = scheduler.preview(write);
      return typeof (result as PromiseLike<Preview>).then === 'function' ? undefined : pushedLock(result as Preview, own);
    } catch {
      return undefined;
    }
  };
  const commitDates = (id: Id, at: DateDrop): void => {
    const write: Write = (d) => writeDates(d, id, at);
    const text = (changes: readonly Change<R>[]): string => msg.saved(barInfo(id, spans.get(id)!), changes.filter((c) => c.id !== id).length);
    save(id, write, text, write);
  };
  /** The record `item` becomes from minute `from` (none over the grid) at `row`, asked of the app and of the rules a drop follows. */
  const arrive = (item: DragItem, from: Minute | null, row: RowSpot | null): Arrival<R> => {
    const { times } = reader;
    const own = item.duration ?? defaultDuration;
    const parent = row ? newParent(row.target, row.place) : undefined;
    const first = from === null ? null : calendar.next(from);
    const to: DropPlace = { ...(first !== null && { start: first, end: calendar.add(first, own) }), ...(row && fields.parent !== undefined && { parent: parent ?? null }) };
    const raw = editable() ? (options.dropIn!({ data: item.data, to, allDay: false, row: row && { id: row.target, place: row.place } }) ?? null) : null;
    const done = item.onDrop;
    if (raw === null) return { id: undefined, record: blank, raw: blank, at: to.start === undefined ? null : { start: to.start as Minute, end: to.end as Minute }, row, refused: msg.cannotDrop(item.label ?? ''), allows: () => false, done };
    const id = store.ids().find((k) => store.get(k) === raw);
    const kind = reader.kind(raw);
    let record: R = raw;
    if (from !== null && kind !== 'summary') {
      const cal = reader.calendarOf(raw);
      const start = cal.next(from);
      const [was, end, length] = [times.start(raw), times.end(raw), times.duration(raw) ?? own];
      // A record with dates moves to the start with its length and its segments; one with none, or an end alone, gets the start.
      if (was !== undefined) record = shiftMember(reader, raw, cal.workBetween(was, start));
      else record = times.write(raw, { start, ...(end !== undefined && { end: kind === 'milestone' ? start : cal.add(start, length) }) });
      if (kind === 'task' && end === undefined && times.duration(raw) === undefined && (id === undefined || was === undefined)) record = times.write(record, fields.duration !== undefined ? { duration: length } : { end: cal.add(start, length) });
    }
    if (row && fields.parent !== undefined && parent !== reader.read<Id>(record, fields.parent)) record = writeField(record, fields.parent, parent);
    const spanIn = (r: R): Span | null => {
      const start = times.start(r);
      return start === undefined || kind === 'summary' ? null : { start, end: kind === 'milestone' ? start : (times.end(r) ?? reader.calendarOf(r).add(start, times.duration(r) ?? 0)) };
    };
    const at = from === null ? null : spanIn(record);
    const allows = (r: R): boolean => {
      const now = from === null ? null : spanIn(r);
      return options.canDrop?.({ record: raw, to: { ...now, ...('parent' in to && { parent: to.parent! }) } }) !== false;
    };
    const refused =
      typeof options.readOnly === 'function' && options.readOnly(raw)
        ? msg.readOnly(titleOf(raw))
        : id !== undefined && isWithin(parentIdOf, parent, id)
          ? msg.refused({ kind: 'subtree' }, nameOf)
          : id !== undefined && actualMode(id) !== null && times.changed(raw, record)
            ? msg.refused({ kind: 'actual', tasks: [id] }, nameOf)
            : !allows(record)
              ? msg.cannotDrop(titleOf(raw))
              : undefined;
    return { id, record, raw, at, row, ...(refused !== undefined && { refused }), allows, done };
  };
  /** Writes an arrival in one transaction, the row's place with it; `then` runs once it is stored, with its id. */
  const saveArrival = (a: Arrival<R>, then?: (id: Id) => void): void => {
    const { record, row } = a;
    // A stored record that changed while the dialog was open keeps what the arrival did not touch.
    const placed = (r: R): R => (r === a.raw ? record : ({ ...r, ...Object.fromEntries(Object.entries(record as object).filter(([k, v]) => !Object.is(v, (a.raw as Record<string, unknown>)[k]))) } as R));
    let id = a.id ?? '';
    const was = store.version;
    const stored = (): void => {
      a.done?.();
      then?.(id);
    };
    incoming = record;
    try {
      save(
        id,
        (d) => {
          const index = row && row.target !== a.id ? dropIndex(store.ids(), id, row.target, row.place, parentIdOf) : undefined;
          if (a.id === undefined) return d.add(record, index);
          if (index === undefined || index === store.ids().indexOf(id)) return d.update(id, placed);
          const next = placed(d.get(id) as R);
          d.remove(id);
          d.add(next, index);
        },
        (changes) => {
          id = changes.find((c) => c.before === undefined)?.id ?? id;
          return savedText(id)(changes);
        },
        a.id === undefined ? undefined : (d) => d.update(id, placed),
        stored,
      );
    } finally {
      incoming = undefined;
    }
    if (store.version !== was) stored();
  };
  const arrivalExtent = (a: NonNullable<typeof arriving>): { x0: number; x1: number; y: number } | null => a.at.at && { x0: xOf(scale, a.at.at.start), x1: xOf(scale, a.at.at.end), y: a.y };
  /** What `item` would become from a client point, asked again only when the place changes; null off the rows of both panes. */
  const landing = (item: DragItem, cx: number, cy: number): typeof arriving => {
    const pane = right.getBoundingClientRect();
    const tree = left.getBoundingClientRect();
    const timed = cx >= pane.left && cx < pane.right;
    if (session || editing || asking || cy < pane.top + headH || cy >= pane.bottom || (!timed && (cx < tree.left || cx >= tree.right))) return null;
    const from = timed ? snappedAt(cx, cy) : null;
    const { y } = point(cx, cy);
    const row = groupBy || grid.getColumnState().sort.length ? null : rowSpotAt(y);
    const top = Math.min(Math.max(Math.floor(y / rh), 0), Math.max(rows.rows.length - 1, 0)) * rh;
    const key = [from, row?.target, row?.place, row?.y, top].join();
    return arriving?.item === item && arriving.key === key ? arriving : { item, key, at: arrive(item, from, row), y: top };
  };
  /** The last point of a drag from outside, for the edge scroll. */
  let hovering: { readonly item: DragItem; readonly x: number; readonly y: number } | null = null;
  const hover = (): void => {
    arriving = hovering && landing(hovering.item, hovering.x, hovering.y);
    paintEdit();
  };
  const hoverScroll = options.dropIn && edgeScroll(right, hover, () => headH);
  const offDrop =
    options.dropIn &&
    dropZone({
      root,
      over(item, x, y) {
        hovering = { item, x, y };
        notice = null;
        hover();
        // Over the grid pane only the rows scroll.
        const r = right.getBoundingClientRect();
        hoverScroll!.move(x >= r.left && x < r.right ? x : r.left + r.width / 2, y);
      },
      leave() {
        hoverScroll!.stop();
        hovering = null;
        hover();
      },
      drop(item, x, y) {
        const to = landing(item, x, y);
        if (!to) return;
        const e = arrivalExtent(to);
        if (to.at.refused === undefined) saveArrival(to.at);
        else notify(to.at.id ?? '', to.at.refused);
        // A refused record that is not in the Gantt has no bar for the badge to stand at.
        if (notice && e) {
          notice = { ...notice, at: e };
          placeBadge();
        }
      },
    });
  /**
   * The keyboard way to move a row: Alt+ArrowUp and Alt+ArrowDown pass the neighbouring sibling,
   * Alt+ArrowLeft moves the row out to follow its parent, Alt+ArrowRight makes it the last child of the summary above.
   */
  function rowKey(id: Id, key: string): boolean {
    if (session || !key.startsWith('Arrow') || grid.getColumnState().sort.length) return false;
    if (!editable(id)) return sayLocked(id);
    const parent = parentIdOf(id);
    const childrenOf = (p: Id | undefined): Id[] => store.ids().filter((x) => x !== id && parentIdOf(x) === p);
    const siblings = store.ids().filter((x) => parentIdOf(x) === parent);
    const i = siblings.indexOf(id);
    const prev = siblings[i - 1];
    let to: { readonly target: Id; readonly place: RowPlace } | null = null;
    if (key === 'ArrowUp' && prev !== undefined) to = { target: prev, place: 'before' };
    else if (key === 'ArrowDown' && i + 1 < siblings.length) to = { target: siblings[i + 1]!, place: 'after' };
    else if (key === 'ArrowLeft' && parent !== undefined) to = { target: parent, place: 'after' };
    else if (key === 'ArrowRight' && prev !== undefined && fields.parent !== undefined && reader.kind(store.get(prev) as R) === 'summary') {
      const last = childrenOf(prev).at(-1);
      to = last === undefined ? { target: prev, place: 'into' } : { target: last, place: 'after' };
    }
    if (!to) return false;
    commitRow(id, to.target, to.place);
    return true;
  }
  const placeDrop = (): void => {
    const drop: (RowSpot & { readonly refused: boolean }) | null = session?.kind === 'row' && session.moving && session.drop?.kind === 'row' ? session.drop : arriving?.at.row ? { ...arriving.at.row, refused: arriving.at.refused !== undefined } : null;
    // The grid pane does not scroll, so its mark goes at the content's place on screen; the timeline layer takes
    // the body's window.
    const offsets = [headH - rowCap.position, -rowCap.offset];
    dropMarks.forEach((el, i) => {
      el.hidden = !drop;
      if (!drop) return;
      const top = offsets[i]! + drop.y;
      setStyle(el, 'top', drop.place === 'into' ? top : top - 1);
      setStyle(el, 'height', drop.place === 'into' ? rh : 0);
      setAttr(el, 'data-place', drop.place);
      setAttr(el, 'data-refused', drop.refused ? '' : null);
    });
  };

  const dragTo = (): void => {
    const s = session;
    if (!s || !pointer) return;
    // A finger may drift up to the long press's tolerance while it waits, so a held drag starts only past that
    // circle: the bar does not jump at the first one, and a press let go where it landed saves nothing. Mouse and pen
    // keep the 4px of `dragStep`. Scheduler and Timeline view do the same with `threshold`; here one test covers the
    // progress and row drags too, which do not run through `dragStep`.
    if (heldAt && Math.hypot(pointer.cx - heldAt.x, pointer.cy - heldAt.y) <= LONG_PRESS_TOLERANCE_PX) return;
    // Once past it every move counts, so a finger that comes back to where it started puts the bar back too.
    heldAt = null;
    const { x, y } = point(pointer.cx, pointer.cy);
    if (s.kind === 'item') {
      s.drag = dragStep(s.drag, { type: 'move', x, y }, itemConfig(s));
      if (s.drag.kind === 'dragging' && s.drag.preview.kind === 'item') moveTo(s, s.drag.preview, s.mode);
    } else if (s.kind === 'row') {
      if (!s.moving) {
        if (Math.hypot(pointer.cx - s.x0, pointer.cy - s.y0) < ROW_DRAG_PX) return;
        s.moving = true;
        gridEl.setPointerCapture(pointer.id);
        root.classList.add('fs-gantt-rowdrag');
        doc.getSelection()?.removeAllRanges();
      }
      s.drop = rowDropUnder(s.id, pointer.cx, pointer.cy) ?? dateDropUnder(s.id, pointer.cx, pointer.cy);
      paintEdit();
      if (s.drop?.kind === 'dates') kick();
    } else if (s.kind === 'link') {
      s.over = handleAt(x, y);
      s.drag = dragStep(s.drag, { type: 'move', x, y, over: s.over }, configOf());
      s.x = x;
      s.y = y;
      drawDraft();
    } else {
      const e = extent(s.id);
      const el = bars.peek(String(s.id));
      const share = !e ? s.value : shareAt(ltrBoxes(e.span.segments ? boxesOf(s.id, e.span.segments) : [{ x0: e.x0, x1: e.x1, work: 1 }]), ltrX(x));
      const value = Math.round(Math.min(Math.max(share, 0), 1) * 100) / 100;
      if (value === s.value || !e || !el) return;
      s.value = value;
      drawBar(s.id, e.y, el);
    }
  };
  let scrollFrame = 0;
  const speed = (d: number): number => (d >= AUTO_SCROLL_PX ? 0 : Math.min(AUTO_SCROLL_MAX_PX, Math.ceil(((AUTO_SCROLL_PX - d) / AUTO_SCROLL_PX) * AUTO_SCROLL_MAX_PX)));
  /** While a drag holds the pointer near a timeline edge, scrolls that way each frame and drags along. */
  const autoScroll = (): void => {
    scrollFrame = 0;
    const s = session;
    if (!pointer || !s || (s.kind === 'row' ? !s.moving : s.kind === 'progress' || s.drag.kind !== 'dragging')) return;
    const r = right.getBoundingClientRect();
    const viewLeft = r.left + right.clientLeft;
    const dx = s.kind === 'row' ? 0 : speed(viewLeft + right.clientWidth - pointer.cx) - speed(pointer.cx - viewLeft);
    const dy = s.kind === 'link' || s.kind === 'row' ? speed(r.top + right.clientHeight - pointer.cy) - speed(pointer.cy - r.top - headH) : 0;
    if (!dx && !dy) return;
    right.scrollLeft += dx;
    right.scrollTop += dy;
    dragTo();
    scrollFrame = requestAnimationFrame(autoScroll);
  };
  const onDragKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancelEdit();
  };
  /** A touch press that has not become a drag yet: the long press it waits out, and where the finger landed. */
  let holding: { readonly pointer: number; readonly x: number; readonly y: number; readonly timer: ReturnType<typeof setTimeout> } | null = null;
  const HOLD_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const;
  /**
   * Watches the waiting press from the window, not the panes: a redraw during the long press can take the pressed bar
   * out of the DOM, and the pointer's move, lift or cancel would then reach neither pane, leaving the timer to pick a
   * drag up for a finger that is gone.
   */
  const holdWatch = (e: Event): void => {
    const p = e as PointerEvent;
    if (!holding) return;
    // A second finger anywhere, also off the bars, is a pinch or a two-finger scroll.
    if (p.type === 'pointerdown') return dropHolding();
    if (p.pointerId !== holding.pointer) return;
    // A finger that travels before the long press is a scroll, not a drag.
    if (p.type === 'pointermove' && Math.hypot(p.clientX - holding.x, p.clientY - holding.y) <= LONG_PRESS_TOLERANCE_PX) return;
    dropHolding();
  };
  const dropHolding = (): void => {
    if (!holding) return;
    clearTimeout(holding.timer);
    holding = null;
    for (const t of HOLD_EVENTS) doc.defaultView?.removeEventListener(t, holdWatch, true);
  };
  /** A row drag captures the pointer only once it moves; capturing on press would retarget the grid's click and dblclick. */
  const lift = (next: Session, e: PointerEvent, el: HTMLElement, held: boolean): void => {
    session = next;
    notice = null;
    hoverId = undefined;
    heldAt = held ? { x: e.clientX, y: e.clientY } : null;
    pointer = { id: e.pointerId, el, cx: e.clientX, cy: e.clientY };
    if (next.kind !== 'row') el.setPointerCapture(e.pointerId);
    // Both panes scroll under a finger, so a running drag must take the touch's moves instead of the browser pan.
    holdPan(root, e.pointerId, () => session !== null, e.target);
    doc.addEventListener('keydown', onDragKey, true);
    paintEdit();
    // The long press shows it took: the bar takes its editing outline before the finger has moved.
    const bar = held ? bars.peek(String(next.id)) : undefined;
    if (bar) setAttr(bar, 'data-editing', '');
  };
  /**
   * Picks a drag up: at the press for a mouse or pen, after `LONG_PRESS_MS` for a touch, which leaves a swipe from a
   * bar, a mark, or a grid row to the browser as a scroll. `make` reads the store when the drag starts, not when the
   * finger lands, since half a second is long enough for the task to move, go, or be taken by another edit.
   */
  const begin = (makeSession: () => Session | null, e: PointerEvent, el: HTMLElement = body): void => {
    // Asked when the drag starts, not when the finger lands: a long press waits half a second, in which `update` can
    // turn `readOnly` on or the app's rule can start locking the task.
    const make = (): Session | null => {
      const next = makeSession();
      // A link is the one edit that writes another record, so a locked task may start one; `commitLink` stops it at
      // the successor instead. Every other drag writes the task it holds.
      return next && (next.kind === 'link' ? editable() : editable(next.id)) ? next : null;
    };
    if (e.pointerType !== 'touch') {
      const next = make();
      if (next) lift(next, e, el, false);
      return;
    }
    // The second finger of a pinch starts nothing either.
    if (!e.isPrimary) return;
    const timer = setTimeout(() => {
      dropHolding();
      if (session) return;
      // The press left the selection alone; the long press settles it, so the drag moves what the finger picked up.
      if (tapped !== undefined) select(only(tapped));
      tapped = undefined;
      const next = make();
      if (next) lift(next, e, el, true);
    }, LONG_PRESS_MS);
    holding = { pointer: e.pointerId, x: e.clientX, y: e.clientY, timer };
    for (const t of HOLD_EVENTS) doc.defaultView?.addEventListener(t, holdWatch, true);
  };

  /** The bar a finger pressed, which its tap selects. The press does not: see the listener below. */
  let tapped: Id | undefined;
  // Any press anywhere drops the bar a finger pressed before: a swipe sends no click, so one would otherwise wait
  // there for the next click, wherever that lands.
  root.addEventListener('pointerdown', () => void (tapped = undefined), true);
  // Ctrl/Cmd+click toggles a bar, Shift+click selects the rows up to it. A plain press selects only an unselected
  // bar, so pressing a selected one can drag the whole selection; a release without a drag then selects only it.
  body.addEventListener('pointerdown', (e) => {
    const bar = (e.target as Element).closest(`.fs-gantt-rollup,${BAR_SELECTOR}`);
    const id = bar ? idOf.get(bar) : undefined;
    if (e.button !== 0 || session || id === undefined) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod || e.shiftKey) {
      e.stopImmediatePropagation();
      select(e.shiftKey ? range(id, mod) : toggle(id));
    } else if (!editable() || !selected.has(id)) {
      // A finger settles the selection on the tap, as grid rows do, so a swipe that starts on a bar leaves the
      // selection, and the marks on it, where they were. A swipe sends no click; a tap does.
      if (e.pointerType === 'touch') tapped = id;
      else select(only(id));
    }
  });
  // A press on the button leaves the focus on the bar, where Delete and Escape work.
  unlinkButton.addEventListener('pointerdown', (e) => e.stopPropagation());
  unlinkButton.addEventListener('mousedown', (e) => e.preventDefault());
  unlinkButton.addEventListener('click', (e) => {
    e.stopPropagation();
    removeChosen();
  });
  body.addEventListener('click', (e) => {
    // A press on a bar is captured by the body, so any click but one on a line lets the chosen links go.
    const link = hitSvg.contains(e.target as Node) ? links.find((l) => l.id === (e.target as Element).getAttribute('data-id')) : undefined;
    if (link && !session) {
      const next = new Map(e.ctrlKey || e.metaKey ? chosen : []);
      if (!next.delete(link.id)) next.set(link.id, link);
      // A bar at one end takes the focus, for the keys; none is scrolled to.
      (bars.peek(String(link.target)) ?? bars.peek(String(link.source)))?.focus({ preventScroll: true });
      return chooseLinks(next);
    }
    if (chosen.size) chooseLinks(new Map());
    const id = tapped;
    tapped = undefined;
    if (id !== undefined && !session && store.get(id) !== undefined) select(only(id));
  });
  let offMenu: (() => void) | undefined;
  if (options.onOpen || options.onMenu) {
    const { onOpen, onMenu } = options;
    /** A gesture inside one of these opens nothing: it is typing, or a control of its own. */
    const INSIDE = 'input,select,textarea,button,.fs-grid-editor';
    /**
     * The task a gesture opens and the part it hit: a task grid row, or a bar, a segment or a rollup mark in the
     * timeline. `at` finds the bar by place, since a press captures the pointer on the body, which is then the
     * target of the click. Null anywhere else, so an undated task opens from its row and never from the timeline.
     */
    const openHit = (t: Element | null, at: { x: number; y: number } | null): { id: Id; part: OpenPart } | null => {
      if (!t || t.closest(INSIDE)) return null;
      if (gridEl.contains(t)) {
        const id = idAt(bodyRowIndex(t));
        return id === undefined ? null : { id, part: 'row' };
      }
      const el = at ? (root.getRootNode() as Document | ShadowRoot).elementFromPoint(at.x, at.y)?.closest(`.fs-gantt-rollup,${BAR_SELECTOR}`) : t.closest(`.fs-gantt-rollup,${BAR_SELECTOR}`);
      const id = el ? idOf.get(el) : undefined;
      return id === undefined ? null : { id, part: 'item' };
    };
    const infoOf = (hit: { id: Id; part: OpenPart } | null): Omit<OpenInfo<R>, 'event'> | null => {
      const record = hit === null ? undefined : (store.get(hit.id) as R | undefined);
      return hit === null || record === undefined ? null : { ...hit, record };
    };
    /** Reports the open, and keeps the gesture from the Gantt's own handlers for it once the app took it. */
    const open = (hit: { id: Id; part: OpenPart } | null, e: Event): void => {
      const info = onOpen ? infoOf(hit) : null;
      if (!info) return;
      onOpen!({ ...info, event: e });
      if (e.defaultPrevented) e.stopPropagation();
    };
    offMenu = onMenu && watchMenu<R>(root, (t) => infoOf(openHit(t, null)), onMenu);
    // Capture on the root, so one listener answers both panes once and runs before the split, the cell editor and
    // the branch toggle the same gesture would otherwise do.
    root.addEventListener('dblclick', (e) => open(openHit(e.target as Element, { x: e.clientX, y: e.clientY }), e), true);
    root.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented) return;
        open(openHit(e.target as Element, null), e);
      },
      true,
    );
  }
  // Always wired: `readOnly` is an option `update` changes, so each gesture asks `editable()` as it starts. The
  // hover listeners need no guard, as `placeHandles` asks it too.
  {
    body.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || session || !editable()) return;
      if (notice) {
        notice = null;
        placeBadge();
      }
      const t = e.target as Element;
      const { x, y } = point(e.clientX, e.clientY);
      const side = handles.some((h) => h === t) ? ((t as HTMLElement).dataset.side as BarSide) : undefined;
      // The marks belong to the bar placeHandles put them on, which a finger selected and a mouse is over.
      const on = handleBar();
      if (side && on !== undefined) {
        const id = on;
        return begin(() => (store.get(id) === undefined ? null : { kind: 'link', id, via: 'pointer', side, drag: dragStep(IDLE, { type: 'down', x, y, grab: { mode: 'link', id, side } }, configOf()), over: null, x, y }), e);
      }
      if (t === grip && on !== undefined) {
        const id = on;
        return begin(() => {
          const r = store.get(id);
          if (r === undefined) return null;
          const value = reader.read<number>(r as R, fields.progress) ?? 0;
          return { kind: 'progress', id, via: 'pointer', from: value, value };
        }, e);
      }
      // A rollup marker takes the press before the summary under it, and only moves its one task.
      const mark = t.closest('.fs-gantt-rollup');
      const marker = mark ? summaryOf.get(mark) : undefined;
      const bar = mark ?? t.closest(BAR_SELECTOR);
      const id = bar ? idOf.get(bar) : undefined;
      if (!bar || id === undefined) return;
      const index = segmentIndex(bar);
      // Read when the drag starts, not when the finger lands: a long press waits half a second, in which the store
      // can move the task, split it differently, or drop it.
      begin(() => {
        const span = spanOf(id);
        const ext = marker !== undefined ? null : extent(id);
        if (store.get(id) === undefined || !span || (!ext && marker === undefined)) return null;
        const piece = span.segments?.[index];
        const b = piece ? spanX(scale, piece.start, piece.end) : null;
        const x0 = b ? b.x : (ext?.x0 ?? 0);
        const x1 = b ? b.x + b.width : (ext?.x1 ?? 0);
        const zone = Math.min(coarse.matches ? COARSE_PX : EDGE_PX, (x1 - x0) / 3);
        const edge: BarSide | null = x < x0 + zone ? (rtl ? 'end' : 'start') : x > x1 - zone ? (rtl ? 'start' : 'end') : null;
        // A summary's dates come from its children, so it only moves, with everything under it. The whole bar of a
        // split task shows only in its gaps, and moves every segment; its outer ends are its segments'.
        const mode: ItemDragMode = !ext || span.kind !== 'task' || span.single || (span.segments && !piece) || !edge ? 'move' : `resize-${edge}`;
        if (!movable(id, mode)) return null;
        const members = marker !== undefined ? [id] : membersOf(mode === 'move' ? movedWith(id) : [id]);
        // A segment of one of several selected tasks moves the selection, its task as one block.
        const hold: SegmentHold = piece && members.length === 1 ? { kind: 'segment', index } : { kind: 'block' };
        const from = { start: span.start, end: span.end };
        const grabbed = hold.kind === 'segment' ? piece! : from;
        const calendar = reader.calendarOf(store.get(id) as R);
        const segments = span.segments ? segmentDrag(span.segments, hold, from) : null;
        const drag = dragStep(IDLE, { type: 'down', x, y, grab: { mode, id, start: grabbed.start, end: grabbed.end, row: rowOf(marker ?? id) } }, itemConfig({ single: span.single, calendar }));
        return { kind: 'item', id, via: 'pointer', bar: span.kind, single: span.single, mode, members, ...(marker !== undefined && { marker }), from, calendar, drag, at: from, segments, asked: writeKey(from, span.segments), shown: null };
      }, e);
    });
    const follow = (e: PointerEvent): void => {
      if (!pointer || e.pointerId !== pointer.id) return;
      pointer.cx = e.clientX;
      pointer.cy = e.clientY;
      dragTo();
      if (!scrollFrame) scrollFrame = requestAnimationFrame(autoScroll);
    };
    const release = (e: PointerEvent): void => {
      const s = session;
      if (!s || !pointer || e.pointerId !== pointer.id) return;
      if (e.type !== 'pointerup') return cancelEdit();
      const { x, y } = point(e.clientX, e.clientY);
      if (s.kind === 'item') {
        if (s.drag.kind === 'pending' && s.mode === 'move' && selected.size > 1) select(only(s.id));
        const next = dragStep(s.drag, { type: 'up', x, y }, itemConfig(s));
        if (next.kind !== 'committed' || next.change.kind !== 'item') return endSession();
        moveTo(s, next.change, s.mode);
        commitItem(s);
      } else if (s.kind === 'link') {
        const over = handleAt(x, y);
        const next = dragStep(s.drag, { type: 'up', x, y, over }, configOf());
        if (s.drag.kind === 'dragging' && over?.id === s.id) return refuse(s.id, { kind: 'self' });
        if (next.kind !== 'committed' || next.change.kind !== 'link') return endSession();
        commitLink(next.change.source, next.change.target, next.change.type);
      } else if (s.kind === 'row') {
        if (!s.moving) return endSession();
        const drop = rowDropUnder(s.id, e.clientX, e.clientY) ?? dateDropUnder(s.id, e.clientX, e.clientY);
        if (!drop) return cancelEdit();
        if (drop.kind === 'dates') commitDates(s.id, drop);
        else commitRow(s.id, drop.target, drop.place);
      } else commitProgress(s);
    };
    for (const el of [body, gridEl]) {
      el.addEventListener('pointermove', follow);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    }
    // A row press is not captured until it moves, so its release can land outside the grid.
    doc.addEventListener('pointerup', release);
    offDoc = () => doc.removeEventListener('pointerup', release);
    // A long press picks a bar or a row up; the context menu it would otherwise open cancels that pointer.
    root.addEventListener('contextmenu', (e) => {
      if (holding || session) e.preventDefault();
    });
    gridEl.addEventListener('pointerdown', (e) => {
      const t = e.target as Element;
      if (e.button !== 0 || session || groupBy || !editable() || t.closest('.fs-grid-toggle, .fs-grid-editor') || grid.getColumnState().sort.length) return;
      const id = idAt(bodyRowIndex(t));
      if (id === undefined) return;
      begin(() => (store.get(id) === undefined ? null : { kind: 'row', id, x0: e.clientX, y0: e.clientY, moving: false, drop: null, asked: '', shown: null }), e, gridEl);
    });
    body.addEventListener('pointerover', (e) => {
      if (session) return;
      const t = e.target as Element;
      if (t === grip || handles.some((h) => h === t)) return;
      const bar = t.closest(BAR_SELECTOR);
      const id = bar ? idOf.get(bar) : undefined;
      if (id === hoverId) return;
      hoverId = id;
      placeHandles();
    });
    body.addEventListener('pointerleave', () => {
      if (session || hoverId === undefined) return;
      hoverId = undefined;
      placeHandles();
    });
    // A double click splits a segment, or a task that is not split, at the pointer; on the whole bar of a split task,
    // which shows only in its gaps, it joins the gap there. Where it splits nothing it opens the task detail dialog,
    // so the two never fight over the gesture: a Gantt that maps `segments` opens the dialog with F2 alone.
    body.addEventListener('dblclick', (e) => {
      // A press captures the pointer on the body, which then is the target of the click, so the bar is found by place.
      const bar = (root.getRootNode() as Document | ShadowRoot).elementFromPoint(e.clientX, e.clientY)?.closest(BAR_SELECTOR);
      const id = bar ? idOf.get(bar) : undefined;
      const span = id === undefined ? undefined : spans.get(id);
      if (session || !bar || id === undefined) return;
      if (fields.segments === undefined) return void openEditor(id);
      if (span?.kind !== 'task' || span.single || !editable(id)) return;
      const { x } = point(e.clientX, e.clientY);
      const cal = reader.calendarOf(store.get(id) as R);
      const list = span.segments ?? [{ start: span.start, end: span.end }];
      if (!span.segments || bar.classList.contains('fs-gantt-segment')) return saveSegments(id, span, cal, cutAt(cal, list, minuteAt(scale, x)));
      const t = minuteAt(scale, x);
      const after = list.findIndex((p) => p.start > t);
      saveSegments(id, span, cal, joinSegments(cal, list, Math.min(Math.max((after < 0 ? list.length : after) - 1, 0), list.length - 2)));
    });
  }
  /**
   * `list` cut at `t` snapped as a moved start, the rear part and the segments after it one arrow-key step later; null
   * when one side of the cut has no work.
   */
  function cutAt(cal: WorkCalendar, list: readonly Segment[], t: number): SegmentWrite | null {
    const at = cal.next(roundTo(snapUnit(), Math.round(t) as Minute, scale.weekStart, scale.calendarSystem));
    const grab = { mode: 'move' as const, id: '', start: at, end: at, row: 0 };
    const step = dragStep<Id>({ kind: 'dragging', grab, x: Number.NaN, preview: { kind: 'item', start: at, end: at, row: 0 } }, { type: 'key', key: 'ArrowRight' }, configOf(cal));
    return step.kind === 'dragging' && step.preview.kind === 'item' ? splitSegment(cal, list, at, step.preview.start) : null;
  }
  /** Saves a split or join of task `id`, or says it could not split. */
  function saveSegments(id: Id, span: TaskSpan, cal: WorkCalendar, w: SegmentWrite | null): void {
    if (!w) return notify(id, msg.cannotSplit(nameOf(id)));
    // Spans are read again on the next frame; the text takes the written ones.
    const saved = { ...span, ...whole(w.segments), segments: w.segments };
    const write: Write = (d) => writeSegments(d, id, cal, w);
    save(id, write, (changes) => msg.saved(barInfo(id, saved), changes.filter((c) => c.id !== id).length), write);
  }
  /** Focuses segment `index` of task `id`, or its whole bar for -1 or when the task is no longer split. */
  const focusPart = (id: Id, index: number): void => {
    const el = (index >= 0 ? groups.peek(String(id))?.children[index + 1] : undefined) ?? bars.peek(String(id));
    (el as HTMLElement | undefined)?.focus({ preventScroll: true });
  };

  const nudge = (s: ItemSession, key: DragKey, mode: ItemDragMode): void => {
    if (mode !== 'move' && (s.bar !== 'task' || s.single || s.members.length > 1)) return;
    if (!movable(s.id, mode)) return;
    if (s.segments && mode !== s.mode) s.segments = rebase(s.segments, mode);
    s.mode = mode;
    const row = rowOf(s.id);
    const { start, end } = s.segments?.held ?? s.at;
    const state: DragState<Id> = { kind: 'dragging', grab: { mode, id: s.id, start, end, row }, x: Number.NaN, preview: { kind: 'item', start, end, row } };
    const next = dragStep(state, { type: 'key', key }, itemConfig(s));
    if (next.kind === 'dragging' && next.preview.kind === 'item') moveTo(s, next.preview, mode);
    // The view follows the edge that moved: the start for a move or a start resize, the end for an end resize.
    const e = extent(s.id);
    const view = viewX();
    const out = (x: number): boolean => x < view || x > view + right.clientWidth;
    const side: BarSide = mode === 'resize-end' ? 'end' : 'start';
    if (e && (mode === 'move' ? out(e.x0) || out(e.x1) : out(edgeX(e, side)))) scrollEdgeTo(edgeX(e, side), side);
    announce(stepText(s, s.shown?.key === writeKey(s.at, s.segments?.at.segments) ? s.shown : null));
  };
  /** One key in a keyboard edit; false leaves the key to bar navigation. Enter saves and Escape cancels in every kind. */
  const editKey = (s: Exclude<Session, { kind: 'row' }>, e: KeyboardEvent): boolean => {
    const key = ltrKey(e.key);
    const arrow = key === 'ArrowLeft' || key === 'ArrowRight';
    const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    if (e.key === 'Escape') {
      cancelEdit();
      if (s.kind === 'link') focusBar(s.id);
    } else if (s.kind === 'item') {
      if (e.key === 'Enter') commitItem(s);
      else if (arrow && !(e.shiftKey && e.altKey)) nudge(s, key as DragKey, e.shiftKey ? 'resize-end' : e.altKey ? 'resize-start' : 'move');
      else return vertical && !e.altKey;
    } else if (s.kind === 'progress') {
      if (e.key === 'Enter') commitProgress(s);
      else if (arrow && !e.altKey) {
        const step = (key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? PROGRESS_FINE_STEP : PROGRESS_STEP);
        const value = Math.round(Math.min(Math.max(s.value + step, 0), 1) * 100) / 100;
        const el = bars.peek(String(s.id));
        if (value !== s.value && el) {
          s.value = value;
          drawBar(s.id, rowOf(s.id) * rh, el);
        }
        announce(msg.progressAt(s.value));
      } else return vertical && !e.altKey;
    } else {
      const over = s.over ?? { id: s.id, side: 'start' as const };
      if (e.key === 'Enter') {
        if (over.id === s.id) refuse(s.id, { kind: 'self' });
        else commitLink(s.id, over.id, linkType(s.side, over.side));
        return true;
      }
      if (e.altKey || e.shiftKey || !(arrow || vertical)) return false;
      let to = over;
      if (arrow) {
        const [side, end] = linkEnds(linkType(s.side, over.side), key === 'ArrowLeft' ? -1 : 1);
        s.side = side;
        to = { id: over.id, side: end };
      } else {
        const next = focusNext(over.id, e.key === 'ArrowUp' ? -1 : 1);
        if (next !== undefined) to = { id: next, side: over.side };
      }
      s.over = to;
      drawDraft();
      announce(msg.linkAt(nameOf(s.id), nameOf(to.id), linkType(s.side, to.side)));
    }
    return true;
  };
  /**
   * A keyboard edit of the focused bar, or of segment `piece` of it, for `key`: Enter moves it, L links from it, P sets
   * its progress. Enter on a segment of one of several selected tasks moves the selection, as a drag does.
   */
  const startKey = (id: Id, span: TaskSpan, piece: number, key: string): Exclude<Session, { kind: 'row' }> | null => {
    const r = store.get(id) as R;
    if (key === 'Enter') {
      const from = { start: span.start, end: span.end };
      const members = membersOf(movedWith(id));
      const segments = span.segments ? segmentDrag(span.segments, piece >= 0 && members.length === 1 ? { kind: 'segment', index: piece } : { kind: 'block' }, from) : null;
      return { kind: 'item', id, via: 'keyboard', bar: span.kind, single: span.single, mode: 'move', members, from, calendar: reader.calendarOf(r), drag: IDLE, at: from, segments, asked: writeKey(from, span.segments), shown: null };
    }
    if (key.toLowerCase() === 'l' && linkable) return { kind: 'link', id, via: 'keyboard', side: 'end', drag: IDLE, over: { id, side: 'start' }, x: Number.NaN, y: Number.NaN };
    if (key.toLowerCase() === 'p' && span.kind === 'task' && fields.progress !== undefined) {
      const value = reader.read<number>(r, fields.progress) ?? 0;
      return { kind: 'progress', id, via: 'keyboard', from: value, value };
    }
    return null;
  };
  /**
   * S splits the focused segment, or a task that is not split, at the snap boundary nearest the middle of its work; J
   * joins the focused segment with the next one, the last with the one before. False when the key does
   * nothing there.
   */
  const splitKey = (id: Id, span: TaskSpan, piece: number, key: 's' | 'j'): boolean => {
    if (fields.segments === undefined || span.kind !== 'task' || span.single || (span.segments ? piece < 0 : key === 'j')) return false;
    const cal = reader.calendarOf(store.get(id) as R);
    const list = span.segments ?? [{ start: span.start, end: span.end }];
    const p = list[Math.max(piece, 0)]!;
    const gap = piece === list.length - 1 ? piece - 1 : piece;
    saveSegments(id, span, cal, key === 'j' ? joinSegments(cal, list, gap) : cutAt(cal, list, cal.add(p.start, Math.round(cal.workBetween(p.start, p.end) / 2))));
    // The bar moves into or out of its group now, not on the next frame, and keeps the focus.
    if (frame) flushNow();
    focusPart(id, key === 'j' ? gap : piece);
    return true;
  };
  /** K and Shift+K step through the links of task `id`, Delete removes the chosen ones, and Escape lets them go. */
  const linkKey = (id: Id, e: KeyboardEvent): boolean => {
    if (e.key.toLowerCase() === 'k') {
      const ring = [...(predecessors.get(id) ?? []), ...(successors.get(id) ?? [])];
      if (!ring.length) return false;
      const l = nextLink(ring, chosen, e.shiftKey)!;
      chooseLinks(new Map([[l.id, l]]));
      return true;
    }
    if (!chosen.size || e.shiftKey) return false;
    if (e.key === 'Escape') chooseLinks(new Map());
    else if (e.key === 'Delete' || e.key === 'Backspace') removeChosen();
    else return false;
    return true;
  };
  // Capture phase, so a keyboard edit takes the arrow keys before bar navigation does.
  layer.bars.addEventListener(
    'keydown',
    (e) => {
      const s = session;
      if (s && s.kind !== 'row' && s.via === 'keyboard') {
        if (e.ctrlKey || e.metaKey || !editKey(s, e)) return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const id = focusId;
      if (options.linkSelection && !session && id !== undefined && !e.altKey && !e.ctrlKey && !e.metaKey && linkKey(id, e)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const span = id === undefined ? undefined : spans.get(id);
      if (session || id === undefined || !span || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const piece = segmentIndex(e.target as Element);
      const key = e.key.toLowerCase();
      // F2 opens the task detail dialog, as it opens a grid cell editor in the table beside it. Taken only with an
      // `editor`, so a Gantt without one leaves the key to the page.
      if (key === 'f2' && options.editor) {
        e.preventDefault();
        e.stopPropagation();
        if (!editable(id)) sayLocked(id);
        else openEditor(id);
        return;
      }
      // Only the keys that would have written this task say why; the rest, L among them, stay with bar navigation.
      if (!editable(id) && EDIT_KEYS.has(key)) {
        e.preventDefault();
        e.stopPropagation();
        sayLocked(id);
        return;
      }
      if ((key === 's' || key === 'j') && splitKey(id, span, piece, key)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // A task that has finished does not move by key either; one under way keeps its session, and only its end steps.
      if (e.key === 'Enter' && actualMode(id) === 'finished' && !movable(id, 'move')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const next = startKey(id, span, piece, e.key);
      if (!next) return;
      e.preventDefault();
      e.stopPropagation();
      session = next;
      notice = null;
      hoverId = undefined;
      paint();
      const info = barInfo(id, span);
      announce(next.kind === 'item' ? msg.moveMode(info) : next.kind === 'link' ? msg.linkMode(info.name) : msg.progressMode(info, next.value));
    },
    true,
  );

  root.style.setProperty('--fs-gantt-sb', `${gridEl.offsetWidth - gridEl.clientWidth}px`);
  body.style.height = `${rowCap.extent}px`;
  // Escape clears the selection when nothing else took it: an edit, a cell editor, or a filter input.
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || session || !selected.size || (e.target as Element).closest('input,select,textarea')) return;
    select((sel) => ({ ...sel, ids: [], anchor: null }));
  });
  if (options.tooltip) {
    const tooltip = options.tooltip;
    tip = createTooltip<GanttTooltipContext<R>>(root, {
      scroller: right,
      rtl,
      at: (node) => {
        const el = node.closest<HTMLElement>('.fs-gantt-bar,.fs-gantt-segment');
        const id = el && idOf.get(el);
        return id === undefined || !el ? null : { el, key: String(id) };
      },
      // A split task's segment gives way to its own bar, which the pool holds under the task's id.
      shown: (key) => bars.peek(key) ?? null,
      context: (anchor) => {
        const id = idOf.get(anchor);
        const span = id === undefined ? undefined : spanOf(id);
        const record = id === undefined ? undefined : (store.get(id) as R | undefined);
        return span === undefined || record === undefined ? null : { record, info: barInfo(id!, span), anchor };
      },
      // A drag, a keyboard move, a cell editor and the task editor all keep Escape and the pointer.
      busy: () => session !== null,
      draw: tooltip,
    });
  }
  clip = options.clipboard?.({
    root,
    bars: layer.bars,
    gridEl,
    store,
    reader,
    msg,
    options: () => options as unknown as GanttOptions<R, never>,
    announce,
    busy: () => session !== null || Boolean(editing || asking) || destroyed,
    editable,
    sayLocked,
    refuse,
    notify,
    refusesParent,
    parentIdOf,
    nameOf,
    spanOf,
    barInfo,
    save,
    selected: () => [...selected],
    barId: () => focusId,
    rowId: (el) => idAt(bodyRowIndex(el)),
    grid,
    focusBar,
    later,
  });
  /** Zooms and scrolls so that the time fills the timeline but for `pad` px at each side. The caller draws. */
  const fitSpan = (start: Minute, end: Minute, pad: number): boolean => {
    const room = right.clientWidth - 2 * pad;
    if (room <= 0) return false;
    const at = fitZoom(levels, { start, end, weekStart, ...(calendarSystem !== undefined && { calendarSystem }), ...(options.hideNonWorking && { hideNonWorking: calendar }) }, room);
    zoomAt = at.level;
    fitted = at.pxPerDay;
    zoomed = undefined;
    buildScale();
    scrollToX((xOf(scale, start) + xOf(scale, end) - right.clientWidth) / 2);
    return true;
  };
  /** What the totals and the overview read of the tasks. */
  const planned = {
    root,
    right,
    rtl,
    store,
    messages: options.messages,
    spans: () => spans,
    inactive: () => inactive,
    filter: (grid as unknown as Record<symbol, () => ((r: R) => boolean) | undefined>)[Symbol.for('flowact.grid.filter')]!,
    scale: () => scale,
    viewX,
  };
  totals = options.totals?.mount({
    ...planned,
    gridEl,
    uid,
    rh,
    locale: options.locale,
    window: () => xWin,
    bodySpan,
    showX,
    focusTable: () => grid.focusCell(Number(gridEl.getAttribute('aria-rowcount')) - options.totals!.rows.length - gridHead - 1, 0),
    focusLastBar: () => rows.rows.findLastIndex((r) => r.kind === 'record' && spans.has(r.id) && focusBar(r.id)) >= 0,
  });
  jumps = options.barJumps?.({
    ...planned,
    under: layer.links,
    rh,
    rows: () => rowAxis.range(),
    idAt,
    rowY: (i) => bodyY(i * rh),
    taskOf: (el) => (layer.bars.contains(el) ? focusId : idAt(bodyRowIndex(el))),
    reach: () => milestoneSize / 2,
    nameOf,
    focusBar,
    scrollToTask,
    announce,
  });
  overview = options.overview?.({
    ...planned,
    announce,
    range: () => options.timeRange,
    today: () => today,
    finest: levels[0]!.pxPerDay,
    headText,
    scrollTo(x) {
      scrollToX(Math.min(Math.max(x, 0), Math.max(0, scaleWidth(scale) - right.clientWidth)));
      readView();
      paint();
    },
    show(start, end) {
      const was = zoomAt;
      if (!fitSpan(start, end, 0)) return;
      readView();
      paint();
      if (zoomAt !== was) options.onZoomChange?.(levels[zoomAt]!.name);
    },
  });
  readView();
  paint();
  computeCritical();
  const tick = setInterval(() => {
    const at = readToday();
    if (at === today) return;
    today = at;
    later();
  }, 60_000);

  const gantt: Gantt<R> = {
    update(next) {
      const { critical, slack, constraints, project, hideNonWorking, timeRange, statusDates, readOnly } = options;
      // The cast: with `exactOptionalPropertyTypes` an explicit undefined is not an absent key. Here it is the
      // option's default, which is what a caller holding no value for the key passes; an absent key keeps the value.
      if (next) options = { ...options, ...next } as typeof options;
      totals?.reset();
      overview?.reset();
      today = readToday();
      markClasses();
      // A schedule the marks come from: the critical path, the slack lines and the conflicts are counted again.
      // The measure by value: a wrapper may hand a new `{ slack }` on every render.
      if (JSON.stringify(options.critical) !== JSON.stringify(critical) || options.slack !== slack || options.constraints !== constraints || options.project !== project) dirty.schedule = true;
      // By value too: a wrapper may hand a new map on every render.
      if (JSON.stringify([...(options.statusDates ?? [])]) !== JSON.stringify([...(statusDates ?? [])])) dirty.marks = dirty.schedule = true;
      // `unloaded` passed at all, by identity or not: what changed is what the function answers, which only the app
      // knows. So the key is the way to say the answers moved, and the marks, the schedule and the cells of a
      // predecessor column, which name the unloaded tasks from the same answers, are all taken again.
      if (next && 'unloaded' in next) {
        dirty.marks = dirty.schedule = true;
        grid.setQuery(baseQuery());
      }
      // The scale folds the non-working time away or back, so it changes width: the time at the middle of the
      // timeline stays where it is, as a zoom does. The marks hold the constraint dates.
      const cut = JSON.stringify(options.timeRange) !== JSON.stringify(timeRange);
      if (options.hideNonWorking !== hideNonWorking || cut) {
        const vx = right.clientWidth / 2;
        const t = minuteAt(scale, viewX() + vx);
        buildScale();
        scrollToX(xOf(scale, t) - vx);
      }
      if (options.hideNonWorking !== hideNonWorking || options.constraints !== constraints) dirty.marks = true;
      if (!options.linkSelection) chosen = new Map();
      if (!options.loadSelection) {
        setLoad(null);
        loadAt = undefined;
      }
      // A whole-view lock coming on ends the edit under way, so no gesture, long press or conflict choice writes
      // after it, as making the Gantt again used to stop them. A rule that now locks the edited task ends that edit
      // alone. Both by what the rule answers, not by its identity, so a new inline function every render ends nothing.
      const all = options.readOnly === true;
      if (all && readOnly !== true) {
        dropHolding();
        cancelEdit();
        asking?.close();
        editing?.close();
      } else if (session && !editable(session.id)) {
        dropHolding();
        cancelEdit();
      }
      if (editing && !editable(editing.id)) editing.close();
      // The input row goes with a whole-view lock, so the grid reads its rows again.
      if (all !== (readOnly === true)) grid.setQuery(baseQuery());
      later();
    },
    setZoom(name, clientX) {
      const i = levels.findIndex((z) => z.name === name);
      if (i < 0) throw new RangeError(`unknown zoom level ${name}`);
      setZoomAt(i, clientX);
    },
    zoomIn: (clientX) => zoomStep(-1, clientX),
    zoomOut: (clientX) => zoomStep(1, clientX),
    getZoom: () => levels[zoomAt]!.name,
    fit(ids) {
      if (frame) flushNow();
      const given = (ids ?? [...spans.keys()]).flatMap((id) => spans.get(id) ?? []);
      const { from = -Infinity, to = Infinity } = options.timeRange ?? {};
      const start = Math.max(from, given.reduce((t, s) => Math.min(t, s.start), Infinity)) as Minute;
      const end = Math.min(to, given.reduce((t, s) => Math.max(t, s.end), -Infinity)) as Minute;
      if (!given.length || end < start) return false;
      if (!fitSpan(start, end, FIT_PAD_PX)) return false;
      const first = ids?.reduce<number>((n, id) => (rowOf(id) < 0 ? n : Math.min(n, rowOf(id))), Infinity) ?? Infinity;
      if (first < Infinity) bringRow(first);
      readView();
      paint();
      return true;
    },
    setCollapsed,
    isCollapsed: (id) => collapsed.has(id),
    getCollapsed: collapsedRows,
    collapseAll() {
      const { collapsed: _c, collapsedGroups: _g, ...open } = baseQuery();
      const all = deriveRows(gridSource, open).rows;
      foldTo(new Set(all.flatMap((r) => (r.kind === 'record' && r.hasChildren ? [r.id] : []))), new Set(all.flatMap((r) => (r.kind === 'group' ? [r.key] : []))));
    },
    expandAll: () => foldTo(new Set(branching ? [...collapsed].filter((id) => flagged(store.get(id)) && branches.get(id) !== 'loaded') : []), new Set()),
    focusBar,
    scrollToRecord: scrollToTask,
    openEditor: (id) => openEditor(id),
    dropIn(item) {
      if (!options.dropIn || editing || asking || session || destroyed) return false;
      if (frame) flushNow();
      const day = today !== null && today >= scale.origin && today < scale.end ? today : minuteAt(scale, viewX());
      const a = arrive(item, roundTo(snapUnit(), Math.round(day) as Minute, scale.weekStart, scale.calendarSystem), null);
      if (a.refused !== undefined) {
        announce(a.refused);
        return false;
      }
      if (options.editor) return openEditor(a.id ?? '', a);
      let stored = false;
      saveArrival(a, (id) => {
        stored = true;
        focusBar(id);
      });
      return stored;
    },
    copyTasks: (copy) => clip?.copy(copy) ?? 0,
    pasteTasks: (at) => clip?.paste(at) ?? 0,
    duplicateTasks: (ids) => clip?.duplicate(ids) ?? 0,
    xOf: (t) => xOf(scale, t),
    timeAt: (x) => minuteAt(scale, x),
    scrollToTime(t) {
      scrollToX(Math.min(Math.max(xOf(scale, t), 0), Math.max(0, scaleWidth(scale) - right.clientWidth)));
      readView();
      paint();
    },
    getSchedule() {
      asked = true;
      if (scheduleAt !== store.version) runSchedule();
      return schedule;
    },
    getColumnState: () => grid.getColumnState(),
    setColumnState(state) {
      grid.setColumnState(state);
      paint();
    },
    getSelection: () => [...selected],
    setSelection(ids) {
      const next = asSelection(ids);
      if (sameSelection(next.ids)) return;
      grid.setSelection(next);
      selected = new Set(grid.getSelection().ids ?? []);
      paint();
    },
    getLinkSelection: () => [...chosen.keys()],
    setLinkSelection(ids) {
      if (frame) flushNow();
      chosen = new Map(links.filter((l) => options.linkSelection && ids.includes(l.id)).map((l) => [l.id, l]));
      paint();
    },
    getLoadSelection: () => {
      if (frame) flushNow();
      return loadChosen;
    },
    setLoadSelection(period) {
      if (frame) flushNow();
      const row = period && options.loadSelection ? loads.find((l) => l.id === period.resource) : undefined;
      setLoad(row && period!.end > period!.start ? loadOf(row, period!) : null);
      paint();
    },
    setStatusDate(at, projectKey) {
      if (at === (projectKey === undefined ? statusDate : (options.statusDates?.get(projectKey) ?? null))) return;
      if (projectKey === undefined) statusDate = at;
      else {
        const dates = new Map(options.statusDates);
        if (at === null) dates.delete(projectKey);
        else dates.set(projectKey, at);
        options = { ...options, statusDates: dates };
      }
      // The pass reads the dates only where a project has its own.
      if (projectKey !== undefined || options.statusDates?.size) dirty.schedule = true;
      // The scale covers the line, as it covers a marker, so the same flag that follows `setMarkers` rebuilds it.
      dirty.marks = true;
      later();
    },
    setMarkers(next) {
      markers = next;
      dirty.marks = true;
      later();
    },
    setLayers(next) {
      layers = next;
      mountLayers();
      later();
    },
    setAlternative(next) {
      if (next === alternative) return;
      alternative = next;
      dirty.marks = true;
      later();
      announce(next ? msg.alternativeShown(next.size) : msg.alternativeCleared);
    },
    setBaselines(next) {
      const same = (a: GanttBaseline, b: GanttBaseline): boolean => a.key === b.key && a.name === b.name && a.color === b.color;
      // By value: a wrapper builds the list on every render, and a repaint would lose an open cell editor.
      if (next === wanted || (next !== undefined && wanted !== undefined && next.length === wanted.length && next.every((b, i) => same(b, wanted![i]!)))) return;
      wanted = next;
      sized ||= next !== undefined;
      relayout();
      dirty.marks = true;
      later();
    },
    setCalendars(next) {
      const text = written(next);
      if (text === inForce) return;
      inForce = text;
      cancelEdit();
      ({ calendar, calendars } = next);
      reader.setCalendars(next);
      // A column that counts work minutes, such as `baselineColumn`, holds its own reader of the same calendars.
      let counted = false;
      for (const c of options.columns) {
        const follows = (c as Partial<CalendarColumn<R>>).setCalendars;
        if (!follows) continue;
        follows.call(c, next);
        counted = true;
      }
      // The grid read those columns when the schedule wrote the dates, before they took the new calendars here, so it
      // sorts, filters, groups and sums them again as well as drawing them over.
      if (counted) grid.setQuery(baseQuery());
      if (options.resources) loadRows(options.resources, calendar, calendars).forEach((row, i) => (loads[i]!.calendar = row.calendar));
      // Spans are read again (a length in work minutes lands elsewhere), which rescales, refills the load and
      // redraws the shading; the critical path is counted again on the new working time.
      dirty.spans = dirty.schedule = true;
      later();
    },
    recalculate() {
      if (!editable() || destroyed) return 0;
      cancelEdit();
      const result = scheduleStore(store, reader, readLinks(store, reader), { calendar, ...(options.project && { project: options.project }), ...(options.unloaded && { unloaded: options.unloaded }), ...statusInput() });
      if (result && !result.ok) {
        refuse(result.cycles[0]?.tasks[0] ?? store.ids()[0]!, { kind: 'cycle', cycles: result.cycles });
        return 0;
      }
      const patches = result ? datesToFix(store, reader, result) : new Map();
      if (!patches.size) {
        announce(msg.recalculated(0));
        return 0;
      }
      let count = 0;
      save(
        patches.keys().next().value!,
        (d) => {
          for (const [id, at] of patches) d.update(id, (r) => reader.times.write(r, at));
        },
        (changes) => msg.recalculated((count = changes.length)),
      );
      return count;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(tick);
      offMenu?.();
      clip?.destroy();
      overview?.destroy();
      offDrop?.();
      hoverScroll?.stop();
      editing?.close();
      if (frame) cancelAnimationFrame(frame);
      dropHolding();
      clearTimeout(pumpTimer);
      cancelAnimationFrame(scrollFrame);
      doc.removeEventListener('keydown', onDragKey, true);
      offDoc();
      cancelAnimationFrame(criticalFrame);
      clearTimeout(criticalTimer);
      cancelAnimationFrame(routesFrame);
      clearTimeout(routesTimer);
      unsubscribe();
      tip?.destroy();
      for (const el of [...contentOf.keys()]) dropContent(el);
      for (const b of branches.values()) if (typeof b === 'object') b.dispose();
      resize.disconnect();
      grid.destroy();
      root.remove();
    },
  };
  STATE.set(gantt, () =>
    [grid, rows, store, fields, reader, spans, rollups, links, critical, groupSpanOf, scale, headH, levels, zoomNow(), zone, headText, dates, msg, today, markers, layers, alternative, collapsedGroups, rh, barH, barTop, summaryH, milestoneSize, loads, rtl, root, { ...options, calendar, ...(calendars && { calendars }) }, barInfo, { list: baselines, height: baseH, of: baselineOf }, { x: viewX(), y: rowCap.position }, { of: (id) => statusFor(id).at, runs: statusIn }, totals, newRow] satisfies GanttState<R> as unknown as GanttState<unknown>,
  );
  return gantt;
}
