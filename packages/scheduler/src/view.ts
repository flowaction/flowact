/**
 * Framework-free DOM scheduler: day, week, week agenda, day timeline, month, year, agenda, grid, units, and resource timeline views over a data Store, with
 * pointer and keyboard create, move, and resize. Layout comes from the pure functions in layout.ts; recurring edits go
 * through editOccurrence after a scope dialog; every commit is one store transaction.
 */
import { sameValue, type Connection, type Draft, type FieldOf, type Id, type RowSource, type Store } from '@flowact/data';
import { createVirtualList, onThemeChange, readDensity, type DragItem, type DropIn, type DropPlace, type DropQuery, type MenuInfo, type OpenInfo, type OpenPart, type ReadOnly, type RowView, type SelectionChange, type TooltipFactory, type VirtualList } from '@flowact/dom';
import { activeIn, announce as sayIn, createTooltip, dropZone, edgeScroll, holdPan, LONG_PRESS_MS, reportFault, rootOf, LONG_PRESS_TOLERANCE_PX, watchMenu, type EdgeScroll, type Tooltip, dropFirstView, keyArea } from '@flowact/dom/internal';
import type { ColumnState, Grid } from '@flowact/grid';
import { parseRule, wallFields, type WallRange, type WallTime, type Weekday } from '@flowact/recurrence';
import { assignmentField, freeRuns, loadItems, mergeCalendars, MINUTES_PER_DAY, overlapOf, OverlapRefusal, WorkCalendar, type Assignment, type AssignmentField, type LoadItem, type ResourceSource } from '@flowact/scheduling';
import { AmbiguousTimeError, dateText, type DateFields, type DateTextOptions } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import { assignmentLanes, cellsIn, dragStep, fitZoom, IDLE, nonWorkingRuns, timeAt, timeScale, xOf, type DragConfig, type DragState, type ItemPreview, type LaneField, type TickCell, type TimeScale, type UnitStep, type ZoomLevel } from '@flowact/timeline';
import type { LinkLine } from '@flowact/timeline/internal';
import { applyPatch, deleteOccurrence, editOccurrence, type SchedulerRefusal, type EditScope, type EventWriter, type PatchOp } from './edit.ts';
import { defaultEditor, type DefaultEditor, type EditorPlace, type EventEditor, type EventEditorContext, type EventEditorFactory } from './editor.ts';
import { eventBuffers, heldAround, heldSpan, inWindow, eventOccurrences, showsIn, type EventFields, type EventSource, type Occurrence } from './events.ts';
import type { SchedulerGridView } from './grid-view.ts';
import type { SchedulerLinkMessages } from './link-messages.ts';
import type { SchedulerLinkPart, SchedulerLinkQuery, SchedulerLinks } from './links.ts';
import type { SchedulerMonthList } from './month-list.ts';
import type { SchedulerMonthScroll, SchedulerMonthScroller } from './month-scroll.ts';
import { agenda, calendarCell, checkedWeekday, checkedWeeks, columnShade, cutSides, cutTo, filled, gridViewOrder, monthGrid, offDay, resourceRows, shownDay, shownHours, startOfWeek, timeGrid, type DaySegment, type MonthWeek, type ResourceRow, type TimeGrid } from './layout.ts';
import { resourceTree } from './resource-tree.ts';
import { eventTimes, isoText, isoWall, localZone, originalZone } from './times.ts';
import { byDays, drawsBuffers, laneCells, stepDate, viewRange, type RangeOptions, type SchedulerPeriod, type SchedulerResourcePeriod, type SchedulerUnitsPeriod, type SchedulerView } from './nav.ts';
import { icon, ICON_STYLE, type IconMap } from '@flowact/time-editor/icons';
import { axisExtent, fixedAxis, itemAt, itemStart, measuredAxis, type Axis } from '@flowact/virtual';
import { adoptStyle, BASE_CSS, FIELD_CSS, SURFACE_CSS, TABS_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { DEFAULT_MESSAGES, type SchedulerMessages } from './messages.ts';
import { ITEM_COLORS, schedulerState } from './state.ts';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
/** The calendar of an event's own time: it books every minute it covers. */
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, MINUTES_PER_DAY]] as const) });
/** Default lane height of whole-day bars and resource rows before `--fs-density`. */
const LANE_PX = 22;
const NUM_PX = 22;
/** The solid corner triangle of a month day that holds a blocked span, and of a year day, whose numerals it keeps clear of. */
const MARK_PX = 12;
const YEAR_MARK_PX = 8;
const MIN_EVENT_PX = 22;
/** Line height of event text. */
const EVENT_LINE_PX = 16;
/** Two lines of time-grid event text and the 1px padding above them. */
const TWO_LINES_PX = 2 * EVENT_LINE_PX + 1;
/** A resource timeline bar narrower than this shows its colour only: its text is in its tooltip and accessible name. */
const MIN_TEXT_PX = 48;
const AGENDA_ROW_PX = 40;
/** A week agenda item: an event button's 16 px line, its padding, and the 2 px gap below it. */
const ITEM_PX = 20;
const DRAG_THRESHOLD_PX = 4;
const NAME_PX = 160;
/** A level of a resource tree, and the room of the fold button that a row without one leaves. */
const INDENT_PX = 14;
const FOLD_PX = 18;
const TICKS_PX = 28;
/** Width of a resource column without one of its own, as in the Timeline view. */
const RESOURCE_COL_PX = 80;
const MORE_PX = 18;
/** The smallest a target may be with a mouse (WCAG 2.5.8). */
const TARGET_PX = 24;
const MIN_BAR_PX = 12;
/** How near the top and the bottom of the weeks a drag is held to go on to the other range, the weekday names over them counting too, and how long in ms. */
const TURN_TOP_PX = 8;
const TURN_BOTTOM_PX = 24;
const TURN_MS = 700;
/** Room left for the resource timeline's vertical scrollbar when it sizes its time axis to the pane. */
const SCROLLBAR_PX = 16;
/** The time grid's hour gutter at its narrowest; wider when the locale's or font's hour labels need it. */
const GUTTER_PX = 56;
/** Room after an hour label in the gutter, and the least room before it. */
const GUTTER_PAD_PX = 6;
const GUTTER_LEAD_PX = 4;
/** A units view column once the columns no longer fit side by side; the view then scrolls across and draws only the columns in sight. */
const UNIT_PX = 120;
/** Columns drawn beyond each side of the units view's scroll window, so a short scroll shows no blank column. */
const UNIT_OVERSCAN_PX = 150;
/** Default hour height before `--fs-density`. */
const HOUR_PX = 48;
const itemColor = (c: string): string => (ITEM_COLORS.has(c) ? `var(--fs-item-${c},${c})` : c);

type Minute = ItemPreview['start'];

/** Where an event is drawn: a time-grid day column, a row of whole days (month weeks, the all-day row), an agenda row, or a resource timeline row. */
export type EventSurface = 'time' | 'days' | 'agenda' | 'timeline';

export interface EventContentContext<R> {
  /** The event's record; for an instance of a series, the series record. `occurrence` holds the times drawn. */
  readonly record: R;
  readonly occurrence: Occurrence;
  readonly surface: EventSurface;
}

export interface EventContent<R> {
  /** The element now shows another event or a changed record: a recycled agenda row. */
  update(ctx: EventContentContext<R>): void;
  /** Called once, when the element stops showing an event: a redraw, a recycled agenda row, or the scheduler destroyed. */
  destroy(): void;
}

/**
 * Fills `el` with the visible content of one drawn event. `el` is not yet in the document. The content is hidden from the
 * accessibility tree; the event's accessible name stays the scheduler's description of it.
 */
export type EventContentFactory<R> = (el: HTMLElement, ctx: EventContentContext<R>) => EventContent<R>;

/** What `tooltip` gets: what `eventContent` gets, and the drawn event the box stands beside. */
export interface SchedulerTooltipContext<R> extends EventContentContext<R> {
  /** The event box, or the agenda row, the pointer or the keyboard is on. */
  readonly anchor: HTMLElement;
}

/** What `resourceContent` gets: a resource, and where its name stands. */
export interface SchedulerResourceContext<U> {
  readonly resource: U;
  /** The resource's id in `SchedulerResources.records`. */
  readonly id: Id;
  /** The row header of a resource timeline, or the column header of the `units` and `units-period` views. */
  readonly surface: 'timeline' | 'units';
}

export interface SchedulerResourceContent<U> {
  /** The element now shows another resource, as a row that scrolled into view, or a changed one. */
  update(ctx: SchedulerResourceContext<U>): void;
  /** Called once, when the element stops showing a resource. */
  destroy(): void;
}

/**
 * Fills `el` with what stands for one resource in place of its name, such as a picture, the name and a role. The content
 * is hidden from the accessibility tree, as event content is: the header's accessible name stays `SchedulerResources.name`.
 */
export type SchedulerResourceContentFactory<U> = (el: HTMLElement, ctx: SchedulerResourceContext<U>) => SchedulerResourceContent<U>;

/** A column beside the resource names of a resource timeline, as the Timeline view's `TimelineLaneColumn`. */
export interface SchedulerResourceColumn<U> {
  /** The column's head, in the time axis head row. */
  readonly header: string;
  /** Its width in px. Default 80. */
  readonly width?: number;
  /** The cell's text for this resource. The "Unassigned" row gets no call and stays empty. */
  text(resource: U): string;
}

/**
 * The rows of the resource timeline views, the columns of the `units` view, and how events are assigned
 * to them. The same `ResourceSource` works with `autoSchedule`. Resources are read at each redraw; an event redraws on its
 * store's changes.
 */
export interface SchedulerResources<R, U> extends ResourceSource<U> {
  /** The resources in row order. With `subscribe`, as a `Store` has, the resource timeline redraws on their changes. */
  readonly records: RowSource<U> & { subscribe?(listener: () => void): () => void };
  /** The resources an event is assigned to: a key of the record holding `Assignment[]`, or an `AssignmentField`. A drag to another row writes it. */
  readonly assignments: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
  /** The row header of a resource. */
  name(resource: U): string;
  /**
   * Columns drawn after the name in the resource timelines, in order, which widen the row header by their widths. The
   * list and the widths are read when the scheduler is created, `text` at each draw.
   */
  readonly columns?: readonly SchedulerResourceColumn<U>[];
  /** The least height of a resource timeline row in px, for a name drawn on more than one line. Default: what its events need. */
  readonly minRowHeight?: number;
  /**
   * Work calendars by the keys `calendar` returns. The row and units view column of a resource with one shade its
   * non-working time; the others, "Unassigned" included, shade that of `SchedulerOptions.calendar`. `slots`,
   * `refuseOverlap` and the default editor read the same calendar. `Scheduler.setCalendars` replaces the map later.
   */
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /**
   * Shades the free time of each resource row and units view column: where its calendar works and `need` units are left
   * of its `capacity` at that instant, as the Timeline view's `TimelineLoad.slots`. Every event
   * of the store books its assignments' units over its whole time, hidden groups included. Display only. Default false.
   */
  readonly slots?: boolean;
  /**
   * Refuses a move or resize, by pointer or keys in any view, that would book a resource of the event past its capacity
   * at an instant on top of the store's other events, as `TimelineLoad.refuseOverlap`. For a repeating event only the moved
   * occurrence is checked. Creates, editor saves, and other writes to the store are not checked. Default false.
   */
  readonly refuseOverlap?: boolean;
  /** The units `slots` leaves free. Default 1. */
  readonly need?: number;
  /**
   * In the resource timelines whose cells are days or longer, draws an event over the whole of every day it touches, so
   * an event of a few hours has room for its text; two events that touch one day take two lanes. Its times stay its own:
   * the text and the accessible name give them, a move keeps the time of day, and a resize moves an end by whole days. Buffers are not drawn. Default false.
   */
  readonly fillDays?: boolean;
  /**
   * The resource above this one, such as the team of a person, by its id in `records`; null or undefined for a top row.
   * The timeline then draws each parent before its children, with a button that folds them away, and a total in each of
   * its hours or days. Each row is as high as its own events need. A parent is a resource like any other: an event can
   * be assigned to it, and `canDrop` is where an app refuses that. The units view draws the same order with nothing folded.
   */
  parent?(resource: U): Id | null | undefined;
  /**
   * The total in one hour or day of a parent's row, from the records drawn there for it and every resource under it.
   * An empty text draws none. Default the number of events.
   */
  total?(records: readonly R[], range: WallRange): string;
}

/** One record group, such as a calendar of a calendar list. */
export interface RecordGroup {
  readonly key: Id;
  readonly name: string;
  /** Color of the group's events without a color of their own. */
  readonly color?: string;
  /** Its events cannot be moved, resized, edited, or deleted. */
  readonly readOnly?: boolean;
}

/**
 * Record groups the scheduler lists with a show checkbox each. A record is in the first group `field` reads that is in
 * `list`; one in no listed group, as after its group leaves `list`, is in no group and always shown. Hiding is view state:
 * it never writes a record.
 */
export interface SchedulerGroups<R> {
  /** The same structure as a timeline lane field; the scheduler only reads it. */
  readonly field: LaneField<R, Id>;
  readonly list: readonly RecordGroup[];
  /** Keys of the groups hidden at creation. */
  readonly hidden?: readonly Id[];
  /** An event's own color, before its group's. */
  readonly color?: (record: R) => string | undefined;
  /** The user showed or hid a group; `hidden` is every hidden key. */
  readonly onHiddenChange?: (hidden: readonly Id[]) => void;
}

/**
 * The records of a store this scheduler shares with other schedulers on the page: those `field` reads `key` in. An event
 * dragged onto another scheduler with `member` on the same store moves there in one transaction that writes its times and
 * its key through the receiving scheduler's `field.move` from this `key`.
 */
export interface SchedulerMember<R> {
  readonly field: LaneField<R, Id>;
  readonly key: Id;
}

/**
 * A drop on another scheduler: the new start and the change of the record's key, undefined when refused. `focus` sets the
 * occurrence the receiving scheduler focuses after the write draws it.
 */
interface Drop {
  readonly start: number;
  readonly to: (record: never) => unknown;
  readonly name: string | undefined;
  readonly focus: (wanted: ((o: Occurrence) => boolean) | null) => void;
}

/** A scheduler with `member`, as a scheduler on the same store dragging an event over it sees it. */
interface Peer {
  readonly store: object;
  readonly root: HTMLElement;
  /** Its `member.key` and the name it goes by in another scheduler's editor. */
  readonly key: Id;
  readonly label: string | undefined;
  /**
   * Whether this scheduler takes `o` from `start` to `end` from key `from`, by the same rules as a drop on it, and
   * the record moved here; a message when it refuses. For the editor's place field, which drops nowhere on the page.
   */
  take(o: Occurrence, start: number, end: number, from: Id): { readonly to: (record: never) => unknown } | { readonly refused: string };
  /** Draws the drop of `o` at `x`, `y` over `hit`, grabbed at wall time `at` (in a time grid when `time`) from key `from`; null where it cannot drop. */
  over(o: Occurrence, at: number, time: boolean, from: Id, hit: Element, x: number, y: number): Drop | null;
  /** The drag comes over this scheduler. */
  enter(): void;
  leave(): void;
}

const peers = new Set<Peer>();

/** The resource groups a user folded, as plain data an app can save. */
export interface CollapsedRows {
  /** The folded groups, those hidden under another folded one included. */
  readonly ids: readonly Id[];
}

export interface SchedulerOptions<R, U = unknown> {
  readonly store: Store<R>;
  readonly fields: EventFields<R>;
  readonly writer: EventWriter<R>;
  /** The event's name. The default editor edits it and the writer writes it back as `title`. */
  readonly title: (record: R) => string;
  /** Replaces the default event editor of title, times, all-day, and repeat rule. */
  readonly editor?: EventEditorFactory<R>;
  /** Replaces some or all of the texts of the default editor's time inputs (`@flowact/time-editor`). */
  readonly timeEditorMessages?: Partial<TimeEditorMessages>;
  /** Replaces the drawn content of each event (title and time) in every view. */
  readonly eventContent?: EventContentFactory<R>;
  /**
   * Draws a resource in the row header of the resource timelines and the column header of the `units` view, in place of
   * its name. "Unassigned" keeps its text.
   */
  readonly resourceContent?: SchedulerResourceContentFactory<U>;
  /**
   * Draws a description box for the event the pointer rests on or the keyboard focuses, in the scheduler's own
   * popover. Off without it, and then nothing changes, a narrow timeline event's `title` attribute and every event's
   * accessible name included. A touch opens no box: a 0.5 s press picks the event up.
   */
  readonly tooltip?: TooltipFactory<SchedulerTooltipContext<R>>;
  /**
   * The record for an event drawn on empty time or month days. The scheduler then writes `start` and `end` into it through
   * `fields`, so it may leave its times out. `allDay` is true for whole days drawn in the month view. Null makes nothing
   * and announces the create cancelled. Without it, drag-to-create is off, and so is pasting.
   *
   * `copied` is the record a paste is copying, given only when the copy was made on this page from this store, since
   * another store's records are another type. Return `{ ...copied, id: <a new id> }` to keep everything the scheduler
   * knows nothing of, such as a resource, a colour or notes; a paste that leaves it out makes a bare event instead.
   * The scheduler then writes the title and the times, and clears `rrule`, `exdate` and `recurrenceId` through
   * `fields` and `writer`, so a copied occurrence of a series pastes as one event that does not repeat. A writer
   * that cannot clear them has to drop them from `copied` itself, or the paste adds a second series.
   */
  readonly create?: (range: EventRange, copied?: R) => R | null;
  /**
   * Takes an element of the app dragged in from outside, one `dragSource` of `@flowact/dom` watches. Returns the record
   * for `data` at the place `to`, or null for something that cannot go there. Store nothing in it: it is asked for each
   * place the drag comes over, and the scheduler writes the times and the resource into the last answer and stores that
   * one, in one undo step. A record the store already holds, returned as it is, moves instead: work with no dates in
   * the same store. `canDrop`, `readOnly`, `blocked` and `refuseOverlap` are asked as for any drop.
   */
  readonly dropIn?: (drop: DropIn) => R | null;
  /** Default 'week', or the first of `views` when it leaves 'week' out. */
  readonly view?: SchedulerView;
  /**
   * The view to show while the scheduler itself, not the window, is narrower than `width` px, such as `agenda` or `day`
   * on a phone. At `width` or wider the view from before comes back, unless another one was picked meanwhile, which
   * then stays. The date stays, `onViewChange` is not called, and a view `views` leaves out is a TypeError as for
   * `view`. Default none.
   */
  readonly narrow?: { readonly width: number; readonly view: SchedulerView };
  /**
   * The view buttons to show, in this order. Default: every view the scheduler has, the `resource-two-weeks` and
   * `resource-month` views only when `view` or `narrow` names them. A listed view needs its option
   * (`gridView`, `monthList`, `period`, `resourcePeriod`, `unitsPeriod`, `resources`), and `view` and `setView` take only listed views; otherwise a TypeError.
   */
  readonly views?: readonly SchedulerView[];
  /** A wall time inside the range to show. Default: now. */
  readonly date?: WallTime;
  /** First day of a week, 0 Sunday to 6 Saturday. Other values throw RangeError. Default: 1, Monday. */
  readonly weekStart?: number;
  /**
   * Weekdays the week, month, period and `units-period` views leave out, 0 Sunday to 6 Saturday, as `[0, 6]` for a work week. An event on hidden days is drawn on
   * the shown days it covers only, and keyboard steps skip hidden days. At least one weekday stays shown, and another value throws RangeError.
   */
  readonly hiddenWeekdays?: readonly number[];
  /** The days the `period` view shows for a date, drawn as a time grid. Without it, there is no `period` view. */
  readonly period?: SchedulerPeriod;
  /** The range and the cells of the `resource-period` view. Without it, there is no `resource-period` view. */
  readonly resourcePeriod?: SchedulerResourcePeriod;
  /**
   * The days and the columns of the `units-period` view, the time grid with a column for each of `resources` on each day;
   * `{}` shows the week, each day over its resources. Without it, there is no `units-period` view.
   */
  readonly unitsPeriod?: SchedulerUnitsPeriod;
  /**
   * IANA zone for "now", for RRULEs with a UTC UNTIL, and that `TimeField` times are shown and written in. Default: the
   * browser's zone. People who edit the same data from different zones should fix it, so they see the same wall clock.
   */
  readonly zone?: string;
  /** The current wall time, for the now line and the Today button. */
  readonly now?: () => WallTime;
  /** Drag and keyboard step in time grids, in minutes; must divide 60. Default 15. */
  readonly snapMinutes?: number;
  /** px per hour in time grids. Default 48. */
  readonly hourHeight?: number;
  /**
   * Narrowest drawn width of a time-grid event, in px. An overlap cluster that needs more side-by-side
   * columns than fit at this width shows the columns that fit and a "+K" button listing the rest. Default 40.
   */
  readonly minEventWidth?: number;
  /** Hour the time grid scrolls to when a day or week view opens, held inside `hours`. Default 7. */
  readonly scrollHour?: number;
  /**
   * Hours of each day the day, week, period and units time grids show, `[from, to)` whole hours with
   * `0 <= from < to <= 24`, else RangeError. An event partly outside is cut at the edge, which shows the cut; one wholly
   * outside is drawn at the nearer edge at the shortest height, its name keeping its real times. Drags and the keyboard
   * stay inside. Default the whole day.
   */
  readonly hours?: { readonly from: number; readonly to: number };
  /**
   * Shades the time with no working minute of this calendar: the snap cells of the day, week and period time grids, the
   * days of the month and week agenda, and the resource rows and units view columns with no calendar of their own.
   * For those resources `resources.slots`, `resources.refuseOverlap` and the default editor read it too; drags and the
   * keyboard still place anywhere. Default none. `setCalendars` replaces it later.
   */
  readonly calendar?: WorkCalendar;
  /**
   * The blocked spans of `range`, wall times in `zone`: a create, move, resize, or editor Save that puts a timed event
   * over one it did not already overlap is refused with `messages.blocked`, a pointer preview marked `data-refused`
   * first. A keyboard step of minutes into one jumps past it when the spot past it is free, and a resize stops at its
   * edge; a step of days goes on to the next shown day free at the same time of day. All-day events are not checked. A
   * new series, or a "following" or "all" edit of one, is refused when any of its instances in the shown range would
   * land in one; instances outside the shown range are not checked. A repeating block is the function's to expand.
   * Hatched in the time grids, the resource rows and the day timeline; a month or year day holding one is marked in its
   * corner. Called once per shown range, and for an edit outside it: keep it pure. To show changed spans, pass a new
   * function (the wrappers recreate the scheduler) or change the view or date (`setView`, `setDate`). Default none.
   */
  readonly blocked?: (range: WallRange) => readonly WallRange[];
  /**
   * Which events may be edited. `true` locks the whole scheduler, a function locks the records it answers true for.
   * A locked event draws no resize handle, is not moved, resized, deleted or edited in place by pointer, finger or
   * keyboard, and a keyboard attempt reads `messages.readOnly`. It is still selected, opened and copied. A group's
   * own `readOnly` still applies: an event either lock holds is locked. Default false. The same shape as every
   * other view's (`@flowact/dom`).
   */
  readonly readOnly?: ReadOnly<R>;
  /**
   * Whether the dragged record may take the place it is over, asked while dragging and for each keyboard step.
   * `to` is `{ start, end, lane }` after snapping: the wall-clock minutes it would take and the resource row it
   * would land on, `null` for the row of events with no resource. A place that answers false is drawn refused
   * while the drag runs and writes nothing on release, and a keyboard step reads `messages.cannotDrop`. Asked only
   * when the place changes, not on every pointer move. Default none, which allows every place.
   */
  readonly canDrop?: (drop: DropQuery<R>) => boolean;
  /**
   * Event lanes shown per month cell before "+N more", and per resource timeline row before "+K". Default 3; without it a
   * month week row whose height does not hold three lanes shows as many as it holds, at least one.
   */
  readonly maxLanes?: number;
  /**
   * Lanes the all-day row of the day, week, period and units time grids shows. A day with events in lanes past it gets a
   * "+N" listing the day's all-day events, as the month's "+N more". Default unlimited: the row grows to hold every lane.
   */
  readonly maxAllDayLanes?: number;
  /** Days the agenda lists. Default 12. */
  readonly agendaDays?: number;
  /**
   * Weeks the month view shows, such as 2 or 6, from the week that holds the date, in place of the weeks of its month.
   * Previous and next go that many weeks, the title is the days shown, a day that starts a month is marked with its
   * name, and without `maxLanes` a week shows as many events as fit. A whole number from 1, else RangeError. The other views do not read it.
   */
  readonly monthWeeks?: number;
  /**
   * In the month view, a drag held at the top or the bottom edge goes on to the previous or the next range while it lasts,
   * and so does a move or create by keys that steps out of the range. Escape, or a drop that is refused, brings the range
   * back from before. `onDateChange` is called once, after the drop. `delay` is how long the drag is held at the edge
   * first, in ms, for each range it goes over; default 700. Default false.
   */
  readonly turnAtEdge?: boolean | { readonly delay?: number };
  /**
   * Adds the Grid view button and the `'grid'` view, the month's events as rows of an editable grid: pass
   * `schedulerGridView()` from this package. Without it the `'grid'` view throws a TypeError.
   */
  readonly gridView?: SchedulerGridView<R>;
  /**
   * Adds the Month list view button and the `'month-list'` view, for a phone: a small month whose days are marked where
   * they have events, and under it the events of the chosen day, which is the scheduler's date. Pass
   * `schedulerMonthList()` from this package. Without it the `'month-list'` view throws a TypeError. `monthWeeks` does
   * not change it.
   */
  readonly monthList?: SchedulerMonthList;
  /**
   * Makes the `'month'` view scroll on from week to week without an end: pass `schedulerMonthScroll()` from this
   * package. The title, `getDate` and `getRange` follow the month in the middle of the view, and `onDateChange` is called
   * when the scroll comes to rest. Without `maxLanes` a week shows as many events as fit. `turnAtEdge` does nothing in it,
   * as a drag at the edge scrolls. With `monthWeeks` it throws a TypeError.
   */
  readonly monthScroll?: SchedulerMonthScroll;
  /**
   * Draws the links of `fields.predecessors` between events in the resource timelines and `day-timeline`, and lets the
   * user make, choose, and delete them: pass `schedulerLinks` from this package. A view without a time axis across draws
   * none. A link moves no event. Read when the scheduler is created.
   */
  readonly links?: SchedulerLinks<R>;
  /**
   * Whether the user may link `source` to `target`, asked with both records and the type while the link is drawn and
   * again when it is dropped. False marks the line `data-refused` and writes nothing. Default none, which allows every
   * link that is not a second one of its type, does not close a loop, and ends at an event that is not read only.
   */
  readonly canLink?: (link: SchedulerLinkQuery<R>) => boolean;
  /** The chosen links changed by the user, or by an edit that took one away; never from `setLinkSelection`. Ids are `<target id>:<index in its predecessors>`. */
  readonly onLinkSelectionChange?: (change: { readonly ids: readonly string[] }) => void;
  /**
   * Adds a date grid to the default editor's date and date-and-time inputs: pass `dateGrid` from `@flowact/time-editor`.
   * Its rows start on `weekStart` and it shows `locale` and `calendarSystem`. Default: none, so its code is left out of a
   * bundle that does not import it.
   */
  readonly dateGrid?: TimeEditorOptions['dateGrid'];
  /**
   * Shows the date and time inputs of the default editor and the grid view as sections of the suite's own, the same in every browser: pass
   * `segmentedInput` from `@flowact/time-editor`. They follow `locale`, `hourCycle` and `calendarSystem`.
   * Default: the browser's own inputs, so its code is left out of a bundle that does not import it.
   */
  readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
  /** BCP 47 locale for dates and times. Default: the browser's. */
  readonly locale?: string;
  /** Hour cycle of times. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /**
   * `Intl` calendar id such as `persian`: the months and years of the month, grid and year views and of date text.
   * Values stay Gregorian wall times. Default: the locale's default calendar, for both.
   */
  readonly calendarSystem?: string;
  /**
   * Draws the built-in toolbar. Default true. False leaves out its navigation, view, group, and New event controls, for
   * an app that draws its own with its UI kit and drives the scheduler through `today`, `previous`, `next`, `setView`,
   * `setDate`, `createEvent` and `getRangeTitle()`. The range title stays in the DOM as the grid's accessible name, hidden
   * from the screen, and the loading, error and Retry line still shows: no option replaces it. Read when the scheduler
   * is created.
   */
  readonly toolbar?: boolean;
  /** Accessible name of the scheduler region. */
  readonly label?: string;
  /** Replaces some or all of `DEFAULT_MESSAGES`, and of `DEFAULT_LINK_MESSAGES` with `links`. Read when the scheduler is created. */
  readonly messages?: Partial<SchedulerMessages & SchedulerLinkMessages>;
  /**
   * Replaces the toolbar's `chevron-left` and `chevron-right` and the repeating event mark `repeat` with SVG path data or
   * markup. Read when the scheduler is created; other icons follow the preset's icon set.
   */
  readonly icons?: IconMap;
  /**
   * Turns on the resource timeline views and the units view. Each resource is a row, or a units view column; an event
   * shows in the row of every resource it is assigned to, and events assigned to none in the first one, "Unassigned".
   */
  readonly resources?: SchedulerResources<R, U>;
  /**
   * The resource groups (`resources.parent`) folded at creation, as `getCollapsed` gave them. Every other one is open.
   * Changed with `setCollapsed`.
   */
  readonly collapsed?: CollapsedRows;
  /** Fires after the user folds or opens a group, with every folded group; never from a method of the scheduler. */
  readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
  /** Lists record groups to show or hide, and makes the events of read-only groups fixed. */
  readonly groups?: SchedulerGroups<R>;
  /** Shows only the records of one key and lets events move by drag to other schedulers on the same store. */
  readonly member?: SchedulerMember<R>;
  /**
   * Records that fail it are not shown: no event box in any view, no agenda or grid-view row, no "+N more" entry, and
   * none in the scene or the sheet. They are still in the store, so they still block a time (`blocked`), still book
   * their resources in the load and the free time of `resources.slots`, and are still weighed by
   * `resources.refuseOverlap`, as the events of a hidden group are. A selected record it hides stays selected.
   * `setFilter` replaces it later. The same shape as the Timeline view's (`@flowact/timeline-view`).
   */
  readonly filter?: (record: R) => boolean;
  /**
   * Period mode, when the connection's provider has `loadPeriod`: the scheduler asks `connection.period` for the range it
   * shows on creation and after each navigation, then for one view length on each side. It shows a busy state while the
   * shown range loads, and its error with a retry. Without `loadPeriod` the scheduler works on the store as without a
   * connection.
   */
  readonly connection?: Connection<R>;
  /**
   * Controlled selection: the scheduler shows these records and reports gestures through `onSelectionChange` without
   * applying them; call `setSelection` to apply. Ids it does not hold are not drawn and not reported as a change.
   */
  readonly selection?: readonly Id[];
  /** Fires after every user change to the selection, on the event boxes and on the agenda rows; never from `setSelection`. */
  readonly onSelectionChange?: (change: SelectionChange) => void;
  /**
   * The user asked to open an event: a double click or Ctrl/Cmd+Enter on a box or an agenda row (`part` `item`), or on
   * an entry of a "+N more" list (`part` `more`), once per gesture. `start` is the wall-clock minute the occurrence
   * hit starts at, as one record is drawn once per occurrence. `preventDefault()` in the handler stops what the
   * scheduler itself does with that gesture (the editor on a double click); without the handler nothing changes.
   * Read when the scheduler is created.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asked for a menu on an event, with the `part` and `start` of `onOpen`: a right click, a long press lifted in place, or Shift+F10 or the menu key on
   * the focused event. The app draws its own at `x`, `y` (client pixels). `preventDefault()` on `event` stops the built-in
   * menu. Whether it is set is read when the view is created.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
  /** The user picked another view. The setters do not fire it. */
  readonly onViewChange?: (view: SchedulerView) => void;
  /** The user moved the date with Today, previous, or next. The setters and methods do not fire it. */
  readonly onDateChange?: (date: WallTime) => void;
}

/**
 * The calendars `Scheduler.setCalendars` shows from now on, the shape `AutoScheduler.setCalendars` takes with both
 * parts optional, as the scheduler shades nothing without a calendar: `calendar` replaces `SchedulerOptions.calendar`
 * and `calendars` replaces `SchedulerResources.calendars`. An absent key is no calendar, not the one shown.
 */
export interface SchedulerCalendars {
  readonly calendar?: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
}

/** The times of an event, as `Scheduler.createEvent` takes them and `SchedulerOptions.create` is given them. */
export interface EventRange {
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay: boolean;
}

export interface Scheduler<R = unknown> {
  getView(): SchedulerView;
  getDate(): WallTime;
  getRange(): WallRange;
  /**
   * The toolbar's range title as it reads now, such as `March 2026`: what an app that hides the toolbar draws in its
   * own. Read it again after each call that moves the view or the date, which it follows at once.
   */
  getRangeTitle(): string;
  /**
   * Draws the scheduler again from the options it has, keeping its scroll, selection, focus and an open editor: what
   * an app whose `title`, `blocked` or `eventContent` now answers differently needs. `blocked` is asked again.
   */
  update(): void;
  setView(view: SchedulerView): void;
  setDate(date: WallTime): void;
  /**
   * Shows `next` in place of the calendars the scheduler was made with, keeping the scroll, the focus and an open
   * editor: the shades, the free time of `resources.slots`, the load the units view draws, and what
   * `resources.refuseOverlap`, the default editor and a scene or sheet read. Calendars holding the same working time
   * as the ones shown are not a change, so an app that builds a `WorkCalendar` from the same spec on every render
   * redraws nothing. A change cancels a drag or keyboard move in progress, whose times were placed on the old
   * calendar. The year, agenda and grid views draw no calendar, so there a change only takes effect on the next draw.
   */
  setCalendars(next: SchedulerCalendars): void;
  /**
   * Shows the records that pass `filter` from now on, every record when undefined, keeping the scroll and an open
   * editor. Focus on an event that goes moves as it does after any draw that removed it. A drag or keyboard move goes
   * on when the new filter keeps the event it holds, and so does a create, which holds none; a move whose event the
   * filter hides ends without a write and says `messages.moveCancelled`. The selection is left alone: a record the
   * filter hides stays selected and comes back marked.
   */
  setFilter(filter: ((record: R) => boolean) | undefined): void;
  /** The selected records, as the scheduler holds them: what the last `onSelectionChange` reported, or what was applied. */
  getSelection(): readonly Id[];
  /**
   * Shows these records as selected, on every box of each and on its agenda row, dropping ids the scheduler does not
   * hold and repeats. Does not fire `onSelectionChange`, and the same ids again change nothing.
   */
  setSelection(ids: readonly Id[]): void;
  /** The chosen links, as `onLinkSelectionChange` reports them; empty without the `links` option. */
  getLinkSelection(): readonly string[];
  /** Shows these links as chosen, dropping ids no link has. Does not fire `onLinkSelectionChange`. */
  setLinkSelection(ids: readonly string[]): void;
  today(): void;
  next(): void;
  previous(): void;
  /**
   * Opens the editor on a new event, as the toolbar's New event button does: with no `range` from the next whole hour
   * when the shown range holds now, else 9:00 on its first day. Nothing is written before Save. False, and nothing
   * happens, without a `create` option, while an editor is open, or when `create` returns null; a `range` outside the
   * shown dates opens the editor there without moving the view.
   */
  createEvent(range?: EventRange): boolean;
  /** Folds or opens the rows under resource `id`, as its button does. A resource with none under it changes nothing. */
  setCollapsed(id: Id, collapsed: boolean): void;
  /** Shows exactly these groups folded, from `getCollapsed` or saved data. Ids the scheduler does not hold are kept. */
  setCollapsed(rows: CollapsedRows): void;
  isCollapsed(id: Id): boolean;
  /** Every folded group, as plain data for `collapsed` or `setCollapsed`. */
  getCollapsed(): CollapsedRows;
  /**
   * Takes `item` as a drop from outside does, without a drag: opens the editor on the record `dropIn` returns, at the
   * time `createEvent` starts from, and Save writes it. An app calls it from the click or the Enter key of the element
   * it drags. False, and nothing happens, without `dropIn`, while an editor is open, or when the record is refused.
   */
  dropIn(item: DragItem): boolean;
  /**
   * Copies the focused event, and the other selected records the screen shows when it is one of them, as Ctrl/Cmd+C
   * does, so that a menu item of the app reaches it without a key. A read-only event is copied like any other. The
   * system clipboard is written where the browser allows it, and the scheduler keeps its own copy either way, which
   * is what `pasteEvents` adds. How many events it took: none when no event has focus or an editor is open.
   */
  copyEvents(): number;
  /**
   * Adds a copy of each event of the last `copyEvents` or Ctrl/Cmd+C, as Ctrl/Cmd+V does, in one transaction and so
   * one undo step, at the focused event or at the keyboard's time slot. Reads no system clipboard: a page may read
   * that from a paste the browser hands over, which Ctrl/Cmd+V is. How many events it added.
   */
  pasteEvents(): number;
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
const sameCalendarMap = (a: ReadonlyMap<string, WorkCalendar> | undefined, b: ReadonlyMap<string, WorkCalendar> | undefined): boolean =>
  a === b || ((a?.size ?? 0) === (b?.size ?? 0) && [...(a ?? [])].every(([key, c]) => sameCalendar(c, b?.get(key))));

// Columns take their size from a 0% basis or a width, never a length basis: in WebKit this grid's incremental relayout,
// as the time grid draws events into columns it measured before, shrinks a column with a length basis to its content.
// A standalone flex item with an absolute child added after a layout does not shrink, so the trigger is in this grid.
// The `[data-fs-mode]` rules at the end are the input part rules: button roles (default, primary,
// danger, quiet, pressed, disabled, icon-only), fields, list entries. They apply only under an applyPreset root, as an
// author border or background turns off a native control's look and a page without a theme keeps it.
const STYLE = `
.fs-sched{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--fs-sched-fg,var(--fs-fg,#1f2328));background:var(--fs-sched-bg,var(--fs-bg,#fff));font:inherit;font-family:var(--fs-font,inherit);letter-spacing:var(--fs-letter-spacing);--fs-sched-line:var(--fs-border,#e4e4e7);--fs-sched-ev:var(--fs-sched-bg,var(--fs-bg,#fff));--fs-sched-ev-fg:var(--fs-event-fg,var(--fs-surface-fg,#0b3a8c));--fs-sched-ev-line:var(--fs-primary,#2563eb)}
.fs-sched-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 4px;padding:8px;border-bottom:1px solid var(--fs-sched-line);background:var(--fs-toolbar-bg,transparent)}
.fs-sched-bar[data-toolbar=off]{padding:0;border-bottom:0}
.fs-sched-bar[data-toolbar=off]:has(.fs-sched-load:not(:empty)){padding:8px;border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-bar h2{flex:1 0 auto;max-width:100%;margin:0;padding:0 8px;font-size:calc(16px * var(--fs-text-scale,1));font-family:var(--fs-font-heading,inherit)}
.fs-sched-bar>.fs-group{flex:none}
.fs-sched-bar>.fs-seg{flex:0 1 auto;flex-wrap:wrap;max-width:100%;height:auto}
.fs-sched-bar .fs-seg-item{height:calc(var(--fs-control-sm) - 2 * var(--fs-seg-pad) - 2px);padding:0 var(--fs-control-pad-xs)}
.fs-sched-step[aria-disabled=true]{opacity:.5;cursor:default}
.fs-sched-step[aria-disabled=true]::before{display:none}
.fs-sched-load{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--fs-muted-fg,#57606a)}
.fs-sched-load:empty{display:none}
.fs-sched-groups{display:flex;flex-wrap:wrap;gap:4px;font-size:var(--fs-badge-font-size,12px);font-weight:var(--fs-badge-weight,500)}
.fs-sched-groups label{display:flex;align-items:center;gap:6px;height:var(--fs-control-xs);padding:0 8px 0 6px;border-radius:var(--fs-radius-control);box-shadow:inset 0 0 0 1px var(--fs-border);cursor:pointer;white-space:nowrap}
.fs-sched-groups label:has(:checked){background:var(--fs-muted)}
.fs-sched-groups input{margin:0;accent-color:var(--fs-primary,auto)}
.fs-sched-groups input:focus-visible{outline:2px solid var(--fs-ring);outline-offset:1px}
.fs-sched-swatch{width:8px;height:8px;border-radius:50%;background:var(--fs-sched-ev-line)}
.fs-sched-ev[data-read-only]{cursor:default}
/* One rule in place of a guard at each of the six places a handle is appended: a locked event shows none. */
.fs-sched-ev[data-read-only]>.fs-sched-rs{display:none}
/* No touch-action: a finger scrolls the grid under an event, and only the long press (holdPan) takes its moves. */
.fs-sched-main{flex:1;min-height:0;position:relative;user-select:none;-webkit-user-select:none}
.fs-sched-tg{height:100%;overflow:auto;position:relative}
.fs-sched-head{position:sticky;top:0;z-index:3;background:var(--fs-sched-bg,var(--fs-bg,#fff))}
.fs-sched-row{display:flex}
.fs-sched-row>[hidden]{display:none}
.fs-sched-row>*{flex:1 1 0%;min-width:0;box-sizing:border-box;border-inline-start:1px solid var(--fs-sched-line);position:relative}
.fs-sched-row>.fs-sched-gutter{flex:0 0 var(--fs-sched-gw,${GUTTER_PX}px);border-inline-start:0;font-size:11px;color:var(--fs-muted-fg,#57606a);text-align:end;padding-inline-end:${GUTTER_PAD_PX}px}
.fs-sched-tg[data-wide] .fs-sched-head{z-index:6}
.fs-sched-tg[data-wide] .fs-sched-row>:not(.fs-sched-gutter){flex:none;width:var(--fs-sched-unit)}
.fs-sched-tg[data-wide] .fs-sched-row>.fs-sched-gutter{position:sticky;inset-inline-start:0;z-index:5;background:var(--fs-sched-bg,var(--fs-bg,#fff))}
.fs-sched-dayhead{padding:6px 4px;font-size:12px;font-weight:500;color:var(--fs-muted-fg,#57606a);text-align:center;border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-dayhead[aria-current=date]{font-weight:600;color:var(--fs-fg,var(--fs-sched-ev-line))}
.fs-sched-row>.fs-sched-over{flex:none;text-align:start}
.fs-sched-over>span:not(.fs-sched-sr){display:inline-block;position:sticky;inset-inline-start:calc(var(--fs-sched-gw) + 4px);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}
.fs-sched-row>[data-first]{border-inline-start-color:var(--fs-muted-fg,#57606a)}
.fs-sched-allday{border-bottom:2px solid var(--fs-sched-line)}
.fs-sched-allday>*{min-height:var(--fs-sched-lane)}
.fs-sched-allday>.fs-sched-gutter{padding-block-end:4px}
.fs-sched-times>*{height:calc(var(--fs-sched-hours) * var(--fs-sched-hh));background:repeating-linear-gradient(to bottom,var(--fs-sched-line) 0 1px,transparent 1px var(--fs-sched-hh))}
.fs-sched-times>.fs-sched-gutter{background:none}
.fs-sched-hour{position:absolute;inset-inline-end:${GUTTER_PAD_PX}px;margin-top:2px;white-space:nowrap;unicode-bidi:plaintext}
.fs-sched-ev{--_bar:var(--fs-event-bar,3px);position:absolute;box-sizing:border-box;margin:0;padding:1px 4px;padding-inline-start:calc(var(--fs-event-bar,3px) + 4px);overflow:hidden;border:0;border-radius:var(--fs-radius-event,3px);background:color-mix(in srgb,var(--fs-sched-ev-line) var(--fs-event-mix,16%),var(--fs-sched-ev));color:var(--fs-sched-ev-fg);box-shadow:inset var(--_bar) 0 0 0 var(--fs-sched-ev-line),inset 0 0 0 var(--fs-event-outline,0px) var(--fs-sched-ev-line),var(--fs-event-shadow,0 0 #0000);font:inherit;font-size:12px;line-height:16px;text-align:start;white-space:nowrap;text-overflow:ellipsis;cursor:grab;z-index:1}
.fs-sched[dir=rtl] .fs-sched-ev{--_bar:calc(-1 * var(--fs-event-bar,3px))}
.fs-sched-ev>:first-child::before{content:"";display:var(--fs-event-dot,none);width:6px;height:6px;margin-inline-end:6px;border-radius:50%;background:var(--fs-sched-ev-line);vertical-align:1px}
.fs-sched-ev:is([data-surface=days],[data-surface=timeline]){padding-block:0}
.fs-sched-ev[data-bare]>:first-child{visibility:hidden}
.fs-sched-ev>[dir=auto],.fs-sched-rname>span:not(.fs-sched-sr){display:block;overflow:hidden;text-overflow:ellipsis}
.fs-sched [dir=auto]{text-align:left}
.fs-sched[dir=rtl] [dir=auto]{text-align:right}
.fs-sched .fs-sched-ev:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-sched-ev-line));outline-offset:var(--fs-focus-offset,1px);z-index:2}
/* Selected: a ring inside the box, over the leading bar (--_bar, which rtl and a cut edge already set), so it shows beside the focus outline. */
.fs-sched-ev[data-selected]{box-shadow:inset 0 0 0 2px var(--fs-selection-line,var(--fs-sched-ev-line)),inset var(--_bar) 0 0 0 var(--fs-sched-ev-line),var(--fs-event-shadow,0 0 #0000)}
.fs-sched-agenda-row[data-selected]{box-shadow:inset 0 0 0 2px var(--fs-selection-line,var(--fs-sched-ev-line))}
@media (forced-colors:active){:is(.fs-sched-ev,.fs-sched-agenda-row)[data-selected]{forced-color-adjust:none;border:2px solid Highlight}
/* A line for the fill, which takes the color of the page, as the timed events have. */
:where(.fs-sched-ev,.fs-sched-overflow){outline:1px solid CanvasText;outline-offset:-1px}}
.fs-sched-ev .fs-icon{width:1em;height:1em;margin-inline-end:.3em;vertical-align:-.15em}
.fs-sched-ev[data-held]{opacity:.35}
.fs-sched-times .fs-sched-ev{white-space:normal;padding:0;outline:1px solid var(--fs-sched-bg,var(--fs-bg,#fff));outline-offset:-1px}
.fs-sched-times .fs-sched-ev>span{display:block;padding:1px 2px 0 5px}
.fs-sched[dir=rtl] .fs-sched-times .fs-sched-ev>span{padding:1px 5px 0 2px}
.fs-sched-times .fs-sched-ev[data-short]>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fs-sched-times :is(.fs-sched-ev,.fs-sched-overflow){display:flex;flex-direction:column}
.fs-sched-times .fs-sched-ev:not([data-short])>[dir=auto]{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--fs-sched-lines,1)}
.fs-sched-rs{position:absolute;inset-inline:0;bottom:0;height:6px;cursor:ns-resize}
.fs-sched-ev:is([data-surface=days],[data-surface=timeline])>.fs-sched-rs{inset-inline-start:auto;top:0;width:min(6px,25%);height:auto;cursor:ew-resize}
.fs-sched-rs[data-edge=start]{top:0;bottom:auto}
.fs-sched-ev:is([data-surface=days],[data-surface=timeline])>.fs-sched-rs[data-edge=start]{inset-inline:0 auto;bottom:0}
@media (pointer:coarse){.fs-sched-rs{height:clamp(6px,25%,var(--fs-sched-rs-coarse,24px))}.fs-sched-ev:is([data-surface=days],[data-surface=timeline])>.fs-sched-rs{width:min(25%,var(--fs-sched-rs-coarse,24px))}}
.fs-sched-cell:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-sched-ev-line));outline-offset:calc(-1 * var(--fs-focus-width,2px))}
.fs-sched-ghost{position:absolute;box-sizing:border-box;border:2px dashed var(--fs-time-drop,var(--fs-sched-ev-line));border-radius:var(--fs-radius-event,3px);background:color-mix(in srgb,var(--fs-time-drop,var(--fs-sched-ev-line)) 12%,transparent);font-size:11px;padding:1px 4px;pointer-events:none;z-index:4;overflow:hidden;white-space:nowrap}
.fs-sched-now{position:absolute;left:0;right:0;height:0;border-top:var(--fs-time-today-width,2px) solid var(--fs-time-today,#d1242f);z-index:2;pointer-events:none}
.fs-sched-month{display:flex;flex-direction:column;height:100%}
.fs-sched-gridview{height:100%}
.fs-sched-wa{overflow:auto}
.fs-sched-items{position:absolute;inset:${NUM_PX}px 0 0}
.fs-sched-wa .fs-sched-ev{position:static;display:block;width:calc(100% - 4px);margin:0 2px 2px;padding-block:1px}
.fs-sched-year{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;padding:8px;height:100%;box-sizing:border-box;overflow:auto;align-content:start}
.fs-sched-yhead{margin:0 0 4px;font-size:13px}
.fs-sched-yrow{display:flex}
.fs-sched-ycell{flex:1 1 0;text-align:center;font-size:12px;line-height:24px;border-radius:var(--fs-radius-sm,3px)}
.fs-sched-ycell[data-day]{cursor:pointer}
.fs-sched-ycell[data-count]{background:var(--fs-surface-2,#dbeafe);font-weight:600}
.fs-sched-ycell[aria-current=date]{outline:1px solid var(--fs-sched-ev-line)}
.fs-sched-ycell:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-sched-ev-line));outline-offset:calc(-1 * var(--fs-focus-width,2px))}
/* Where a drag held at the edge of the month goes next; over the cells, which are opaque. */
.fs-sched-month[data-turn]::after{content:'';position:absolute;inset-inline:0;height:4px;z-index:5;background:var(--fs-time-drop,var(--fs-sched-ev-line));pointer-events:none}
.fs-sched-month[data-turn=previous]::after{top:0}
.fs-sched-month[data-turn=next]::after{bottom:0}
@media (forced-colors:active){.fs-sched-month[data-turn]::after{forced-color-adjust:none;background:Highlight}}
.fs-sched-weeks{flex:1;display:flex;flex-direction:column;min-height:0;overflow-y:auto}
.fs-sched-week{flex:1 1 0;min-height:calc(${NUM_PX + MORE_PX}px + var(--fs-sched-mlanes,3) * var(--fs-sched-lane));border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-cell[data-out]{background:var(--fs-muted,#fafafa);color:var(--fs-muted-fg,#59636e)}
.fs-sched-num{position:relative;height:${NUM_PX}px;line-height:${NUM_PX}px;padding:0 6px;font-size:12px;font-weight:500;font-variant-numeric:tabular-nums}
.fs-sched-cell[aria-current=date] .fs-sched-num{color:var(--fs-primary,var(--fs-sched-ev-line));font-weight:700}
.fs-sched-more{position:absolute;inset-inline-start:2px;top:calc(${NUM_PX}px + var(--fs-sched-mlanes,3) * var(--fs-sched-lane) + 1px);height:calc(${MORE_PX}px - 2px);padding:0 6px;border:0;border-radius:var(--fs-radius-badge,999px);background:var(--fs-muted,transparent);color:var(--fs-fg,var(--fs-sched-ev-line));font:inherit;font-size:11px;font-weight:600;line-height:1;cursor:pointer}
/* WCAG 2.5.8: the pill draws 16px and a mouse hits ${TARGET_PX}px: the lane gap over it, which no other target uses,
   and the bottom of the cell under it. The box is not drawn and takes nothing from the event over the pill. */
.fs-sched-more::before{content:'';position:absolute;inset-inline:0;inset-block:-3px -5px}
.fs-sched-more:hover{background:var(--fs-surface-3,var(--fs-muted))}
.fs-sched-more:focus-visible{outline:2px solid var(--fs-ring);outline-offset:1px}
.fs-sched-pop{inset:auto;margin:0;padding:12px;min-width:220px;max-height:320px;overflow:auto;border:var(--fs-pop-border-width,1px) solid var(--fs-border,var(--fs-sched-line));border-radius:var(--fs-radius-popover,4px);background:var(--fs-pop-bg,var(--fs-sched-bg,#fff));box-shadow:var(--fs-elev-popover,none);color:inherit;font:inherit}
.fs-sched-pop h3{margin:0 0 8px;font-size:13px;font-weight:600}
.fs-sched-pop ul{margin:0;padding:0;list-style:none;font-size:12px}
.fs-sched-pop li{padding:1px 0}
.fs-sched-agenda-row{display:flex;align-items:center;gap:12px;box-sizing:border-box;padding:0 12px;border-bottom:1px solid var(--fs-sched-line);font-size:13px}
.fs-sched-agenda-row[data-day]{font-weight:600;background:var(--fs-surface-1,#f6f8fa)}
.fs-sched-agenda-row>.fs-sched-when{flex:0 0 160px;color:var(--fs-muted-fg,#57606a)}
dialog.fs-sched-dialog{width:400px;max-width:calc(100vw - 26px - 2 * var(--fs-card-pad,20px));margin:auto;color:var(--fs-fg,inherit);font:inherit;font-size:14px}
dialog.fs-sched-dialog:not([open]){display:none}
.fs-sched-dialog::backdrop{background:rgba(9,30,66,.4)}
.fs-sched-dialog h2,.fs-sched-dialog p{margin:0}
.fs-sched-dialog>.fs-btn{justify-self:end}
.fs-sched-editor>form,.fs-sched-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.fs-sched-dialog .fs-sched-choices{display:grid;gap:8px}
.fs-sched-dialog [role=alert]{color:color-mix(in oklab,var(--fs-danger,#a40e26) 72%,var(--fs-fg,#000));margin:0}
.fs-sched-dialog [role=alert]:empty{display:none}
.fs-sched-fields>label{display:grid;gap:6px}
.fs-sched-fields>label:has([type=checkbox]){display:flex;flex-direction:row-reverse;justify-content:flex-end;align-items:center;gap:8px;font-size:var(--fs-control-font-size,14px)}
.fs-sched-fields [type=checkbox]{width:var(--fs-check-size,16px);height:var(--fs-check-size,16px);margin:0;accent-color:var(--fs-primary,auto)}
.fs-sched-actions>.fs-sched-delete{margin-inline-end:auto;--_fg:color-mix(in oklab,var(--fs-danger,#b91c1c) 80%,var(--fs-fg,#000))}
.fs-sched-overflow{position:absolute;box-sizing:border-box;margin:0;padding:0 2px;border:0;border-radius:var(--fs-radius-event,3px);background:color-mix(in srgb,var(--fs-sched-ev-line) var(--fs-event-mix,16%),var(--fs-sched-ev));color:var(--fs-sched-ev-fg);font:inherit;font-size:12px;font-weight:600;line-height:${EVENT_LINE_PX}px;text-align:center;overflow:hidden;cursor:pointer;z-index:1}
.fs-sched-overflow:focus-visible,.fs-sched-pop button:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-sched-ev-line));outline-offset:var(--fs-focus-offset,1px);z-index:2}
.fs-sched-col>*,.fs-sched-lane>*{scroll-margin-block-start:var(--fs-sched-headh,0px)}
.fs-sched-lane>*{scroll-margin-inline-start:var(--fs-sched-lead,0px)}
.fs-sched-slot{position:absolute;inset-inline:0 2px;box-sizing:border-box;margin:0;padding:0;border:2px solid var(--fs-time-drop,var(--fs-sched-ev-line));border-radius:var(--fs-radius-sm,3px);background:color-mix(in srgb,var(--fs-time-drop,var(--fs-sched-ev-line)) 8%,transparent);opacity:0;pointer-events:none;z-index:2}
.fs-sched-slot:focus{opacity:1;outline:none}
.fs-sched-pop button{display:block;width:100%;padding:4px 8px;border:0;border-radius:var(--fs-radius-item,2px);background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.fs-sched-pop button:hover{background:var(--fs-item-active-bg,var(--fs-surface-3))}
.fs-sched-lhead,.fs-sched-lrow{display:flex;width:var(--fs-sched-lw);box-sizing:border-box}
.fs-sched-lhead{position:sticky;top:0;z-index:4;height:${TICKS_PX}px;background:var(--fs-sched-bg,var(--fs-bg,#fff));border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-lrow{border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-rname{flex:0 0 ${NAME_PX}px;box-sizing:border-box;position:sticky;inset-inline-start:0;z-index:3;padding:4px 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;background:var(--fs-sched-bg,var(--fs-bg,#fff));border-inline-end:1px solid var(--fs-sched-line)}
.fs-sched-rcell{flex:none;box-sizing:border-box;position:sticky;z-index:3;padding:4px 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;background:var(--fs-sched-bg,var(--fs-bg,#fff));border-inline-end:1px solid var(--fs-sched-line)}
.fs-sched-fold{display:flex;align-items:center;gap:2px;max-width:100%;min-height:24px;margin:-3px 0;padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer;overflow:hidden}
.fs-sched-fold>span:not(.fs-sched-sr){overflow:hidden;text-overflow:ellipsis}
.fs-sched-fold>.fs-icon{flex:none;transition:transform var(--fs-duration,.15s)}
.fs-sched-fold[aria-expanded=false]>.fs-icon{transform:rotate(-90deg)}
.fs-sched[dir=rtl] .fs-sched-fold[aria-expanded=false]>.fs-icon{transform:rotate(90deg)}
.fs-sched-lrow[data-parent],.fs-sched-lrow[data-parent]>:is(.fs-sched-rname,.fs-sched-rcell){background-color:var(--fs-surface-1,#f6f8fa)}
.fs-sched-total{position:absolute;top:2px;box-sizing:border-box;padding:0 5px;overflow:hidden;color:var(--fs-muted-fg,#57606a);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;text-overflow:ellipsis;white-space:nowrap;pointer-events:none}
.fs-sched-ticks,.fs-sched-lane{position:relative;flex:1 0 auto}
.fs-sched-lane{background:repeating-linear-gradient(to right,var(--fs-sched-line) 0 1px,transparent 1px var(--fs-sched-cw))}
.fs-sched[dir=rtl] .fs-sched-lane{background-image:repeating-linear-gradient(to left,var(--fs-sched-line) 0 1px,transparent 1px var(--fs-sched-cw))}
.fs-sched-tick{position:absolute;top:0;bottom:0;box-sizing:border-box;padding:6px 4px;overflow:hidden;border-inline-start:1px solid var(--fs-sched-line);font-size:11px;white-space:nowrap}
/* The row over the cells: its label sticks past the resource names, so the cell clips without being a scroll container. */
.fs-sched-up{bottom:auto;height:${TICKS_PX}px;overflow:clip;border-bottom:1px solid var(--fs-sched-line);font-weight:600}
.fs-sched-up>span{position:sticky;inset-inline-start:calc(var(--fs-sched-lead) + 5px)}
.fs-sched .fs-sched-ev[data-before]{--_bar:0px;padding-inline-start:4px;border-start-start-radius:0;border-end-start-radius:0;border-inline-start:var(--fs-event-bar,3px) dashed var(--fs-sched-ev-line)}
.fs-sched-ev[data-after]{border-inline-end:3px dashed var(--fs-sched-ev-line);border-start-end-radius:0;border-end-end-radius:0}
.fs-sched-ev[data-above]{border-top:2px dashed var(--fs-sched-ev-line);border-start-start-radius:0;border-start-end-radius:0}
.fs-sched-ev[data-below]{border-bottom:2px dashed var(--fs-sched-ev-line);border-end-start-radius:0;border-end-end-radius:0}
.fs-sched-today-band{position:absolute;inset:0;background:var(--fs-time-today-band,transparent);pointer-events:none}
.fs-sched-shade{position:absolute;top:0;bottom:0;background-color:var(--fs-time-nonworking,rgba(87,96,106,.12));background-image:var(--fs-time-nonworking-pattern,none);pointer-events:none}
.fs-sched-free{position:absolute;top:0;bottom:0;background:var(--fs-sched-free,rgba(22,163,74,.12));pointer-events:none}
.fs-sched-blocked{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(45deg,var(--fs-muted-fg,#59636e) 0 1px,transparent 1px 6px);pointer-events:none}
.fs-sched-buffer{position:absolute;box-sizing:border-box;border-radius:var(--fs-radius-event,3px);background:repeating-linear-gradient(-45deg,var(--fs-sched-ev-line) 0 1px,transparent 1px 5px);pointer-events:none}
.fs-sched-ghost[data-refused]{border-color:var(--fs-danger,#dc2626);background:var(--fs-muted,#fef2f2)}
.fs-sched-blocked.fs-sched-corner{background:var(--fs-muted-fg,#59636e);clip-path:polygon(0 0,100% 0,100% 100%)}
.fs-sched[dir=rtl] .fs-sched-corner{clip-path:polygon(0 0,100% 0,0 100%)}
.fs-sched-ycell[data-blocked]{position:relative}
@media (forced-colors:active){.fs-sched-shade{forced-color-adjust:none;background:repeating-linear-gradient(-45deg,GrayText 0 1px,transparent 1px 8px)}.fs-sched-blocked{forced-color-adjust:none;background:repeating-linear-gradient(45deg,CanvasText 0 1px,transparent 1px 6px)}.fs-sched-blocked.fs-sched-corner{background:CanvasText}.fs-sched-buffer{forced-color-adjust:none;background:repeating-linear-gradient(-45deg,Highlight 0 2px,transparent 2px 5px)}.fs-sched-ghost[data-refused]{border-style:dotted}}
.fs-sched-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;

/**
 * A scheduler's closure state for its output functions, read at each call so it is the state on
 * screen. A tuple, as minify cannot shorten keys. Registered in `schedulerState`.
 */
export type SchedulerState = readonly [
  options: SchedulerOptions<unknown, unknown>,
  /** The screen's occurrence source: the store, fields and resolved display zone. */
  source: EventSource<unknown>,
  /** Whether the screen draws this occurrence: not another member's, not in a hidden group, and past `filter`. */
  shows: (o: Occurrence) => boolean,
  calendarSystem: string | undefined,
  fmt: Formats,
  msgs: Required<SchedulerMessages>,
  rangeOptions: RangeOptions,
  hourHeight: number,
  maxLanes: number,
  minEventWidth: number,
  /** Whether the current view draws the day holding wall time `t`. */
  shown: (t: number) => boolean,
  minDuration: number,
  /** Side-by-side columns that fit in a day column at the last time-grid draw. */
  fit: number,
  /** The lane views' rows, axis and lane width at the last draw. */
  timeline: Timeline | null,
  units: readonly LaneRow[] | null,
  /** The header rows over the columns of the `units-period` view, and its narrowest column. */
  heads: readonly (readonly UnitHead[])[],
  unitPx: number,
  now: () => WallTime,
  rtl: boolean,
  root: HTMLElement,
  /** Lane height of whole-day bars and resource rows. */
  lane: number,
  /** The time grid's gutter width at its last draw. */
  gutter: number,
  /** What the rows of the agenda, or of the month list, are of. */
  rowsRange: () => WallRange,
];

const SCOPES: readonly EditScope[] = ['this', 'following', 'all'];
const WEEKDAY_INDEX: Record<Weekday, number> = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };

/** The gutter width that holds the widest of its hour labels on one line: the default while they fit in it. */
const gutterFor = (gutter: HTMLElement): number => {
  let widest = 0;
  for (const label of gutter.children) widest = Math.max(widest, label.getBoundingClientRect().width);
  return widest <= GUTTER_PX - GUTTER_PAD_PX ? GUTTER_PX : Math.ceil(widest) + GUTTER_PAD_PX + GUTTER_LEAD_PX;
};
/** The first cell not hidden by `hiddenWeekdays`. */
const firstShown = (cells: readonly HTMLElement[]): HTMLElement | undefined => cells.find((c) => c !== undefined && !c.hidden);
/** A bar placed in the cell of its first day, `span` cells wide including the 1px cell borders it crosses, inset 2px from both ends. */
const spanStyle = (span: number, top: number, lane: number): string => `inset-inline-start:1px;top:${top}px;height:${lane - 2}px;width:calc(${span * 100}% + ${span - 4}px)`;
const isTimeline = (v: SchedulerView): boolean => v.startsWith('resource-');
let instances = 0;
const midnight = (t: number): WallTime => (Math.floor(t / DAY) * DAY) as WallTime;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The browser's current wall time in `zone`, or in its own zone. */
export function wallNow(zone: string | undefined): WallTime {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const p: Partial<Record<string, number>> = {};
  for (const part of f.formatToParts(Date.now())) p[part.type] = Number(part.value);
  return Date.UTC(p.year ?? 1970, (p.month ?? 1) - 1, p.day ?? 1, p.hour ?? 0, p.minute ?? 0) as WallTime;
}

/** Formatters read wall times on the UTC axis, which is how WallTime is defined. */
export function formats(text: Omit<DateTextOptions, 'timeZone'> & { readonly monthWeeks?: number }, repeats: SchedulerMessages['repeats'], calendarSystem: string | undefined) {
  const f = (o: DateFields) => dateText(text, o);
  const time = f({ hour: 'numeric', minute: '2-digit' });
  const hour = f({ hour: 'numeric' });
  const dayLong = f({ weekday: 'long', month: 'long', day: 'numeric' });
  const dayFull = f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const dayOfMonth = f({ day: 'numeric' });
  const weekdayShort = f({ weekday: 'short' });
  const weekdayLong = f({ weekday: 'long' });
  const dayShort = f({ weekday: 'short', month: 'short', day: 'numeric' });
  const monthYear = f({ month: 'long', year: 'numeric' });
  const monthName = f({ month: 'long' });
  const monthShort = f({ month: 'short' });
  const monthDay = f({ month: 'short', day: 'numeric' });
  const yearOnly = f({ year: 'numeric' });
  const span = f({ month: 'short', day: 'numeric', year: 'numeric' });
  const date = f({ month: 'long', day: 'numeric', year: 'numeric' });
  /** 1970-01-05 was a Monday. */
  const weekdayName = (d: Weekday) => weekdayLong.format(Date.UTC(1970, 0, 5 + WEEKDAY_INDEX[d]));
  const dayPart = (t: number): string => dayOfMonth.formatToParts(t).find((p) => p.type === 'day')?.value ?? '';
  /** The number of a month view or year view day cell: its day part in the boundary `calendarSystem`, Gregorian without one. */
  const dayNumber = (t: number) => (calendarSystem === undefined ? String(wallFields(t as WallTime).day) : dayPart(t));
  const rules = new Map<string, string>();
  return {
    time: (t: number) => time.format(t),
    hour: (t: number) => hour.format(t),
    dayLong: (t: number) => dayLong.format(t),
    dayFull: (t: number) => dayFull.format(t),
    dayHead: (t: number) => `${weekdayShort.format(t)} ${dayOfMonth.format(t)}`,
    weekdayShort: (t: number) => weekdayShort.format(t),
    weekdayLong: (t: number) => weekdayLong.format(t),
    dayShort: (t: number) => dayShort.format(t),
    monthName: (t: number) => monthName.format(t),
    /** The text of a lane view's time cell `[from, to)`. */
    cell(u: UnitStep, from: number, to: number): string {
      switch (u.unit) {
        case 'minute':
          return time.format(from);
        case 'hour':
          return hour.format(from);
        case 'day':
          return `${weekdayShort.format(from)} ${dayOfMonth.format(from)}`;
        case 'week':
          return monthDay.format(from);
        case 'month':
          return monthShort.format(from);
        case 'quarter':
          return monthShort.formatRange(from, to - DAY);
        case 'year':
          return yearOnly.format(from);
      }
    },
    /** The text of the cell over those, which says what they leave out. */
    upper: (u: UnitStep, from: number) => (u.unit === 'day' ? dayShort : u.unit === 'month' ? monthYear : yearOnly).format(from),
    dayNumber,
    /** A day's number in a month view of weeks, in the locale's digits as the month is that stands on its `first` day and on each first of a month. */
    dayInWeeks: (t: number, first: number): string => (t === first || calendarCell('month', t as WallTime, calendarSystem).from === t ? monthDay.format(t) : dayPart(t)),
    title(view: SchedulerView, r: WallRange): string {
      if (view === 'day' || view === 'resource-day' || view === 'units') return dayFull.format(r.from);
      if ((view === 'month' && text.monthWeeks === undefined) || view === 'month-list' || view === 'grid' || view === 'resource-month') return monthYear.format(r.from + 15 * DAY);
      if (view === 'year') return yearOnly.format(r.from);
      return span.formatRange(r.from, r.to - DAY);
    },
    /** Words for an RRULE, such as "repeats every 2 weeks on Monday, Wednesday, 10 times". */
    rule(text: string): string {
      let out = rules.get(text);
      if (out !== undefined) return out;
      try {
        const r = parseRule(text);
        const byDay = ('byDay' in r ? r.byDay : undefined) ?? [];
        out = repeats({
          freq: r.freq,
          interval: r.interval,
          days: byDay.map((d) => (typeof d === 'string' ? { name: weekdayName(d) } : { name: weekdayName(d.day), ...(d.nth !== undefined && { nth: d.nth }) })),
          monthDays: ('byMonthDay' in r ? r.byMonthDay : undefined) ?? [],
          ...(r.end && 'count' in r.end ? { count: r.end.count } : r.end ? { until: date.format(r.end.until.at) } : {}),
        });
      } catch {
        out = repeats(null);
      }
      rules.set(text, out);
      return out;
    },
  };
}
type Formats = ReturnType<typeof formats>;

/** Where a pointer or key gesture edits: the time grid's day columns, or a row of whole days (month weeks, the all-day row). */
type Surface = Exclude<EventSurface, 'agenda' | 'timeline'>;

/** The end of an event a resize moves. */
type Edge = 'start' | 'end';

/**
 * What a pointer gesture changes. Resize and create in the time grid stay in the column they started in. In the resource
 * timeline the surface is 'time' by hours and 'days' by days, `column` is 0, and `row` is the row the gesture started in;
 * only a move changes rows. In the units view `row` is the resource column, which also only a move changes.
 */
type Target = (
  | { readonly kind: 'move'; readonly surface: Surface; readonly occ: Occurrence }
  | { readonly kind: 'resize'; readonly surface: 'time'; readonly edge: Edge; readonly occ: Occurrence; readonly column: number }
  | { readonly kind: 'resize'; readonly surface: 'days'; readonly edge: Edge; readonly occ: Occurrence }
  | { readonly kind: 'create'; readonly surface: 'time'; readonly column: number }
  | { readonly kind: 'create'; readonly surface: 'days' }
) & { readonly row?: number };

/** A resource change of a resource timeline or units view gesture: the row or column it started in and the one it would drop in. */
type LaneMove = { readonly from: number; readonly to: number };

/**
 * The edit in progress. A press becomes a drag past the pointer threshold; drags run through the
 * timeline package's dragStep (`anchor` is its grab start in ms). A touch on empty grid is a `hold` until `timer` fires
 * after LONG_PRESS_MS, then a `held` press, which waits out LONG_PRESS_TOLERANCE_PX so a finger's wobble stays still.
 * Keyboard moves step the range directly; a keyboard gesture without `occ` is a new event. Its `end` is null until
 * Shift+Arrow sets it, so a moved event keeps its record's current length, which another source may change while the
 * gesture runs.
 */
type Gesture =
  | { readonly kind: 'none' }
  | { readonly kind: 'hold'; readonly target: Target; readonly x: number; readonly y: number; readonly pointer: number; readonly timer: number }
  | { readonly kind: 'press'; readonly target: Target; readonly x: number; readonly y: number; readonly pointer: number; readonly held?: true }
  | { readonly kind: 'drag'; readonly target: Target; readonly state: DragState<number>; readonly config: DragConfig; readonly anchor: number; readonly pointer: number }
  | { readonly kind: 'keys'; readonly occ: Occurrence | null; readonly surface: Surface; readonly start: number; readonly end: number | null; readonly lane?: LaneMove };

const NONE: Gesture = { kind: 'none' };
type Keys = Extract<Gesture, { kind: 'keys' }>;

/** Smallest end a resize by whole days can give an event from `start` to `end`: the one less than a day after `start`. */
const minDayEnd = (start: number, end: number): number => end - (Math.max(1, Math.ceil((end - start) / DAY)) - 1) * DAY;
/** Largest start a resize by whole days can give: the one less than a day before `end`. */
const maxDayStart = (start: number, end: number): number => start + end - minDayEnd(start, end);

/** The range a keyboard gesture proposes. */
const keysRange = (g: Keys): { start: number; end: number } => ({ start: g.start, end: g.end ?? g.start + (g.occ ? g.occ.end - g.occ.start : 0) });

/** `g` holding `occ`, the held occurrence as drawn now. */
function holding(g: Gesture, occ: Occurrence): Gesture {
  if (g.kind === 'keys') return { ...g, occ };
  if (g.kind === 'none' || g.target.kind === 'create') return g;
  return { ...g, target: { ...g.target, occ } };
}

/**
 * A keyboard target in the time grid's list for one day, by its `data-nav`. `pos` orders the list and picks the nearest
 * target in another day: hours into the day for timed events and "+K" buttons, below zero for all-day bars
 * (by lane). `key` is the occurrence key, so Left and Right skip the bar they start from.
 */
type NavTarget = { readonly nav: string; readonly pos: number; readonly key: string };

/** The period load of the shown range: settled, in flight, or failed with the provider's error. */
type Load = { readonly kind: 'idle' } | { readonly kind: 'loading' } | { readonly kind: 'failed'; readonly error: unknown };

/**
 * A resource timeline row or units view column: `null` is "Unassigned". `shade` is the non-working cells of the
 * resource calendar, else `SchedulerOptions.calendar`, `free` its free time in the shown range under `SchedulerResources.slots`, in wall minutes.
 */
interface LaneRow {
  readonly key: Id | null;
  readonly name: string;
  readonly shade: readonly TickCell[];
  readonly calendar?: WorkCalendar | undefined;
  readonly free?: () => readonly Span[];
  readonly group?: RowGroup;
  /** In the `units-period` view: midnight of the column's day, its head, and whether it is the first under a top head. */
  readonly day?: number;
  readonly head?: HeadText;
  readonly first?: boolean;
}
/** A column head: its text, its accessible name, and whether it is of today. */
interface HeadText {
  readonly text: string;
  readonly label?: string;
  readonly today?: boolean;
}
/** A head over the columns `[from, to)` of the `units-period` view; `key` is there when it names a resource. An empty text heads the resources of no group. */
interface UnitHead extends HeadText {
  readonly from: number;
  readonly to: number;
  readonly key?: Id | null;
}
/** Where a row is in the tree of `SchedulerResources.parent`; `events` is there for a parent: the ones it and every row under it hold. */
interface RowGroup {
  readonly level: number;
  readonly children: number;
  readonly collapsed: boolean;
  readonly events: Occurrence[];
}
type Span = { readonly start: Minute; readonly end: Minute };

/** A keyboard target in a resource timeline row: `data-nav` of an event or "+K", and its x on the time axis. */
export type LaneNav = { readonly id: string; readonly x: number };

/** A column after the resource names: its place from the row's start, and its text in a row, empty for "Unassigned". */
interface ResourceColumn {
  readonly header: string;
  readonly x: number;
  readonly width: number;
  text(key: Id | null): string;
}

/** A header cell of a lane view: its box on the time axis, its wall times, and its text. */
interface LaneTick {
  readonly x: number;
  readonly width: number;
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

/** The resource timeline or the day timeline drawn now. */
export interface Timeline {
  /** 'time' under cells shorter than a day (`resource-day`, `day-timeline`), else 'days': how gestures snap. */
  readonly surface: Surface;
  /** The time cells, cut to the range, and the header row over them, empty when they say enough. */
  readonly ticks: readonly LaneTick[];
  readonly upper: readonly LaneTick[];
  /** Height of the header. */
  readonly top: number;
  /** The columns after the name, with their resolved widths, and the width of the name and those, where the time axis starts. */
  readonly columns: readonly ResourceColumn[];
  readonly lead: number;
  readonly scale: TimeScale;
  /** px of a wall time on the time axis. */
  readonly x: (t: number) => number;
  readonly width: number;
  readonly rows: readonly LaneRow[];
  readonly layout: readonly ResourceRow[];
  /** Lanes drawn per row: the most any row needs, at most `maxLanes`. */
  readonly lanes: number;
  /** The rows down the timeline: one height for all, or each its own when resources have groups. */
  readonly axis: Axis;
  /** Height of the line of totals in row `i`, over its events; 0 but for a parent. */
  readonly head: (i: number) => number;
  /** The total of a parent's row in each tick cell; the empty ones left out. */
  readonly totals: (i: number) => readonly { readonly x: number; readonly width: number; readonly from: number; readonly to: number; readonly text: string }[];
  /** Keyboard targets per row, built when first asked for. */
  readonly nav: (LaneNav[] | undefined)[];
  /**
   * Day timeline: midnight of each row's day, the shown days of the week. Each row's axis is its own day, drawn on
   * `scale`, which spans the first. Null in the resource timeline, whose rows share the range's axis.
   */
  readonly days: readonly number[] | null;
  /** The lines between events, in px from the start of the time axis and the top of the first row; only with the `links` option. */
  readonly links?: (() => readonly LinkLine[]) | undefined;
}

/** Height of row `i`. */
export const rowPx = (tl: Timeline, i: number): number => itemStart(tl.axis, i + 1) - itemStart(tl.axis, i);

/** One event on a clipboard, as the text of a copy carries it. No id and no repeat rule: a paste makes new events. */
interface Copied {
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly allDay: boolean;
  /**
   * The record it was copied from, kept only for a copy made on this page. A paste hands it to `create` when the
   * store is the same one, so that what the scheduler knows nothing of comes along; text from anywhere else has none.
   */
  readonly record?: unknown;
}

/**
 * What the last copy took, with the store it came from (held weakly, so a view that is gone frees it), shared by every scheduler on the page so that `copyEvents`
 * in one pastes into another. The system clipboard is the one between pages; this is what a copy and a paste by
 * button hold, since a page may read the system clipboard only from a paste the browser hands over, and it is also
 * what carries the records themselves, which no text can.
 */
let clipboard: { readonly store?: WeakRef<object>; readonly events: readonly Copied[] } = { events: [] };

/**
 * The clipboard text of these events: one tab-separated line each, of the title and the ISO 8601 start and end, a
 * date alone for an all-day event, whose end names its last day. A person reads it, a spreadsheet pastes into it,
 * and `clipboardEvents` reads it back.
 */
const clipboardText = (events: readonly Copied[]): string =>
  events
    .map((e) => [e.title.replace(/\s+/gu, ' ').trim(), isoText(e.start as WallTime, e.allDay), isoText((e.allDay ? e.end - DAY : e.end) as WallTime, e.allDay)].join('\t'))
    .join('\n');

/**
 * The events in pasted text, which is a stranger's: a line is read only when it is a title and two times of the
 * same kind in order, and the rest are passed over, so a header row or a signature costs nothing. The title is cut
 * to a length a label can hold. Nothing at all when no line reads, which is what text written anywhere else gives.
 */
function clipboardEvents(text: string): readonly Copied[] {
  const out: Copied[] = [];
  // A paste of thousands of events would hang the page on one key; a person copies a screen's worth.
  for (const line of text.split(/\r?\n/u).slice(0, 200)) {
    const parts = line.split('\t');
    if (parts.length !== 3) continue;
    const [title, from, to] = parts as [string, string, string];
    const a = isoWall(from);
    const b = isoWall(to);
    if (!a || !b || a.allDay !== b.allDay) continue;
    const end = a.allDay ? b.wall + DAY : b.wall;
    if (end < a.wall || end - a.wall > 400 * DAY) continue;
    // By code point, so a cut never leaves half of a pair that one character is written as.
    out.push({ title: [...title].slice(0, 500).join(''), start: a.wall, end, allDay: a.allDay });
  }
  return out;
}

export function createScheduler<R, U = unknown>(container: HTMLElement, options: SchedulerOptions<R, U>): Scheduler<R> {
  const doc = container.ownerDocument;
  const win = doc.defaultView as Window;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [BASE_CSS, FIELD_CSS, SURFACE_CSS, TABS_CSS, ICON_STYLE, STYLE]) adoptStyle(container, css);
  const { store, fields, writer } = options;
  const snap = options.snapMinutes ?? 15;
  if (!(Number.isInteger(snap) && snap > 0 && 60 % snap === 0)) throw new RangeError(`snapMinutes must divide 60: ${snap}`);
  /** The time grids' shown hours, in ms after midnight. */
  const hours = shownHours(options.hours);
  const [dayFrom, dayTo] = hours;
  /** px from a time-grid column's top of `ms` after midnight. */
  const yAt = (ms: number): number => ((ms - dayFrom) / HOUR) * hh;
  /** Puts a time grid's now line at wall time `t`, hidden outside the shown hours. */
  const placeNow = (line: HTMLElement, t: number): void => {
    const m = t - midnight(t);
    line.hidden = m < dayFrom || m >= dayTo;
    line.style.top = `${yAt(m)}px`;
  };
  /** Hour height, unless given, and lane height by `--fs-density`; a lane keeps room for a line of text. */
  const sizes = (): readonly [number, number] => {
    const density = readDensity(container);
    return [options.hourHeight ?? Math.round(HOUR_PX * density), Math.max(EVENT_LINE_PX + 2, Math.round(LANE_PX * density))];
  };
  let [hh, laneH] = sizes();
  /** The time grid's gutter width at its last draw. */
  let gutter = GUTTER_PX;
  const minEventWidth = options.minEventWidth ?? 40;
  /** Side-by-side columns that fit in a day column `width` px wide, each event `minEventWidth` plus its 2px gap. */
  const fitIn = (width: number): number => Math.max(1, Math.floor(width / (minEventWidth + 2)));
  const maxLanes = options.maxLanes ?? 3;
  const maxAllDay = options.maxAllDayLanes ?? Infinity;
  /** Lanes a month week shows at the last draw. */
  let monthLanes = maxLanes;
  const hiddenWeekdays = options.hiddenWeekdays ?? [];
  const shownWeekday = shownDay(hiddenWeekdays);
  if (![0, 1, 2, 3, 4, 5, 6].some(shownWeekday)) throw new RangeError('hiddenWeekdays must leave a weekday shown');
  /** One calendar for text and month and year boundaries: the option, else the locale's default; Gregorian ones are undefined. */
  const textCalendar = options.calendarSystem ?? dateText(options, {}).resolvedOptions().calendar;
  const calendarSystem = textCalendar === 'gregory' || textCalendar === 'iso8601' ? undefined : textCalendar;
  const rangeOptions = { weekStart: checkedWeekday('weekStart', options.weekStart ?? 1), agendaDays: options.agendaDays ?? 12, ...(options.monthWeeks !== undefined && { monthWeeks: checkedWeeks(options.monthWeeks) }), ...(options.period && { period: options.period }), ...(options.resourcePeriod && { resourcePeriod: options.resourcePeriod }), ...(options.unitsPeriod && { unitsPeriod: options.unitsPeriod }), ...(calendarSystem !== undefined && { calendarSystem }) } as const;
  const { monthWeeks } = options;
  if (options.monthScroll && monthWeeks !== undefined) throw new TypeError('monthScroll takes its number of weeks itself, not as monthWeeks');
  const zone = options.zone ?? localZone();
  const source: EventSource<R> = { records: store, fields, zone };
  /** Whether any event can hold time around itself, so the strip views read a wider window. */
  const buffered = fields.bufferBefore !== undefined || fields.bufferAfter !== undefined;
  const times = eventTimes(source);
  const now = options.now ?? (() => wallNow(zone));
  const msgs: Required<SchedulerMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const fmt: Formats = formats(options, msgs.repeats, calendarSystem);
  let minDuration = (MIN_EVENT_PX / hh) * HOUR;
  const scale = { origin: 0 as Minute, end: Number.MAX_SAFE_INTEGER as Minute, pxPerMinute: 1, rows: [], weekStart: 1 };
  const configs: Record<Surface, DragConfig> = {
    time: { scale, snap: { unit: 'minute', step: snap }, threshold: 0 },
    days: { scale, snap: { unit: 'day' }, threshold: 0 },
  };

  const allViews: readonly SchedulerView[] = ['day', 'week', 'month', 'year', 'week-agenda', 'day-timeline', 'agenda', ...(options.gridView ? (['grid'] as const) : []), ...(options.monthList ? (['month-list'] as const) : []), ...(options.period ? (['period'] as const) : []), ...(options.resources ? (['units', ...(options.unitsPeriod ? (['units-period'] as const) : []), 'resource-day', 'resource-week', 'resource-two-weeks', 'resource-month', ...(options.resourcePeriod ? (['resource-period'] as const) : [])] as const) : [])];
  const listed = options.views && [...new Set(options.views)];
  if (listed && (!listed.length || !listed.every((v) => allViews.includes(v)))) throw new TypeError('views must list one or more views the scheduler has');
  const viewOk = (v: SchedulerView): void => {
    if (v === 'month-list' && !options.monthList) throw new TypeError("the 'month-list' view needs monthList");
    if (v === 'grid' && !options.gridView) throw new TypeError("the 'grid' view needs gridView");
    if (v === 'units-period' && !(options.unitsPeriod && options.resources)) throw new TypeError("the 'units-period' view needs unitsPeriod and resources");
    if (listed && !listed.includes(v)) throw new TypeError(`the '${v}' view is not in views`);
  };
  let view: SchedulerView = options.view ?? (listed && !listed.includes('week') ? listed[0]! : 'week');
  viewOk(view);
  /** The view to go back to once there is room again; null while there is room, or when another view was picked meanwhile. */
  let roomy: SchedulerView | null = null;
  const narrow = options.narrow;
  if (narrow) viewOk(narrow.view);
  let isNarrow = narrow !== undefined && container.clientWidth > 0 && container.clientWidth < narrow.width;
  if (isNarrow) {
    roomy = view;
    view = narrow!.view;
  }
  let date: WallTime = options.date ?? now();
  /** An unknown calendar id throws here, not on the first month or year view. */
  if (calendarSystem !== undefined) calendarCell('month', date, calendarSystem);
  let range = viewRange(view, date, rangeOptions);
  /** The weeks of a month view that scrolls, only with the option; built with the rest of the screen. `range` is then the weeks drawn. */
  let scroll: SchedulerMonthScroller | undefined;
  const scrolls = (): boolean => scroll !== undefined && view === 'month';
  /** The range shown, which is what the title names. */
  const shownRange = (): WallRange => (scrolls() ? viewRange(view, date, rangeOptions) : range);
  const hidesWeekdays = (): boolean => view === 'week' || view === 'week-agenda' || view === 'day-timeline' || view === 'month' || view === 'month-list' || view === 'year' || view === 'period' || view === 'units-period';
  /** Views whose slot is a day cell, as the month's and the week agenda's day boxes. */
  const dayCells = (): boolean => view === 'month' || view === 'week-agenda';
  /** Whether the day holding wall time `t` is drawn: always outside the week, week agenda, month, year and period views. */
  const shown = (t: number): boolean => (!hidesWeekdays() || shownWeekday(Math.floor(t / DAY))) && (view !== 'units-period' || (options.unitsPeriod?.showDay?.(midnight(t)) ?? true));
  /** The nearest shown day's time `dir` days or more from `t`, at the same time of day. */
  const stepShown = (t: number, dir: 1 | -1): number => {
    let at = t + dir * DAY;
    while (!shown(at)) at += dir * DAY;
    return at;
  };
  /** Shown days from the one holding `t` over `span` days. */
  const shownIn = (t: number, span: number): number => {
    let n = 0;
    for (let d = 0; d < span; d++) if (shown(t + d * DAY)) n++;
    return n;
  };
  // The host's direction at creation, pinned so a later change cannot flip the columns under the pointer and arrow math.
  const rtl = win.getComputedStyle(container).direction === 'rtl';
  /** The arrow key toward earlier days, resources, and timeline row times: all run from the inline start, the right in `rtl`. */
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  /** Distance of viewport `x` from the inline start edge of `r`, its right edge in `rtl`. */
  const inlineX = (r: DOMRect, x: number): number => (rtl ? r.right - x : x - r.left);
  /** Index of the shown cell of `cells` under viewport `x`, the shown cells laid side by side from the first at the inline start. */
  const cellAt = (cells: readonly HTMLElement[], x: number): number => {
    const at = cells.flatMap((c, i) => (c.hidden ? [] : [i]));
    const r = cells[at[0] ?? 0]?.getBoundingClientRect();
    return r ? (at[clamp(Math.floor(inlineX(r, x) / r.width), 0, at.length - 1)] ?? 0) : 0;
  };
  let gesture: Gesture = NONE;
  const turnMs = typeof options.turnAtEdge === 'object' ? (options.turnAtEdge.delay ?? TURN_MS) : TURN_MS;
  /** Whether a gesture can go over the edge of the range shown. */
  const turns = (): boolean => view === 'month' && !!options.turnAtEdge && !options.monthScroll;
  /**
   * What was shown where the gesture in progress began, once it went over the edge: what Escape brings back, and the
   * occurrences drawn there, as the held one and those selected with it may not be in the range shown now.
   */
  let home: { readonly date: WallTime; readonly range: WallRange; readonly top: number; readonly slotAt: number; readonly tabStop: string; readonly byKey: ReadonlyMap<string, Occurrence>; readonly kept?: true } | null = null;
  /** The edge a drag is held at, and when it goes over it. */
  let turning: { readonly dir: 1 | -1; readonly timer: number } | null = null;
  let destroyed = false;
  /** The occurrences drawn now, by `${id}@${start}` (the key on each event element). */
  let byKey = new Map<string, Occurrence>();
  /** Day cells of the drawn view: one list per row of whole days, and the time grid's day columns. */
  let dayRows: { readonly first: WallTime; readonly cells: readonly HTMLElement[]; readonly top: number }[] = [];
  let timeCols: HTMLElement[] = [];
  let ghosts: HTMLElement[] = [];
  let agendaList: VirtualList | null = null;
  /** The week agenda's item list in each day box; null for a hidden weekday. */
  let dayLists: (VirtualList | null)[] = [];
  /** The agenda's Tab stop, an event row, kept across redraws of the same range so a delete hands it to the next event. */
  let agendaStop = { from: -1, row: -1 };
  /** Row indices of the agenda's events, for arrow keys. */
  let agendaEvents: number[] = [];
  /** The agenda's scroll across a redraw of the same range. */
  let agendaKeep: { readonly from: number; readonly top: number } | null = null;
  /** The week agenda boxes' scroll across a redraw of the same range, by day of the week. */
  let boxKeep: { readonly from: number; readonly tops: readonly number[] } | null = null;
  /** The grid view's grid while it is drawn, the range start it lists, and its row listener. */
  let drawnGrid: { readonly grid: Grid<R>; readonly box: HTMLElement; readonly from: number; changed(): void } | null = null;
  /** The grid view's sort, filters and column settings, kept across navigation. */
  let gridState: ColumnState | undefined;
  /** The grid view's rows, one per record with an occurrence in range, and their unsorted order. */
  let gridRows = new Map<Id, Occurrence>();
  let gridIds: Id[] = [];
  /** Time-grid scroll position kept across navigation in the same kind of view; null scrolls to scrollHour. */
  let keepScroll: number | null = null;
  /** The time grid was drawn without a height, as in a closed tab, so it takes its scroll when it gets one. */
  let scrollDue = false;
  /** After a commit redraws the view, focus goes to the first drawn event this accepts. */
  let refocus: ((o: Occurrence) => boolean) | null = null;
  /** Time-grid targets per day, for arrow keys. */
  let navDays: NavTarget[][] = [];
  /** The day the focused target was reached in (an all-day bar covers several). */
  let navDay = 0;
  /** `data-nav` of the time grid's one Tab stop, kept across redraws. */
  let tabStop = 'slot';
  /** Start of the focusable time slot, and its element. */
  let slotAt = 0;
  let slotEl: HTMLElement | null = null;
  /** Side-by-side columns the last time grid fit per day; a resize that changes it redraws. */
  let fit = 0;
  /** The "+K" button holding each hidden occurrence, by key. */
  let hiddenIn = new Map<string, HTMLElement>();
  /** Content views of the drawn event buttons, destroyed by the next render. Agenda rows own theirs. */
  let contents: EventContent<R>[] = [];
  /** The description box, only with `tooltip`; built below, once the panes are mounted. */
  let tip: Tooltip | null = null;
  /** The links between events, only with the option; built with the rest of the screen, before the first draw. */
  let links: SchedulerLinkPart | undefined;
  const groups = options.groups;
  const hiddenGroups = new Set(groups?.hidden);
  const groupOf = (o: Occurrence): RecordGroup | undefined => {
    const r = groups && store.get(o.id);
    if (!groups || r === undefined) return undefined;
    const keys = groups.field.read(r);
    return groups.list.find((g) => keys.includes(g.key));
  };
  /**
   * Whether this occurrence's record is locked: by its group, as before, or by the `readOnly` option. Read at each
   * use, since `readOnly` is a function an app may answer differently between draws.
   */
  const readOnly = (o: Occurrence): boolean => {
    if (groupOf(o)?.readOnly === true) return true;
    const rule = options.readOnly;
    if (typeof rule !== 'function') return rule === true;
    const r = store.get(o.id);
    return r !== undefined && rule(r);
  };
  /**
   * Whether `canDrop` refuses this place for the event. `row` is the lane row a timeline or units drag is over, and
   * `lines()[row].key` the resource it would land on, `null` for the row of events with no resource; a time grid
   * has no lanes and leaves it out. `key` names that resource instead, for a move with no drawn row behind it.
   * Asked only when the place changes, since a drag asks on every pointer move.
   */
  let dropAsked = '';
  let dropRefused = false;
  const refusesDrop = (o: Occurrence, at: { start: number; end: number }, row?: number, key?: Id | null): boolean => {
    const ask = options.canDrop;
    if (!ask) return false;
    const asked = `${String(o.id)}:${at.start}:${at.end}:${row ?? ''}:${key === undefined ? '' : String(key)}`;
    if (asked !== dropAsked) {
      dropAsked = asked;
      const r = store.get(o.id);
      // The editor names the lane itself: it moves an event between resources with no row drawn to look up.
      const lane = key !== undefined ? key : row === undefined ? undefined : (lines()?.[row]?.key ?? null);
      // `DropPlace` counts wall-clock minutes, as every view that fills it does; this one works in milliseconds.
      dropRefused = r !== undefined && !ask({ record: r, to: { start: at.start / MINUTE, end: at.end / MINUTE, ...(lane !== undefined && { lane }) } });
    }
    return dropRefused;
  };
  const member = options.member;
  /** Replaced by `setFilter`. */
  let filter = options.filter;
  /**
   * Whether the screen draws this occurrence at all: its record is this member's, its group is not hidden, and it
   * passes `filter`. The one answer the views, the scene and the sheet read, so the three show the same events. The
   * rules that read the store (`blocked`, the load, `refuseOverlap`) do not ask it.
   */
  const shows = (o: Occurrence): boolean => {
    const r = store.get(o.id);
    if (r === undefined) return false;
    if (member && !member.field.read(r).includes(member.key)) return false;
    if (filter && !filter(r)) return false;
    const g = groupOf(o);
    return !g || !hiddenGroups.has(g.key);
  };
  /** The peer scheduler the dragged event is over. */
  let peer: Peer | null = null;
  /** True after announcing that `o` is read-only. */
  const refuseReadOnly = (o: Occurrence): boolean => {
    if (!readOnly(o)) return false;
    announce(msgs.readOnly(titleOf(o)));
    return true;
  };
  /** The first occurrence of `id` drawn now, in the order the view drew them; none when the screen shows the record nowhere. */
  const drawnOf = (id: Id): Occurrence | undefined => {
    for (const x of (home?.byKey ?? byKey).values()) if (x.id === id) return x;
    return undefined;
  };
  /**
   * What an edit of `o` takes along: `o` alone, unless its record is one of several selected, when every other
   * selected record comes too, one occurrence each (the first drawn, so a series moves one of its occurrences and
   * the scope says what that means for the rest). A read-only one is left behind rather than refusing the edit, as
   * the Gantt leaves one behind; `o` itself is checked by its caller, so a read-only grabbed event still moves
   * nothing. A selected record the screen does not draw, because a filter or a hidden group took it, is left out too.
   * `writes` false keeps the read-only ones: a copy reads the events and writes none of them.
   */
  const editedWith = (o: Occurrence, writes = true): readonly Occurrence[] => {
    if (!selected.has(o.id) || selected.size < 2) return [o];
    const out = [o];
    for (const id of selected) {
      if (id === o.id) continue;
      const x = drawnOf(id);
      if (x && !(writes && readOnly(x))) out.push(x);
    }
    return out;
  };
  /** What an announcement calls a group edit: the held event's title alone, or it and how many events went. */
  const namesOf = (held: Occurrence, count: number): string => (count > 1 ? msgs.group(titleOf(held), count - 1) : titleOf(held));
  /**
   * Each member's ops in turn, every one of them read against the store as the members before it left it, not against
   * the store as it was. Two members of one series write the same record, and a series edit rewrites or removes its
   * own detached occurrences, so ops built side by side from one base would undo each other: the last write of the
   * record would win, and an op would name a record an earlier one had already removed.
   *
   * A member an earlier one already wrote or removed is skipped, and `done` says which ones were really edited, so
   * the announcement counts those. Moving or deleting a series with "All events" or "This and following events"
   * already carries its detached occurrences, so one of those selected beside its series adds nothing. The first
   * refusal refuses the group.
   *
   * Records the ops add are not put in the overlay: nothing here can read back the id the writer gave one, and no
   * member can be a record this edit is creating.
   */
  function groupOps(members: readonly Occurrence[], of: (over: EventSource<R>, m: Occurrence) => readonly PatchOp<R>[] | SchedulerRefusal): { readonly ops: PatchOp<R>[]; readonly done: Occurrence[] } | SchedulerRefusal {
    const changed = new Map<Id, R | undefined>();
    const over: EventSource<R> = {
      ...source,
      records: {
        ids: () => store.ids().filter((id) => !changed.has(id) || changed.get(id) !== undefined),
        get: (id) => (changed.has(id) ? changed.get(id) : store.get(id)),
      },
    };
    const ops: PatchOp<R>[] = [];
    const done: Occurrence[] = [];
    for (const m of members) {
      if (changed.has(m.id)) continue;
      const got = of(over, m);
      if ('kind' in got) return got;
      for (const o of got) {
        ops.push(o);
        if (o.op === 'remove') changed.set(o.id, undefined);
        else if (o.op === 'update') changed.set(o.id, o.record);
      }
      done.push(m);
    }
    return { ops, done };
  }
  const res = options.resources;
  const assigned = res && assignmentField<R>(res.assignments);
  const laneField = assigned && assignmentLanes(assigned);
  /** The calendars shown: the options' at creation, then whatever `setCalendars` was last given. */
  let calendar = options.calendar;
  let calendars = res?.calendars;
  /**
   * `options` holding the view calendar now shown, for the scene and sheet state, which reads it from the options it
   * is given. The resource calendars reach them through the drawn rows, which carry their shades.
   */
  let shownOptions = options;
  /** The work calendar of resource `u`, else the view calendar, as the Timeline view's lanes take it. */
  const resourceCalendar = (u: U): WorkCalendar | undefined => {
    const key = res?.calendar?.(u);
    return (key === undefined ? undefined : calendars?.get(key)) ?? calendar;
  };

  /**
   * The load items each resource is booked with in `w`, by resource id: every occurrence of the store whose key
   * `except` does not hold books its assignments' units over its own time (`ALWAYS`), as the Timeline view's Workload
   * mode reads a record on no calendar. Hidden groups and other members' events book too: they hold the same people.
   * A group move leaves out every event it moves, so the group is weighed at its new places and not at its old ones.
   */
  function bookings(w: WallRange, except?: ReadonlySet<string>): Map<Id, LoadItem[]> {
    const out = new Map<Id, LoadItem[]>();
    // An event outside `w` can still hold time inside it through its buffer, so the window takes the held spans.
    for (const o of eventOccurrences(source, w, { held: true })) {
      if (except?.has(keyOf(o))) continue;
      const r = store.get(o.id);
      if (r === undefined) continue;
      const [from, to] = heldSpan(o);
      for (const a of assigned!.read(r)) {
        const list = out.get(a.resource) ?? [];
        list.push(...loadItems({ start: (from / MINUTE) as Minute, end: (to / MINUTE) as Minute }, a, ALWAYS));
        out.set(a.resource, list);
      }
    }
    return out;
  }

  /**
   * Under `refuseOverlap`, the first resource `next`, occurrence `o` moved to `start` and `end`, books past its capacity
   * at an instant on top of the other events, and over when.
   */
  function overlapIn(o: Occurrence, next: R, start: number, end: number): { readonly name: string; readonly run: Span } | undefined {
    const clash = overlapAfter([{ occ: o, next, start, end }]);
    return clash && { name: clash.name, run: clash.run };
  }
  /**
   * Under `refuseOverlap`, the first of `moves` that books a resource past its capacity at an instant once all of them
   * have landed, with that resource and when. Each is weighed against the events that stay and against the other
   * moves at their new places, never at their old ones, so a group that keeps its own distances is not refused for
   * overlapping itself where it used to be.
   *
   * Limit: pairwise over the group (a group of n costs n passes over n-1 item lists). A selection big enough for
   * that to show would want one swept timeline of the whole group instead.
   */
  function overlapAfter(moves: readonly { readonly occ: Occurrence; readonly next: R; readonly start: number; readonly end: number }[]): { readonly title: string; readonly name: string; readonly run: Span } | undefined {
    if (!res?.refuseOverlap) return undefined;
    // Each moved event holds its buffers around its new times, and so does every event it is checked against.
    const spans = moves.map((m) => heldAround(fields, m.next, m.start as WallTime, m.end as WallTime, m.occ.allDay, zone));
    const others = bookings({ from: Math.min(...spans.map(([f]) => f)) as WallTime, to: Math.max(...spans.map(([, t]) => t)) as WallTime }, new Set(moves.map((m) => keyOf(m.occ))));
    /** What each move books where it lands, by resource. */
    const landed = moves.map((m, i) => {
      const [from, to] = spans[i]!;
      const span = { start: (from / MINUTE) as Minute, end: (to / MINUTE) as Minute };
      return new Map(assigned!.read(m.next).map((a) => [a.resource, loadItems(span, a, ALWAYS)] as const));
    });
    for (let i = 0; i < moves.length; i++) {
      const mine = landed[i]!;
      for (const [resource, items] of mine) {
        const u = res.records.get(resource);
        if (u === undefined) continue;
        const against = [...(others.get(resource) ?? []), ...landed.flatMap((l, j) => (j === i ? [] : (l.get(resource) ?? [])))];
        const run = overlapOf(against, items, resourceCalendar(u) ?? ALWAYS, res.capacity?.(u) ?? 1);
        if (run) return { title: titleOf(moves[i]!.occ), name: res.name(u), run };
      }
    }
    return undefined;
  }
  /** The resource timeline drawn now, its virtual list, and its scroll kept across navigation in the same view. */
  let timeline: Timeline | null = null;
  let laneList: VirtualList | null = null;
  let laneScroll: { readonly top: number; readonly left: number } | null = null;
  /** The resource timeline row of the time slot, and of the Tab stop. */
  let slotRow = 0;
  let tabRow = 0;
  /** After a commit redraws the resource timeline or units view, focus goes to the event in this row or column. */
  let refocusRow: number | null = null;
  /** The units view's columns while it is drawn: the resource timeline's rows across one day. The slot's column is `slotRow`. */
  let units: readonly LaneRow[] | null = null;
  /** The header rows over the columns of the `units-period` view, top first. */
  let heads: readonly (readonly UnitHead[])[] = [];
  /** Columns under one top head of the `units-period` view, which Ctrl or Cmd with an arrow steps over; 0 in the other views. */
  let jump = 0;
  /** The resource of the time slot, which finds its column when the columns change. */
  let slotKey: Id | null = null;
  const unitPx = options.unitsPeriod?.minColumnWidth ?? UNIT_PX;
  if (!(unitPx > 0)) throw new RangeError('minColumnWidth must be above 0');
  const unitWidth = (): number => (view === 'units-period' ? unitPx : UNIT_PX);
  /**
   * The units view's column scroll while it is drawn. `wide` when its columns overflow and only those in the scroll window are
   * drawn; `reveal` scrolls column `d` into view and draws it at once, `resize` follows a pane size change.
   */
  let unitCols: { readonly wide: boolean; reveal(d: number): void; resize(): void } | null = null;
  /** The time grid's horizontal scroll, kept across a redraw. */
  let keepLeft = 0;
  /** Midnight of time grid column `c`: its day, the shown day for every units view column. */
  const colDay = (c: number): number => (units ? (units[c]?.day ?? range.from) : range.from + c * DAY);
  /** The rows that gesture `row` and `lane` indices point at: the resource timeline's, or the units view's columns. */
  const lines = (): readonly LaneRow[] | undefined => timeline?.rows ?? units ?? undefined;

  const root = doc.createElement('div');
  root.className = 'fs-sched';
  root.dir = rtl ? 'rtl' : 'ltr';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', options.label ?? msgs.scheduler);
  root.style.setProperty('--fs-sched-hh', `${hh}px`);
  root.style.setProperty('--fs-sched-hours', String((dayTo - dayFrom) / HOUR));
  root.style.setProperty('--fs-sched-lane', `${laneH}px`);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  /** A `@flowact/ui-css` button: `variant` as `data-variant` (none is the primary look), small unless `size`. */
  const button = (text: string, onClick: () => void, label?: string, variant?: string, size = 'sm'): HTMLButtonElement => {
    const b = el('button', 'fs-btn', text);
    if (variant) b.dataset.variant = variant;
    if (size) b.dataset.size = size;
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  };

  /** Whether the built-in toolbar is drawn: without it the bar holds the range title, hidden, and the load line alone. */
  const toolbar = options.toolbar !== false;
  const bar = el('div', 'fs-sched-bar');
  const titleEl = el('h2', 'fs-toolbar-title');
  titleEl.id = `fs-sched-title-${++instances}`;
  if (toolbar) {
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-labelledby', titleEl.id);
  } else {
    bar.dataset.toolbar = 'off';
    titleEl.classList.add('fs-sched-sr');
  }
  const prevButton = button('', () => stepView(-1, true), undefined, 'outline');
  const nextButton = button('', () => stepView(1, true), undefined, 'outline');
  prevButton.append(icon(container, 'chevron-left', options.icons));
  nextButton.append(icon(container, 'chevron-right', options.icons));
  prevButton.classList.add('fs-sched-step');
  nextButton.classList.add('fs-sched-step');
  prevButton.dataset.icon = nextButton.dataset.icon = '';
  const nav = el('div', 'fs-group');
  nav.append(prevButton, button(msgs.today, () => navigate(now(), view, true), undefined, 'outline'), nextButton);
  /** The longer resource views came later: without `views`, a screen that does not name one keeps the buttons it had. */
  const offered = (v: SchedulerView): boolean => (v !== 'resource-two-weeks' && v !== 'resource-month') || v === options.view || v === narrow?.view;
  const viewButtons = (listed ?? allViews.filter(offered)).map((v) => {
    const b = button(monthWeeks !== undefined && v === 'month' ? msgs.weeks(monthWeeks, 'view') : msgs.view(v), () => navigate(date, v, true), undefined, undefined, '');
    b.className = 'fs-seg-item';
    b.dataset.view = v;
    // The pressed view's check, shown by interface styles that mark the selection with one (tonal).
    const check = icon(container, 'check', options.icons);
    check.classList.add('fs-seg-check');
    b.prepend(check);
    return b;
  });
  const viewGroup = el('div', 'fs-seg');
  viewGroup.setAttribute('role', 'group');
  viewGroup.setAttribute('aria-label', msgs.viewGroup);
  viewGroup.append(...viewButtons);
  const loadEl = el('div', 'fs-sched-load');
  bar.append(...(toolbar ? [nav] : []), titleEl, loadEl);
  if (toolbar && groups) {
    const list = el('div', 'fs-sched-groups');
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', msgs.groups);
    for (const g of groups.list) {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = !hiddenGroups.has(g.key);
      box.addEventListener('change', () => {
        if (box.checked) hiddenGroups.delete(g.key);
        else hiddenGroups.add(g.key);
        render();
        groups.onHiddenChange?.([...hiddenGroups]);
      });
      const swatch = el('span', 'fs-sched-swatch');
      if (g.color) swatch.style.background = itemColor(g.color);
      const label = el('label');
      label.append(box, swatch, g.name);
      if (g.readOnly) label.append(el('span', 'fs-sched-sr', `, ${msgs.readOnlyGroup}`));
      list.append(label);
    }
    bar.append(list);
  }
  // The primary action sits before the view switch so the view buttons stay the last Tab stops before the view.
  if (toolbar && options.create) {
    const add = button(msgs.newEvent, () => void newEvent());
    add.prepend(icon(container, 'plus', options.icons));
    add.classList.add('fs-sched-new');
    bar.append(add, el('span', 'fs-vsep'));
  }
  if (toolbar) bar.append(viewGroup);
  const main = el('div', 'fs-sched-main');
  keyArea(main, msgs.scheduler);
  const live = el('div', 'fs-sched-sr');
  live.setAttribute('role', 'status');
  const pop = el('div', 'fs-sched-pop');
  pop.popover = 'auto';
  pop.setAttribute('role', 'dialog');
  pop.tabIndex = 0;
  const dialog = el('dialog', 'fs-dialog fs-sched-dialog');
  const help = el('div', 'fs-sched-sr');
  const creates = options.create !== undefined;
  help.id = `fs-sched-help-${instances}`;
  help.hidden = true;
  root.append(bar, main, live, pop, dialog, help);
  dropFirstView(container);
  container.append(root);

  const announce = (message: string): void => {
    sayIn(live, message);
  };
  /** The text for a time a field refused to write (`AmbiguousTimeError`) on an edit or a delete; any other error is thrown on. */
  const timeRefusal = (err: unknown, action: 'edit' | 'delete' = 'edit'): string => {
    if (!(err instanceof AmbiguousTimeError)) throw err;
    const key = action === 'delete' ? 'ambiguousDelete' : 'ambiguousTime';
    return (options.timeEditorMessages?.[key] ?? TIME_MESSAGES[key])(err.zone);
  };
  const recordOf = (o: Occurrence): R | undefined => store.get(o.instance?.series ?? o.id);
  const titleOf = (o: Occurrence): string => {
    const r = store.get(o.id);
    return r === undefined ? '' : options.title(r);
  };
  const ruleText = (o: Occurrence): string => {
    if (!o.instance) return '';
    const r = recordOf(o);
    const text = r === undefined ? undefined : fields.rrule?.(r);
    return text ? fmt.rule(text) : '';
  };
  /** The last range `options.blocked` was asked for and its spans. */
  let blockMemo: { readonly from: number; readonly to: number; readonly spans: readonly WallRange[] } | null = null;
  /**
   * The spans `options.blocked` gives for at least `from` to `to`. One call covers the shown range and, past its ends,
   * whole days, so the frames of a drag ask it nothing new.
   */
  const blockedSpans = (from: number, to: number): readonly WallRange[] => {
    if (!options.blocked) return [];
    const m = blockMemo;
    if (m && m.from <= Math.min(from, range.from) && m.to >= Math.max(to, range.to)) return m.spans;
    const w = { from: Math.min(range.from, midnight(from)) as WallTime, to: Math.max(range.to, midnight(to - 1) + DAY) as WallTime };
    blockMemo = { ...w, spans: options.blocked(w) };
    return blockMemo.spans;
  };
  /** Midnights of the shown days a blocked span overlaps. */
  const blockedDays = (): Set<number> => {
    const out = new Set<number>();
    for (const s of blockedSpans(range.from, range.to)) for (let d: number = midnight(s.from); d < s.to; d += DAY) out.add(d);
    return out;
  };
  /** A day cell's corner mark of a blocked span, `px` wide. */
  const blockedMark = (cell: HTMLElement, px: number): void => {
    cell.dataset.blocked = '';
    cell.append(shadeEl(`inset-inline-end:0;width:${px}px;height:${px}px`, 'fs-sched-blocked fs-sched-corner'));
  };
  /** The first blocked span the range from `start` to `end` overlaps, leaving out those `was` already overlaps. */
  const blockedIn = (start: number, end: number, was?: { readonly start: number; readonly end: number }): WallRange | undefined =>
    blockedSpans(start, end).find((s) => s.from < end && s.to > start && !(was && s.from < was.end && s.to > was.start));
  /** "Monday, March 16, 9:00 AM to 10:00 AM", or the days of an all-day event. */
  const when = (start: number, end: number, allDay: boolean): string => {
    if (allDay) {
      const last = Math.max(start, end - DAY);
      return msgs.allDayPeriod(midnight(last) > midnight(start) ? msgs.period(fmt.dayLong(start), fmt.dayLong(last)) : fmt.dayLong(start));
    }
    if (start === end) return `${fmt.dayLong(start)}, ${fmt.time(start)}`;
    if (midnight(end - 1) === midnight(start)) return `${fmt.dayLong(start)}, ${msgs.period(fmt.time(start), fmt.time(end))}`;
    return msgs.period(`${fmt.dayLong(start)}, ${fmt.time(start)}`, `${fmt.dayLong(end)}, ${fmt.time(end)}`);
  };
  /** "30 minutes before, 15 minutes after" for an event that holds travel or setup time around itself. */
  const bufferText = (o: Occurrence): string => {
    const r = store.get(o.id);
    const [before, after] = r === undefined ? [0, 0] : eventBuffers(fields, r, o.allDay);
    return before || after ? msgs.buffers(before, after) : '';
  };
  const eventLabel = (o: Occurrence): string => [titleOf(o), when(o.start, o.end, o.allDay), ruleText(o), bufferText(o)].filter(Boolean).join(', ');

  const keyOf = (o: Occurrence): string => `${o.id}@${o.start}`;

  // Selecting. One record is drawn as several boxes (every occurrence of a series, every day of a whole-day event,
  // every resource row it is assigned to), so all of them carry the mark and the id stays the record's, never the key.

  /** The app owns the selection: a gesture is reported, not applied, until it calls `setSelection`. */
  const controlled = options.selection !== undefined;
  /** `ids` as the scheduler holds them: without repeats and without ids no record has. */
  const asIds = (ids: readonly Id[]): Id[] => [...new Set(ids)].filter((x) => store.has(x));
  let selected: ReadonlySet<Id> = new Set(asIds(options.selection ?? []));
  const sameSelection = (ids: readonly Id[]): boolean => ids.length === selected.size && ids.every((x) => selected.has(x));
  /** Each drawn box's and agenda row's name without the selected state, so a mark can be set without a redraw. */
  const nameOf = new WeakMap<Element, string>();
  /** Writes the mark and the name of one box or agenda row; a draw of it calls this last. */
  const markSelected = (e: HTMLElement, id: Id): void => {
    const on = selected.has(id);
    e.toggleAttribute('data-selected', on);
    const name = nameOf.get(e);
    if (name === undefined) return;
    const text = on ? `${name}, ${msgs.selected}` : name;
    // An event's name is a hidden span inside the button, so the drawn text stays its first words; a row has an attribute.
    const sr = e.querySelector(':scope > .fs-sched-sr');
    if (sr) sr.textContent = text;
    else e.setAttribute('aria-label', text);
  };
  /** Marks every box and agenda row drawn now; one a virtual list mounts later is marked by its own draw. */
  const paintSelected = (): void => {
    for (const e of main.querySelectorAll<HTMLElement>('.fs-sched-ev,.fs-sched-agenda-row')) {
      const id = occOf(e)?.id;
      if (id !== undefined) markSelected(e, id);
    }
    links?.place();
  };
  /**
   * A gesture's selection: applied to the boxes and the rows, then reported. A controlled scheduler only reports it.
   * The same records again do neither.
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
  /** The event a finger pressed, which its tap selects; a swipe sends no click, so the next press drops it. */
  let tapped: Id | undefined;

  const contentContext = (o: Occurrence, surface: EventSurface): EventContentContext<R> => ({ record: store.get(o.id) as R, occurrence: o, surface });
  /** An event's own line colour, from its record or its group; none without `groups`, where every event takes the theme's. */
  const lineColor = (o: Occurrence): string | undefined => {
    if (!groups) return undefined;
    const r = store.get(o.id);
    const color = (r !== undefined ? groups.color?.(r) : undefined) ?? groupOf(o)?.color;
    return color === undefined ? undefined : itemColor(color);
  };
  /** A buffer strip of `o`: held time, drawn in the event's colour, out of the accessibility tree and out of pointer reach. */
  const bufferEl = (o: Occurrence, css: string): HTMLElement => {
    const d = shadeEl(css, 'fs-sched-buffer');
    const color = lineColor(o);
    if (color) d.style.setProperty('--fs-sched-ev-line', color);
    return d;
  };
  /**
   * The visible text is hidden from the accessibility tree and the full description is the button's
   * content, so the name starts with the title and holds every word shown (WCAG 2.5.3 Label in Name). Content views go
   * to `into`, which its owner destroys.
   */
  const eventButton = (o: Occurrence, surface: EventSurface, style: string, visible: readonly (string | Node)[], into = contents, label = eventLabel(o)): HTMLButtonElement => {
    const b = el('button', 'fs-sched-ev');
    b.type = 'button';
    b.style.cssText = style;
    b.dataset.key = keyOf(o);
    b.dataset.surface = surface;
    if (o.instance) b.dataset.recurring = '';
    if (groups) {
      const color = lineColor(o);
      if (color) b.style.setProperty('--fs-sched-ev-line', color);
    }
    // Outside the `groups` test: an event the `readOnly` option locks carries the mark with no groups in play.
    if (readOnly(o)) b.dataset.readOnly = '';
    b.tabIndex = -1;
    const shown = el('span');
    shown.setAttribute('aria-hidden', 'true');
    if (options.eventContent) into.push(options.eventContent(shown, contentContext(o, surface)));
    else {
      shown.dir = 'auto';
      // The repeat mark follows the title: inside it when the title is an element, so a wrapped title keeps it.
      if (o.instance) shown.append(icon(container, 'repeat', options.icons));
      shown.append(...visible);
    }
    b.append(shown, el('span', 'fs-sched-sr', label));
    nameOf.set(b, label);
    markSelected(b, o.id);
    return b;
  };
  const gridcell = (cls: string): HTMLElement => {
    const c = el('div', cls);
    c.setAttribute('role', 'gridcell');
    return c;
  };
  const roleEl = (role: string, cls: string, text?: string): HTMLElement => {
    const e = el('div', cls, text);
    e.setAttribute('role', role);
    return e;
  };
  /** A calendar's non-working run, or by `kind` a run of a resource's free time or a blocked span, placed by `css`. */
  const shadeEl = (css: string, kind = 'fs-sched-shade'): HTMLElement => {
    const d = el('div', kind);
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = css;
    return d;
  };

  /** Today's day among others, which a preset's `time.today: 'band'` tints and any other leaves clear. */
  const todayBand = (): HTMLElement => shadeEl('', 'fs-sched-today-band');

  const resizeHandle = (edge: Edge): HTMLElement => {
    const rs = el('span', 'fs-sched-rs');
    rs.dataset.edge = edge;
    rs.setAttribute('aria-hidden', 'true');
    return rs;
  };

  /**
   * Whole-day segments in the cell of each segment's first day, stacked by lane below `top` px. Without `resize`, as in a
   * row of one shown day where no pointer reaches another day, they have no resize handles.
   */
  function placeSegments(cells: readonly HTMLElement[], first: number, segs: readonly DaySegment[], top: number, resize = true, into = contents): { s: DaySegment; b: HTMLButtonElement }[] {
    const out = [];
    for (const s of segs) {
      if (s.lane >= (view === 'month' ? monthLanes : maxAllDay)) continue;
      const o = s.occurrence;
      const text = o.allDay || o.end - o.start >= DAY ? titleOf(o) : `${fmt.time(o.start)} ${titleOf(o)}`;
      const line = units?.[s.day];
      const b = eventButton(o, 'days', spanStyle(line ? 1 : shownIn(first + s.day * DAY, s.span), top + s.lane * laneH, laneH), [text], into, line ? `${eventLabel(o)}, ${line.name}` : eventLabel(o));
      if (line) b.dataset.row = String(s.day);
      if (resize && !s.continuesBefore && !o.single) b.append(resizeHandle('start'));
      if (resize && !s.continuesAfter && !o.single) b.append(resizeHandle('end'));
      cells[s.day]?.append(b);
      out.push({ s, b });
    }
    return out;
  }

  /**
   * Puts the focusable time slot at `at` (a snapped start inside the range) and returns it. In the month
   * view the slot is the day cell holding `at`, and `at` keeps the time of day for the time grid.
   */
  function placeSlot(at: number): HTMLElement {
    if (dayCells()) {
      const i = Math.floor((at - range.from) / DAY);
      const cell = dayRows[Math.floor(i / 7)]?.cells[i % 7] as HTMLElement;
      if (slotEl !== cell) {
        cell.tabIndex = slotEl?.tabIndex ?? -1;
        if (slotEl) slotEl.tabIndex = -1;
      }
      slotEl = cell;
      slotAt = at;
      return cell;
    }
    at = clamp(at, midnight(at) + dayFrom, midnight(at) + dayTo - snap * MINUTE);
    const b = el('button', 'fs-sched-slot');
    b.type = 'button';
    b.tabIndex = slotEl?.tabIndex ?? -1;
    b.dataset.nav = 'slot';
    b.setAttribute('aria-label', msgs.slot(when(at, at + snap * MINUTE, false), units?.[slotRow]?.name));
    b.style.cssText = `top:${yAt(at - midnight(at))}px;height:${(snap / 60) * hh}px`;
    slotEl?.remove();
    slotEl = b;
    slotAt = at;
    slotKey = units?.[slotRow]?.key ?? null;
    timeCols[units ? slotRow : Math.floor((at - range.from) / DAY)]?.append(b);
    return b;
  }

  function renderTimeGrid(occs: readonly Occurrence[], days: number): HTMLElement {
    const today = midnight(now());
    const blocks = blockedSpans(range.from, range.to);
    const grid = roleEl('grid', 'fs-sched-tg');
    grid.setAttribute('aria-labelledby', titleEl.id);
    grid.setAttribute('aria-describedby', help.id);
    const head = roleEl('rowgroup', 'fs-sched-head');
    const headRow = roleEl('row', 'fs-sched-row');
    const corner = roleEl('columnheader', 'fs-sched-gutter');
    corner.append(el('span', 'fs-sched-sr', msgs.time));
    headRow.append(corner);
    const allRow = roleEl('row', 'fs-sched-row fs-sched-allday');
    const allHead = roleEl('rowheader', 'fs-sched-gutter', msgs.allDay);
    allRow.append(allHead);
    const allCells: HTMLElement[] = [];
    const dayHeads: HTMLElement[] = [];
    const body = roleEl('rowgroup', '');
    const timeRow = roleEl('row', 'fs-sched-row fs-sched-times');
    const gutterEl = roleEl('rowheader', 'fs-sched-gutter');
    for (let h = dayFrom; h < dayTo; h += HOUR) {
      const label = el('span', 'fs-sched-hour', fmt.time(h));
      label.setAttribute('aria-hidden', 'true');
      label.style.top = `${yAt(h)}px`;
      gutterEl.append(label);
    }
    gutterEl.append(el('span', 'fs-sched-sr', msgs.times));
    timeRow.append(gutterEl);
    timeCols = [];
    const resourced = view === 'units-period' ? unitDays(occs) : view === 'units' ? unitLines() : null;
    units = resourced?.rows ?? null;
    if (units && slotRow >= units.length) slotRow = 0;
    const cols = units?.length ?? days;
    const unit = unitWidth();
    /** The header rows over the columns, each with its drawn heads. */
    const overRows = heads.map(() => {
      const row = roleEl('row', 'fs-sched-row');
      const gap = el('div', 'fs-sched-gutter');
      gap.setAttribute('aria-hidden', 'true');
      row.append(gap);
      return { row, drawn: new Map<number, HTMLElement>() };
    });
    head.append(...overRows.map((o) => o.row), headRow, allRow);
    body.append(timeRow);
    grid.append(head, body);
    // Mounted before the columns so the units view knows whether they fit, and before the events so the cap on side-by-side columns comes from the real column width.
    main.replaceChildren(grid);
    gutter = gutterFor(gutterEl);
    grid.style.setProperty('--fs-sched-gw', `${gutter}px`);
    // Units view columns that no longer fit get a fixed width and scroll across; only those in the scroll window are drawn.
    const wide = units !== null && cols * unit > grid.clientWidth - gutter;
    if (units) {
      // Cells of the columns not drawn are still counted, so each drawn cell carries its place among all columns.
      grid.setAttribute('aria-colcount', String(cols + 1));
      for (const g of [corner, allHead, gutterEl]) g.setAttribute('aria-colindex', '1');
    }
    if (wide) {
      grid.dataset.wide = '';
      grid.style.scrollPaddingInlineStart = `${gutter}px`;
      grid.style.setProperty('--fs-sched-unit', `${unit}px`);
      head.style.width = body.style.width = `${gutter + cols * unit}px`;
      grid.scrollLeft = keepLeft;
    }
    let layout: TimeGrid | null = null;
    /** All-day segments of each units view column. */
    let allDayOf: DaySegment[][] = [];
    /** Content views of each drawn units view column, destroyed when it leaves the window. */
    const columnContents = new Map<number, EventContent<R>[]>();
    contents.push({ update() {}, destroy: () => columnContents.forEach((list) => list.forEach((c) => c.destroy())) });
    /** The `resourceContent` of each drawn units view column head, which goes with its column too. */
    const headContents = new Map<number | string, SchedulerResourceContent<U>>();
    if (units && options.resourceContent) {
      // Content a framework draws after this render makes the head taller than it is now.
      const grown = new ResizeObserver(() => void (grid.style.setProperty('--fs-sched-headh', `${head.offsetHeight}px`)));
      grown.observe(head);
      contents.push({
        update() {},
        destroy() {
          grown.disconnect();
          headContents.forEach((c) => c.destroy());
        },
      });
    }

    const fill = (d: number, lay: TimeGrid): void => {
      const col = timeCols[d] as HTMLElement;
      const into: EventContent<R>[] = [];
      columnContents.set(d, into);
      const dayStart = colDay(d);
      const name = units?.[d]?.name;
      const shade = units ? units[d]?.shade : calendar && columnShade(calendar, dayStart, hours, hh, { unit: 'minute', step: snap });
      for (const c of shade ?? []) col.append(shadeEl(`inset-inline:0;top:${c.x}px;height:${c.width}px`));
      if (view !== 'units' && dayStart === midnight(now())) col.append(todayBand());
      for (const r of units?.[d]?.free?.() ?? []) {
        const a = Math.max(r.start * MINUTE - dayStart, dayFrom);
        const b = Math.min(r.end * MINUTE - dayStart, dayTo);
        if (b > a) col.append(shadeEl(`inset-inline:0;top:${yAt(a)}px;height:${yAt(b) - yAt(a)}px`, 'fs-sched-free'));
      }
      for (const s of blocks) {
        const a = Math.max(s.from - dayStart, dayFrom);
        const b = Math.min(s.to - dayStart, dayTo);
        if (b > a) col.append(shadeEl(`inset-inline:0;top:${yAt(a)}px;height:${yAt(b) - yAt(a)}px`, 'fs-sched-blocked'));
      }
      for (const b of lay.buffers?.[d] ?? []) {
        const top = yAt(b.start - dayStart);
        col.append(bufferEl(b.occurrence, `top:${top}px;height:${yAt(b.end - dayStart) - top}px;inset-inline-start:${(b.column * 100) / b.columns}%;width:calc(${100 / b.columns}% - 2px)`));
      }
      if (units) for (const { b } of placeSegments(allCells, range.from, allDayOf[d] ?? [], 1, false, into)) b.dataset.nav = `${b.dataset.key}/a${d}`;
      const hidden = lay.allDayMore[d] ?? 0;
      if (hidden) {
        const at = name === undefined ? '' : `, ${name}`;
        const list = lay.allDay.filter((s) => s.day <= d && d < s.day + s.span);
        const b = button(`+${hidden}`, () => openList(b, `${fmt.dayFull(dayStart)}${at}`, list.map((s) => s.occurrence), 'days', units ? d : undefined), `${msgs.moreOnDay(hidden, fmt.dayLong(dayStart))}${at}`);
        b.className = 'fs-sched-overflow';
        b.tabIndex = -1;
        b.setAttribute('aria-haspopup', 'dialog');
        b.style.cssText = spanStyle(1, 1 + maxAllDay * laneH, MORE_PX);
        b.dataset.nav = `more/a${d}`;
        for (const seg of list) if (seg.lane >= maxAllDay && !hiddenIn.has(keyOf(seg.occurrence))) hiddenIn.set(keyOf(seg.occurrence), b);
        allCells[d]?.append(b);
      }
      const height = (item: { start: number; end: number }) => (Math.max(item.end - item.start, minDuration) / HOUR) * hh;
      const box = (item: { start: number; end: number; column: number; columns: number }) =>
        `top:${yAt(item.start - dayStart)}px;height:${height(item)}px;inset-inline-start:${(item.column * 100) / item.columns}%;width:calc(${100 / item.columns}% - 2px)`;
      for (const item of lay.columns[d] ?? []) {
        const o = item.occurrence;
        const b = eventButton(o, 'time', box(item), [el('strong', undefined, titleOf(o)), ` ${fmt.time(o.start)}`], into, name === undefined ? eventLabel(o) : `${eventLabel(o)}, ${name}`);
        if (name !== undefined) b.dataset.row = String(d);
        // Whole lines only: the text stops, with an ellipsis, at the last line the box holds.
        if (height(item) < TWO_LINES_PX) b.dataset.short = '';
        else b.style.setProperty('--fs-sched-lines', String(Math.floor((height(item) - 1) / EVENT_LINE_PX)));
        if (item.start === o.start && !o.single) b.append(resizeHandle('start'));
        if (item.end === o.end && !o.single) b.append(resizeHandle('end'));
        const [above, below] = cutSides(o, dayStart, hours);
        if (above) b.dataset.above = '';
        if (below) b.dataset.below = '';
        b.dataset.nav = `${keyOf(o)}/${d}`;
        col.append(b);
      }
      for (const more of lay.more[d] ?? []) {
        const n = more.items.length;
        const span = msgs.period(fmt.time(more.start), fmt.time(more.end));
        const at = name === undefined ? '' : `${name}, `;
        const b = button(`+${n}`, () => openList(b, `${at}${fmt.dayFull(dayStart)}, ${span}`, more.items.map((i) => i.occurrence), 'time', units ? d : undefined), msgs.moreEvents(n, `${at}${fmt.dayLong(dayStart)}, ${span}`));
        b.className = 'fs-sched-overflow';
        b.tabIndex = -1;
        b.setAttribute('aria-haspopup', 'dialog');
        b.style.cssText = box(more);
        b.dataset.nav = `more/${d}/${more.start}`;
        for (const i of more.items) hiddenIn.set(keyOf(i.occurrence), b);
        col.append(b);
      }
      const t = now();
      if (t >= range.from && t < range.to && midnight(t) === dayStart) {
        const line = el('div', 'fs-sched-now');
        line.setAttribute('aria-hidden', 'true');
        placeNow(line, t);
        col.append(line);
      }
    };

    /** Writes `own` into the columnheader `h`, drawing resource `key` by `resourceContent`; `at` names the content for when it goes. */
    const fillHead = (h: HTMLElement, own: HeadText, at: number | string, key: Id | null | undefined): void => {
      if (own.label !== undefined) h.setAttribute('aria-label', own.label);
      if (own.today) h.setAttribute('aria-current', 'date');
      if (!options.resourceContent || key === undefined) return void h.append(own.text);
      const box = resourceBox(h.appendChild(el('span', undefined, own.text)), key, 'units');
      if (!box) return;
      h.prepend(box.el);
      headContents.set(at, box.view);
    };

    /** Draws the heads that stand over a column of `[s, e)` and removes the others. */
    const drawOver = (s: number, e: number): void => {
      overRows.forEach(({ row, drawn }, level) => {
        const wanted = heads[level]!.filter((g) => g.to > s && g.from < e);
        for (const [from, h] of drawn) {
          if (wanted.some((g) => g.from === from)) continue;
          h.remove();
          drawn.delete(from);
          headContents.get(`${level}/${from}`)?.destroy();
          headContents.delete(`${level}/${from}`);
        }
        wanted.forEach((g, i) => {
          let h = drawn.get(g.from);
          if (!h) {
            h = roleEl(g.text ? 'columnheader' : 'gridcell', 'fs-sched-dayhead fs-sched-over');
            h.setAttribute('aria-colindex', String(g.from + 2));
            h.setAttribute('aria-colspan', String(g.to - g.from));
            if (units?.[g.from]?.first) h.dataset.first = '';
            h.style.width = wide ? `${(g.to - g.from) * unit}px` : `calc((100% - var(--fs-sched-gw)) * ${(g.to - g.from) / cols})`;
            fillHead(h, g, `${level}/${g.from}`, g.key);
            if (!h.firstElementChild) h.replaceChildren(el('span', undefined, g.text));
            drawn.set(g.from, h);
          }
          h.style.marginInlineStart = wide && i === 0 ? `${g.from * unit}px` : '';
          if (row.children[i + 1] !== h) row.insertBefore(h, row.children[i + 1] ?? null);
        });
      });
    };

    /** Draws column `d` at the inline start of the drawn columns, or at their end. */
    const mount = (d: number, atStart: boolean): void => {
      const dayStart = colDay(d);
      const name = units?.[d]?.name;
      const own: HeadText = units ? (units[d]!.head ?? { text: name ?? '' }) : { text: fmt.dayHead(dayStart), label: fmt.dayFull(dayStart), today: dayStart === today };
      const h = roleEl('columnheader', 'fs-sched-dayhead');
      fillHead(h, own, d, own.today === undefined ? units?.[d]?.key : undefined);
      const a = gridcell('');
      const col = gridcell('fs-sched-col');
      col.dataset.day = String(d);
      h.hidden = a.hidden = col.hidden = !shown(dayStart);
      if (units) for (const c of [h, a, col]) c.setAttribute('aria-colindex', String(d + 2));
      if (units?.[d]?.first) for (const c of [h, a, col]) c.dataset.first = '';
      if (atStart) {
        corner.after(h);
        allHead.after(a);
        gutterEl.after(col);
      } else {
        headRow.append(h);
        allRow.append(a);
        timeRow.append(col);
      }
      dayHeads[d] = h;
      allCells[d] = a;
      timeCols[d] = col;
      if (!layout) return;
      fill(d, layout);
      if (units && d === slotRow && slotEl) col.append(slotEl);
      const stop = tabStop === 'slot' ? null : [a, col].map((c) => c.querySelector<HTMLElement>(`[data-nav="${CSS.escape(tabStop)}"]`)).find(Boolean);
      if (stop) stop.tabIndex = 0;
    };

    const unmount = (d: number): void => {
      const drawn = [dayHeads[d], allCells[d], timeCols[d]];
      // Focus inside a column that leaves goes to the grid, which then holds the Tab stop, as in the resource timeline. Set
      // aside meanwhile: the focusout would cancel a keyboard move whose preview moves on.
      if (drawn.some((c) => c?.contains(activeIn(grid)))) {
        const kept = gesture;
        gesture = NONE;
        grid.focus({ preventScroll: true });
        gesture = kept;
      }
      for (const c of drawn) c?.remove();
      delete dayHeads[d];
      delete allCells[d];
      delete timeCols[d];
      columnContents.get(d)?.forEach((c) => c.destroy());
      columnContents.delete(d);
      headContents.get(d)?.destroy();
      headContents.delete(d);
    };

    /** The drawn columns, `[from, to)`. */
    let from = 0;
    let to = 0;
    /** Draws the columns in the scroll window, with overscan, and removes the others. */
    const draw = (): void => {
      // A scroll event can still come from a grid a redraw replaced, whose columns are no longer `timeCols`.
      if (grid.parentNode !== main) return;
      const left = Math.abs(grid.scrollLeft);
      const s = wide ? clamp(Math.floor((left - UNIT_OVERSCAN_PX) / unit), 0, cols) : 0;
      const e = wide ? clamp(Math.ceil((left + grid.clientWidth - gutter + UNIT_OVERSCAN_PX) / unit), s, cols) : cols;
      if (s === from && e === to) return;
      drawOver(s, e);
      for (let d = from; d < to; d++) if (d < s || d >= e) unmount(d);
      if (Math.max(from, s) < Math.min(to, e)) {
        for (let d = from - 1; d >= s; d--) mount(d, true);
        for (let d = to; d < e; d++) mount(d, false);
      } else {
        for (let d = s; d < e; d++) mount(d, false);
      }
      from = s;
      to = e;
      if (wide) {
        // The columns before the window are not drawn; the first drawn one stands where they end.
        for (let d = s; d < e; d++) for (const c of [dayHeads[d], allCells[d], timeCols[d]]) c?.style.setProperty('margin-inline-start', d === s ? `${s * unit}px` : '');
        grid.tabIndex = grid.querySelector('[data-nav][tabindex="0"]') ? -1 : 0;
      }
    };
    draw();
    fit = fitIn(firstShown(timeCols)?.clientWidth ?? 0);
    layout = resourced ? unitsGrid(occs, resourced.rowsOf, cols) : timeGrid(occs, { start: range.from, days, minDuration, maxColumns: fit, maxAllDayLanes: maxAllDay, ...(options.hours && { hours: options.hours }), ...(hidesWeekdays() && { hiddenWeekdays }) });
    allDayOf = Array.from({ length: units ? cols : 0 }, () => []);
    for (const s of units ? layout.allDay : []) allDayOf[s.day]?.push(s);
    // Keyboard targets of every column, drawn or not, so arrows can step to a column outside the window.
    navDays = Array.from({ length: cols }, () => []);
    for (const s of layout.allDay) {
      const key = units ? `${keyOf(s.occurrence)}/a${s.day}` : keyOf(s.occurrence);
      const nav = units ? key : `${key}/a`;
      if (s.lane < maxAllDay) for (let d = s.day; d < s.day + s.span; d++) if (shown(colDay(d))) navDays[d]?.push({ nav, pos: s.lane - 100, key });
    }
    layout.allDayMore.forEach((n, d) => {
      if (n) navDays[d]?.push({ nav: `more/a${d}`, pos: maxAllDay - 100, key: `more/a${d}` });
    });
    layout.columns.forEach((items, d) => {
      const dayStart = colDay(d);
      for (const item of items) {
        const nav = `${keyOf(item.occurrence)}/${d}`;
        navDays[d]?.push({ nav, pos: (item.start - dayStart) / HOUR, key: units ? nav : keyOf(item.occurrence) });
      }
      for (const more of layout?.more[d] ?? []) navDays[d]?.push({ nav: `more/${d}/${more.start}`, pos: (more.start - dayStart) / HOUR, key: `more/${d}/${more.start}` });
    });
    for (const list of navDays) list.sort((x, y) => x.pos - y.pos);
    if (!units) for (const { b } of placeSegments(allCells, range.from, layout.allDay, 1, shownIn(range.from, days) > 1)) b.dataset.nav = `${b.dataset.key}/a`;
    for (let d = from; d < to; d++) fill(d, layout);
    // The row header stretches the all-day row, so every column has its height whichever is drawn.
    allHead.style.minHeight = `${Math.max(1, Math.min(layout.allDayLanes, maxAllDay)) * laneH + (layout.allDayMore.some(Boolean) ? MORE_PX : 0) + 2}px`;
    // A slot or an event focused under the sticky day names and all-day row scrolls out below them. A margin on those and
    // not a padding on the grid: an all-day event is in the sticky part, and a padding scrolls the grid to its top.
    grid.style.setProperty('--fs-sched-headh', `${head.offsetHeight}px`);
    dayRows = [{ first: range.from, cells: allCells, top: 1 }];
    placeTabStop(grid, range.from);
    grid.tabIndex = grid.querySelector('[data-nav][tabindex="0"]') ? -1 : 0;
    unitCols = units && {
      wide,
      reveal(d) {
        if (!wide) return;
        const left = Math.abs(grid.scrollLeft);
        const pane = grid.clientWidth - gutter;
        if (d * unit < left) grid.scrollLeft = (rtl ? -1 : 1) * d * unit;
        else if ((d + 1) * unit > left + pane) grid.scrollLeft = (rtl ? -1 : 1) * ((d + 1) * unit - pane);
        draw();
      },
      resize() {
        if (wide !== cols * unit > grid.clientWidth - gutter) render();
        else draw();
      },
    };
    if (wide) grid.addEventListener('scroll', draw, { passive: true });
    return grid;
  }

  /** The units views' layout: `timeGrid` of one day for each column's events, the all-day segments in their column. */
  function unitsGrid(occs: readonly Occurrence[], rowsOf: (o: Occurrence) => readonly number[], cols: number): TimeGrid {
    const byCol: Occurrence[][] = Array.from({ length: cols }, () => []);
    for (const o of occs) for (const c of rowsOf(o)) byCol[c]?.push(o);
    const grids = byCol.map((list, c) => timeGrid(list, { start: colDay(c) as WallTime, days: 1, minDuration, maxColumns: fit, maxAllDayLanes: maxAllDay, ...(options.hours && { hours: options.hours }) }));
    return {
      allDay: grids.flatMap((g, c) => g.allDay.map((s) => ({ ...s, day: c }))),
      allDayLanes: Math.max(0, ...grids.map((g) => g.allDayLanes)),
      allDayMore: grids.map((g) => g.allDayMore[0] ?? 0),
      columns: grids.map((g) => g.columns[0] ?? []),
      more: grids.map((g) => g.more[0] ?? []),
      ...(grids.some((g) => g.buffers?.[0]?.length) && { buffers: grids.map((g) => g.buffers?.[0] ?? []) }),
    };
  }

  /**
   * Places the slot, at scrollHour of today or of `fallback` when it left the range, and gives `grid` its
   * one Tab stop: the target that last had focus, or the slot.
   */
  function placeTabStop(grid: HTMLElement, fallback: number): void {
    // In weeks that scroll, a stop without the focus is in view, as Tab goes to it.
    const kept = scrolls() && !(focusIn && slotAt >= range.from && slotAt < range.to) ? scroll!.shown() : range;
    if (!(slotAt >= kept.from && slotAt < kept.to)) {
      const today = midnight(now());
      const first = today >= kept.from && today < kept.to ? today : fallback;
      slotAt = first + Math.floor(((options.scrollHour ?? 7) * 60) / snap) * snap * MINUTE;
    }
    if (units && view === 'units-period') {
      const day = midnight(slotAt);
      const at = [units.findIndex((u) => u.day === day && u.key === slotKey), units.findIndex((u) => u.day === day), 0].find((i) => i >= 0)!;
      slotEl = null;
      // `showDay` may leave no day of the range, and so no column to put a slot in.
      if (!units[at]) return;
      slotRow = at;
      slotAt += units[at].day! - day;
    } else if (!shown(slotAt)) {
      const next = stepShown(slotAt, 1);
      slotAt = next < range.to ? next : stepShown(slotAt, -1);
    }
    slotEl = null;
    placeSlot(slotAt);
    const stop = (tabStop === 'slot' ? null : grid.querySelector<HTMLElement>(`[data-nav="${CSS.escape(tabStop)}"]`)) ?? slotEl;
    if (stop) stop.tabIndex = 0;
  }

  /**
   * Month grid with the time grid's keyboard model, after the WAI-ARIA APG grid pattern
   * (https://www.w3.org/WAI/ARIA/apg/patterns/grid/): one Tab stop; day cells play the slot, so arrows
   * step days and weeks and Home and End go to the ends of the week; events and "+N more" are reached as
   * in the time grid.
   */
  /**
   * Lanes a month week shows: `maxLanes` when given; else the default, or fewer when a week row the pane's height gives
   * does not hold that many lanes of `--fs-density` and its "+N more" line; with `monthWeeks` as many as fit. At least one; a pane not laid out gets the default.
   */
  function monthFit(): number {
    if (scroll) return options.maxLanes ?? Math.max(1, Math.floor((scroll.row() - NUM_PX - MORE_PX) / laneH));
    const head = main.querySelector<HTMLElement>('.fs-sched-month>.fs-sched-row');
    if (options.maxLanes !== undefined || !head || !main.clientHeight) return maxLanes;
    const row = (main.clientHeight - head.offsetHeight) / Math.round((range.to - range.from) / (7 * DAY));
    return clamp(Math.floor((row - NUM_PX - MORE_PX) / laneH), 1, monthWeeks === undefined ? maxLanes : Infinity);
  }

  /** The grid of a month view with its weekday names, which the weeks go under. */
  function monthFrame(): HTMLElement {
    const grid = roleEl('grid', 'fs-sched-month');
    grid.setAttribute('aria-labelledby', titleEl.id);
    grid.setAttribute('aria-describedby', help.id);
    const headRow = roleEl('row', 'fs-sched-row');
    for (let d = 0; d < 7; d++) {
      const h = roleEl('columnheader', 'fs-sched-dayhead', fmt.weekdayShort(range.from + d * DAY));
      h.setAttribute('aria-label', fmt.weekdayLong(range.from + d * DAY));
      h.hidden = !shown(range.from + d * DAY);
      headRow.append(h);
    }
    grid.append(headRow);
    return grid;
  }

  /** A drawn week of a month view: the targets of each of its days, and the "+K" of each occurrence it hides. */
  interface WeekRow {
    readonly first: WallTime;
    readonly top: number;
    readonly el: HTMLElement;
    readonly cells: readonly HTMLElement[];
    readonly nav: readonly NavTarget[][];
    readonly hidden: readonly (readonly [string, HTMLElement])[];
    readonly contents: EventContent<R>[];
  }

  /** Draws week `w`, whose targets are named by `tag`; `day` gives a cell its number, and what else it shows. */
  function monthWeek(w: MonthWeek, tag: number, today: number, blockedOn: ReadonlySet<number>, number: (day: number, c: HTMLElement) => string, into: EventContent<R>[]): WeekRow {
    const row = roleEl('row', 'fs-sched-row fs-sched-week');
    const nav: NavTarget[][] = Array.from({ length: 7 }, () => []);
    const mores: HTMLElement[] = [];
    const cells = nav.map((targets, d) => {
      const day = w.start + d * DAY;
      const c = gridcell('fs-sched-cell');
      c.hidden = !shown(day);
      c.tabIndex = -1;
      c.dataset.nav = 'slot';
      if (calendar && offDay(calendar, day)) c.append(shadeEl('inset-inline:0'));
      if (day === today) {
        c.setAttribute('aria-current', 'date');
        c.append(todayBand());
      }
      const num = el('div', 'fs-sched-num');
      const n = el('span', undefined, number(day, c));
      n.setAttribute('aria-hidden', 'true');
      num.append(n, el('span', 'fs-sched-sr', `${c.dataset.month === undefined ? '' : `${c.dataset.month}, `}${fmt.dayLong(day)}`));
      c.append(num);
      if (blockedOn.has(day)) blockedMark(c, MARK_PX);
      const more = w.more[d] ?? 0;
      if (more > 0 && !c.hidden) {
        const list = w.segments.filter((s) => s.day <= d && d < s.day + s.span).map((s) => s.occurrence);
        const b = button(msgs.more(more), () => openList(b, fmt.dayFull(day), list, 'days'), msgs.moreOnDay(more, fmt.dayLong(day)));
        b.className = 'fs-sched-more';
        b.tabIndex = -1;
        b.dataset.nav = `more/${tag * 7 + d}`;
        targets.push({ nav: b.dataset.nav, pos: monthLanes, key: b.dataset.nav });
        mores[d] = b;
        c.append(b);
      }
      row.append(c);
      return c;
    });
    const hidden = w.segments.filter((s) => s.lane >= monthLanes).map((s) => [keyOf(s.occurrence), mores[s.day] as HTMLElement] as const);
    for (const { s, b } of placeSegments(cells, w.start, w.segments, NUM_PX, true, into)) {
      const key = b.dataset.key ?? '';
      b.dataset.nav = `${key}/w${tag}`;
      for (let d = s.day; d < s.day + s.span; d++) if (!cells[d]?.hidden) nav[d]?.push({ nav: b.dataset.nav, pos: s.lane, key });
    }
    for (const list of nav) list.sort((x, y) => x.pos - y.pos);
    return { first: w.start, top: NUM_PX, el: row, cells, nav, hidden, contents: into };
  }

  /** Takes `rows` as the weeks the view has. */
  function useWeeks(rows: readonly WeekRow[]): void {
    dayRows = [...rows];
    timeCols = [];
    navDays = rows.flatMap((r) => r.nav);
    hiddenIn = new Map();
    for (const r of rows) for (const [k, more] of r.hidden) if (!hiddenIn.has(k)) hiddenIn.set(k, more);
  }

  function renderMonth(occs: readonly Occurrence[]): HTMLElement {
    const month = monthWeeks === undefined ? calendarCell('month', date, calendarSystem) : range;
    const firstDay = shown(range.from) ? range.from : stepShown(range.from, 1);
    const grid = monthFrame();
    // Mounted with its header first, so the lanes a week shows come from the height its rows get.
    main.replaceChildren(grid);
    monthLanes = monthFit();
    const weeks = monthGrid(occs, { date, ...(monthWeeks !== undefined && { weeks: monthWeeks }), ...(calendarSystem !== undefined && { calendarSystem }), weekStart: rangeOptions.weekStart, maxLanes: monthLanes, hiddenWeekdays });
    const blockedOn = blockedDays();
    const today = midnight(now());
    const number = (day: number, c: HTMLElement): string => {
      if (day < month.from || day >= month.to) c.dataset.out = '';
      return monthWeeks === undefined ? fmt.dayNumber(day) : fmt.dayInWeeks(day, firstDay);
    };
    const body = roleEl('rowgroup', 'fs-sched-weeks');
    body.style.setProperty('--fs-sched-mlanes', String(monthLanes));
    const rows = weeks.map((w, i) => monthWeek(w, i, today, blockedOn, number, contents));
    body.append(...rows.map((r) => r.el));
    useWeeks(rows);
    grid.append(body);
    placeTabStop(grid, midnight(date));
    return grid;
  }

  // The month view that scrolls (`monthScroll`).

  /** The grid that holds its weeks, which stays through every draw so a scroll in progress goes on. */
  let weeksGrid: HTMLElement | null = null;
  /** Whether the focus is in the view at the draw in progress. */
  let focusIn = false;
  /** The target that had the focus when its week left the DOM, which the grid keeps the focus for. */
  let left: { readonly at: number; readonly nav: string } | null = null;

  /** Draws the weeks of `range`. Those drawn before keep their elements. */
  function renderWeeks(occs: readonly Occurrence[]): HTMLElement {
    monthLanes = monthFit();
    const blockedOn = blockedDays();
    const today = midnight(now());
    const weeks = monthGrid(occs, { date: range.from, weeks: (range.to - range.from) / (7 * DAY), weekStart: rangeOptions.weekStart, maxLanes: monthLanes, hiddenWeekdays });
    useWeeks(scroll!.weeks(weeks, monthLanes, (w, tag, label) => monthWeek(w, tag, today, blockedOn, label, [])));
    setWeekStop();
    return weeksGrid!;
  }

  /** The occurrences of `w` that are shown, by start. */
  const eventsIn = (w: WallRange): readonly Occurrence[] => eventOccurrences(source, w).filter(shows);

  /** One Tab stop among the weeks that scroll: where the focus is or was, else a day in view. */
  function setWeekStop(): void {
    const grid = weeksGrid as HTMLElement;
    for (const x of grid.querySelectorAll<HTMLElement>('[data-nav][tabindex="0"]')) x.tabIndex = -1;
    const { from, to } = scroll!.shown();
    placeTabStop(grid, clamp(midnight(date), from, to - DAY));
  }

  /** Draws the weeks around the view after it moved, with the gesture in progress and the focus. */
  function slideWeeks(): void {
    const active = activeIn(main) as HTMLElement | null;
    focusIn = !!active && main.contains(active);
    const was = focusIn && active!.dataset.nav ? { at: active === slotEl ? slotAt : colDay(navDay) + (slotAt - midnight(slotAt)), nav: active!.dataset.nav } : null;
    // Set aside while a week goes: removing the focused element fires a focusout that would cancel it.
    const kept = gesture;
    gesture = NONE;
    const { from } = range;
    range = scroll!.window();
    navDay += (from - range.from) / DAY;
    const occs = eventsIn(range);
    byKey = new Map(occs.map((o) => [keyOf(o), o]));
    renderWeeks(occs);
    if (was && !active!.isConnected) {
      if (kept.kind === 'keys') {
        placeSlot(clamp(kept.start, range.from, range.to - DAY)).focus({ preventScroll: true });
      } else {
        left = was;
        const grid = weeksGrid as HTMLElement;
        grid.tabIndex = -1;
        grid.focus({ preventScroll: true });
      }
    }
    drawGhost((gesture = kept));
    tip?.sync();
  }

  /**
   * The week as seven day boxes in date order, each listing the events covering its day as `agenda` does.
   * The boxes play the month's day cells, so a drag moves an event by the days from the box it was grabbed in to the one
   * it is dropped in, keeping its time and length.
   */
  function renderWeekAgenda(occs: readonly Occurrence[]): HTMLElement {
    const byDay = new Map(agenda(occs, range).map((d) => [d.day, d.occurrences]));
    const today = midnight(now());
    const grid = roleEl('grid', 'fs-sched-month fs-sched-wa');
    grid.setAttribute('aria-labelledby', titleEl.id);
    grid.setAttribute('aria-describedby', help.id);
    const row = roleEl('row', 'fs-sched-row fs-sched-week');
    const cells = Array.from({ length: 7 }, (_, d) => {
      const day = range.from + d * DAY;
      const c = gridcell('fs-sched-cell');
      c.hidden = !shown(day);
      c.tabIndex = -1;
      c.dataset.nav = 'slot';
      if (calendar && offDay(calendar, day)) c.append(shadeEl('inset-inline:0'));
      if (day === today) {
        c.setAttribute('aria-current', 'date');
        c.append(todayBand());
      }
      const num = el('div', 'fs-sched-num');
      const n = el('span', undefined, fmt.dayHead(day));
      n.setAttribute('aria-hidden', 'true');
      num.append(n, el('span', 'fs-sched-sr', fmt.dayLong(day)));
      c.append(num);
      row.append(c);
      return c;
    });
    grid.append(row);
    // Mounted before the lists so each sizes its window from the box's real height.
    main.replaceChildren(grid);
    navDays = [];
    const keep = boxKeep?.from === range.from ? boxKeep.tops : [];
    boxKeep = null;
    dayLists = cells.map((c, d) => {
      const day = range.from + d * DAY;
      const items = c.hidden ? [] : (byDay.get(day as WallTime) ?? []);
      const nav = items.map((o, i): NavTarget => ({ nav: `${keyOf(o)}/d${d}`, pos: i, key: keyOf(o) }));
      navDays.push(nav);
      if (c.hidden) return null;
      const host = el('div', 'fs-sched-items');
      c.append(host);
      const list = createVirtualList<Occurrence>(host, {
        count: items.length,
        rowHeight: ITEM_PX,
        item: (i) => items[i] as Occurrence,
        // As in the agenda, the Tab stop's item, or the one a commit refocuses, stays mounted on its element.
        pin: items.findIndex((o, i) => refocus?.(o) || nav[i]?.nav === tabStop),
        row: (rowEl) => {
          let own: EventContent<R>[] = [];
          const release = (): void => {
            for (const v of own) v.destroy();
            own = [];
          };
          rowEl.setAttribute('role', 'listitem');
          rowEl.setAttribute('aria-setsize', String(items.length));
          return {
            update(o, i) {
              release();
              rowEl.setAttribute('aria-posinset', String(i + 1));
              const b = eventButton(o, 'days', '', [o.allDay ? titleOf(o) : `${o.start < day ? msgs.until(fmt.time(o.end)) : fmt.time(o.start)} ${titleOf(o)}`], own);
              b.dataset.nav = nav[i]?.nav;
              if (b.dataset.nav === tabStop) b.tabIndex = 0;
              rowEl.replaceChildren(b);
              if (gesture.kind !== 'none') drawGhost(gesture);
            },
            destroy: release,
          };
        },
      });
      // Arrow keys reach every item, so a box is no Tab stop beside the grid's one.
      list.element.tabIndex = -1;
      list.element.setAttribute('role', 'list');
      if (keep[d]) {
        list.element.scrollTop = keep[d];
        list.element.dispatchEvent(new Event('scroll'));
      }
      return list;
    });
    dayRows = [{ first: range.from, cells, top: NUM_PX }];
    timeCols = [];
    placeTabStop(grid, range.from);
    return grid;
  }

  /** The element drawn for target `n` of day `d`; a week agenda box first scrolls an item it has not drawn into view. */
  function navEl(d: number, n: NavTarget): HTMLElement | undefined {
    unitCols?.reveal(d);
    const drawn = (): HTMLElement | undefined => [...main.querySelectorAll<HTMLElement>(`[data-nav="${CSS.escape(n.nav)}"]`)].find((e) => !e.closest('[hidden]'));
    if (!drawn()) dayLists[d]?.scrollToIndex(n.pos);
    return drawn();
  }

  /**
   * The popover listing `list` under `heading`. Each entry closes it with focus on `anchor`, so hidden events act
   * like drawn ones: Enter or Space picks the event up for a keyboard move, F2 or a click opens its editor, Delete deletes it.
   */
  function openList(anchor: HTMLElement, heading: string, list: readonly Occurrence[], surface: Surface, row?: number): void {
    pop.setAttribute('aria-label', heading);
    const ul = el('ul');
    for (const o of list) {
      const shown = el('span', undefined, `${o.allDay ? msgs.allDay : fmt.time(o.start)} ${titleOf(o)}`);
      shown.setAttribute('aria-hidden', 'true');
      const b = el('button');
      b.type = 'button';
      // The occurrence the entry stands for, so an open gesture on it reports that record and its start.
      b.dataset.key = keyOf(o);
      b.append(el('span', 'fs-sched-sr', eventLabel(o)), shown);
      const leave = (): void => {
        pop.hidePopover();
        // A redraw while the popover was open replaced the anchor.
        (anchor.isConnected ? anchor : drawnAs(keyOf(o)))?.focus();
      };
      b.addEventListener('click', () => {
        leave();
        openEditor(o);
      });
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'F2' && e.key !== 'Delete') return;
        e.preventDefault();
        leave();
        if (e.key === 'F2' || view === 'year') openEditor(o);
        else if (e.key === 'Delete') removeEvent(o);
        else pickUp(o, timeline ? laneSurface(o) : surface, row);
      });
      const li = el('li');
      li.append(b);
      ul.append(li);
    }
    pop.replaceChildren(el('h3', undefined, heading), ul);
    const r = anchor.getBoundingClientRect();
    const width = doc.documentElement.clientWidth;
    // Under the anchor's inline-start edge, so in `rtl` the list opens leftward from the anchor's right edge.
    if (rtl) pop.style.right = `${clamp(width - r.right, 0, width - 220)}px`;
    else pop.style.left = `${clamp(r.left, 0, width - 220)}px`;
    pop.style.top = `${r.top}px`;
    pop.showPopover();
    pop.focus();
  }

  /**
   * A grid per month of the year, one Tab stop over all their days. A day a shown event overlaps is marked and
   * names its count; Enter, Space or a click lists that day's events. Arrows step days and weeks, Page Up and Down months.
   */
  function renderYear(occs: readonly Occurrence[]): HTMLElement {
    const marks = new Map(agenda(occs, range).map((d) => [d.day, d.occurrences]));
    const blockedOn = blockedDays();
    const today = midnight(now());
    const wrap = el('div', 'fs-sched-year');
    const cells = new Map<number, HTMLElement>();
    dayRows = [];
    timeCols = [];
    navDays = [];
    const list = (day: number, anchor: HTMLElement): void => {
      const occ = marks.get(day as WallTime);
      if (occ) openList(anchor, fmt.dayFull(day), occ, 'days');
    };
    for (let m = 1, first = range.from; first < range.to; m++) {
      const end = calendarCell('month', first, calendarSystem).to;
      const grid = roleEl('grid', 'fs-sched-ymonth');
      const head = el('h3', 'fs-sched-yhead', fmt.monthName(first));
      head.id = `${titleEl.id}-m${m}`;
      grid.setAttribute('aria-labelledby', head.id);
      grid.setAttribute('aria-describedby', help.id);
      const headRow = roleEl('row', 'fs-sched-yrow');
      const start = startOfWeek(first, rangeOptions.weekStart);
      for (let d = 0; d < 7; d++) {
        const h = roleEl('columnheader', 'fs-sched-ycell', fmt.weekdayShort(start + d * DAY).slice(0, 2));
        h.setAttribute('aria-label', fmt.weekdayLong(start + d * DAY));
        h.hidden = !shown(start + d * DAY);
        headRow.append(h);
      }
      grid.append(headRow);
      for (let w: number = start; w < end; w += 7 * DAY) {
        const row = roleEl('row', 'fs-sched-yrow');
        for (let d = 0; d < 7; d++) {
          const day = w + d * DAY;
          const c = gridcell('fs-sched-ycell');
          c.hidden = !shown(day);
          if (day >= first && day < end) {
            const n = marks.get(day as WallTime)?.length ?? 0;
            c.textContent = fmt.dayNumber(day);
            if (blockedOn.has(day)) blockedMark(c, YEAR_MARK_PX);
            c.setAttribute('aria-label', msgs.yearDay(fmt.dayLong(day), n));
            c.tabIndex = -1;
            c.dataset.day = String(day);
            if (n) c.dataset.count = String(n);
            if (day === today) c.setAttribute('aria-current', 'date');
            c.addEventListener('click', () => list(day, c));
            cells.set(day, c);
          }
          row.append(c);
        }
        grid.append(row);
      }
      const month = el('div', 'fs-sched-ymonthbox');
      month.append(head, grid);
      wrap.append(month);
      first = end;
    }
    const shownDays = [...cells.keys()].filter(shown);
    const near = (t: number): number => shownDays.find((d) => d >= t) ?? shownDays.at(-1) ?? range.from;
    const stop = cells.get(near(Math.max(range.from, Math.min(midnight(date), range.to - DAY))));
    if (stop) stop.tabIndex = 0;
    wrap.addEventListener('keydown', (e) => {
      const at = (e.target as HTMLElement).dataset.day;
      if (at === undefined) return;
      const day = Number(at);
      const monthStep = (dir: 1 | -1) => {
        const t = stepDate('month', day as WallTime, dir, rangeOptions);
        return t < range.from || t >= range.to ? day : t;
      };
      const to: Record<string, () => number> = {
        [back]: () => stepShown(day, -1),
        [rtl ? 'ArrowLeft' : 'ArrowRight']: () => stepShown(day, 1),
        ArrowUp: () => day - 7 * DAY,
        ArrowDown: () => day + 7 * DAY,
        PageUp: () => monthStep(-1),
        PageDown: () => monthStep(1),
      };
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        list(day, e.target as HTMLElement);
        return;
      }
      const go = to[e.key];
      if (!go) return;
      e.preventDefault();
      e.stopPropagation();
      const next = cells.get(go());
      if (!next || next.hidden) return;
      for (const c of cells.values()) c.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
    return wrap;
  }

  function dropGrid(): void {
    if (!drawnGrid) return;
    gridState = drawnGrid.grid.getColumnState();
    drawnGrid.grid.destroy();
    drawnGrid = null;
  }

  const endBeforeStart = (): string => options.timeEditorMessages?.endBeforeStart ?? TIME_MESSAGES.endBeforeStart;

  /**
   * A grid view write of `patch` to `before`. A new start keeps the length, as a drag does; a new end alone changes it.
   * A refusal throws, and the grid shows the error's message.
   */
  function gridWrite(id: Id, before: R, patch: (r: R) => R): R {
    const o = gridRows.get(id);
    if (o && readOnly(o)) throw new Error(msgs.readOnly(titleOf(o)));
    let after = patch(before);
    const a = times.read(before);
    let b = times.read(after);
    if (a && b && (a.start !== b.start || a.end !== b.end) && o?.instance?.series === id) throw new Error(msgs.repeating(titleOf(o)));
    if (a && b && !a.single && !b.single && b.start !== a.start && b.end === a.end) {
      after = times.write(after, { end: (b.start + a.end - a.start) as WallTime }, options.writer);
      b = times.read(after);
    }
    if (b && b.end < b.start) throw new Error(endBeforeStart());
    return after;
  }

  /**
   * The month's events as `@flowact/grid` rows, one per record. A store change keeps the grid, its focus and
   * edit; another range makes a new grid with the same column state.
   */
  function renderGrid(occs: readonly Occurrence[]): HTMLElement {
    dayRows = [];
    timeCols = [];
    navDays = [];
    gridRows = new Map();
    for (const o of occs) if (!gridRows.has(o.id)) gridRows.set(o.id, o);
    gridIds = gridViewOrder(gridRows.keys(), (id) => {
      const r = store.get(id);
      return r === undefined ? undefined : times.read(r);
    });
    if (drawnGrid?.from === range.from) {
      drawnGrid.changed();
      return drawnGrid.box;
    }
    dropGrid();
    const box = el('div', 'fs-sched-gridview');
    main.replaceChildren(box);
    let changed = (): void => {};
    const grid = options.gridView!({
      container: box,
      source: {
        ids: () => gridIds,
        get: (id) => store.get(id),
        subscribe(listener) {
          changed = listener;
          return () => void (changed = () => {});
        },
        transact: (write) => store.transact((d) => write({ update: (id, patch) => d.update(id, (r) => gridWrite(id, r, patch)) })),
        undo: () => store.undo(),
        redo: () => store.redo(),
      },
      fields,
      title: options.title,
      writer: options.writer,
      messages: msgs,
      zone,
      label: titleEl.textContent ?? '',
      columnState: gridState,
      timeEditorMessages: options.timeEditorMessages,
      dateGrid: options.dateGrid,
      segmentedInput: options.segmentedInput,
      locale: options.locale,
      hourCycle: options.hourCycle,
      calendarSystem: options.calendarSystem,
      weekStart: rangeOptions.weekStart,
    });
    drawnGrid = { grid, box, from: range.from, changed: () => changed() };
    return box;
  }

  /** The day of the month list: that of the date, or the nearest one shown, later ones first. */
  const chosenDay = (): number => {
    const day = midnight(date);
    if (shown(day)) return day;
    const next = stepShown(day, 1);
    return next < range.to ? next : stepShown(day, -1);
  };
  /** What the rows of the agenda, or of the month list, are of. */
  const rowsRange = (): WallRange => {
    if (view !== 'month-list') return shownRange();
    const from = chosenDay();
    return { from: from as WallTime, to: (from + DAY) as WallTime };
  };
  /** The small month over the rows of its chosen day. */
  function renderMonthList(occs: readonly Occurrence[]): HTMLElement {
    const marks = new Map(agenda(occs, range).map((d) => [d.day, d.occurrences]));
    const start = startOfWeek(range.from, rangeOptions.weekStart);
    const choose = (day: number): void => navigate((day + date - midnight(date)) as WallTime, view, true);
    const box = options.monthList!({
      root,
      rtl,
      labelledBy: titleEl.id,
      help: msgs.monthListKeys,
      start,
      weekdays: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ text: fmt.weekdayShort(start + d * DAY), name: fmt.weekdayLong(start + d * DAY), hidden: !shown(start + d * DAY) })),
      days: Array.from({ length: (range.to - range.from) / DAY }, (_, i) => {
        const day = (range.from + i * DAY) as WallTime;
        const list = marks.get(day) ?? [];
        return { day, text: fmt.dayNumber(day), name: msgs.yearDay(fmt.dayLong(day), list.length), count: list.length, colors: list.map((o) => lineColor(o) ?? null) };
      }),
      chosen: chosenDay(),
      today: midnight(now()),
      month: (day, dir) => stepDate('month', day as WallTime, dir, calendarSystem === undefined ? {} : { calendarSystem }),
      choose,
      enter: () => {
        if (agendaEvents.length) focusAgenda(agendaStop.row);
      },
    });
    for (const day of blockedDays()) {
      const cell = box.querySelector<HTMLElement>(`[data-day="${day}"]`);
      if (cell) blockedMark(cell, YEAR_MARK_PX);
    }
    const list = el('div', 'fs-sched-mbody');
    box.append(list);
    main.replaceChildren(box);
    renderAgenda(occs, list);
    return box;
  }

  type AgendaRow = { readonly day: WallTime; readonly occ?: Occurrence; readonly text?: string };
  function renderAgenda(occs: readonly Occurrence[], into: HTMLElement = main): HTMLElement {
    const rows: AgendaRow[] = [];
    const range = rowsRange();
    for (const d of agenda(occs, range)) {
      rows.push({ day: d.day });
      for (const occ of d.occurrences) rows.push({ day: d.day, occ });
    }
    if (!rows.length && view === 'month-list') rows.push({ day: range.from }, { day: range.from, text: msgs.noEvents });
    agendaEvents = rows.flatMap((r, i) => (r.occ ? [i] : []));
    // The event a commit just wrote, else the one focused last, else the next event at or after the old Tab stop.
    const wanted = refocus ?? ((o: Occurrence) => tabStop.startsWith(`${keyOf(o)}/`));
    let stop = rows.findIndex((r) => r.occ !== undefined && wanted(r.occ));
    if (stop < 0) stop = agendaStop.from === range.from ? (agendaEvents.find((i) => i >= agendaStop.row) ?? agendaEvents.at(-1) ?? -1) : (agendaEvents[0] ?? -1);
    agendaStop = { from: range.from, row: stop };
    const host = el('div');
    host.style.height = '100%';
    into.replaceChildren(host);
    const list = createVirtualList<AgendaRow>(host, {
      count: rows.length,
      rowHeight: AGENDA_ROW_PX,
      item: (i) => rows[i] as AgendaRow,
      rowClass: 'fs-sched-agenda-row',
      // The Tab stop's row stays mounted on its element, so focus and its key survive scrolling it away.
      pin: stop,
      row: (row) => {
        let content: { readonly el: HTMLElement; readonly view: EventContent<R> } | null = null;
        const release = (): void => {
          content?.view.destroy();
          content = null;
        };
        return {
          update({ day, occ, text }, i) {
            row.setAttribute('role', 'listitem');
            row.setAttribute('aria-posinset', String(i + 1));
            row.setAttribute('aria-setsize', String(rows.length));
            row.style.height = `${AGENDA_ROW_PX}px`;
            if (!occ) {
              release();
              if (text === undefined) row.dataset.day = '';
              else delete row.dataset.day;
              delete row.dataset.key;
              delete row.dataset.nav;
              // A recycled row that held a selected event must not keep its mark.
              row.removeAttribute('data-selected');
              row.removeAttribute('tabindex');
              row.replaceChildren(el('span', undefined, text ?? fmt.dayFull(day)));
              return;
            }
            delete row.dataset.day;
            row.dataset.key = keyOf(occ);
            row.dataset.nav = `${keyOf(occ)}/d${day}`;
            row.tabIndex = i === agendaStop.row ? 0 : -1;
            const multi = midnight(occ.end - 1) > midnight(occ.start);
            const span = occ.allDay ? msgs.allDay : midnight(occ.start) < day ? msgs.until(fmt.time(occ.end)) : msgs.period(fmt.time(occ.start), fmt.time(occ.end));
            const whenEl = el('span', 'fs-sched-when', multi && occ.allDay ? msgs.ends(fmt.dayShort(occ.end - DAY)) : span);
            const factory = options.eventContent;
            if (!factory) row.replaceChildren(whenEl, el('span', undefined, titleOf(occ)));
            else {
              const ctx = contentContext(occ, 'agenda');
              if (content) content.view.update(ctx);
              else {
                const host = el('span');
                content = { el: host, view: factory(host, ctx) };
              }
              row.replaceChildren(whenEl, content.el);
            }
            nameOf.set(row, eventLabel(occ));
            markSelected(row, occ.id);
          },
          destroy: release,
        };
      },
    });
    list.element.setAttribute('role', 'list');
    list.element.setAttribute('aria-labelledby', titleEl.id);
    list.element.setAttribute('aria-describedby', help.id);
    list.element.addEventListener('click', (e) => {
      const occ = occOf((e.target as Element).closest('.fs-sched-agenda-row'));
      if (occ && gesture.kind === 'none') openEditor(occ);
    });
    agendaList = list;
    // The list is the Tab stop only while it has no event row.
    list.element.tabIndex = stop < 0 ? 0 : -1;
    const keep = agendaKeep;
    agendaKeep = null;
    if (keep?.from === range.from) {
      list.element.scrollTop = keep.top;
      list.element.dispatchEvent(new Event('scroll'));
    }
    dayRows = [];
    timeCols = [];
    return host;
  }

  const agendaRow = (i: number): HTMLElement | null => agendaList?.element.querySelector<HTMLElement>(`.fs-sched-agenda-row:not([hidden])[aria-posinset="${i + 1}"]`) ?? null;

  /** Focuses agenda row `i`, scrolling it into the list first when it is not drawn. */
  function focusAgenda(i: number): void {
    if (!agendaRow(i)) agendaList?.scrollToIndex(i);
    agendaRow(i)?.focus();
  }

  /** The resource columns and the width of the name with them; the day timeline's rows are days, which have none. */
  let lead = NAME_PX;
  const resourceColumns = (res?.columns ?? []).map((c): ResourceColumn => {
    const width = c.width !== undefined && Number.isFinite(c.width) && c.width > 0 ? c.width : RESOURCE_COL_PX;
    const x = lead;
    lead += width;
    return {
      header: c.header,
      x,
      width,
      text: (key) => {
        const u = key === null ? undefined : res!.records.get(key);
        return u === undefined ? '' : c.text(u);
      },
    };
  });
  const leadPx = (): number => (isTimeline(view) ? lead : NAME_PX);
  /**
   * Draws `resourceContent` for resource `key` beside `name`, which then only holds the accessible name; undefined, and the
   * name stays what shows, without the option and for "Unassigned".
   */
  const resourceBox = (name: HTMLElement, key: Id | null, surface: 'timeline' | 'units'): { readonly el: HTMLElement; readonly view: SchedulerResourceContent<U>; } | undefined => {
    const ctx = resourceContext(key, surface);
    name.classList.toggle('fs-sched-sr', ctx !== undefined);
    if (!ctx) return undefined;
    const box = el('span');
    box.setAttribute('aria-hidden', 'true');
    return { el: box, view: options.resourceContent!(box, ctx) };
  };
  const resourceContext = (key: Id | null, surface: 'timeline' | 'units'): SchedulerResourceContext<U> | undefined => {
    const resource = key === null || !options.resourceContent ? undefined : res?.records.get(key);
    return resource === undefined ? undefined : { resource, id: key!, surface };
  };

  /** The header rows of the lane view, the width of its time axis, `span` ms long, and the zoom that gives it. */
  const laneZoom = (span: number): { readonly width: number; readonly zoom: ZoomLevel } => {
    const { rows, minCellPx } = laneCells(view, range, options.resourcePeriod);
    const days = span / DAY;
    const fitted = fitZoom(view, rows, minCellPx, days, main.clientWidth - leadPx() - SCROLLBAR_PX);
    const width = Math.round(fitted.pxPerDay * days);
    return { width, zoom: { ...fitted, pxPerDay: width / days } };
  };
  /**
   * The agenda's or resource timeline's list element, or the scrolling units view grid, the Tab stop while no drawn row or
   * column holds it. Read through a call, as `render` replaces it in calls that type narrowing does not see.
   */
  const listEl = (): HTMLElement | undefined => (agendaList ?? laneList)?.element ?? (unitCols?.wide ? (main.querySelector<HTMLElement>('.fs-sched-tg') ?? undefined) : undefined);
  /** How a gesture on `o` snaps in the resource timeline: all-day events by whole days, as in the time grid's all-day row. */
  const laneSurface = (o: Occurrence): Surface => (o.allDay ? 'days' : (timeline as Timeline).surface);
  const laneCell = (row: number): HTMLElement | null => laneList?.element.querySelector<HTMLElement>(`.fs-sched-lrow:not([hidden]) > .fs-sched-lane[data-row="${row}"]`) ?? null;
  /** Start of row `row`'s axis: the range start, or the row's day in the day timeline. */
  const rowFrom = (tl: Timeline, row: number): number => tl.days?.[row] ?? range.from;
  /** End of row `row`'s axis. */
  const rowTo = (tl: Timeline, row: number): number => (tl.days ? rowFrom(tl, row) + DAY : range.to);
  /** px of wall time `t` in row `row`. */
  const rowX = (tl: Timeline, row: number, t: number): number => tl.x(t - rowFrom(tl, row) + range.from);
  /** The slot's span: one snap step, or its whole day in the timeline by days. */
  const laneSlotSpan = (tl: Timeline): [number, number] => (tl.surface === 'time' ? [slotAt, slotAt + snap * MINUTE] : [midnight(slotAt), midnight(slotAt) + DAY]);

  /** Scrolls the resource timeline so `row` is in view and draws the rows then in view at once. */
  function revealRow(row: number): void {
    const g = laneList?.element;
    if (!g || !timeline) return;
    const top = itemStart(timeline.axis, row);
    const bottom = itemStart(timeline.axis, row + 1);
    const height = g.clientHeight - timeline.top;
    if (top >= g.scrollTop && bottom <= g.scrollTop + height) return;
    g.scrollTop = top < g.scrollTop ? top : bottom - height;
    // The list redraws on scroll events, which come a frame later.
    g.dispatchEvent(new Event('scroll'));
  }

  /** One Tab stop in the resource timeline: the grid itself while the row holding the Tab stop is not drawn. */
  function syncLaneTab(): void {
    if (!laneList) return;
    const { start, end } = laneList.mounted;
    const row = tabStop === 'slot' ? slotRow : tabRow;
    laneList.element.tabIndex = row >= start && row < end ? -1 : 0;
  }

  function styleLaneSlot(tl: Timeline, b: HTMLElement): void {
    const [s, e] = laneSlotSpan(tl);
    const x = rowX(tl, slotRow, s);
    b.style.cssText = `inset-inline-start:${x}px;width:${rowX(tl, slotRow, e) - x}px;top:0;height:100%`;
    b.setAttribute('aria-label', msgs.slot(when(s, e, tl.surface === 'days'), tl.days ? undefined : tl.rows[slotRow]?.name));
  }

  /** Puts the time slot at `at` in `row` of the resource timeline and returns it. */
  function placeLaneSlot(row: number, at: number): HTMLElement {
    const b = slotEl as HTMLElement;
    slotRow = row;
    slotAt = at;
    revealRow(row);
    styleLaneSlot(timeline as Timeline, b);
    laneCell(row)?.append(b);
    return b;
  }

  /** Keyboard targets of a resource timeline row, by x and lane. */
  function laneNav(row: number): readonly LaneNav[] {
    const tl = timeline as Timeline;
    let list = tl.nav[row];
    if (!list) {
      const r = tl.layout[row];
      const items = (r?.items ?? []).map((i) => ({ id: `${keyOf(i.occurrence)}/r${row}`, x: i.x, lane: i.lane }));
      const mores = (r?.more ?? []).map((m) => ({ id: `more/${row}/${m.x}`, x: m.x, lane: maxLanes }));
      list = [...items, ...mores].sort((a, b) => a.x - b.x || a.lane - b.lane);
      tl.nav[row] = list;
    }
    return list;
  }

  /** Focuses target `id` of resource timeline row `row`; false when the row has none. */
  function focusLane(row: number, id: string): boolean {
    revealRow(row);
    const t = laneCell(row)?.querySelector<HTMLElement>(`[data-nav="${CSS.escape(id)}"]`);
    t?.focus();
    return !!t;
  }

  /** The units view's columns: the resource rows, each shaded on the day's hour cells as its `resource-day` row is. */
  function unitLines(): ReturnType<typeof resourceLines> {
    return resourceLines((cal) => columnShade(cal, range.from, hours, hh, { unit: 'hour' }));
  }

  /**
   * The `units-period` view's columns: each resource row of `resourceLines` on each shown day, in the order
   * `unitsPeriod` asks for, with the header rows over them.
   */
  function unitDays(occs: readonly Occurrence[]): ReturnType<typeof resourceLines> {
    const { order, hideEmpty } = options.unitsPeriod!;
    const all = resourceLines();
    const days: { readonly day: number; readonly short: string; readonly head: HeadText }[] = [];
    for (let day: number = range.from; day < range.to; day += DAY) if (shown(day)) days.push({ day, short: fmt.dayShort(day), head: { text: fmt.dayHead(day), label: fmt.dayFull(day), today: day === midnight(now()) } });
    /** The shown days `o` covers any time of, by their place in `days`. */
    const daysOf = ([from, to]: readonly [number, number]): number[] => days.flatMap(({ day }, i) => (from < day + DAY && (to > day || from >= day) ? i : []));
    /** The group each row is in: the nearest row above it with others under it, itself for such a row, -1 for none. */
    const groupOfRow: number[] = [];
    all.rows.forEach((r, i) => groupOfRow.push(!r.group ? -1 : r.group.children ? i : r.group.level ? all.rows.findLastIndex((p, j) => j < i && p.group!.level < r.group!.level) : -1));
    const used = new Set(hideEmpty ? occs.flatMap((o) => (daysOf([o.start, o.end]).length ? all.rowsOf(o) : [])) : all.rows.keys());
    const kept = used.size ? [...used].sort((a, b) => a - b) : [0];
    const place = new Map(kept.map((row, i) => [row, i]));
    const byResource = order === 'resource';
    jump = byResource ? days.length : kept.length;
    const shades = new Map<WorkCalendar, Map<number, readonly TickCell[]>>();
    const shadeOn = (cal: WorkCalendar | undefined, day: number): readonly TickCell[] => {
      if (!cal) return [];
      const own = shades.get(cal) ?? new Map<number, readonly TickCell[]>();
      shades.set(cal, own);
      const cells = own.get(day) ?? columnShade(cal, day, hours, hh, { unit: 'hour' });
      own.set(day, cells);
      return cells;
    };
    const rows: LaneRow[] = [];
    const tops: UnitHead[] = [];
    const groups: UnitHead[] = [];
    /** Adds a column to the last head of `row`, or starts a new one. */
    const over = (row: UnitHead[], same: boolean, head: () => HeadText & { readonly key?: Id | null }): void => {
      const last = row.at(-1);
      if (last && same) row[row.length - 1] = { ...last, to: rows.length + 1 };
      else row.push({ ...head(), from: rows.length, to: rows.length + 1 });
    };
    let lastGroup: number | undefined;
    const add = (r: number, { day, short, head }: (typeof days)[number], first: boolean): void => {
      const row = all.rows[r]!;
      over(tops, !first, () => (byResource ? { text: row.name, key: row.key } : { ...head, text: short }));
      const g = groupOfRow[r]!;
      over(groups, g === lastGroup && (byResource || !first), () => ({ text: all.rows[g]?.name ?? '' }));
      lastGroup = g;
      const label = byResource ? `${head.label}, ${row.name}` : `${row.name}, ${head.label}`;
      rows.push({
        key: row.key,
        name: row.name,
        // Read when the column is drawn.
        get shade() {
          return shadeOn(row.calendar, day);
        },
        ...(row.free && { free: row.free }),
        day,
        first,
        head: byResource ? { ...head, label } : { text: row.name, label },
      });
    };
    if (byResource) for (const r of kept) days.forEach((d, i) => add(r, d, i === 0));
    else for (const d of days) kept.forEach((r, i) => add(r, d, i === 0));
    heads = !groupOfRow.some((g) => g >= 0) ? [tops] : byResource ? [groups, tops] : [tops, groups];
    return {
      rows,
      rowsOf: (o) => daysOf(heldSpan(o)).flatMap((d) => all.rowsOf(o).flatMap((r) => (place.has(r) ? (byResource ? place.get(r)! * days.length + d : d * kept.length + place.get(r)!) : []))),
    };
  }

  /**
   * "Unassigned", then the resources in order: the resource timeline's rows and the units view's columns. `rowsOf` gives
   * the ones an event is drawn in, one per resource it is assigned to, else "Unassigned". `shade` gives a calendar's
   * non-working cells, once per calendar. With `folds` the rows under a folded parent are left out, and an event of
   * those alone is in no row.
   */
  function resourceLines(shade: (cal: WorkCalendar) => readonly TickCell[] = () => [], folds = false): { rows: LaneRow[]; rowsOf: (o: Occurrence) => readonly number[] } {
    const shades = new Map<WorkCalendar, readonly TickCell[]>();
    const shadeOf = (cal: WorkCalendar | undefined): readonly TickCell[] => {
      if (!cal) return [];
      let cells = shades.get(cal);
      if (!cells) shades.set(cal, (cells = shade(cal)));
      return cells;
    };
    const rows: LaneRow[] = [{ key: null, name: msgs.unassigned, shade: shadeOf(calendar), calendar }];
    const rowOf = new Map<Id, number>();
    const booked = res?.slots ? bookings(range) : undefined;
    const shown: Span = { start: (range.from / MINUTE) as Minute, end: (range.to / MINUTE) as Minute };
    /** The rows of the parents an event counts in, by the resource it is assigned to. */
    const countedIn = new Map<Id, RowGroup[]>();
    if (res) {
      const nodes = treeOf();
      const kids = new Map<Id, number>();
      for (const n of nodes) if (n.above.length) kids.set(n.above[0]!, (kids.get(n.above[0]!) ?? 0) + 1);
      const groups = new Map<Id, RowGroup>();
      for (const { id, level, above } of nodes) {
        const group: RowGroup | undefined = res.parent && { level, children: kids.get(id) ?? 0, collapsed: folds && collapsed.has(id), events: [] };
        if (group) {
          groups.set(id, group);
          countedIn.set(id, [group, ...above.map((a) => groups.get(a)!)].filter((g) => g.children > 0));
        }
        if (folds && above.some((a) => collapsed.has(a))) continue;
        const u = res.records.get(id) as U;
        const cal = resourceCalendar(u);
        const free = booked && ((): readonly Span[] => freeRuns(booked.get(id) ?? [], cal ?? ALWAYS, res.capacity?.(u) ?? 1, res.need ?? 1, shown));
        rowOf.set(id, rows.push({ key: id, name: res.name(u), shade: shadeOf(cal), calendar: cal, ...(free && { free }), ...(group && { group }) }) - 1);
      }
    }
    const unassigned = [0];
    return {
      rows,
      rowsOf(o) {
        const r = store.get(o.id);
        const keys = r === undefined || !laneField ? [] : laneField.read(r);
        const at = keys.flatMap((k) => rowOf.get(k) ?? []);
        if (!countedIn.size) return at.length ? at : unassigned;
        const groups = new Set(keys.flatMap((k) => countedIn.get(k) ?? []));
        for (const g of groups) g.events.push(o);
        return at.length || keys.some((k) => countedIn.has(k)) ? at : unassigned;
      },
    };
  }

  /** The folded parents. */
  let collapsed: ReadonlySet<Id> = new Set(options.collapsed?.ids);
  const collapsedRows = (): CollapsedRows => ({ ids: [...collapsed] });
  /** The resources in row order. */
  const treeOf = (): ReturnType<typeof resourceTree> => resourceTree(res!.records.ids().filter((id) => res!.records.get(id) !== undefined), (id) => res!.parent?.(res!.records.get(id) as U));

  /**
   * Draws the rows with only `next` folded. The Tab stop goes to the slot of `row`, or without one stays with its
   * resource, or goes to the group that now hides it; focus that was in the timeline goes along.
   */
  function foldTo(next: ReadonlySet<Id>, row?: Id): void {
    collapsed = next;
    if (!res?.parent || !isTimeline(view) || view === 'day-timeline') return;
    cancelGesture(false);
    const focused = laneList?.element.contains(activeIn(root)) ?? false;
    // The rows move, so what held the Tab stop by its row number is told again by its resource.
    const held = timeline?.rows[tabStop === 'slot' ? slotRow : tabRow]?.key;
    const key = row ?? treeOf().find((n) => n.id === held)?.above.filter((a) => next.has(a)).at(-1) ?? held;
    tabStop = 'slot';
    render();
    slotRow = Math.max(0, timeline?.rows.findIndex((r) => r.key === key) ?? 0);
    const slot = placeLaneSlot(slotRow, slotAt);
    if (focused) slot.focus({ preventScroll: true });
    syncLaneTab();
  }
  /** Folds or opens the rows under resource `id`. */
  function fold(id: Id, to: boolean, byUser: boolean): void {
    if (!res?.parent || collapsed.has(id) === to) return;
    const count = treeOf().filter((n) => n.above[0] === id).length;
    if (count === 0) return;
    const next = new Set(collapsed);
    if (to) next.add(id);
    else next.delete(id);
    foldTo(next, byUser ? id : undefined);
    if (!byUser) return;
    const u = res.records.get(id);
    announce(msgs.folded(u === undefined ? String(id) : res.name(u), to, count));
    options.onCollapsedChange?.(collapsedRows());
  }
  function setCollapsed(rows: Id | CollapsedRows, value?: boolean): void {
    if (typeof rows !== 'object') return fold(rows, value === true, false);
    const next = new Set(rows.ids);
    // By value: a wrapper hands back what `onCollapsedChange` reported.
    if (next.size !== collapsed.size || rows.ids.some((id) => !collapsed.has(id))) foldTo(next);
  }

  const fillsDays = (): boolean => res?.fillDays === true && isTimeline(view) && byDays(laneCells(view, range, options.resourcePeriod).rows.at(-1)!);

  /**
   * Resource timeline: one row per resource after an "Unassigned" row, virtualized; time across, by the
   * cells of `laneCells`. A grid of a row header and one cell per row, with the time grid's keyboard model turned on its side.
   * The day timeline is the same grid with a row per shown day of the week, each across its own day by hours:
   * an event has a part in each row it overlaps, and a move or resize there changes days, not resources.
   */
  function renderLanes(occs: readonly Occurrence[]): HTMLElement {
    const blocks = blockedSpans(range.from, range.to);
    const host = el('div');
    host.style.height = '100%';
    main.replaceChildren(host);
    const shownDays = view === 'day-timeline' ? Array.from({ length: (range.to - range.from) / DAY }, (_, i) => range.from + i * DAY).filter(shown) : null;
    const axis = shownDays ? DAY : range.to - range.from;
    const { width, zoom } = laneZoom(axis);
    const cell = zoom.rows.at(-1)!;
    const hours = !byDays(cell);
    const scale = timeScale({ start: (range.from / MINUTE) as Minute, end: ((range.from + axis) / MINUTE) as Minute, zoom, weekStart: rangeOptions.weekStart, ...(calendarSystem !== undefined && { calendarSystem }) });
    const x = (t: number): number => xOf(scale, (t / MINUTE) as Minute);
    const fit = { width, minWidth: MIN_BAR_PX, maxLanes };
    const one = [0];
    const { rows, rowsOf } = shownDays ? { rows: shownDays.map((d): LaneRow => ({ key: d, name: fmt.dayShort(d), shade: [] })), rowsOf: () => one } : resourceLines((cal) => nonWorkingRuns(scale, cal, 0, width, cell), true);
    const layout = shownDays
      // A day row takes an event by the time it holds, so a buffer reaching into the row draws its strip there.
      ? shownDays.map((d) => resourceRows(occs.filter((o) => { const [a, b] = heldSpan(o); return a < d + DAY && (b > d || a >= d); }), { ...fit, rows: 1, rowsOf, x: (t) => x(t - d + range.from) })[0] as ResourceRow)
      : resourceRows(occs, { ...fit, rows: rows.length, rowsOf, x, ...(fillsDays() && { fill: DAY }) });
    let need = 1;
    let more = false;
    for (const r of layout) {
      if (r.lanes > need) need = r.lanes;
      if (r.more.length) more = true;
    }
    const lanes = Math.min(need, maxLanes);
    const grouped = rows.some((r) => r.group);
    const headOf = (i: number): number => (rows[i]?.group?.children ? laneH : 0);
    const heightOf = (i: number): number => {
      const r = layout[i] as ResourceRow;
      const own = headOf(i);
      // A parent with no events of its own is the line of its totals alone.
      return own + Math.min(own && !r.items.length ? r.lanes : Math.max(1, r.lanes), maxLanes) * laneH + (r.more.length ? MORE_PX : 0) + 5;
    };
    const least = shownDays ? 0 : (res?.minRowHeight ?? 0);
    const heights = grouped ? measuredAxis(rows.map((_, i) => Math.max(least, heightOf(i)))) : fixedAxis(rows.length, Math.max(least, lanes * laneH + (more ? MORE_PX : 0) + 5));
    /** The cells of `u`, a week that starts before the range cut to it. */
    const cellsOf = (u: UnitStep, text: (from: number, to: number) => string): LaneTick[] =>
      cellsIn(scale, u, 0, width).map((c) => {
        const from = Math.max(c.start * MINUTE, range.from);
        const to = Math.min(c.end * MINUTE, range.from + axis);
        return { x: x(from), width: x(to) - x(from), from, to, text: text(from, to) };
      });
    const ticksAt = cellsOf(cell, (from, to) => fmt.cell(cell, from, to));
    const over = zoom.rows.length > 1 ? zoom.rows[0]! : undefined;
    const upper = over ? cellsOf(over, (from) => fmt.upper(over, from)) : [];
    const headPx = TICKS_PX * zoom.rows.length;
    const totalOf = res?.total?.bind(res) ?? ((records: readonly R[]): string => (records.length ? String(records.length) : ''));
    const tl: Timeline = {
      surface: hours ? 'time' : 'days',
      ticks: ticksAt,
      upper,
      top: headPx,
      columns: shownDays ? [] : resourceColumns,
      lead: leadPx(),
      scale,
      x,
      width,
      rows,
      layout,
      lanes,
      axis: heights,
      head: headOf,
      totals: (i) => {
        const g = rows[i]?.group;
        if (!g?.children) return [];
        return ticksAt.flatMap(({ x, width, from, to }) => {
          // A point event counts in the cell it starts in.
          const records = g.events.filter((o) => o.start < to && (o.end > from || o.start >= from)).flatMap((o) => store.get(o.id) ?? []);
          const text = totalOf(records, { from: from as WallTime, to: to as WallTime });
          return text ? [{ x, width, from, to, text }] : [];
        });
      },
      nav: [],
      days: shownDays,
      links: links?.lines,
    };
    timeline = tl;
    host.style.setProperty('--fs-sched-lw', `${tl.lead + width}px`);
    host.style.setProperty('--fs-sched-lead', `${tl.lead}px`);
    host.style.setProperty('--fs-sched-cw', `${ticksAt[0]!.width}px`);
    // Months and a cut week are not as wide as the others, so their lines are each placed.
    const lines = ticksAt.some((c) => Math.abs(c.width - ticksAt[0]!.width) > 0.5) ? `linear-gradient(${rtl ? 270 : 90}deg,${ticksAt.map((c) => `transparent ${c.x}px,var(--fs-sched-line) ${c.x}px ${c.x + 1}px,transparent ${c.x + 1}px`).join()})` : '';
    if (slotRow >= rows.length) slotRow = 0;
    if (!(slotAt >= range.from && slotAt < range.to)) {
      const today = midnight(now());
      slotAt = (today >= range.from && today < range.to ? today : range.from) + (hours ? Math.floor(((options.scrollHour ?? 7) * 60) / snap) * snap * MINUTE : 0);
    }
    if (shownDays) {
      const row = shownDays.indexOf(midnight(slotAt));
      slotRow = Math.max(0, row);
      if (row < 0) slotAt += (shownDays[0] as number) - midnight(slotAt);
    }
    if (tabStop !== 'slot' && !laneNav(tabRow).some((n) => n.id === tabStop)) tabStop = 'slot';
    const slot = el('button', 'fs-sched-slot');
    slot.type = 'button';
    slot.dataset.nav = 'slot';
    slot.tabIndex = tabStop === 'slot' ? 0 : -1;
    slotEl = slot;

    const columnCell = (c: ResourceColumn, role: string, text?: string): HTMLElement => {
      const cell = roleEl(role, 'fs-sched-rcell', text);
      cell.style.cssText = `width:${c.width}px;inset-inline-start:${c.x}px`;
      return cell;
    };
    const head = roleEl('row', 'fs-sched-lhead');
    head.setAttribute('aria-rowindex', '1');
    head.style.height = `${headPx}px`;
    const ticks = roleEl('columnheader', 'fs-sched-ticks');
    for (const c of ticksAt) {
      const t = el('div', 'fs-sched-tick', c.text);
      t.setAttribute('aria-hidden', 'true');
      t.style.cssText = `inset-inline-start:${c.x}px;width:${c.width}px${over ? `;top:${TICKS_PX}px` : ''}`;
      ticks.append(t);
    }
    for (const c of upper) {
      const t = el('div', 'fs-sched-tick fs-sched-up');
      t.setAttribute('aria-hidden', 'true');
      t.style.cssText = `inset-inline-start:${c.x}px;width:${c.width}px`;
      t.append(el('span', undefined, c.text));
      ticks.append(t);
    }
    ticks.append(el('span', 'fs-sched-sr', fmt.title(view, range)));
    head.append(roleEl('columnheader', 'fs-sched-rname', shownDays ? msgs.view('day') : msgs.resource), ...tl.columns.map((c) => columnCell(c, 'columnheader', c.header)), ticks);

    const rowView = (rowEl: HTMLElement): RowView<LaneRow> => {
      let own: EventContent<R>[] = [];
      const release = (): void => {
        for (const c of own) c.destroy();
        own = [];
      };
      let drawnName: ReturnType<typeof resourceBox>;
      rowEl.setAttribute('role', 'row');
      const name = roleEl('rowheader', 'fs-sched-rname');
      const nameText = name.appendChild(el('span'));
      nameText.dir = 'auto';
      let shownId: Id | null = null;
      const foldButton = grouped ? button('', () => shownId !== null && fold(shownId, !collapsed.has(shownId), true)) : null;
      if (foldButton) {
        foldButton.className = 'fs-sched-fold';
        // Minus and Plus do it from the row's own Tab stop.
        foldButton.tabIndex = -1;
        foldButton.append(icon(root, 'chevron-down', options.icons));
      }
      const lane = gridcell('fs-sched-lane');
      if (lines) lane.style.background = lines;
      const cells = tl.columns.map((c) => columnCell(c, 'gridcell'));
      rowEl.append(name, ...cells, lane);
      return {
        update(row, i) {
          // Set aside while the old row goes: removing the focused element fires a focusout that would cancel a keyboard move.
          const kept = gesture;
          gesture = NONE;
          const focused = rowEl.contains(activeIn(rowEl));
          release();
          rowEl.setAttribute('aria-rowindex', String(i + 2));
          nameText.textContent = row.name;
          const ctx = shownDays ? undefined : resourceContext(row.key as Id | null, 'timeline');
          if (ctx && drawnName) drawnName.view.update(ctx);
          else {
            drawnName?.view.destroy();
            drawnName?.el.remove();
            drawnName = shownDays ? undefined : resourceBox(nameText, row.key as Id | null, 'timeline');
            if (drawnName) name.append(drawnName.el);
          }
          const label = drawnName ? [drawnName.el, nameText] : [nameText];
          cells.forEach((c, k) => void (c.textContent = tl.columns[k]!.text(row.key as Id | null)));
          lane.dataset.row = String(i);
          const nodes: Element[] = [];
          const top = 2 + tl.head(i);
          const { group } = row;
          if (foldButton) {
            shownId = row.key;
            const parent = group !== undefined && group.children > 0;
            rowEl.setAttribute('aria-level', String((group?.level ?? 0) + 1));
            rowEl.toggleAttribute('data-parent', parent);
            name.style.paddingInlineStart = `${8 + (group?.level ?? 0) * INDENT_PX + (parent ? 0 : FOLD_PX)}px`;
            if (parent) {
              rowEl.setAttribute('aria-expanded', String(!group.collapsed));
              foldButton.setAttribute('aria-expanded', String(!group.collapsed));
              // The button holds the name, so a press on either folds, and the row header reads the name once.
              foldButton.append(...label);
              name.replaceChildren(foldButton);
            } else {
              rowEl.removeAttribute('aria-expanded');
              name.replaceChildren(...label);
            }
          }
          for (const t of tl.totals(i)) {
            const box = el('div', 'fs-sched-total');
            box.style.cssText = `inset-inline-start:${t.x}px;width:${t.width}px;height:${laneH}px;line-height:${laneH}px`;
            const seen = el('span', undefined, t.text);
            seen.setAttribute('aria-hidden', 'true');
            box.append(seen, el('span', 'fs-sched-sr', msgs.total(when(t.from, t.to, !hours), t.text)));
            nodes.push(box);
          }
          for (const c of row.shade) nodes.push(shadeEl(`inset-inline-start:${c.x}px;width:${c.width}px`));
          for (const f of row.free?.() ?? []) nodes.push(shadeEl(`inset-inline-start:${x(f.start * MINUTE)}px;width:${x(f.end * MINUTE) - x(f.start * MINUTE)}px`, 'fs-sched-free'));
          for (const s of blocks) {
            const a = Math.max(s.from, rowFrom(tl, i));
            const b = Math.min(s.to, rowTo(tl, i));
            if (b > a) nodes.push(shadeEl(`inset-inline-start:${rowX(tl, i, a)}px;width:${rowX(tl, i, b) - rowX(tl, i, a)}px`, 'fs-sched-blocked'));
          }
          const r = layout[i] as ResourceRow;
          const from = rowFrom(tl, i);
          const crossing = links?.row(i);
          if (crossing) nodes.push(crossing);
          for (const b of r.buffers ?? []) nodes.push(bufferEl(b.occurrence, `inset-inline-start:${b.x}px;top:${top + b.lane * laneH}px;width:${b.width}px;height:${laneH - 2}px`));
          for (const item of r.items) {
            const o = item.occurrence;
            const before = o.start < from;
            const after = o.end > rowTo(tl, i);
            const style = `inset-inline-start:${item.x}px;top:${top + item.lane * laneH}px;width:${item.width}px;height:${laneH - 2}px`;
            const label = !shownDays ? `${eventLabel(o)}, ${row.name}` : before || after ? `${eventLabel(o)}, ${msgs.continues(fmt.dayLong(from), before, after)}` : eventLabel(o);
            const linked = links?.describe(o.id);
            const b = eventButton(o, 'timeline', style, [o.allDay || (shownDays && before) ? titleOf(o) : `${fmt.time(o.start)} ${titleOf(o)}`], own, linked ? `${label}, ${linked}` : label);
            if (item.width < MIN_TEXT_PX) {
              b.dataset.bare = '';
              // With `tooltip` the app's box names a bare event; the two must not show at once.
              if (!options.tooltip) b.title = label;
            }
            // Only a part holding the event's own start or end has its handle.
            if (before) b.dataset.before = '';
            else if (!o.single) b.append(resizeHandle('start'));
            if (after) b.dataset.after = '';
            else if (!o.single) b.append(resizeHandle('end'));
            b.dataset.nav = `${keyOf(o)}/r${i}`;
            b.dataset.row = String(i);
            if (b.dataset.nav === tabStop) b.tabIndex = 0;
            nodes.push(b);
          }
          for (const m of r.more) {
            const n = m.items.length;
            const span = `${row.name}, ${when(Math.min(...m.items.map((o) => o.start)), Math.max(...m.items.map((o) => o.end)), false)}`;
            const b = button(`+${n}`, () => openList(b, span, m.items, tl.surface, shownDays ? undefined : i), msgs.moreEvents(n, span));
            b.className = 'fs-sched-overflow';
            b.dataset.nav = `more/${i}/${m.x}`;
            b.tabIndex = b.dataset.nav === tabStop ? 0 : -1;
            b.setAttribute('aria-haspopup', 'dialog');
            b.style.cssText = `inset-inline-start:${m.x}px;top:${top + lanes * laneH}px;width:${m.width}px;height:${MORE_PX - 2}px`;
            for (const o of m.items) hiddenIn.set(keyOf(o), b);
            nodes.push(b);
          }
          if (i === slotRow) {
            styleLaneSlot(tl, slot);
            nodes.push(slot);
          }
          lane.replaceChildren(...nodes);
          gesture = kept;
          if (focused) laneList?.element.focus({ preventScroll: true });
          if (gesture.kind !== 'none') drawGhost(gesture);
          syncLaneTab();
        },
        destroy() {
          release();
          drawnName?.view.destroy();
        },
      };
    };
    const list = createVirtualList<LaneRow>(host, { count: rows.length, rowHeight: grouped ? (i) => rowPx(tl, i) : rowPx(tl, 0), item: (i) => rows[i] as LaneRow, rowClass: 'fs-sched-lrow', row: rowView });
    const grid = list.element;
    grid.firstElementChild?.setAttribute('role', 'rowgroup');
    grid.prepend(head);
    grid.setAttribute('role', grouped ? 'treegrid' : 'grid');
    // A target focused under the sticky row headers or the sticky scale scrolls out beside them. A margin on the targets
    // and not a padding on the grid: a fold button is in the sticky part, and a padding scrolls the grid to its start.
    grid.style.setProperty('--fs-sched-headh', `${headPx}px`);
    grid.setAttribute('aria-labelledby', titleEl.id);
    grid.setAttribute('aria-describedby', help.id);
    grid.setAttribute('aria-rowcount', String(rows.length + 1));
    grid.setAttribute('aria-colcount', String(2 + tl.columns.length));
    laneList = list;
    // After the list's own scroll handler: a row it hid without reuse may hold focus or the Tab stop.
    grid.addEventListener('scroll', () => {
      if (activeIn(grid)?.closest('.fs-sched-lrow[hidden]')) grid.focus({ preventScroll: true });
      syncLaneTab();
      links?.place();
    });
    if (laneScroll) {
      grid.scrollTop = laneScroll.top;
      grid.scrollLeft = laneScroll.left;
      grid.dispatchEvent(new Event('scroll'));
    }
    syncLaneTab();
    dayRows = [];
    timeCols = [];
    navDays = [];
    return host;
  }

  function releaseContents(): void {
    const drawn = contents;
    contents = [];
    for (const c of drawn) c.destroy();
    scroll?.clear();
  }

  /** The element now standing for the occurrence `key`: its drawn event, or the "+K" holding it. */
  const drawnAs = (key: string): HTMLElement | undefined => {
    const more = hiddenIn.get(key);
    // The virtual list hides rows it has no use for, with their old content.
    const drawn = [...main.querySelectorAll<HTMLElement>(`.fs-sched-ev[data-key="${CSS.escape(key)}"]`)].find((e) => !e.closest('[hidden]'));
    return drawn ?? (more?.isConnected && !more.closest('[hidden]') ? more : undefined);
  };

  /** Where the event of `key` is drawn after its start changed: the occurrence of the same record nearest the old start. */
  const restarted = (key: string): HTMLElement | undefined => {
    const at = key.lastIndexOf('@');
    const id = key.slice(0, at);
    const start = Number(key.slice(at + 1));
    const [near] = [...byKey.values()].filter((o) => String(o.id) === id).sort((x, y) => Math.abs(x.start - start) - Math.abs(y.start - start));
    return near && drawnAs(keyOf(near));
  };

  /** The title, and the buttons that go back and on from it. */
  function titleBar(): void {
    titleEl.textContent = fmt.title(view, shownRange());
    const inWeeks = view === 'month' ? monthWeeks : undefined;
    prevButton.setAttribute('aria-label', inWeeks === undefined ? msgs.previous(view, rangeOptions.agendaDays) : msgs.weeks(inWeeks, 'previous'));
    nextButton.setAttribute('aria-label', inWeeks === undefined ? msgs.next(view, rangeOptions.agendaDays) : msgs.weeks(inWeeks, 'next'));
    // aria-disabled, not disabled, so a button pressed to the end keeps the focus.
    for (const [b, dir] of [[prevButton, -1], [nextButton, 1]] as const) {
      if (stepDate(view, date, dir, rangeOptions) === date) b.setAttribute('aria-disabled', 'true');
      else b.removeAttribute('aria-disabled');
    }
  }

  function render(): void {
    if (destroyed) return;
    // Set aside while the old grid goes: removing the focused element fires a focusout that would cancel it.
    const kept = gesture;
    gesture = NONE;
    // The pane of weeks that scroll stays, and a drag goes on scrolling it.
    if (!(scrolls() && kept.kind === 'drag')) endScroll();
    const active = activeIn(main) as HTMLElement | null;
    // The grid of weeks that scroll stays, and with it the focus it keeps for a week that is not drawn.
    const was = active && active !== weeksGrid && main.contains(active) ? { day: active.classList.contains('fs-sched-mday'), nav: active.dataset.nav, key: active.dataset.key, grid: active === listEl() } : null;
    focusIn = was !== null;
    const old = main.querySelector<HTMLElement>('.fs-sched-tg');
    if (old?.clientHeight && keepScroll !== null) keepScroll = old.scrollTop;
    keepLeft = old?.scrollLeft ?? 0;
    agendaKeep = agendaList && { from: agendaStop.from, top: agendaList.element.scrollTop };
    agendaList?.destroy();
    agendaList = null;
    boxKeep = dayLists.length ? { from: range.from, tops: dayLists.map((l) => l?.element.scrollTop ?? 0) } : null;
    for (const l of dayLists) l?.destroy();
    dayLists = [];
    if (view !== 'grid') dropGrid();
    if (laneList) {
      laneScroll = { top: laneList.element.scrollTop, left: laneList.element.scrollLeft };
      laneList.destroy();
      laneList = null;
    }
    const rowsBefore = lines();
    timeline = null;
    units = null;
    heads = [];
    jump = 0;
    unitCols = null;
    releaseContents();
    hiddenIn = new Map();
    range = viewRange(view, date, rangeOptions);
    if (scrolls()) {
      if (!weeksGrid) {
        weeksGrid = monthFrame();
        // Only the weeks near the view are rows, of a number that is not known.
        weeksGrid.setAttribute('aria-rowcount', '-1');
        weeksGrid.append(scroll!.element);
      }
      if (weeksGrid.parentNode !== main) main.replaceChildren(weeksGrid);
      scroll!.measure();
      range = scroll!.window();
    }
    titleBar();
    for (const b of viewButtons) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    // A view that draws strips is also given the events the window holds through a buffer alone. They have no box of
    // their own, so they stay out of `occs`, and with it out of `byKey`, the counts, the lists and the day cells.
    const held = buffered && drawsBuffers(view);
    const all = eventOccurrences(source, range, { held });
    const list = hiddenGroups.size || member || filter ? all.filter(shows) : all;
    const occs = held ? list.filter((o) => inWindow(o, range)) : list;
    byKey = new Map(occs.map((o) => [keyOf(o), o]));
    if (home) home = { ...home, byKey: new Map(eventsIn(home.range).map((o) => [keyOf(o), o])) };
    help.textContent = msgs.help(view === 'week-agenda' ? 'month' : view === 'month' || view === 'year' || view === 'agenda' || view === 'units' || view === 'units-period' || view === 'day-timeline' ? view : view === 'month-list' ? 'agenda' : isTimeline(view) ? 'timeline' : 'time', snap, creates) + (scrolls() ? ` ${msgs.monthScrollKeys}` : '') + (res?.parent && isTimeline(view) && view !== 'day-timeline' ? ` ${msgs.foldKeys}` : '') + (links && (isTimeline(view) || view === 'day-timeline') ? ` ${links.help()}` : '');
    const content = scrolls() ? renderWeeks(occs) : view === 'month' ? renderMonth(occs) : view === 'week-agenda' ? renderWeekAgenda(occs) : view === 'year' ? renderYear(occs) : view === 'agenda' ? renderAgenda(occs) : view === 'month-list' ? renderMonthList(occs) : view === 'grid' ? renderGrid(occs) : isTimeline(view) || view === 'day-timeline' ? renderLanes(list) : renderTimeGrid(list, (range.to - range.from) / DAY);
    if (content.parentNode !== main) main.replaceChildren(content);
    ghosts = [];
    if (content.classList.contains('fs-sched-tg')) {
      scrollGrid(content);
    } else {
      keepScroll = null;
    }
    gesture = kept;
    const occ = heldOcc(kept);
    // A gesture keeps row indices; a resource list that changed under it would point them at other resources.
    const rows = kept.kind === 'keys' ? (kept.lane ? [kept.lane.from, kept.lane.to] : []) : kept.kind === 'none' || kept.target.row === undefined ? [] : [kept.target.row, ...(kept.kind === 'drag' && kept.state.kind === 'dragging' && kept.state.preview.kind === 'item' ? [kept.state.preview.row] : [])];
    const rowsMoved = rows.some((r) => rowsBefore?.[r]?.key !== lines()?.[r]?.key || rowsBefore?.[r]?.day !== lines()?.[r]?.day);
    // The key holds the start, so a start change from elsewhere cancels; other changes reach the gesture.
    const drawn = occ && (byKey.get(keyOf(occ)) ?? home?.byKey.get(keyOf(occ)));
    if ((occ && !drawn) || rowsMoved) cancelGesture(true);
    else drawGhost((gesture = drawn ? holding(kept, drawn) : kept));
    if (was && !refocus) {
      // Focus goes back to the same target; for an event (the held one first) to wherever it is drawn now or the "+K" holding it.
      const key = occ && gesture.kind !== 'none' ? keyOf(occ) : was.key;
      const q = (selector: string) => main.querySelector<HTMLElement>(selector);
      const same = was.day ? q('.fs-sched-mday[tabindex="0"]') : was.nav === 'slot' ? (slotEl?.isConnected ? slotEl : null) : was.nav !== undefined && (key === undefined || was.nav.startsWith(`${key}/`)) ? q(`[data-nav="${CSS.escape(was.nav)}"]`) : null;
      const drawnNow = key === undefined ? undefined : drawnAs(key);
      const next = (was.grid && listEl()) || same || drawnNow || (key !== undefined && !home && restarted(key)) || q('[data-nav][tabindex="0"]') || listEl();
      // The same target sits where it was under the restored scroll, which a scroll into view would undo, as for a pinned agenda row scrolled away.
      // An event whose time changed or that went leaves the scroll alone too: an undo or someone else's edit is no reason to jump.
      next?.focus({ preventScroll: next !== drawnNow || next === same });
    }
    if (refocus) {
      const wanted = refocus;
      refocus = null;
      let row = refocusRow;
      refocusRow = null;
      // The write may have changed which resources have a column (`hideEmpty`), so the column is found again.
      const was = jump && row !== null ? rowsBefore?.[row] : undefined;
      if (was) row = lines()?.findIndex((u) => u.key === was.key && u.day === was.day) ?? null;
      focusDrawn(wanted, row);
    }
    links?.drawn();
    tip?.sync();
  }

  /** Focuses the first drawn event `wanted` accepts, in lane `row`, or the "+K" holding it; else the Tab stop. */
  function focusDrawn(wanted: (o: Occurrence) => boolean, row: number | null): void {
    if (view === 'month-list') {
      // The list goes with an event just written to another day of the month.
      const o = [...byKey.values()].find(wanted);
      if (o && !inWindow(o, rowsRange()) && midnight(o.start) !== midnight(date)) {
        refocus = wanted;
        navigate(o.start, view, true);
        return;
      }
    }
    if (timeline && row !== null) revealRow(row);
    if (row !== null) unitCols?.reveal(row);
    const scope = (timeline && row !== null && laneCell(row)) || main;
    const hit =
      [...scope.querySelectorAll<HTMLElement>(units && row !== null ? `.fs-sched-ev[data-row="${row}"]` : '.fs-sched-ev')].find((b) => {
        const o = byKey.get(b.dataset.key ?? '');
        return o !== undefined && wanted(o);
      }) ??
      [...hiddenIn].find(([k]) => {
        const o = byKey.get(k);
        return o !== undefined && wanted(o);
      })?.[1];
    (hit ?? main.querySelector<HTMLElement>('[data-nav][tabindex="0"]') ?? listEl())?.focus();
  }

  // Gestures.

  const occOf = (b: Element | null): Occurrence | undefined => byKey.get((b as HTMLElement | null)?.dataset.key ?? '');
  const heldOcc = (g: Gesture): Occurrence | null =>
    g.kind === 'keys' ? g.occ : g.kind === 'none' || g.target.kind === 'create' ? null : g.target.occ;

  /** The minute coordinate under a pointer: day and time in the time grid, the day in a day row. */
  function pointAt(target: Target, x: number, y: number): number {
    if (timeline && laneList) {
      // The header's time axis, which scrolls across with the rows.
      const axis = (laneList.element.querySelector('.fs-sched-ticks') as HTMLElement).getBoundingClientRect();
      const m = rowFrom(timeline, rowAt(y)) / MINUTE + clamp(inlineX(axis, x), 0, timeline.width) / timeline.scale.pxPerMinute;
      return target.surface === 'days' ? Math.floor(m / 1440) * 1440 : m;
    }
    if (target.surface === 'time') {
      const first = firstShown(timeCols);
      if (!first) return 0;
      const r = first.getBoundingClientRect();
      return (colDay(target.kind === 'move' ? cellAt(timeCols, x) : target.column) + dayFrom) / MINUTE + clamp(((y - r.top) / hh) * 60, 0, (dayTo - dayFrom) / MINUTE);
    }
    if (units) return colDay(cellAt(timeCols, x)) / MINUTE;
    let row = dayRows[0];
    for (const d of dayRows) if (y >= (firstShown(d.cells)?.getBoundingClientRect().top ?? 0)) row = d;
    if (!row) return 0;
    return row.first / MINUTE + cellAt(row.cells, x) * 1440;
  }

  /** The resource timeline row under viewport `y`. */
  function rowAt(y: number): number {
    const tl = timeline as Timeline;
    const g = (laneList as VirtualList).element;
    return itemAt(tl.axis, y - g.getBoundingClientRect().top - tl.top + g.scrollTop);
  }

  /**
   * The row a pointer at `x`, `y` drags a move to in the resource timeline, or the column in the units view. Other gestures,
   * and the day timeline, whose rows are days `pointAt` reads, keep their row.
   */
  const rowMove = (target: Target, x: number, y: number): { row?: number } =>
    target.kind !== 'move' || timeline?.days ? {} : timeline ? { row: rowAt(y) } : units ? { row: cellAt(timeCols, x) } : {};

  /** The drop of a moved event on the other scheduler under `x`, `y`, drawn there; undefined over no other scheduler. */
  function peerDrop(g: Gesture, x: number, y: number): Drop | null | undefined {
    if (!member || g.kind !== 'drag' || g.target.kind !== 'move' || g.state.kind !== 'dragging') return undefined;
    const hit = rootOf(main).elementFromPoint(x, y);
    const next = (hit && [...peers].find((p) => p.store === store && p.root !== root && p.root.contains(hit))) || null;
    if (peer !== next) {
      peer?.leave();
      next?.enter();
    }
    peer = next;
    return peer && hit ? peer.over(g.target.occ, g.state.x * MINUTE, g.target.surface === 'time', member.key, hit, x, y) : undefined;
  }

  /**
   * The event range a dragStep preview (in minutes) stands for. Resizes and creates last at least one snap
   * step. A create drags a zero-length item from the pressed slot's start (`anchor`): below it the range runs
   * from the anchor to the pointer, above it from the pointer to the end of the pressed slot. A slot in a day
   * row is a whole day.
   */
  function fromPreview(target: Target, anchor: number, start: number, end: number): { start: number; end: number } {
    const min = snap * MINUTE;
    switch (target.kind) {
      case 'create': {
        const at = start * MINUTE;
        if (target.surface === 'days') return { start: Math.min(at, anchor), end: Math.max(at, anchor) + DAY };
        return at >= anchor ? { start: anchor, end: Math.max(at, anchor + min) } : { start: at, end: anchor + min };
      }
      case 'resize': {
        const { occ, edge } = target;
        if (target.surface === 'time') return edge === 'end' ? { start: occ.start, end: Math.max(end * MINUTE, occ.start + min) } : { start: Math.min(start * MINUTE, occ.end - min), end: occ.end };
        const delta = start * MINUTE - anchor;
        return edge === 'end' ? { start: occ.start, end: Math.max(occ.end + delta, minDayEnd(occ.start, occ.end)) } : { start: Math.min(occ.start + delta, maxDayStart(occ.start, occ.end)), end: occ.end };
      }
      case 'move': {
        const delta = start * MINUTE - anchor;
        return { start: target.occ.start + delta, end: target.occ.end + delta };
      }
    }
  }

  /**
   * Draws the proposed range of a drag or keyboard move as dashed boxes and dims the event being moved. `allDay` says
   * whether the range is of an all-day event where the gesture holds none, as a drop from another scheduler.
   */
  function drawGhost(g: Gesture, allDay?: boolean): void {
    for (const x of ghosts) x.remove();
    ghosts = [];
    for (const b of main.querySelectorAll<HTMLElement>('[data-held]')) delete b.dataset.held;
    let p: { start: number; end: number };
    let surface: Surface;
    let occ: Occurrence | null;
    let row: number | undefined;
    if (g.kind === 'keys') {
      p = keysRange(g);
      surface = g.surface;
      occ = g.occ;
      row = g.lane?.to;
    } else if (g.kind === 'drag' && g.state.kind === 'dragging' && g.state.preview.kind === 'item') {
      p = fromPreview(g.target, g.anchor, g.state.preview.start, g.state.preview.end);
      surface = g.target.surface;
      occ = g.target.kind === 'create' ? null : g.target.occ;
      row = g.target.row === undefined ? undefined : g.state.preview.row;
    } else if (g.kind === 'press' && g.held) {
      // A held touch shows what the drag will move: the slot a create starts from, or the event where it is now.
      occ = g.target.kind === 'create' ? null : g.target.occ;
      if (occ) p = { start: occ.start, end: occ.end };
      else {
        const at = Math.floor(pointAt(g.target, g.x, g.y) / snap) * snap;
        p = fromPreview(g.target, at * MINUTE, at, at);
      }
      surface = g.target.surface;
      row = g.target.row;
    } else {
      return;
    }
    // Every event this gesture would move is dimmed, so a group move shows what goes with it before it lands. A
    // resize and a press that has not become a drag yet hold one event only, as `move` does.
    // Limit: one ghost for the group. Drawing one per member means placing each in its own surface and resource
    // row, which is worth doing once a group move is in people's hands and the dimming alone reads as too little.
    const held = occ === null ? [] : (g.kind === 'drag' && g.target.kind === 'move') || (g.kind === 'keys' && g.end === null) ? editedWith(occ) : [occ];
    for (const m of held) for (const b of main.querySelectorAll<HTMLElement>(`.fs-sched-ev[data-key="${CSS.escape(keyOf(m))}"]`)) b.dataset.held = '';
    const block = (allDay ?? (occ ? occ.allDay : surface === 'days')) ? undefined : blockedIn(p.start, p.end, occ ?? undefined);
    // `canDrop` refuses the same way a blocked span does: the same dashed ghost, and its own words in place of the
    // period. A create has no record yet, so there is nothing to ask about.
    const refused = occ !== null && refusesDrop(occ, p, row);
    // A day cell has no hatch to show the block, so its preview says it.
    const said = block && dayCells();
    const label = refused ? msgs.cannotDrop(titleOf(occ!)) : said ? msgs.blocked(when(block.from, block.to, false)) : msgs.period(fmt.time(p.start), fmt.time(p.end));
    const ghost = (cell: HTMLElement | null | undefined, style: string): void => {
      if (!cell) return;
      const x = el('div', 'fs-sched-ghost', label);
      x.setAttribute('aria-hidden', 'true');
      x.toggleAttribute('data-refused', block !== undefined || refused);
      x.style.cssText = said ? `${style};height:auto;min-height:${laneH - 2}px;white-space:normal` : style;
      cell.append(x);
      ghosts.push(x);
    };
    // The moved event keeps its buffers, so the preview shows where it would hold time.
    const heldRecord = occ && !occ.allDay ? store.get(occ.id) : undefined;
    const sides = heldRecord === undefined ? [] : ((): readonly (readonly [number, number])[] => {
      const [from, to] = heldAround(fields, heldRecord, p.start as WallTime, p.end as WallTime, false, zone);
      const both: readonly (readonly [number, number])[] = [[from, p.start], [p.end, to]];
      return both.filter(([a, b]) => b > a);
    })();
    /** A buffer strip of the preview in `cell`, cut to `[lo, hi)` and placed by `at`; it goes with the ghost. */
    const strips = (cell: HTMLElement | null | undefined, lo: number, hi: number, at: (start: number, end: number) => string): void => {
      if (!cell || !occ) return;
      for (const [a, b] of sides) {
        const s = Math.max(a, lo);
        const e = Math.min(b, hi);
        if (e > s) ghosts.push(cell.appendChild(bufferEl(occ, at(s, e))));
      }
    };
    if (timeline) {
      // The day timeline draws the range in every day row it overlaps.
      const tl = timeline;
      for (const i of tl.days ? tl.days.keys() : row === undefined ? [] : [row]) {
        const from = rowFrom(tl, i);
        const to = rowTo(tl, i);
        const [start, end] = fillsDays() ? filled(p.start, p.end, DAY) : [p.start, p.end];
        const x = rowX(tl, i, Math.max(start, from));
        if (p.start < to && (p.end > from || p.start >= from)) {
          if (!fillsDays()) strips(laneCell(i), from, to, (s, e) => `inset-inline-start:${rowX(tl, i, s)}px;width:${rowX(tl, i, e) - rowX(tl, i, s)}px;top:1px;height:${rowPx(tl, i) - 4}px`);
          ghost(laneCell(i), `inset-inline-start:${x}px;width:${Math.max(rowX(tl, i, Math.min(end, to)) - x, MIN_BAR_PX)}px;top:1px;height:${rowPx(tl, i) - 4}px`);
        }
      }
      return;
    }
    if (units) {
      if (row === undefined) return;
      if (surface === 'days')
        return units.forEach((u, d) => {
          const day = colDay(d);
          if (u.key === units![row]?.key && p.start < day + DAY && (p.end > day || p.start >= day)) ghost(dayRows[0]?.cells[d], spanStyle(1, 1, laneH));
        });
    }
    if (surface === 'time') {
      timeCols.forEach((col, d) => {
        // An event past midnight is in its resource's column of each day it reaches.
        if (units && units[d]?.key !== units[row!]?.key) return;
        const dayStart = colDay(d);
        const s = Math.max(p.start, dayStart);
        const e = Math.min(p.end, dayStart + DAY);
        if (e <= s) return;
        const [a, b] = cutTo(s - dayStart, e - dayStart, dayFrom, dayTo, minDuration);
        strips(col, dayStart + dayFrom, dayStart + dayTo, (from, to) => `top:${yAt(from - dayStart)}px;height:${yAt(to - dayStart) - yAt(from - dayStart)}px;inset-inline:0 2px`);
        ghost(col, `top:${yAt(a)}px;height:${(Math.max(b - a, minDuration) / HOUR) * hh}px;inset-inline:0 2px`);
      });
      return;
    }
    const firstDay = Math.floor(p.start / DAY);
    const lastDay = Math.max(firstDay, Math.ceil(p.end / DAY) - 1);
    for (const row of dayRows) {
      const rowFirst = row.first / DAY;
      let a = Math.max(firstDay, rowFirst);
      let b = Math.min(lastDay, rowFirst + row.cells.length - 1);
      while (a <= b && !shown(a * DAY)) a++;
      while (b >= a && !shown(b * DAY)) b--;
      if (a <= b) ghost(row.cells[a - rowFirst], spanStyle(shownIn(a * DAY, b - a + 1), row.top, laneH));
    }
  }

  function cancelGesture(say: boolean): void {
    const g = gesture;
    if (g.kind === 'none') return;
    if (g.kind === 'hold') win.clearTimeout(g.timer);
    gesture = NONE;
    endScroll();
    drawGhost(gesture);
    peer?.leave();
    peer = null;
    doc.removeEventListener('keydown', onDocKey, true);
    const creating = (g.kind === 'keys' && !g.occ) || (g.kind === 'drag' && g.target.kind === 'create');
    const back = goHome(heldOcc(g));
    if (say && (g.kind === 'drag' || g.kind === 'keys')) announce(`${creating ? msgs.createCancelled : msgs.moveCancelled}${back ? `. ${shownText()}` : ''}`);
  }

  /** Shows the previous or next range under the gesture in progress; false at the end of the years. */
  function turn(dir: 1 | -1, at: number): boolean {
    const next = stepDate(view, date, dir, rangeOptions);
    if (next === date) return false;
    home ??= { date, range, top: main.querySelector('.fs-sched-weeks')?.scrollTop ?? 0, slotAt, tabStop, byKey };
    date = next;
    const shownNow = viewRange(view, date, rangeOptions);
    // The Tab stop, which takes the focus of an event that is not drawn here, is the day the gesture is on.
    slotAt = clamp(at, shownNow.from, shownNow.to - DAY);
    tabStop = 'slot';
    render();
    const weeks = main.querySelector('.fs-sched-weeks');
    if (weeks && dir === -1) weeks.scrollTop = weeks.scrollHeight;
    loadRange();
    return true;
  }

  /** Brings back the range a gesture went from, with the focus, if it was in the view, on `o`; false when it never left. */
  function goHome(o: Occurrence | null): boolean {
    if (!home) return false;
    const { top } = home;
    ({ date, slotAt, tabStop } = home);
    home = null;
    if (o && main.contains(activeIn(main))) refocus = (x) => x.id === o.id && x.start === o.start;
    if (scrolls()) scroll!.restore(top);
    render();
    const weeks = main.querySelector('.fs-sched-weeks');
    if (scrolls()) scroll!.restore(top);
    else if (weeks) weeks.scrollTop = top;
    loadRange();
    return true;
  }

  /** Runs the end of a gesture: what it wrote stays in the range shown, and one that wrote nothing goes back. */
  function ending(o: Occurrence | null, run: () => void): void {
    run();
    // The scope dialog is not the end: it ends in a write or a cancel of its own.
    if (!home || dialog.open) return;
    if (!home.kept) return void goHome(o);
    const from = home.date;
    home = null;
    scroll?.told();
    if (date !== from) options.onDateChange?.(date);
  }

  /** The edge of `weeks` the point is at, in the band inside it (`inside` 1) or past it: -1 the top, 1 the bottom, 0 none. */
  const edgeAt = (weeks: Element, x: number, y: number, inside = 1): 1 | -1 | 0 => {
    const r = weeks.getBoundingClientRect();
    return x < r.left || x > r.right ? 0 : y > r.bottom - inside * TURN_BOTTOM_PX ? 1 : y < r.top + inside * TURN_TOP_PX ? -1 : 0;
  };
  /** The edge a drag was pressed at, which it has to leave, or go past, before it is held there. */
  let pressedAt: 1 | -1 | 0 = 0;
  /** Waits at the edge of the month a drag is held at, and goes over it. */
  function watchEdge(x: number, y: number): void {
    const weeks = turns() && !peer ? main.querySelector<HTMLElement>('.fs-sched-weeks') : null;
    let dir = weeks ? edgeAt(weeks, x, y) : 0;
    if (dir !== pressedAt) pressedAt = 0;
    else if (weeks && dir && !edgeAt(weeks, x, y, 0)) dir = 0;
    if (dir === (turning?.dir ?? 0)) return;
    endTurn();
    if (!weeks || !dir || stepDate(view, date, dir, rangeOptions) === date) return;
    (weeks.parentElement as HTMLElement).dataset.turn = dir === 1 ? 'next' : 'previous';
    const wait = (): void => {
      turning = { dir, timer: win.setTimeout(go, turnMs) };
    };
    const go = (): void => {
      // Weeks that still scroll this way scroll first.
      if (dir === 1 ? weeks.scrollTop + weeks.clientHeight < weeks.scrollHeight - 1 : weeks.scrollTop > 0) return wait();
      turning = null;
      if (gesture.kind !== 'drag' || !turn(dir, date)) return;
      dragTo(point.x, point.y);
      armScroll(main.querySelector('.fs-sched-weeks'), point.x, point.y);
      announce(shownText());
      watchEdge(point.x, point.y);
    };
    wait();
  }
  function endTurn(): void {
    if (!turning) return;
    win.clearTimeout(turning.timer);
    turning = null;
    delete main.querySelector<HTMLElement>('.fs-sched-month')?.dataset.turn;
  }

  function startDrag(g: Extract<Gesture, { kind: 'press' }>, x: number, y: number): void {
    dropAsked = '';
    const weeks = turns() && main.querySelector('.fs-sched-weeks');
    pressedAt = weeks ? edgeAt(weeks, g.x, g.y) : 0;
    const { target } = g;
    const config = configs[target.surface];
    const at = pointAt(target, g.x, g.y);
    let start: number;
    let end: number;
    if (target.kind === 'create') {
      start = Math.floor(at / snap) * snap;
      end = start;
    } else if (target.surface === 'days') {
      // Day rows move by whole days: the grab starts at midnight so day snapping keeps the time of day.
      start = midnight(target.occ.start) / MINUTE;
      end = start + (target.occ.end - target.occ.start) / MINUTE;
    } else {
      start = target.occ.start / MINUTE;
      end = target.occ.end / MINUTE;
    }
    // A day-row resize drags like a move, whose whole-day delta then moves the dragged edge.
    const mode = target.kind === 'resize' && target.surface === 'time' ? (`resize-${target.edge}` as const) : 'move';
    // A create grabs at the slot start, so the preview start is the snap point nearest the pointer.
    let state = dragStep<number>(IDLE, { type: 'down', x: target.kind === 'create' ? start : at, y: 0, grab: { mode, id: 0, start: start as Minute, end: end as Minute, row: target.row ?? 0 } }, config);
    state = dragStep(state, { type: 'move', x: pointAt(target, x, y), y: 0, ...rowMove(target, x, y) }, config);
    gesture = { kind: 'drag', target, state, config, anchor: start * MINUTE, pointer: g.pointer };
    drawGhost(gesture);
  }

  // Any press anywhere drops the event a finger pressed before: a swipe sends no click, so one would otherwise wait
  // there for the next click, wherever that lands.
  root.addEventListener('pointerdown', () => void (tapped = undefined), true);
  main.addEventListener('click', () => {
    const id = tapped;
    tapped = undefined;
    if (id !== undefined && gesture.kind === 'none' && store.has(id)) select([id]);
  });
  main.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || gesture.kind !== 'none' || links?.down(e)) return;
    const t = e.target as Element;
    if (t.closest('.fs-sched-overflow, .fs-sched-more')) return;
    const ev = t.closest<HTMLElement>('.fs-sched-ev');
    const occ = occOf(ev);
    // A press picks the record, Ctrl/Cmd adds or drops it; before the read-only refusal, as a fixed event still
    // selects. A finger settles it on the tap, as a swipe sends no click and must leave the selection where it was.
    const picked = ev ? occ : occOf(t.closest('.fs-sched-agenda-row'));
    if (picked) {
      if (e.pointerType === 'touch') tapped = picked.id;
      else if (e.ctrlKey || e.metaKey) select(toggled(picked.id));
      else select([picked.id]);
    }
    if (occ && refuseReadOnly(occ)) return;
    const col = t.closest<HTMLElement>('.fs-sched-col');
    const edge = t.closest<HTMLElement>('.fs-sched-rs')?.dataset.edge as Edge | undefined;
    const lane = timeline ? t.closest<HTMLElement>('.fs-sched-lane') : null;
    let target: Target;
    if (lane && timeline) {
      const row = timeline.days ? {} : { row: Number(lane.dataset.row) };
      const surface = occ ? laneSurface(occ) : timeline.surface;
      if (ev && occ && edge) target = surface === 'time' ? { kind: 'resize', surface, edge, occ, column: 0, ...row } : { kind: 'resize', surface, edge, occ, ...row };
      else if (ev && occ) target = { kind: 'move', surface, occ, ...row };
      else if (options.create) target = timeline.surface === 'time' ? { kind: 'create', surface: 'time', column: 0, ...row } : { kind: 'create', surface: 'days', ...row };
      else return;
    } else if (ev && occ && edge) target = col ? { kind: 'resize', surface: 'time', edge, occ, column: timeCols.indexOf(col) } : { kind: 'resize', surface: 'days', edge, occ };
    else if (ev && occ) target = { kind: 'move', surface: ev.dataset.surface as Surface, occ };
    else if (options.create && col) target = { kind: 'create', surface: 'time', column: timeCols.indexOf(col) };
    else if (options.create && t.closest('.fs-sched-cell')) target = { kind: 'create', surface: 'days' };
    else return;
    if (units) target = { ...target, row: ev ? Number(ev.dataset.row) : timeCols.indexOf(col as HTMLElement) };
    // A press on a month cell still focuses it, as a click does.
    if (target.kind === 'create' && (target.surface === 'time' || lane)) e.preventDefault();
    const press = { target, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    // The grid scrolls under a touch, on an event as on empty grid, so a touch gesture waits for a long press; a
    // swipe before it scrolls. Mouse and pen start at once.
    if (e.pointerType === 'touch') {
      const timer = win.setTimeout(() => {
        if (gesture.kind !== 'hold') return;
        gesture = { kind: 'press', ...press, held: true };
        holdPan(main, press.pointer, dragHoldsPan, e.target);
        drawGhost(gesture);
      }, LONG_PRESS_MS);
      gesture = { kind: 'hold', ...press, timer };
    } else {
      gesture = { kind: 'press', ...press };
      holdPan(main, press.pointer, dragHoldsPan, e.target);
    }
    doc.addEventListener('keydown', onDocKey, true);
  });
  /** Empty grid and events let the browser pan, so a running gesture must take the touch's moves (`holdPan`). */
  const dragHoldsPan = (): boolean => gesture.kind === 'press' || gesture.kind === 'drag';
  /** A hold, press or drag belongs to the pointer that began it. Another finger's move, lift or cancel leaves it alone, as any pointer's leaves a keyboard move. */
  const owns = (e: PointerEvent): boolean => 'pointer' in gesture && e.pointerId === gesture.pointer;
  /**
   * The pane a drag auto-scrolls at its edges, and where the pointer is in it. The pane differs by view (the time
   * grid, the month's weeks, the resource timeline's row list), so a press takes the nearest one that scrolls.
   */
  let scroller: EdgeScroll | null = null;
  let point = { x: 0, y: 0 };
  /** Stops the auto-scroll and forgets its pane, which a view change replaces. */
  function endScroll(): void {
    scroller?.stop();
    scroller = null;
    endTurn();
  }
  function armScroll(from: Element | null, x: number, y: number, again = (): void => dragTo(point.x, point.y)): void {
    point = { x, y };
    if (!scroller) {
      let pane: HTMLElement | null = null;
      // In a month the weeks scroll, and no day does, though a bar over several days sticks out of its own.
      for (let e = view === 'month' && (from || scrolls()) ? main.querySelector('.fs-sched-weeks') : from; e && e !== main.parentElement; e = e.parentElement) {
        const c = e as HTMLElement;
        if (c.scrollHeight > c.clientHeight || c.scrollWidth > c.clientWidth) {
          pane = c;
          break;
        }
      }
      if (!pane) return;
      const head = pane.querySelector<HTMLElement>('.fs-sched-head, .fs-sched-ticks');
      scroller = edgeScroll(pane, again, () => head?.offsetHeight ?? 0);
    }
    scroller.move(x, y);
  }
  /** Moves a running drag to viewport `x`, `y`; the edge auto-scroll replays it after each frame it moves the pane. */
  function dragTo(x: number, y: number): void {
    const g = gesture;
    if (g.kind !== 'drag') return;
    point = { x, y };
    const state = dragStep(g.state, { type: 'move', x: pointAt(g.target, x, y), y: 0, ...rowMove(g.target, x, y) }, g.config);
    if (state === g.state && !member) return;
    gesture = { ...g, state };
    drawGhost(peerDrop(gesture, x, y) === undefined ? gesture : NONE);
  }
  main.addEventListener('pointermove', (e) => {
    if (!owns(e)) return;
    const g = gesture;
    if (g.kind === 'hold') {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > LONG_PRESS_TOLERANCE_PX) cancelGesture(false);
    } else if (g.kind === 'press') {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < (g.held ? LONG_PRESS_TOLERANCE_PX : DRAG_THRESHOLD_PX)) return;
      main.setPointerCapture(e.pointerId);
      // The pane is read from the press point before the ghost is drawn over it.
      armScroll(rootOf(main).elementFromPoint(g.x, g.y), e.clientX, e.clientY);
      startDrag(g, e.clientX, e.clientY);
    } else if (g.kind === 'drag') {
      dragTo(e.clientX, e.clientY);
      armScroll(null, e.clientX, e.clientY);
      watchEdge(e.clientX, e.clientY);
    }
  });
  main.addEventListener('pointerup', (e) => {
    if (!owns(e)) return;
    const g = gesture;
    if (g.kind === 'hold' || g.kind === 'press') {
      // The touchend follows at the pressed element; canceling it sends no click or double click, which in the week
      // agenda would create.
      if (g.kind === 'press' && g.held) e.target?.addEventListener('touchend', (t) => t.preventDefault(), { once: true });
      cancelGesture(false);
      return;
    }
    if (g.kind !== 'drag') return;
    const drop = peerDrop(g, e.clientX, e.clientY);
    if (drop !== undefined) {
      peer?.leave();
      peer = null;
      // A scheduler that cannot take the event ends the drag as a cancel.
      const { target } = g;
      if (drop && target.kind === 'move') ending(target.occ, () => move(target.occ, drop.start, null, undefined, drop));
      else cancelGesture(true);
      return;
    }
    const state = dragStep(g.state, { type: 'up', x: pointAt(g.target, e.clientX, e.clientY), y: 0, ...rowMove(g.target, e.clientX, e.clientY) }, g.config);
    if (state.kind !== 'committed' || state.change.kind !== 'item') {
      cancelGesture(true);
      return;
    }
    const { target } = g;
    const { start, end } = fromPreview(target, g.anchor, state.change.start, state.change.end);
    const { row } = state.change;
    ending(heldOcc(g), () => {
      if (target.kind === 'create') create(start, end, target.surface === 'days', target.row);
      else move(target.occ, start, target.kind === 'resize' ? end : null, target.row === undefined ? undefined : { from: target.row, to: row });
    });
  });
  main.addEventListener('pointercancel', (e) => {
    if (owns(e)) cancelGesture(true);
  });
  main.addEventListener('contextmenu', (e) => {
    if (gesture.kind === 'hold' || gesture.kind === 'press' || gesture.kind === 'drag') e.preventDefault();
  });
  // A touch press holds implicit capture on the pressed child, so taking it to main fires that child's lostpointercapture here too.
  main.addEventListener('lostpointercapture', (e) => {
    if (e.target === main && gesture.kind === 'drag' && owns(e)) cancelGesture(true);
  });
  /**
   * A drag holds pointer capture on `main`, so the click that ends it, when the browser fires one, targets `main`; children
   * cover `main`, so no other click does. Not a flag: no click comes when the drop's redraw removed the pressed element,
   * and a flag left set would eat the next real click.
   */
  main.addEventListener('click', (e) => {
    if (e.target !== main) return;
    e.stopPropagation();
    e.preventDefault();
  });

  /**
   * What had focus when the press that leads to a click began. A press fires before the focus moves, so this says
   * whether the pressed event already had focus. Read on `mousedown` as well as `pointerdown`: a screen reader's
   * click comes with both in Chrome and Firefox, and with `mousedown` alone in Safari up to 27.2.
   */
  let focusedBefore: Element | null = null;
  /**
   * The pointer kind of the last press, so a click can tell a finger from a mouse. Only `pointerdown` says it: the
   * `mousedown` a browser sends after a tap names no kind and must not clear it.
   */
  let pressedBy = '';
  main.addEventListener('pointerdown', (e) => {
    focusedBefore = activeIn(main);
    pressedBy = e.pointerType;
  }, true);
  main.addEventListener('mousedown', () => (focusedBefore = activeIn(main)), true);
  /**
   * A double click and F2 open the editor, and neither reaches a finger or a screen reader: touch sends no double
   * click a screen reader can make, and a reader's "activate" sends only a click. So a second press on the event that
   * already has focus opens it. A mouse keeps needing its double click: its clicks carry `detail`, which a reader's
   * click, having no pointer behind it, leaves at 0 (as React Aria reads a virtual click).
   */
  main.addEventListener('click', (e) => {
    if (gesture.kind !== 'none' || (e.detail !== 0 && pressedBy !== 'touch')) return;
    const ev = (e.target as Element).closest<HTMLElement>('.fs-sched-ev');
    const occ = occOf(ev);
    if (!ev || !occ || !focusedBefore || !ev.contains(focusedBefore)) return;
    // This click stands in for the double click here, so it reports the open too, and `preventDefault` stops the
    // editor the same way. A mouse never reaches it: the guard above keeps clicks that carry a `detail` out.
    if (!reportOpen(ev, e)) openEditor(occ);
  });

  function onDocKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && (gesture.kind === 'drag' || gesture.kind === 'press' || gesture.kind === 'hold')) {
      e.preventDefault();
      e.stopPropagation();
      cancelGesture(true);
    }
  }

  main.addEventListener('focusout', (e) => {
    // Focus leaving a row the virtual list hid moves to the grid (see renderLanes), so it does not end a keyboard move.
    if (gesture.kind === 'keys' && !(e.target as Element).closest('.fs-sched-lrow[hidden]')) cancelGesture(true);
  });

  // WebKit's focus() ignores the scroll margin and padding, so a target stepped to under the sticky row headers or time gutter stays
  // there; Chrome and Firefox have already scrolled it out, which makes this a no-op for them.
  let keyFrom: Element | null = null;
  main.addEventListener('keydown', () => void (keyFrom = activeIn(main)), true);
  // On the root, so it runs after the handlers on main below.
  root.addEventListener('keydown', () => {
    const a = activeIn(main);
    // The slot is one element that keys move, so it is not a new focus.
    if ((a !== keyFrom || a === slotEl) && a instanceof HTMLElement && main.contains(a) && a.getAttribute('role') !== 'grid') a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  main.addEventListener('keydown', (e) => {
    if (links?.key(e)) return;
    const g = gesture;
    if (g.kind === 'keys') {
      const step = snap * MINUTE;
      // A record with only one time has no length, so Shift+arrow, which changes the end, does nothing.
      if (e.shiftKey && g.occ?.single && e.key.startsWith('Arrow')) return;
      let { start, end, lane } = g;
      // A step of whole days, which keeps the time of day.
      let dayStep = false;
      const by = (t: number) => {
        start += t;
        if (end !== null) end += t;
      };
      const growDays = (days: number) => {
        const r = keysRange(g);
        return Math.max(r.end + days * DAY, minDayEnd(r.start, r.end));
      };
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowDown': {
          const dir = e.key === 'ArrowUp' ? -1 : 1;
          if (timeline?.days) {
            dayStep = true;
            by(stepShown(start, dir) - start);
          } else if (timeline && lane) {
            lane = { from: lane.from, to: clamp(lane.to + dir, 0, timeline.rows.length - 1) };
          } else if (g.surface === 'time' && e.shiftKey) end = Math.max(start + step, keysRange(g).end + dir * step);
          else if (g.surface === 'time') by(dir * step);
          else if (view === 'month') {
            dayStep = true;
            if (e.shiftKey) end = growDays(dir * 7);
            else by(dir * 7 * DAY);
          } else return;
          break;
        }
        case 'ArrowLeft':
        case 'ArrowRight': {
          const dir = e.key === back ? -1 : 1;
          if (units && lane) {
            if (!jump) lane = { from: lane.from, to: clamp(lane.to + dir, 0, units.length - 1) };
            else {
              const step = dir * (e.ctrlKey || e.metaKey ? jump : 1);
              const r = keysRange(g);
              let block: WallRange | undefined;
              let to = lane.to + step;
              // A column whose day is blocked at this time is passed over, as a step of days passes one.
              for (; units[to]; to += step) {
                const by = colDay(to) - colDay(lane.to);
                block = by && !(g.occ ? g.occ.allDay : g.surface === 'days') ? blockedIn(r.start + by, r.end + by, r) : undefined;
                if (!block) break;
              }
              if (block) {
                e.preventDefault();
                announce(msgs.blocked(when(block.from, block.to, false)));
                return;
              }
              if (units[to]) {
                by(colDay(to) - colDay(lane.to));
                lane = { from: lane.from, to };
              }
            }
          } else if (timeline && g.surface === 'time') {
            if (e.shiftKey) end = Math.max(start + step, keysRange(g).end + dir * step);
            else by(dir * step);
          } else {
            dayStep = true;
            if (g.surface === 'days' && e.shiftKey) end = growDays(dir);
            else by(stepShown(start, dir) - start);
          }
          break;
        }
        case 'Enter':
        case ' ': {
          e.preventDefault();
          const r = keysRange(g);
          const { occ } = g;
          if (!occ) ending(null, () => create(r.start, r.end, g.surface === 'days', g.lane?.to));
          else if (r.start === occ.start && r.end === occ.end && g.lane?.from === g.lane?.to) cancelGesture(true);
          else ending(occ, () => move(occ, start, end, g.lane));
          return;
        }
        case 'Escape':
          e.preventDefault();
          cancelGesture(true);
          return;
        default:
          return;
      }
      e.preventDefault();
      const who = g.occ ? titleOf(g.occ) : msgs.newEvent;
      const allDay = g.occ ? g.occ.allDay : g.surface === 'days';
      // A minute step into a blocked span jumps past it, when the spot past it is free, and a resize stops at its edge. A
      // day step goes on to the next shown day free at the same time of day; a resize by days stops.
      let jumped: WallRange | undefined;
      const was = keysRange(g);
      const block = allDay ? undefined : blockedIn(start, keysRange({ ...g, start, end }).end, was);
      if (block) {
        const length = keysRange({ ...g, start, end }).end - start;
        const resize = start === g.start;
        // A move that goes over the edge looks for a free day in the range past it too.
        const [lo, hi] = turns() || scrolls() ? [viewRange(view, stepDate(view, date, -1, rangeOptions), rangeOptions).from, viewRange(view, stepDate(view, date, 1, rangeOptions), rangeOptions).to] : [range.from, range.to];
        const inRange = (t: number): boolean => t >= lo && t < hi;
        if (dayStep) {
          let t = start;
          if (!resize) while (inRange(t) && blockedIn(t, t + length, was)) t = stepShown(t, start > g.start ? 1 : -1);
          by(t - start);
        } else if (resize) end = block.from;
        else if (start > g.start) [start, end] = [block.to, end === null ? null : block.to + length];
        else [start, end] = [block.from - length, end === null ? null : block.from];
        const r = keysRange({ ...g, start, end });
        if ((resize && r.end <= Math.max(r.start, was.end)) || (dayStep && !inRange(r.start)) || blockedIn(r.start, r.end, was)) {
          announce(msgs.blocked(when(block.from, block.to, false)));
          return;
        }
        jumped = block;
      }
      // Up or Down that takes the start (Shift: the end) out of the shown hours, further out, or into another day stops, as a pointer drag does.
      if (g.surface === 'time' && !timeline && (dayFrom > 0 || dayTo < DAY || (jump > 0 && !e.shiftKey)) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const [t, was] = e.shiftKey ? [(end as number) - 1, keysRange(g).end - 1] : [start, g.start];
        const m = t - midnight(t);
        if (midnight(t) !== midnight(was) || (e.key === 'ArrowUp' ? m < dayFrom : m >= dayTo)) {
          const r = keysRange(g);
          announce(msgs.edge(e.key === 'ArrowUp' ? 'start' : 'end', view, who, when(r.start, r.end, allDay)));
          return;
        }
      }
      // Over the edge: the range that holds the start, or the end a resize moves, shows from here on.
      let turned = false;
      if (turns()) {
        const now = keysRange({ ...g, start, end });
        const [at, before] = start === g.start ? [now.end - 1, keysRange(g).end - 1] : [start, g.start];
        while (at > before ? at >= range.to : at < before && at < range.from) {
          // Redrawn with the step taken, so the preview is in the range it is for.
          gesture = { ...g, start, end };
          if (!turn(at > before ? 1 : -1, at)) {
            gesture = g;
            break;
          }
          turned = true;
        }
        // The event went from the store meanwhile, which ended the gesture.
        if (turned && gesture.kind !== 'keys') return;
      }
      if (scrolls()) {
        const was = date;
        scroll!.reveal(start === g.start ? keysRange({ ...g, start, end }).end - 1 : start);
        turned = date !== was;
      }
      // A start outside the shown range, and further out than the held event's own start, would move the event out of sight, which a pointer drag cannot do.
      const from = Math.min(range.from, g.occ?.start ?? range.from);
      if (start < from || start >= range.to) {
        const r = keysRange(g);
        const side = start < from ? 'start' : 'end';
        const at = when(r.start, r.end, allDay);
        announce(view === 'month' && monthWeeks !== undefined ? msgs.weeksEdge(side, monthWeeks, who, at) : msgs.edge(side, view, who, at));
        return;
      }
      const next: Keys = { ...g, ...(turned && g.occ && { occ: heldOcc(gesture) ?? g.occ }), start, end, ...(lane && { lane }) };
      gesture = next;
      if (timeline && lane) revealRow(lane.to);
      if (lane) unitCols?.reveal(lane.to);
      drawGhost(next);
      const to = lane && lines()?.[lane.to];
      // A step onto a place `canDrop` refuses reads that instead of the time, as the ghost already shows it dashed.
      if (g.occ && refusesDrop(g.occ, { start, end: keysRange(next).end }, lane?.to)) {
        announce(msgs.cannotDrop(titleOf(g.occ)));
        return;
      }
      announce(`${turned ? `${shownText()}. ` : ''}${jumped ? `${msgs.blocked(when(jumped.from, jumped.to, false))}. ` : ''}${who}, ${to ? `${to.name}, ` : ''}${when(start, keysRange(next).end, allDay)}`);
      return;
    }
    if (g.kind !== 'none' || e.altKey || ((e.ctrlKey || e.metaKey) && !(jump && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')))) return;
    const t = e.target as HTMLElement;
    if (timeline && t === laneList?.element) {
      // Focus left on the grid, after the row holding it scrolled away, goes back to the grid's Tab stop.
      if (!e.key.startsWith('Arrow') && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (tabStop === 'slot' || !focusLane(tabRow, tabStop)) placeLaneSlot(slotRow, slotAt).focus();
      return;
    }
    if (left && t === weeksGrid) {
      // The week that held the focus left the DOM: the keys go on from there.
      if (!e.key.startsWith('Arrow') && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const { at, nav } = left;
      scroll!.reveal(at);
      const stop = nav === 'slot' ? null : main.querySelector<HTMLElement>(`[data-nav="${CSS.escape(nav)}"]`);
      (stop ?? placeSlot(at)).focus();
      return;
    }
    if (unitCols?.wide && t.classList.contains('fs-sched-tg')) {
      // Focus left on the grid, after the column holding it scrolled away, goes back to the grid's Tab stop.
      if (!e.key.startsWith('Arrow') && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const d = navDays.findIndex((list) => list.some((n) => n.nav === tabStop));
      const n = navDays[d]?.find((x) => x.nav === tabStop);
      const stop = n && navEl(d, n);
      if (stop) {
        navDay = d;
        stop.focus();
      } else {
        unitCols.reveal(slotRow);
        placeSlot(slotAt).focus();
      }
      return;
    }
    if (t === agendaList?.element) {
      // Focus on the list itself, after a click off the event rows, goes to the first event in sight.
      const top = Math.floor(t.scrollTop / AGENDA_ROW_PX);
      const first = agendaEvents.find((i) => i >= top) ?? agendaEvents.at(-1);
      if (first === undefined || (!e.key.startsWith('Arrow') && e.key !== 'Enter')) return;
      e.preventDefault();
      focusAgenda(first);
      return;
    }
    if (t.dataset.nav && navKey(t, e)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Delete') {
      const occ = occOf(t.closest('.fs-sched-ev, .fs-sched-agenda-row'));
      if (!occ) return;
      e.preventDefault();
      removeEvent(occ);
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'F2') return;
    // Space picks the record, as on a grid row; Enter picks the box up to move it. An agenda row reaches here only
    // for Space: `agendaNavKey` above took its Enter and F2.
    const ev = t.closest<HTMLElement>('.fs-sched-ev, .fs-sched-agenda-row');
    const occ = occOf(ev);
    if (!ev || !occ) return;
    e.preventDefault();
    if (e.key === ' ') select(toggled(occ.id));
    else if (e.key === 'F2') openEditor(occ);
    else if (timeline) pickUp(occ, laneSurface(occ), timeline.days ? undefined : Number(ev.dataset.row));
    else pickUp(occ, ev.dataset.surface as Surface, units ? Number(ev.dataset.row) : undefined);
  });
  main.addEventListener('dblclick', (e) => {
    if (gesture.kind !== 'none') return;
    const t = e.target as Element;
    const occ = occOf(t.closest('.fs-sched-ev'));
    if (occ) openEditor(occ);
    else if (view === 'week-agenda' && options.create) {
      const i = dayRows[0]?.cells.indexOf(t.closest<HTMLElement>('.fs-sched-cell') as HTMLElement) ?? -1;
      if (i >= 0) create(range.from + i * DAY, range.from + (i + 1) * DAY, true);
    }
  });

  // Opening.

  /**
   * The occurrence a gesture opens and the part it hit: a drawn event box or an agenda row, or an entry of the open
   * "+N more" list, which stands for an event the view had no room for. Null anywhere else.
   */
  const openHit = (t: Element | null): { readonly occ: Occurrence; readonly part: OpenPart } | null => {
    if (!t) return null;
    const entry = t.closest<HTMLElement>('.fs-sched-pop button');
    if (entry) {
      const listed = occOf(entry);
      return listed === undefined ? null : { occ: listed, part: 'more' };
    }
    const occ = occOf(t.closest('.fs-sched-ev, .fs-sched-agenda-row'));
    return occ === undefined ? null : { occ, part: 'item' };
  };
  /** What `onOpen` and `onMenu` say of what `t` is in. */
  const infoOf = (t: Element | null): Omit<OpenInfo<R>, 'event'> | null => {
    const hit = openHit(t);
    const record = hit === null ? undefined : store.get(hit.occ.id);
    return hit === null || record === undefined ? null : { id: hit.occ.id, record, part: hit.part, start: hit.occ.start / MINUTE };
  };
  /** Reports the open of what `t` is in, and says whether the app took the gesture with `preventDefault()`. */
  const reportOpen = (t: Element | null, e: Event): boolean => {
    const onOpen = options.onOpen;
    const info = onOpen ? infoOf(t) : null;
    if (!info) return false;
    onOpen!({ ...info, event: e });
    return e.defaultPrevented;
  };
  const offMenu = options.onMenu && watchMenu<R>(root, infoOf, options.onMenu);
  if (options.onOpen) {
    // Capture on the root, so one listener answers the grid, the agenda and the "+N more" popover once, and runs
    // before what the scheduler itself does with the gesture (the editor on a double click).
    root.addEventListener(
      'dblclick',
      (e) => {
        if (reportOpen(e.target as Element, e)) e.stopPropagation();
      },
      true,
    );
    root.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented) return;
        const hit = openHit(e.target as Element);
        if (reportOpen(e.target as Element, e)) e.stopPropagation();
        // Firefox also clicks the button on this key, and that click would open the same event a second time.
        else if (hit?.part === 'item') e.preventDefault();
      },
      true,
    );
  }

  /** The keys of a keyboard move or create; `lane` in the resource timeline or units view, `rows` when it can change resources there. */
  const keys = (layout: 'time' | 'month' | 'days', lane = false, rows = false, resize = true): string => msgs.keys({ layout, lane: lane && !units, snap, resize, rows, units: lane && !!units, ...(jump && { columns: true }), days: !!timeline?.days });

  /**
   * Starts a keyboard move of `occ`, drawn in resource timeline row or units view column `row` when given; focus stays where it is.
   * Not over another gesture: a touch hold would lose its timer, which could then turn another finger's hold into its press.
   */
  function pickUp(occ: Occurrence, surface: Surface, row?: number): void {
    if (gesture.kind !== 'none' || refuseReadOnly(occ)) return;
    dropAsked = '';
    gesture = { kind: 'keys', occ, surface, start: occ.start, end: null, ...(row !== undefined && { lane: { from: row, to: row } }) };
    drawGhost(gesture);
    const resize = !occ.single;
    const help = row !== undefined ? keys(surface === 'time' ? 'time' : 'days', true, true, resize) : keys(surface === 'time' ? 'time' : view === 'month' ? 'month' : 'days', false, false, resize);
    // The pick-up says how many go, as the drop does: a move started on one of several selected events takes them all.
    announce(msgs.moving(namesOf(occ, editedWith(occ).length), help));
  }

  /**
   * Keys on a grid target when nothing is being edited; true when used. On the slot, arrows step it,
   * E and Shift+E go to the next and previous event, Enter starts a new event. On an event or "+K", Up
   * and Down walk the day's list, Left and Right go to the nearest target in the next day that has one,
   * Escape goes to the slot at its start. In the month view the slot is a day cell: Up and Down step a week, Home and End go to the ends of the week,
   * Enter starts a new all-day event, and Escape on an event goes to the day it was reached in.
   */
  function navKey(t: HTMLElement, e: KeyboardEvent): boolean {
    if (timeline) return laneNavKey(timeline, t, e);
    if (agendaList) return agendaNavKey(t, e);
    const dir = e.key === 'ArrowUp' || e.key === back || e.key === 'E' ? -1 : 1;
    /** Columns Left and Right step: one, or with Ctrl or Cmd to the same column under the next top head. */
    const across = jump && (e.ctrlKey || e.metaKey) ? dir * jump : dir;
    const month = dayCells();
    if (t === slotEl) {
      const step = snap * MINUTE;
      const day = midnight(slotAt);
      const go = (at: number) => {
        if (scrolls()) scroll!.reveal(at);
        if (at >= range.from && at < range.to) placeSlot(at).focus();
      };
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowDown':
          if (month) go(slotAt + dir * 7 * DAY);
          else placeSlot(clamp(slotAt + dir * step, day, day + DAY - step)).focus();
          return true;
        case 'ArrowLeft':
        case 'ArrowRight':
          if (!units) go(stepShown(slotAt, dir));
          else if (units[slotRow + across]) {
            const time = slotAt - colDay(slotRow);
            slotRow += across;
            unitCols?.reveal(slotRow);
            placeSlot(colDay(slotRow) + time).focus();
          }
          return true;
        case 'Home':
        case 'End': {
          if (!month) return false;
          const col = Math.floor((slotAt - range.from) / DAY) % 7;
          const end = slotAt + ((e.key === 'Home' ? 0 : 6) - col) * DAY;
          go(shown(end) ? end : stepShown(end, e.key === 'Home' ? 1 : -1));
          return true;
        }
        case 'PageUp':
        case 'PageDown':
          if (!scrolls()) return false;
          {
            const to = stepDate('month', slotAt as WallTime, e.key === 'PageUp' ? -1 : 1, rangeOptions);
            go(shown(to) ? to : stepShown(to, 1));
          }
          return true;
        case 'e':
        case 'E': {
          // Day cells place targets by lane or list index, not hours, so the order is by day first; a cell's own events come after it.
          const herePos = month ? 0 : (slotAt - day) / HOUR;
          const find = () => {
            const hereDay = units ? slotRow : (day - range.from) / DAY;
            const timed = navDays.flatMap((list, d) => list.filter((n) => n.pos >= 0).map((n) => ({ ...n, d })));
            const after = (n: { d: number; pos: number }) => n.d > hereDay || (n.d === hereDay && n.pos >= herePos);
            return dir > 0 ? timed.find(after) : timed.findLast((n) => !after(n));
          };
          const next = find() ?? ((scrolls() && scroll!.beyond(dir)) ? find() : undefined);
          if (next) {
            navDay = next.d;
            navEl(next.d, next)?.focus();
          }
          return true;
        }
        case 'Enter':
        case ' ': {
          if (!options.create) return false;
          if (view === 'week-agenda') {
            create(day, day + DAY, true);
            return true;
          }
          const [start, end] = month ? [day, day + DAY] : [slotAt, slotAt + step];
          gesture = { kind: 'keys', occ: null, surface: month ? 'days' : 'time', start, end, ...(units && { lane: { from: slotRow, to: slotRow } }) };
          drawGhost(gesture);
          announce(msgs.creating(when(start, end, month), keys(month ? 'month' : 'time', !!units, true), units?.[slotRow]?.name));
          return true;
        }
      }
      return false;
    }
    const list = navDays[navDay] ?? [];
    const i = list.findIndex((n) => n.nav === t.dataset.nav);
    const here = list[i];
    if (!here) return false;
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowDown':
        if (list[i + dir]) navEl(navDay, list[i + dir] as NavTarget)?.focus();
        return true;
      case 'Home':
      case 'End':
        if (!month) return false;
        navEl(navDay, list[e.key === 'Home' ? 0 : list.length - 1] as NavTarget)?.focus();
        return true;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const step = (): boolean => {
          // A day that is no longer drawn counts from the end of the weeks it is past.
          for (let d = dir > 0 ? Math.max(0, navDay + across) : Math.min(navDays.length - 1, navDay + across); d >= 0 && d < navDays.length; d += across) {
            let best: NavTarget | undefined;
            for (const n of navDays[d] ?? []) if (n.key !== here.key && (!best || Math.abs(n.pos - here.pos) < Math.abs(best.pos - here.pos))) best = n;
            if (best) {
              navDay = d;
              navEl(d, best)?.focus();
              return true;
            }
          }
          return false;
        };
        if (!step() && (scrolls() && scroll!.beyond(dir))) step();
        return true;
      }
      case 'Escape': {
        const day = colDay(navDay);
        if (units) slotRow = navDay;
        placeSlot(here.pos >= 0 && !month ? day + Math.floor((here.pos * 60) / snap) * snap * MINUTE : day + (slotAt - midnight(slotAt))).focus();
        return true;
      }
    }
    return false;
  }

  /** `navKey` in the agenda: Up and Down go to the previous and next event, Enter and F2 open its editor, Escape goes to the day in the month list. */
  function agendaNavKey(t: HTMLElement, e: KeyboardEvent): boolean {
    const i = Number(t.getAttribute('aria-posinset')) - 1;
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowDown': {
        const next = e.key === 'ArrowUp' ? agendaEvents.findLast((j) => j < i) : agendaEvents.find((j) => j > i);
        if (next !== undefined) focusAgenda(next);
        return true;
      }
      case 'Enter':
      case 'F2': {
        const occ = occOf(t);
        if (occ) openEditor(occ);
        return true;
      }
      case 'Escape': {
        const day = main.querySelector<HTMLElement>('.fs-sched-mday[tabindex="0"]');
        day?.focus();
        return day !== null;
      }
    }
    return false;
  }

  /**
   * `navKey` in the resource timeline, the time grid's keys turned on their side. On the slot, Left and Right step it by
   * a snap step or a day, Up and Down go to the next resource, E and Shift+E go to the next and previous event of its row,
   * Enter starts a new event. On an event or "+K", Left and Right walk the row, Up and Down go to the nearest target
   * in the next row that has one, Escape goes to the slot at its start.
   */
  function laneNavKey(tl: Timeline, t: HTMLElement, e: KeyboardEvent): boolean {
    const dir = e.key === 'ArrowUp' || e.key === back || e.key === 'E' ? -1 : 1;
    const step = tl.surface === 'time' ? snap * MINUTE : DAY;
    if (res?.parent && !tl.days && (e.key === '-' || e.key === '+' || e.key === '=')) {
      const at = tl.rows[t === slotEl ? slotRow : Number(t.closest<HTMLElement>('.fs-sched-lane')?.dataset.row)];
      if (at?.key == null) return false;
      // Minus in a row with nothing to fold goes to the group it is in, as Left does in a tree.
      const own = at.group!.children > 0 && !(e.key === '-' && at.group!.collapsed);
      const id = own ? at.key : e.key === '-' ? treeOf().find((n) => n.id === at.key)?.above[0] : undefined;
      if (id !== undefined) fold(id, e.key === '-', true);
      return true;
    }
    if (t === slotEl) {
      switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowRight': {
          const at = slotAt + dir * step;
          if (at >= rowFrom(tl, slotRow) && at < rowTo(tl, slotRow)) placeLaneSlot(slotRow, at).focus();
          return true;
        }
        case 'ArrowUp':
        case 'ArrowDown': {
          const row = clamp(slotRow + dir, 0, tl.rows.length - 1);
          placeLaneSlot(row, slotAt + rowFrom(tl, row) - rowFrom(tl, slotRow)).focus();
          return true;
        }
        case 'e':
        case 'E': {
          // The day timeline goes on to the next or previous day: by row, then by place in the row.
          const here = rowX(tl, slotRow, laneSlotSpan(tl)[0]);
          const after = (r: number, n: LaneNav): boolean => r > slotRow || (r === slotRow && n.x >= here);
          const all = (tl.days ? tl.rows.map((_, r) => r) : [slotRow]).flatMap((r) => laneNav(r).map((n) => ({ r, n })));
          const next = dir > 0 ? all.find(({ r, n }) => after(r, n)) : all.findLast(({ r, n }) => !after(r, n));
          if (next) focusLane(next.r, next.n.id);
          return true;
        }
        case 'Enter':
        case ' ': {
          if (!options.create) return false;
          const [start, end] = laneSlotSpan(tl);
          // A day timeline event made from the keyboard is written on the editor's Save.
          if (tl.days) {
            create(start, end, false, undefined, true);
            return true;
          }
          gesture = { kind: 'keys', occ: null, surface: tl.surface, start, end, lane: { from: slotRow, to: slotRow } };
          drawGhost(gesture);
          announce(msgs.creating(when(start, end, tl.surface === 'days'), keys(tl.surface === 'time' ? 'time' : 'days', true, true), tl.rows[slotRow]?.name));
          return true;
        }
      }
      return false;
    }
    const row = Number(t.closest<HTMLElement>('.fs-sched-lane')?.dataset.row);
    const list = laneNav(row);
    const i = list.findIndex((n) => n.id === t.dataset.nav);
    const here = list[i];
    if (!here) return false;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        const next = list[i + dir];
        if (next) focusLane(row, next.id);
        return true;
      }
      case 'ArrowUp':
      case 'ArrowDown':
        for (let r = row + dir; r >= 0 && r < tl.rows.length; r += dir) {
          let best: LaneNav | undefined;
          for (const n of laneNav(r)) if (!best || Math.abs(n.x - here.x) < Math.abs(best.x - here.x)) best = n;
          if (best) {
            focusLane(r, best.id);
            break;
          }
        }
        return true;
      case 'Escape':
        placeLaneSlot(row, rowFrom(tl, row) + Math.floor((timeAt(tl.scale, here.x) * MINUTE - range.from) / step) * step).focus();
        return true;
    }
    return false;
  }

  /** Keeps one Tab stop in the grid: the target that last had focus. A month cell focused by a click becomes the slot. */
  main.addEventListener('focusin', (e) => {
    const t = e.target as HTMLElement;
    const id = t.dataset.nav;
    if (!id) return;
    if (id === 'slot' && t !== slotEl) {
      const i = dayRows.flatMap((r) => r.cells).indexOf(t);
      if (i >= 0) placeSlot(range.from + i * DAY + (slotAt - midnight(slotAt)));
    }
    for (const x of main.querySelectorAll<HTMLElement>('[data-nav][tabindex="0"]')) if (x !== t) x.tabIndex = -1;
    t.tabIndex = 0;
    left = null;
    tabStop = id;
    if (unitCols?.wide) (main.querySelector('.fs-sched-tg') as HTMLElement).tabIndex = -1;
    if (agendaList) {
      agendaStop = { from: rowsRange().from, row: Number(t.getAttribute('aria-posinset')) - 1 };
      agendaList?.setPin(agendaStop.row);
    }
    if (timeline) {
      tabRow = t === slotEl ? slotRow : Number(t.closest<HTMLElement>('.fs-sched-lane')?.dataset.row ?? 0);
      syncLaneTab();
    }
    if (t === slotEl) navDay = units ? slotRow : Math.floor((slotAt - range.from) / DAY);
    else if (!navDays[navDay]?.some((n) => n.nav === id)) navDay = Math.max(0, navDays.findIndex((list) => list.some((n) => n.nav === id)));
    if (view === 'week-agenda') dayLists.forEach((l, d) => l?.setPin(d === navDay ? (navDays[d] ?? []).findIndex((n) => n.nav === id) : null));
  });

  // Commits. Each is one store transaction, so one undo step.

  /**
   * Writes one transaction; false when the store refused it. A `beforeCommit` hook refuses by throwing, which the store
   * runs after `write` and which leaves the store unchanged (packages/data README); a throw from `write` itself is a fault.
   */
  function written(write: (d: Draft<R>) => void): boolean {
    let wrote = false;
    try {
      store.transact((d) => {
        write(d);
        wrote = true;
      });
    } catch (err) {
      if (!wrote) throw err;
      refusal = err;
      reportFault(err, win);
      return false;
    }
    return true;
  }
  /** What the last refused write threw. */
  let refusal: unknown;
  /** Why the store refused a write of `title`: `messages.overlap` for a `refuseOverlap` hook (`@flowact/scheduling`), else `messages.refused`. */
  const refusedText = (title: string): string => {
    if (!(refusal instanceof OverlapRefusal)) return msgs.refused(title);
    const u = res?.records.get(refusal.resource);
    return msgs.overlap(title, u === undefined ? String(refusal.resource) : res!.name(u), when(refusal.start * MINUTE, refusal.end * MINUTE, false));
  };

  /**
   * Writes one transaction whose render focuses the event `wanted` accepts, in lane `row`; `aim` sets that target on the
   * scheduler that draws the event. False when the store refused it. A refused write or one that changes nothing renders
   * nothing, so the target goes and focus stays where the gesture left it.
   */
  function transactTo(write: (d: Draft<R>) => void, wanted: (o: Occurrence) => boolean, row: number | null = null, aim: Drop['focus'] = (w) => void (refocus = w)): boolean {
    aim(wanted);
    refocusRow = row;
    try {
      const ok = written(write);
      if (ok && home) home = { ...home, kept: true };
      return ok;
    } finally {
      aim(null);
      refocusRow = null;
    }
  }

  function settle(): void {
    gesture = NONE;
    endScroll();
    drawGhost(gesture);
    doc.removeEventListener('keydown', onDocKey, true);
  }

  /**
   * Adds an event from `start` to `end`; in resource timeline row or units view column `row` it is assigned to that resource.
   * With `edit`, as always in the week agenda, the editor opens on the new record first and only its Save writes.
   * False when nothing was made: no `create` option, a blocked or refused time, or an editor already open.
   */
  function create(start: number, end: number, allDay: boolean, row?: number, edit = view === 'week-agenda'): boolean {
    settle();
    // `readOnly: true` is the whole scheduler, so it makes no event either. A function answers about a record, and
    // there is none yet; an app that refuses a new event here leaves `create` out or returns null from it.
    if (!options.create || options.readOnly === true) return false;
    if (!allDay && refuseBlocked(start, end)) return false;
    const span = { start: start as WallTime, end: end as WallTime };
    const made = options.create({ ...span, allDay });
    if (made === null) {
      announce(msgs.createCancelled);
      return false;
    }
    return put(made, start, end, allDay, row, edit);
  }

  /** What a record dropped in from outside brings: the id it is stored under, if it is, and what to call once it is written. */
  interface Arrival {
    readonly id: Id | undefined;
    readonly done: (() => void) | undefined;
  }

  /** Writes `made` with the times and the resource of row `row`, or opens the editor on it. */
  function put(made: R, start: number, end: number, allDay: boolean, row?: number, edit = false, arrival?: Arrival): boolean {
    const span = { start: start as WallTime, end: end as WallTime };
    let timed: R;
    try {
      timed = times.write(made, span, writer);
    } catch (err) {
      announce(timeRefusal(err));
      return false;
    }
    const occ: Occurrence = { ...(times.read(timed) ?? { ...span, allDay }), id: arrival?.id ?? '' };
    if (edit) return openEditor(occ, timed, arrival);
    const lane = row === undefined ? undefined : lines()?.[row];
    // A record that is stored already leaves the resource it has for the row it lands on.
    const from = arrival ? (laneField?.read(timed)[0] ?? null) : null;
    const assigned = !lane || lane.key === from ? undefined : laneField?.move?.(timed, from, lane.key);
    // An assignment the field refuses, such as past `max` of a record `create` already assigned, leaves the record as made.
    const refused = lane !== undefined && lane.key !== from && assigned === undefined;
    const record = assigned ?? timed;
    if (arrival) {
      const clash = overlapIn(occ, record, occ.start, occ.end);
      if (clash) {
        announce(msgs.overlap(options.title(timed), clash.name, when(clash.run.start * MINUTE, clash.run.end * MINUTE, false)));
        return false;
      }
    }
    const before = byKey;
    const ok = transactTo((d) => (arrival?.id === undefined ? d.add(record) : d.update(arrival.id, () => record)), (x) => x.start === start && !before.has(keyOf(x)), refused ? null : (row ?? null));
    if (ok) arrival?.done?.();
    announce(ok ? msgs.created(when(start, end, allDay), lane && !refused ? lane.name : undefined, refused ? lane.name : undefined) : refusedText(options.title(timed)));
    return ok;
  }

  /** Where a new event starts: the next whole hour from now when the range shows today, else 9:00 on the range's first day; the range is the chosen day in the month list. */
  function newStart(): number {
    const t = now();
    const range = rowsRange();
    return t >= range.from && t < range.to ? Math.ceil(t / HOUR) * HOUR : range.from + 9 * HOUR;
  }
  /** The New event button and `createEvent()`. */
  const newEvent = (): boolean => create(newStart(), newStart() + HOUR, false, undefined, true);

  /** How long a dropped item lasts: its own length, else an hour, and whole days in a day cell. */
  const lengthIn = (item: DragItem, allDay: boolean): number => {
    const own = item.duration !== undefined && item.duration > 0 ? item.duration * MINUTE : HOUR;
    return allDay ? Math.ceil(own / DAY) * DAY : own;
  };

  /** The record `item` becomes from `start` to `end` on resource `lane`, asked of the app and of the rules a drop follows, or why it cannot go there. */
  function arrive(item: DragItem, start: number, end: number, allDay: boolean, lane?: Id | null): { readonly record: R; readonly arrival: Arrival } | { readonly refused: string } {
    const to: DropPlace = { start: start / MINUTE, end: end / MINUTE, ...(lane !== undefined && { lane }) };
    const block = allDay ? undefined : blockedIn(start, end);
    if (block) return { refused: msgs.blocked(when(block.from, block.to, false)) };
    const record = options.readOnly === true ? null : (options.dropIn?.({ data: item.data, to, allDay }) ?? null);
    if (record === null) return { refused: msgs.cannotDrop(item.label ?? msgs.newEvent) };
    const title = options.title(record);
    if (typeof options.readOnly === 'function' && options.readOnly(record)) return { refused: msgs.readOnly(title) };
    if (options.canDrop && !options.canDrop({ record, to })) return { refused: msgs.cannotDrop(title) };
    return { record, arrival: { id: store.ids().find((k) => store.get(k) === record), done: item.onDrop } };
  }

  /** The place under a dragged item, read as a drag to create reads it; null where the view takes none. */
  function landing(item: DragItem, x: number, y: number): { readonly surface: Surface; readonly start: number; readonly end: number; readonly row?: number } | null {
    const hit = rootOf(main).elementFromPoint(x, y);
    if (!hit || !main.contains(hit) || editing) return null;
    const surface: Surface | null = timeline ? (hit.closest('.fs-sched-lane') ? timeline.surface : null) : hit.closest('.fs-sched-col') ? 'time' : hit.closest('.fs-sched-cell') ? 'days' : null;
    if (!surface) return null;
    const p = pointAt({ kind: 'create', surface, column: cellAt(timeCols, x) } as Target, x, y);
    const start = (surface === 'days' ? Math.floor(p / 1440) * 1440 : Math.floor(p / snap) * snap) * MINUTE;
    const row = timeline ? (timeline.days ? undefined : rowAt(y)) : units ? cellAt(timeCols, x) : undefined;
    return { surface, start, end: start + lengthIn(item, surface === 'days'), ...(row !== undefined && { row }) };
  }
  const laneOf = (row: number | undefined): Id | null | undefined => (row === undefined ? undefined : (lines()?.[row]?.key ?? null));
  /** The last place a dragged item was asked about, as a drag asks on every pointer move. */
  let arriving: { readonly item: DragItem; readonly at: string; readonly refused: string | undefined } | null = null;
  /** Draws where `item` would land from viewport `x`, `y`, and why it cannot. */
  function hover(item: DragItem, x: number, y: number): void {
    const at = landing(item, x, y);
    if (!at) return drawGhost(NONE);
    const { surface, start, end, row } = at;
    const key = `${surface}:${start}:${end}:${row}`;
    if (arriving?.item !== item || arriving.at !== key) {
      const got = arrive(item, start, end, surface === 'days', laneOf(row));
      arriving = { item, at: key, refused: 'refused' in got ? got.refused : undefined };
    }
    drawGhost({ kind: 'keys', occ: null, surface, start, end, ...(row !== undefined && { lane: { from: row, to: row } }) });
    if (arriving.refused === undefined) return;
    for (const g of ghosts) {
      g.dataset.refused = '';
      g.textContent = arriving.refused;
    }
  }
  const offDrop =
    options.dropIn &&
    dropZone({
      root,
      over(item, x, y) {
        if (gesture.kind !== 'none') return;
        hover(item, x, y);
        const under = rootOf(main).elementFromPoint(x, y);
        armScroll(main.contains(under) ? under : null, x, y, () => hover(item, point.x, point.y));
      },
      leave() {
        arriving = null;
        if (gesture.kind !== 'none') return;
        endScroll();
        drawGhost(NONE);
      },
      drop(item, x, y) {
        const at = gesture.kind === 'none' && landing(item, x, y);
        if (!at) return;
        const allDay = at.surface === 'days';
        const got = arrive(item, at.start, at.end, allDay, laneOf(at.row));
        if ('refused' in got) announce(got.refused);
        else put(got.record, at.start, at.end, allDay, at.row, false, got.arrival);
      },
    });

  /** The event the keyboard is on, when it is on one: a copy and a paste both work from there. */
  const focusedEvent = (): Occurrence | undefined => {
    const at = activeIn(root)?.closest('.fs-sched-ev');
    return at ? occOf(at) : undefined;
  };

  /**
   * Takes the focused event, and every other selected record the screen shows when it is one of them, onto the
   * clipboard. A read-only event is copied like any other: a copy writes nothing. How many it took.
   */
  function copyEvents(): readonly Copied[] {
    const at = focusedEvent();
    if (!at || editing) return [];
    const events = editedWith(at, false).map((o) => ({ title: titleOf(o), start: o.start, end: o.end, allDay: o.allDay, record: store.get(o.id) }));
    clipboard = { store: new WeakRef(store), events };
    return events;
  }

  /**
   * Adds a copy of each event, all in one transaction and so one undo step, at the focused event or at the
   * keyboard's time slot. They keep their distance from the first one: by the exact amount between two times of
   * day, and by whole days when either end of the move is a whole day, so that a 10:00 event pasted on a month day
   * stays at 10:00. Where the keyboard holds a lane and no event has focus, every one of them lands in that lane,
   * as a create there does. Nothing is written when one of them is refused, by `create` returning null, by a
   * blocked time, or by a time field; the ones before it are dropped with it. How many it added.
   */
  function pasteEvents(events: readonly Copied[], own: boolean): number {
    const make = options.create;
    if (!make || options.readOnly === true || editing) return 0;
    if (!events.length) {
      announce(msgs.pasteNothing);
      return 0;
    }
    settle();
    const on = focusedEvent();
    const target = on?.start ?? slotAt;
    // A day cell and an all-day event name a day, not a time of day, so everything moves by whole days from there.
    const whole = on ? on.allDay : dayCells();
    const first = Math.min(...events.map((e) => e.start));
    const shift = target - first;
    const days = (Math.floor(target / DAY) - Math.floor(first / DAY)) * DAY;
    const row = !on && lines() !== undefined ? slotRow : undefined;
    const lane = row === undefined ? undefined : lines()?.[row];
    const made: R[] = [];
    let at = target;
    for (const e of events) {
      const start = e.start + (e.allDay || whole ? days : shift);
      const span = { start: start as WallTime, end: (start + e.end - e.start) as WallTime };
      if (!e.allDay && refuseBlocked(span.start, span.end)) return 0;
      // The record comes along only from a copy made here on this store; another store's records are another type.
      const copied = own && e.record !== undefined ? (e.record as R) : undefined;
      const record = make({ ...span, allDay: e.allDay }, copied);
      if (record === null) {
        announce(msgs.createCancelled);
        return 0;
      }
      try {
        // A copied record brings its series with it, so the rule and the exceptions are cleared as the times are written.
        const timed = times.write(record, { ...span, title: e.title, ...(copied !== undefined && { rrule: null, exdate: null, recurrenceId: null }) }, writer);
        // A lane the field refuses leaves the event where `create` made it, as a create's own refusal does.
        made.push((lane && lane.key !== null ? laneField?.move?.(timed, null, lane.key) : undefined) ?? timed);
      } catch (err) {
        announce(timeRefusal(err));
        return 0;
      }
      at = Math.min(at, start);
    }
    const before = byKey;
    const ok = transactTo((d) => {
      for (const record of made) d.add(record);
    }, (x) => x.start === at && !before.has(keyOf(x)), row ?? null);
    announce(ok ? msgs.pasted(made.length) : refusedText(events[0]!.title));
    return ok ? made.length : 0;
  }

  /**
   * Ctrl/Cmd+C, X and V. The browser sends these to the document when focus is on something that takes no text, so
   * the document listens and the scheduler acts while it holds focus. The system clipboard is reached only here: a
   * page may read it from a paste event alone, which is why `copyEvents` and `pasteEvents` keep their own.
   */
  const onClipboard = (e: ClipboardEvent): void => {
    const on = activeIn(root);
    // An app may draw anything inside an event box, a field of its own included, and the browser's own copy and
    // paste belong to a field. The scheduler's editor is already out by `editing`.
    if (e.defaultPrevented || !on || (on as HTMLElement).isContentEditable || on.localName === 'input' || on.localName === 'textarea') return;
    if (e.type === 'paste') {
      const text = e.clipboardData?.getData('text/plain') ?? '';
      // Text the last copy on this page wrote is that copy, records and all; any other text is read as text alone.
      // Windows hands line ends back as CR LF.
      const own = !text || text.replace(/\r\n/gu, '\n') === clipboardText(clipboard.events);
      if (!options.create || options.readOnly === true || editing) return;
      e.preventDefault();
      pasteEvents(own ? clipboard.events : clipboardEvents(text), own && clipboard.store?.deref() === store);
      return;
    }
    const events = copyEvents();
    if (!events.length) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', clipboardText(events));
    announce(msgs.copied(events.length));
    // A cut deletes under the rules of a delete, which leaves a read-only event where it is, though the copy took it.
    if (e.type === 'cut') removeEvent(focusedEvent()!);
  };
  doc.addEventListener('copy', onClipboard);
  doc.addEventListener('cut', onClipboard);
  doc.addEventListener('paste', onClipboard);

  /**
   * Under `blocked`, ends the gesture and says why when the range from `start` to `end` overlaps a blocked span, leaving
   * out those `was` already overlaps.
   */
  function refuseBlocked(start: number, end: number, was?: { readonly start: number; readonly end: number }): boolean {
    const block = blockedIn(start, end, was);
    if (block) {
      settle();
      announce(msgs.blocked(when(block.from, block.to, false)));
    }
    return block !== undefined;
  }

  /**
   * The first blocked span a timed occurrence of a record `ops` writes enters in the shown range, leaving out occurrences
   * at times one already had. An added record's id is the writer's, so it goes by a key of its own here.
   */
  function blockedAfter(ops: readonly PatchOp<R>[]): WallRange | undefined {
    if (!options.blocked) return undefined;
    const next = new Map<Id, R | undefined>(ops.map((op, i) => (op.op === 'add' ? [`\0${i}`, op.record] : [op.id, op.op === 'update' ? op.record : undefined])));
    const ids = [...store.ids(), ...[...next.keys()].filter((id) => !store.has(id))].filter((id) => !next.has(id) || next.get(id) !== undefined);
    const records: RowSource<R> = { ids: () => ids, get: (id) => (next.has(id) ? next.get(id) : store.get(id)) };
    const touched = (o: Occurrence): boolean => next.has(o.id) || (o.instance !== undefined && next.has(o.instance.series));
    const at = (o: Occurrence): string => `${o.start}/${o.end}`;
    const had = new Map<string, number>();
    for (const o of eventOccurrences(source, range)) if (touched(o)) had.set(at(o), (had.get(at(o)) ?? 0) + 1);
    for (const o of eventOccurrences({ ...source, records }, range)) {
      if (!touched(o) || o.allDay) continue;
      const n = had.get(at(o)) ?? 0;
      if (n) had.set(at(o), n - 1);
      else {
        const block = blockedIn(o.start, o.end);
        if (block) return block;
      }
    }
    return undefined;
  }
  /** A scope choice's writes, or why they are refused: an instance in the shown range would land in a blocked span. */
  const unblocked = (ops: PatchOp<R>[] | SchedulerRefusal): PatchOp<R>[] | SchedulerRefusal | string => {
    const block = 'kind' in ops ? undefined : blockedAfter(ops);
    return block ? msgs.blocked(when(block.from, block.to, false)) : ops;
  };

  /** Accepts the occurrence at `start` that an edit of `o` drew: of its own record, or of its series. */
  const edited =
    (o: Occurrence, start: number) =>
    (x: Occurrence): boolean =>
      x.start === start && (x.id === o.id || (o.instance !== undefined && x.instance?.series === o.instance.series));

  /**
   * Moves `o` to `start`, and to `end` after a resize. Without `end` the record keeps its length as read at
   * the commit, so a length set elsewhere during the gesture or the scope dialog survives. A `lane` change in the
   * resource timeline or the units view writes the assignment through the lane field in the same transaction; one the
   * field refuses writes nothing.
   *
   * A plain move of one of several selected events takes the rest of the selection with it, every member shifted by
   * the same time, in one transaction and one undo step. A resize and a drop on another scheduler stay single, as the
   * Gantt's group move does, and only the held event changes lane: the others keep their own resources. `canDrop`,
   * `blocked` and `refuseOverlap` refuse the whole group, naming the member they refused, because a group that lands
   * in part would lose the distances between its events.
   */
  function move(o: Occurrence, start: number, end: number | null, lane?: LaneMove, drop?: Drop): void {
    const rows = lines();
    const [from, to] = lane && rows && rows[lane.from]?.key !== rows[lane.to]?.key ? [rows[lane.from], rows[lane.to]] : [];
    const assign = drop ? (drop.to as (r: R) => R | undefined) : from && to ? (r: R): R | undefined => laneField?.move?.(r, from.key, to.key) : undefined;
    const name = drop ? drop.name : to?.name;
    const own = store.get(o.id);
    if (assign && (own === undefined || !assign(own))) {
      settle();
      announce(msgs.notMoved(titleOf(o), name ?? ''));
      return;
    }
    const members = end === null && !drop ? editedWith(o) : [o];
    const shift = start - o.start;
    // An all-day event has no time of day to move, so it takes the whole days the held event's start crossed: none
    // for a move inside one day. A timed member under an all-day event takes the shift, which is already whole days.
    const days = (Math.floor(start / DAY) - Math.floor(o.start / DAY)) * DAY;
    /** Where each member lands. The held one takes the gesture's own range; the rest take its shift and their length. */
    const places = members.map((m) => {
      if (m === o) return { occ: m, start, end: end ?? start + o.end - o.start };
      const at = m.start + (m.allDay ? days : shift);
      return { occ: m, start: at, end: at + (m.end - m.start) };
    });
    const changeOf =
      (at: (typeof places)[number]) =>
      (r: R): R => {
        const t = times.read(r) ?? at.occ;
        const timed = times.write(r, { start: at.start as WallTime, end: (at.occ === o && end !== null ? end : at.start + t.end - t.start) as WallTime }, writer);
        return at.occ === o ? (assign?.(timed) ?? timed) : timed;
      };
    for (const at of places) {
      // The receiving scheduler's `blocked` judged a drop on it.
      if (!drop && !at.occ.allDay && refuseBlocked(at.start, at.end, at.occ)) return;
      // `canDrop` refuses the place the same way. One gate for the pointer and the keyboard, which both land here.
      // A drop on a peer is left out: that scheduler's own `over` already asked its own `canDrop` about the place,
      // and the row here is not the row there.
      if (!drop && refusesDrop(at.occ, { start: at.start, end: at.end }, at.occ === o ? lane?.to : undefined)) {
        settle();
        announce(msgs.cannotDrop(titleOf(at.occ)));
        return;
      }
    }
    const moving = places.flatMap((at) => {
      const r = at.occ === o ? own : store.get(at.occ.id);
      return r === undefined ? [] : [{ occ: at.occ, next: (at.occ === o ? assign?.(r) : undefined) ?? r, start: at.start, end: at.end }];
    });
    const clash = overlapAfter(moving);
    if (clash) {
      settle();
      announce(msgs.overlap(clash.title, clash.name, when(clash.run.start * MINUTE, clash.run.end * MINUTE, false)));
      return;
    }
    /** The members the last `under` really edited, which the announcement counts. */
    let went: readonly Occurrence[] = members;
    const commit = (ops: readonly PatchOp<R>[]): void => {
      const label = namesOf(o, went.length);
      // Focus follows the event to the scheduler that draws it now.
      if (transactTo((d) => applyPatch(d, ops), edited(o, start), lane?.to ?? null, drop?.focus)) return announce(msgs.moved(label, when(start, end ?? start + o.end - o.start, o.allDay), name));
      // A recurring event keeps its preview while the scope dialog is open.
      drawGhost(gesture);
      announce(refusedText(label));
    };
    /** Every member's move under one scope, which only the ones that repeat read; the first refusal refuses the group. */
    const under = (scope: EditScope): PatchOp<R>[] | SchedulerRefusal => {
      const got = groupOps(
        places.map((at) => at.occ),
        (over, m) => editOccurrence(over, writer, m, m.instance ? scope : 'this', changeOf(places.find((at) => at.occ === m)!)),
      );
      if ('kind' in got) return got;
      went = got.done;
      return got.ops;
    };
    if (members.some((m) => m.instance)) {
      gesture = NONE;
      doc.removeEventListener('keydown', onDocKey, true);
      askScope(o, 'edit', (scope) => (drop ? under(scope) : unblocked(under(scope))), (ops) => ending(o, () => commit(ops)), () => {
        if (goHome(o)) return announce(`${msgs.moveCancelled}. ${shownText()}`);
        refocus = (x) => x.id === o.id && x.start === o.start;
        render();
        announce(msgs.moveCancelled);
      });
      return;
    }
    settle();
    let ops: PatchOp<R>[] | SchedulerRefusal;
    try {
      ops = under('this');
    } catch (err) {
      return announce(timeRefusal(err));
    }
    if (!('kind' in ops)) commit(ops);
  }

  /** How many edited occurrences of a series the edit `ops` removes, leaving out those drawn nowhere. One that is added again only moved with its series. */
  function lostExceptions(ops: readonly PatchOp<R>[]): number {
    const counts = (r: R | undefined): boolean => r !== undefined && fields.recurrenceId?.(r, originalZone(fields, r) ?? zone) !== undefined && !fields.instanceRemoved?.(r);
    return ops.reduce((n, op) => n + (op.op === 'remove' ? +counts(store.get(op.id)) : op.op === 'add' ? -counts(op.record) : 0), 0);
  }

  /**
   * Asks which instances of recurring `o` a change applies to. `ops` gives a choice's writes, or refuses the choice by an
   * `SchedulerRefusal` or the text to say, which keeps the dialog open with the reason; `commit` gets the writes. `cancel` runs
   * when it closes without them.
   */
  function askScope(o: Occurrence, action: 'edit' | 'delete', ops: (scope: EditScope) => readonly PatchOp<R>[] | SchedulerRefusal | string, commit: (ops: readonly PatchOp<R>[]) => void, cancel: () => void, scopes = SCOPES): void {
    const heading = el('h2', 'fs-card-title', msgs.recurring(action));
    heading.id = `${titleEl.id}-dialog`;
    dialog.setAttribute('aria-labelledby', heading.id);
    const alert = el('p');
    alert.setAttribute('role', 'alert');
    const choices = el('div', 'fs-sched-choices');
    let settled = false;
    /** The choice last answered with the edited occurrences it would remove; the same choice again goes on. */
    let warned: EditScope | undefined;
    for (const scope of scopes) {
      const label = msgs.scope(scope);
      choices.append(
        button(label, () => {
          let result: ReturnType<typeof ops>;
          try {
            result = ops(scope);
          } catch (err) {
            alert.textContent = timeRefusal(err, action);
            return;
          }
          if (typeof result === 'string') {
            alert.textContent = result;
            return;
          }
          if ('kind' in result) {
            alert.textContent = (result.kind === 'rdate' ? msgs.rdateRefused : msgs.scopeRefused)(label);
            return;
          }
          const lost = action === 'edit' && warned !== scope ? lostExceptions(result) : 0;
          if (lost > 0) {
            warned = scope;
            alert.textContent = msgs.exceptionsLost(label, lost);
            return;
          }
          settled = true;
          dialog.close();
          commit(result);
        }, undefined, 'outline', ''),
      );
    }
    const end = (): void => {
      if (settled) return;
      settled = true;
      dialog.close();
      cancel();
    };
    dialog.replaceChildren(heading, el('p', 'fs-card-desc', msgs.scopePrompt(action, titleOf(o))), choices, alert, button(msgs.cancel, end, undefined, 'ghost', ''));
    // The dialog's own Escape fires its close event a task later, after the next input may have read the old state; this ends it at once.
    dialog.onkeydown = (e) => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      end();
    };
    // Any other close. The close event of an earlier session can come after this one opened the dialog again.
    dialog.onclose = () => {
      if (!dialog.open) end();
    };
    dialog.showModal();
  }

  /**
   * Deletes `o`, and the rest of the selection when `o` is part of it, in one transaction and one undo step, asking
   * the scope once for the whole group when any of it repeats. `before` runs just before the write. A member whose
   * own delete is refused refuses the group: a part of it going would leave the rest without saying so.
   */
  function removeEvent(o: Occurrence, before?: () => void): void {
    if (refuseReadOnly(o)) return;
    const members = editedWith(o);
    /** The members the last `under` really deleted, which the announcement counts. */
    let went: readonly Occurrence[] = members;
    const removed = (ops: readonly PatchOp<R>[]): void => {
      before?.();
      const name = namesOf(o, went.length);
      announce(written((d) => applyPatch(d, ops)) ? msgs.deleted(name) : refusedText(name));
    };
    // A series' delete rewrites or removes its own detached occurrences, so it runs before them; otherwise the
    // result would turn on which member the gesture happened to hold. Stable within each part, and the
    // announcement still names the held event. A move keeps the order it was given: there the held event has to
    // land where it was dropped.
    const carried = (m: Occurrence): boolean => m.instance !== undefined && m.instance.series !== m.id && members.some((k) => k.id === m.instance?.series);
    const ordered = [...members.filter((m) => !carried(m)), ...members.filter(carried)];
    /** Every member's delete under one scope, which only the ones that repeat read. */
    const under = (scope: EditScope): PatchOp<R>[] | SchedulerRefusal => {
      const got = groupOps(ordered, (over, m) => deleteOccurrence(over, writer, m, m.instance ? scope : 'this'));
      if ('kind' in got) return got;
      went = got.done;
      return got.ops;
    };
    if (members.some((m) => m.instance)) askScope(o, 'delete', under, removed, () => {});
    else removed(under('this') as PatchOp<R>[]);
  }

  /**
   * The work calendar of the resources `record` is assigned to, several merged as the scheduling engine merges them;
   * the view calendar for a record with none, as the "Unassigned" row shades.
   */
  const calendarOf = (record: R): WorkCalendar | undefined => {
    const found = new Set<WorkCalendar>();
    for (const id of laneField?.read(record) ?? []) {
      const u = res?.records.get(id);
      const cal = u === undefined ? undefined : resourceCalendar(u);
      if (cal) found.add(cal);
    }
    const all = [...found];
    return all.length > 1 ? mergeCalendars(all) : (all[0] ?? calendar);
  };
  /** The series whose rule the default editor edits: `o`'s, or its own record as a series to be. */
  const ruleOf = (o: Occurrence, own: R) => {
    if (!fields.rrule) return undefined;
    const record = o.instance ? store.get(o.instance.series) : own;
    if (record === undefined) return undefined;
    const allDay = times.read(record)?.allDay ?? o.allDay;
    const original = allDay ? undefined : originalZone(fields, record);
    const at = eventTimes(source, original ?? zone).read(record);
    if (!at) return undefined;
    return {
      value: { rrule: fields.rrule(record) ?? null, exdate: fields.exdate?.(record, original ?? zone) ?? [] },
      start: { wall: at.start, dateOnly: allDay },
      zone: original ?? zone,
      floating: !allDay && original === undefined,
    };
  };

  /** The open event editor: the occurrence it edits, its dialog, and the editor in it. */
  type OpenEditor = EventEditor<R> & Partial<Pick<DefaultEditor<R>, 'repeat'>>;
  let editing: { readonly occ: Occurrence; readonly box: HTMLDialogElement; readonly view: OpenEditor } | null = null;
  /**
   * Where the event of `o` can go without a drag: its resource when the scheduler has resources, and the scheduler
   * holding it when another member is on the same store. The editor shows one select each; choosing another moves the
   * event there on save, judged by the same rules as a drop, and written in the save's one transaction.
   */
  function editorPlaces(o: Occurrence, record: R): EditorPlace<R>[] {
    const out: EditorPlace<R>[] = [];
    const moveLane = laneField?.move?.bind(laneField);
    if (res && moveLane) {
      const rows = resourceLines().rows;
      // The row the event is first assigned to, as `rowsOf` picks the row it is drawn in; "Unassigned" when it has none.
      const at = laneField!.read(record);
      const was = Math.max(0, rows.findIndex((r) => r.key !== null && at.includes(r.key)));
      out.push({
        label: msgs.resourceField,
        name: 'resource',
        options: rows.map((r, i) => ({ id: String(i), name: r.name })),
        value: String(was),
        move(r, to) {
          const row = rows[Number(to)]!;
          const next = moveLane(r, rows[was]!.key, row.key);
          if (next === undefined) throw new Error(msgs.notMoved(titleOf(o), row.name));
          const t = times.read(next) ?? o;
          // Each save asks anew: an answer kept from the last one may no longer hold.
          dropAsked = '';
          if (refusesDrop(o, { start: t.start, end: t.end }, undefined, row.key)) throw new Error(msgs.cannotDrop(titleOf(o)));
          const clash = overlapIn(o, next, t.start, t.end);
          if (clash) throw new Error(msgs.overlap(titleOf(o), clash.name, when(clash.run.start * MINUTE, clash.run.end * MINUTE, false)));
          return next;
        },
      });
    }
    const mine = member ? [...peers].filter((p) => p.store === store) : [];
    const here = mine.findIndex((p) => p.key === member?.key);
    if (mine.length > 1 && here >= 0)
      out.push({
        label: msgs.memberField,
        name: 'member',
        options: mine.map((p, i) => ({ id: String(i), name: p.label ?? String(p.key) })),
        value: String(here),
        move(r, to) {
          const peer = mine[Number(to)]!;
          const t = times.read(r) ?? o;
          // The receiving scheduler judges the move, as it judges a drop on it, and writes the key through its own field.
          const got = peer.take(o, t.start, t.end, member!.key);
          if ('refused' in got) throw new Error(got.refused);
          const next = (got.to as (record: R) => R | undefined)(r);
          if (next === undefined) throw new Error(msgs.notMoved(titleOf(o), peer.label ?? String(peer.key)));
          return next;
        },
      });
    return out;
  }

  const makeEditor = (body: HTMLElement, ctx: EventEditorContext<R>, own: R): OpenEditor =>
    options.editor?.(body, ctx) ??
    defaultEditor(body, ctx, {
      title: options.title(ctx.record),
      fields,
      zone,
      allDaySwitch: typeof fields.start === 'function' && fields.allDay !== undefined,
      series: ruleOf(ctx.occurrence, own),
      calendar: calendarOf(own),
      messages: msgs,
      timeEditorMessages: options.timeEditorMessages,
      dateGrid: options.dateGrid,
      segmentedInput: options.segmentedInput,
      locale: options.locale,
      hourCycle: options.hourCycle,
      calendarSystem: options.calendarSystem,
      weekStart: rangeOptions.weekStart,
      places: editorPlaces(ctx.occurrence, ctx.record),
      write: (w) => times.write(ctx.record, w, writer),
    });

  /**
   * Opens the editor of `o` in a modal dialog (APG dialog pattern). Save writes the changed fields, Delete removes the
   * event; a recurring event asks for the scope first, over the editor. Escape or Cancel closes it without a write.
   * With `draft`, a record not yet in the store, Save adds it and there is no Delete. A draft with `arrival` came from
   * outside, and its place is judged as a drop is. False when it did not open.
   */
  function openEditor(o: Occurrence, draft?: R, arrival?: Arrival): boolean {
    const own = draft ?? store.get(o.id);
    if (editing || own === undefined || refuseReadOnly(o)) return false;
    // As the event shows it: an instance of a series is the series record at the instance's times. An instance the
    // record's wall clock cannot name, such as the second instant of a TZID's repeated hour, has no such record.
    let record: R;
    try {
      record = draft ?? times.write(own, { start: o.start, end: o.end }, writer);
    } catch (err) {
      announce(timeRefusal(err));
      return false;
    }
    const name = draft ? options.title(draft) : titleOf(o);
    const box = el('dialog', 'fs-dialog fs-sched-dialog fs-sched-editor');
    const form = el('form');
    form.noValidate = true;
    const heading = el('h2', 'fs-card-title', msgs.editEvent(name));
    heading.id = `${titleEl.id}-editor`;
    box.setAttribute('aria-labelledby', heading.id);
    const body = el('div', 'fs-sched-fields');
    const error = el('p');
    error.setAttribute('role', 'alert');
    // Why the times are refused, beside them.
    const timesError = el('p');
    timesError.setAttribute('role', 'alert');
    body.addEventListener('input', () => void (timesError.textContent = ''));
    const actions = el('div', 'fs-dialog-foot fs-sched-actions');
    form.append(heading, body, error, actions);
    box.append(form);
    root.append(box);
    const view = makeEditor(body, { record, occurrence: o }, own);
    editing = { occ: o, box, view };

    const saveButton = el('button', 'fs-btn', msgs.save);
    /**
     * Writes `ops` as one transaction, then closes the editor with focus on the event `wanted` accepts. A write the store
     * refuses keeps the editor open with the entered values and says so there.
     */
    const commit = (ops: readonly PatchOp<R>[], said: string, wanted: (o: Occurrence) => boolean): void => {
      if (!written((d) => applyPatch(d, ops))) {
        error.textContent = refusedText(name);
        saveButton.focus();
        return;
      }
      closeEditor();
      focusDrawn(wanted, null);
      announce(said);
    };
    const save = (): void => {
      error.textContent = '';
      timesError.textContent = '';
      let patch: Partial<R>;
      let repeat: ReturnType<DefaultEditor<R>['repeat']>;
      // Read first: an editor that refuses a partly entered value says so in its own words, not the browser's.
      try {
        patch = Object.fromEntries(Object.entries(view.read()).filter(([k, v]) => !sameValue(v, record[k as keyof R]))) as Partial<R>;
        repeat = view.repeat?.();
      } catch (err) {
        error.textContent = err instanceof AmbiguousTimeError ? timeRefusal(err) : err instanceof Error ? err.message : String(err);
        return;
      }
      const invalid = box.querySelector<HTMLInputElement>(':is(input, select, textarea):invalid');
      if (invalid) {
        error.textContent = invalid.validationMessage;
        invalid.focus();
        return;
      }
      if (!draft && !Object.keys(patch).length && !repeat) return closeEditor();
      const change = (r: R): R => ({ ...r, ...patch });
      const made = times.read(change(record)) ?? o;
      const at = made.start;
      /** Says why the times are refused: beside the default editor's time fields, else in the dialog's alert. */
      const refuseTimes = (why: string): void => {
        const shown = body.querySelector('.fs-sched-time-fields');
        const inputs = [...(shown?.querySelectorAll('input') ?? [])];
        for (const i of inputs) i.setAttribute('aria-invalid', 'true');
        (shown ?? body).after(timesError);
        timesError.textContent = why;
        (inputs[0] ?? saveButton).focus();
      };
      // An own editor may not check it. A record that came in reversed still takes an edit of its other fields.
      const was = draft ? undefined : times.read(record);
      if (made.end < made.start && !(was?.start === made.start && was.end === made.end)) return refuseTimes(endBeforeStart());
      const block = made.allDay || (!draft && made.start === o.start && made.end === o.end) ? undefined : blockedIn(made.start, made.end);
      if (block) return refuseTimes(msgs.blocked(when(block.from, block.to, false)));
      /** Commits `ops` unless a shown instance of a series they write lands in a blocked span. */
      const checked = (ops: PatchOp<R>[], then: (ops: readonly PatchOp<R>[]) => void): void => {
        const why = unblocked(ops);
        if (typeof why === 'string') refuseTimes(why);
        else then(ops);
      };
      if (draft) {
        const before = byKey;
        const [op] = editOccurrence({ ...source, records: { ids: () => [], get: () => draft } }, writer, o, 'this', change, repeat) as PatchOp<R>[];
        const record = (op as { readonly record: R } | undefined)?.record ?? draft;
        if (arrival) {
          const lane = res ? (laneField!.read(record)[0] ?? null) : undefined;
          if (options.canDrop && !options.canDrop({ record, to: { start: at / MINUTE, end: made.end / MINUTE, ...(lane !== undefined && { lane }) } })) return refuseTimes(msgs.cannotDrop(options.title(record)));
          const clash = overlapIn(o, record, at, made.end);
          if (clash) return refuseTimes(msgs.overlap(options.title(record), clash.name, when(clash.run.start * MINUTE, clash.run.end * MINUTE, false)));
        }
        return checked([arrival?.id === undefined ? { op: 'add', record } : { op: 'update', id: arrival.id, record }], (ops) => {
          commit(ops, msgs.created(when(at, made.end, made.allDay)), (x) => x.start === at && !before.has(keyOf(x)));
          if (editing === null) arrival?.done?.();
        });
      }
      const saved = (ops: readonly PatchOp<R>[]): void => commit(ops, msgs.saved(name), edited(o, at));
      // A rule belongs to the series, so a new one cannot apply to this instance alone.
      // A cancelled scope goes back to the draft on Save, which a click in WebKit does not focus.
      if (o.instance) askScope(o, 'edit', (scope) => unblocked(editOccurrence(source, writer, o, scope, change, repeat)), saved, () => saveButton.focus(), repeat ? SCOPES.slice(1) : SCOPES);
      else checked(editOccurrence(source, writer, o, 'this', change, repeat) as PatchOp<R>[], saved);
    };
    const deleteButton = button(msgs.delete, () => removeEvent(o, closeEditor), undefined, 'ghost', '');
    deleteButton.classList.add('fs-sched-delete');
    actions.append(...(draft ? [] : [deleteButton]), button(msgs.cancel, closeEditor, undefined, 'outline', ''), saveButton);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
    // The dialog's own Escape fires its close event a task later; this ends the session at once.
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      closeEditor();
    });
    box.addEventListener('close', () => void (editing?.box === box && closeEditor()));
    box.showModal();
    return true;
  }

  /** Ends the edit session. The dialog puts focus back on the event, or, when a redraw replaced it, on its new element or the grid's tab stop. */
  function closeEditor(): void {
    const s = editing;
    if (!s) return;
    editing = null;
    s.view.destroy?.();
    s.box.close();
    s.box.remove();
    // WebKit refuses focus to the page the modal dialog made inert until its next style update; reading layout runs it.
    void root.offsetWidth;
    if (!root.contains(activeIn(root))) (drawnAs(keyOf(s.occ)) ?? main.querySelector<HTMLElement>('[data-nav][tabindex="0"]'))?.focus();
  }

  const unsubscribe = store.subscribe(() => {
    render();
    pruneSelected();
  });
  const unsubscribeResources = res?.records.subscribe?.(() => (isTimeline(view) || view.startsWith('units')) && render());
  /** Changes to and from the `narrow` view as the scheduler crosses its width. A hidden scheduler has no width to read. */
  function fitView(): void {
    const width = root.clientWidth;
    if (!narrow || width === 0 || width < narrow.width === isNarrow) return;
    isNarrow = !isNarrow;
    const was = view;
    if (!isNarrow && roomy !== null) navigate(date, roomy);
    if (!isNarrow || was === narrow.view) return;
    navigate(date, narrow.view);
    roomy = was;
  }
  /** Puts a time grid where it was, at first at the `scrollHour`. */
  function scrollGrid(grid: HTMLElement): void {
    scrollDue = grid.clientHeight === 0;
    if (scrollDue) return;
    grid.scrollTop = keepScroll ?? yAt(clamp((options.scrollHour ?? 7) * HOUR, dayFrom, dayTo));
    keepScroll = grid.scrollTop;
  }
  const resized = new ResizeObserver(() => {
    fitView();
    const grid = scrollDue && main.querySelector<HTMLElement>('.fs-sched-tg');
    if (grid) scrollGrid(grid);
    unitCols?.resize();
    const width = firstShown(timeCols)?.clientWidth;
    if ((width !== undefined && fitIn(width) !== fit) || (timeline && laneZoom(timeline.days ? DAY : range.to - range.from).width !== timeline.width) || (scrolls() ? scroll!.measure() : view === 'month' && monthFit() !== monthLanes)) render();
  });
  resized.observe(main);
  // Limit: the now line moves within its day column only; at midnight it stays put until the next render.
  // Colours follow tokens through CSS; the hour and lane heights and the gutter, which a font changes, are read again.
  const offTheme = onThemeChange(container, () => {
    const [nextHh, nextLane] = sizes();
    const labels = main.querySelector<HTMLElement>('.fs-sched-times>.fs-sched-gutter');
    if (nextHh === hh && nextLane === laneH && (!labels || gutterFor(labels) === gutter)) return;
    hh = nextHh;
    laneH = nextLane;
    minDuration = (MIN_EVENT_PX / hh) * HOUR;
    root.style.setProperty('--fs-sched-hh', `${hh}px`);
    root.style.setProperty('--fs-sched-lane', `${laneH}px`);
    render();
  });
  const tick = setInterval(() => {
    const t = now();
    if (t >= range.from && t < range.to) for (const line of main.querySelectorAll<HTMLElement>('.fs-sched-now')) placeNow(line, t);
  }, MINUTE);

  const period = options.connection?.period?.bind(options.connection);
  const overlaps = (record: R, w: WallRange): boolean => showsIn(record, fields, zone, w);
  const retry = button(msgs.retry, () => loadRange(), undefined, 'outline', 'xs');
  let loads = 0;

  function showLoad(load: Load): void {
    const focused = loadEl.contains(activeIn(loadEl));
    replaceLoad(load);
    // Replacing Retry would drop its focus to the body; the view's Tab stop is where the loaded events show.
    if (focused && !loadEl.contains(activeIn(loadEl))) main.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }

  function replaceLoad(load: Load): void {
    if (load.kind === 'loading') main.setAttribute('aria-busy', 'true');
    else main.removeAttribute('aria-busy');
    if (load.kind === 'idle') loadEl.replaceChildren();
    else if (load.kind === 'loading') loadEl.replaceChildren(msgs.loading);
    else {
      const note = msgs.loadError(load.error instanceof Error ? load.error.message : String(load.error));
      loadEl.replaceChildren(`${note} `, retry);
      announce(note);
    }
  }

  /** Asks for the shown range, then for one view length on each side so a step shows without waiting. Weeks that scroll ask for both at once. */
  function loadRange(shown = scrolls() ? scroll!.ask() : range): void {
    if (!period) return;
    const asked = ++loads;
    const current = (): boolean => asked === loads && !destroyed;
    showLoad({ kind: 'loading' });
    period(shown, zone, overlaps).then(
      () => {
        if (!current()) return;
        showLoad({ kind: 'idle' });
        if (scrolls()) return;
        const from = viewRange(view, stepDate(view, date, -1, rangeOptions), rangeOptions).from;
        const to = viewRange(view, stepDate(view, date, 1, rangeOptions), rangeOptions).to;
        // A failed side is asked for again when it shows.
        period({ from, to }, zone, overlaps).catch(() => {});
      },
      (error: unknown) => current() && showLoad({ kind: 'failed', error }),
    );
  }

  /** What is said of the view and the range it shows now. */
  const shownText = (): string => {
    const title = titleEl.textContent ?? '';
    return view === 'month' && monthWeeks !== undefined ? `${msgs.weeks(monthWeeks, 'view')}, ${title}` : msgs.viewShown(view, title);
  };

  /** One view length on; at the range end the date stays, so nothing redraws, loads, or announces again. */
  function stepView(dir: 1 | -1, byUser = false): void {
    const next = stepDate(view, date, dir, rangeOptions);
    if (next !== date) navigate(next, view, byUser);
  }

  /** Shows `nextView` at `next`; `byUser` reports what changed through the option callbacks. */
  function navigate(next: WallTime, nextView: SchedulerView = view, byUser = false): void {
    const was = { view, date };
    const { from } = range;
    // Throws before any state changes, so a refused view leaves the shown one intact.
    viewOk(nextView);
    viewRange(nextView, next, rangeOptions);
    // A month still scrolling has gone to a date the app has not heard of.
    const unsaid = scrolls() && scroll!.told();
    // The range asked for now shows, not the one a drag over the edge began in.
    home = null;
    cancelGesture(false);
    if (nextView !== view) {
      roomy = null;
      keepScroll = null;
      laneScroll = null;
    }
    view = nextView;
    date = next;
    if (scrolls()) scroll!.go(date);
    // A view or date change asks `blocked` again, so spans changed since the last call show.
    blockMemo = null;
    render();
    // A day chosen in the month list is said by the focus that goes to it; the range shown is the same.
    if (view !== 'month-list' || view !== was.view || range.from !== from) {
      loadRange();
      announce(shownText());
    }
    if (byUser && view !== was.view) options.onViewChange?.(view);
    if (date === was.date ? unsaid : byUser) options.onDateChange?.(date);
  }

  /** The views that draw a calendar. The year, agenda, month list and grid views read none, so a change there waits for the next draw. */
  const shadesCalendar = (): boolean => view !== 'year' && view !== 'agenda' && view !== 'month-list' && view !== 'grid';

  function setCalendars(next: SchedulerCalendars): void {
    if (sameCalendar(next.calendar, calendar) && sameCalendarMap(next.calendars, calendars)) return;
    calendar = next.calendar;
    calendars = next.calendars;
    const { calendar: _made, ...rest } = options;
    shownOptions = calendar ? { ...rest, calendar } : rest;
    if (!shadesCalendar()) return;
    // The held times were placed on the old calendar, and its shade is what the ghost was dropped against.
    cancelGesture(true);
    render();
  }

  const api: Scheduler<R> = {
    update() {
      blockMemo = null;
      render();
    },
    getView: () => view,
    getDate: () => date,
    getRange: shownRange,
    getRangeTitle: () => titleEl.textContent ?? '',
    setView: (v) => navigate(date, v),
    setDate: (d) => navigate(d),
    setCalendars,
    setFilter(next) {
      if (next === filter) return;
      filter = next;
      // No cancel here: the filter moves no time and no row, so a drag or keyboard move whose event the new filter
      // keeps goes on with its ghost drawn again, as it does through any other redraw. `render` ends the ones whose
      // held event is gone, and says so. A create gesture holds no event, so it always goes on.
      render();
    },
    getSelection: () => [...selected],
    getLinkSelection: () => links?.getSelection() ?? [],
    setLinkSelection: (ids) => links?.setSelection(ids),
    setSelection(ids) {
      const next = asIds(ids);
      if (sameSelection(next)) return;
      selected = new Set(next);
      paintSelected();
    },
    today: () => navigate(now()),
    next: () => stepView(1),
    previous: () => stepView(-1),
    // Asked before `create` runs, so the app makes no record for an editor that cannot open.
    createEvent: (at) => editing === null && (at ? create(at.start, at.end, at.allDay, undefined, true) : newEvent()),
    dropIn(item) {
      if (editing || !options.dropIn) return false;
      const start = newStart();
      const end = start + lengthIn(item, false);
      const got = arrive(item, start, end, false, res ? null : undefined);
      if ('refused' in got) {
        announce(got.refused);
        return false;
      }
      settle();
      return put(got.record, start, end, false, undefined, true, got.arrival);
    },
    setCollapsed,
    isCollapsed: (id) => collapsed.has(id),
    getCollapsed: collapsedRows,
    copyEvents: () => {
      const events = copyEvents();
      if (events.length) {
        announce(msgs.copied(events.length));
        // Best effort: a page may be refused the system clipboard, and then the scheduler's own copy is what a paste reads.
        void doc.defaultView?.navigator.clipboard?.writeText(clipboardText(events)).catch(() => {});
      }
      return events.length;
    },
    pasteEvents: () => pasteEvents(clipboard.events, clipboard.store?.deref() === store),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      home = null;
      if (self) peers.delete(self);
      doc.removeEventListener('copy', onClipboard);
      doc.removeEventListener('cut', onClipboard);
      doc.removeEventListener('paste', onClipboard);
      cancelGesture(false);
      closeEditor();
      tip?.destroy();
      offMenu?.();
      offDrop?.();
      links?.destroy();
      unsubscribe();
      unsubscribeResources?.();
      resized.disconnect();
      offTheme();
      clearInterval(tick);
      agendaList?.destroy();
      for (const l of dayLists) l?.destroy();
      scroll?.destroy();
      laneList?.destroy();
      dropGrid();
      releaseContents();
      root.remove();
    },
  };
  const self: Peer | undefined = member && {
    store,
    root,
    key: member.key,
    label: options.label,
    take(o, start, end, from) {
      dropAsked = '';
      const block = o.allDay ? undefined : blockedIn(start, end);
      const refused = readOnly(o)
        ? msgs.readOnly(titleOf(o))
        : block
          ? msgs.blocked(when(block.from, block.to, false))
          : refusesDrop(o, { start, end })
            ? msgs.cannotDrop(titleOf(o))
            : undefined;
      return refused === undefined ? { to: (r: R) => member.field.move?.(r, from, member.key) } : { refused };
    },
    // A drag from another scheduler is a gesture this one never starts, so what it asked before is forgotten here.
    enter: () => void (dropAsked = ''),
    over(o, at, time, from, hit, x, y) {
      // The receiving view's rules set the time: a time grid snaps the grabbed point to the pointer, a day cell keeps the time of day.
      const surface = timeline || units || !main.contains(hit) ? null : hit.closest('.fs-sched-col') && !o.allDay ? 'time' : hit.closest('.fs-sched-col, .fs-sched-cell') ? 'days' : null;
      if (!surface) {
        drawGhost(gesture);
        return null;
      }
      const p = pointAt({ kind: 'move', surface, occ: o }, x, y) * MINUTE;
      const step = snap * MINUTE;
      const start = surface === 'time' ? Math.round((p - (time ? at - o.start : 0)) / step) * step : o.start + midnight(p) - midnight(at);
      drawGhost({ kind: 'keys', occ: null, surface, start, end: start + o.end - o.start }, o.allDay);
      if (!o.allDay && blockedIn(start, start + o.end - o.start)) return null;
      // This scheduler's own rules judge a drop on it, `readOnly` and `canDrop` as well as `blocked`. A peer shares
      // the store (`peerDrop` matches on it), so the record is here to ask about. `over` reaches no lane: a drop
      // from another scheduler lands on a time grid or a day cell and moves the member, not a row.
      const refused = readOnly(o) ? msgs.readOnly(titleOf(o)) : refusesDrop(o, { start, end: start + o.end - o.start }) ? msgs.cannotDrop(titleOf(o)) : undefined;
      if (refused !== undefined) {
        for (const x of ghosts) {
          x.dataset.refused = '';
          x.textContent = refused;
        }
        return null;
      }
      return { start, to: (r: R) => member.field.move?.(r, from, member.key), name: options.label, focus: (wanted) => void (refocus = wanted) };
    },
    leave: () => drawGhost(gesture),
  };
  if (self) peers.add(self);
  schedulerState.set(api, (() => [shownOptions, source, shows, calendarSystem, fmt, msgs, rangeOptions, hh, maxLanes, minEventWidth, shown, minDuration, fit, timeline, units, heads, unitWidth(), now, rtl, root, laneH, gutter, rowsRange]) as () => SchedulerState);
  if (options.tooltip) {
    const tooltip = options.tooltip;
    tip = createTooltip<SchedulerTooltipContext<R>>(root, {
      scroller: main,
      rtl,
      at: (node) => {
        const el = node.closest<HTMLElement>('.fs-sched-ev,.fs-sched-agenda-row');
        const key = el?.dataset.key;
        return el && key ? { el, key } : null;
      },
      shown: (key) => drawnAs(key) ?? null,
      context: (anchor, key) => {
        const o = byKey.get(key);
        // The agenda row is the one drawn event without a surface of its own.
        return o === undefined ? null : { ...contentContext(o, (anchor.dataset.surface as EventSurface | undefined) ?? 'agenda'), anchor };
      },
      // A drag, a keyboard move, the editor, the scope dialog and the "+K" list each keep Escape and the pointer.
      busy: () => gesture.kind !== 'none' || editing !== null || dialog.open || pop.matches(':popover-open') || links?.active() === true,
      draw: tooltip,
    });
  }
  links = options.links?.({
    root,
    main,
    store,
    options,
    rtl,
    lane: () => laneH,
    timeline: () => timeline,
    grid: () => laneList?.element,
    occOf,
    locked: (id) => refuseReadOnly({ id } as Occurrence),
    busy: () => gesture.kind !== 'none' || editing !== null || dialog.open,
    selected: () => (selected.size === 1 ? [...selected][0] : undefined),
    nav: laneNav,
    focus: focusLane,
    write: written,
    refused: refusedText,
    announce,
  });
  scroll = options.monthScroll?.({
    root,
    options: rangeOptions,
    date: () => date,
    shown,
    stepShown,
    text: fmt,
    events: eventsIn,
    least: () => NUM_PX + MORE_PX + (options.maxLanes ?? 1) * laneH,
    moving() {
      if (gesture.kind === 'drag' || gesture.kind === 'keys') home ??= { date, range, top: scroll!.top(), slotAt, tabStop, byKey };
    },
    follow(next) {
      date = next as WallTime;
      titleBar();
    },
    draw: slideWeeks,
    load: (w) => scrolls() && loadRange(w),
    // A gesture that waits for the dialog of a repeating event is not over.
    busy: () => gesture.kind !== 'none' || home !== null,
    rest(changed) {
      if (!scrolls()) return;
      focusIn = main.contains(activeIn(main));
      if (!focusIn) setWeekStop();
      if (!changed) return;
      announce(shownText());
      options.onDateChange?.(date);
    },
  });
  scroll?.go(date);
  render();
  loadRange();
  return api;
}
