/**
 * What every view tells the app about the records the user picked and the record the user wants to open, and what the
 * app tells every view about the records it may not edit and the places it may not drop on. One shape across the
 * views, so an app keeps one selection across them, opens its own screen from any of them, and writes one lock and
 * one drop rule for all of them.
 */
import type { Id, Scalar } from '@flowact/data';

/** The payload of `onSelectionChange`: the ids of every selected record, in the order the view holds them. */
export interface SelectionChange {
  readonly ids: readonly Id[];
}

/**
 * Which part of a view the open gesture hit: `item` a box on a time axis (a Gantt bar or segment, a Scheduler event,
 * a Timeline view item), `row` a table row, `undated` an entry in a list of records with no dates, `more` a "+2 more"
 * entry, `card` a Kanban card, `node` a Graph box. A minor version can add a value, so an app that switches on it
 * needs a `default` branch.
 */
export type OpenPart = 'item' | 'row' | 'undated' | 'more' | 'card' | 'node';

/** The payload of `onOpen`. */
export interface OpenInfo<R> {
  readonly id: Id;
  readonly record: R;
  readonly part: OpenPart;
  /**
   * Wall-clock minute the box hit starts at, where one record is drawn as several boxes, as a Scheduler occurrence
   * is. A view that draws one box per record leaves it out.
   */
  readonly start?: number;
  /**
   * The gesture: a `dblclick` or a `keydown`. `preventDefault()` on it inside the handler stops what the view itself
   * does with that gesture, and nothing else changes without the handler.
   */
  readonly event: Event;
}

/**
 * The payload of `onMenu`: the record a menu was asked for, and where to draw it. `event` is a `contextmenu` for a right
 * click, a `touchend` for a long press, or a `keydown` for Shift+F10; `preventDefault()` on it keeps the browser's menu,
 * or the view's own, from opening.
 */
export interface MenuInfo<R> extends OpenInfo<R> {
  /** The place in client pixels: under the pointer, or at the lower inline start corner of the focused record for a key. */
  readonly x: number;
  readonly y: number;
}

/**
 * Whether a view may edit a record. `true` locks every record, a function locks the records it answers true for.
 * Default `false`. A locked record draws no resize, link or progress handle, and no gesture of any kind, pointer,
 * touch or keyboard, moves it, resizes it, deletes it, links it or edits it in place; a keyboard attempt says why
 * through the view's live region. It is still selected, opened, copied and exported. The view asks the function
 * while it draws, so it runs once per shown record and not once per stored one, and the answer may change between
 * draws.
 */
export type ReadOnly<R> = boolean | ((record: R) => boolean);

/**
 * Where a drag would put a record, in the axes the view lays records out on. Each view fills only the members it
 * places by, so one `canDrop` answers for all of them: a member a view does not place by is left out.
 */
export interface DropPlace {
  /**
   * The wall-clock minutes the record would take, `end` exclusive. Gantt, Scheduler and Timeline view fill them,
   * after snapping; Kanban leaves them out.
   */
  readonly start?: number;
  readonly end?: number;
  /**
   * What would hold the record: the Scheduler resource, the Timeline view lane, the Kanban lane. `null` is the
   * view's unnamed lane, such as a Scheduler event with no resource. Left out by a view, or a scene of one, with no
   * lanes.
   */
  readonly lane?: Scalar | null;
  /** The Kanban column. The other three views leave it out. */
  readonly column?: Scalar;
  /**
   * The tree parent the record would hang under, `null` for the top level. Only the Gantt fills it, and only for a
   * row drag, Alt+Arrow, or a drop from outside, the gestures that change a parent; a bar drag over the timeline leaves it out. A view
   * with no tree leaves it out. Moving a task under another project's parent is the usual thing to refuse here.
   */
  readonly parent?: Id | null;
}

/** What `canDrop` is asked. */
export interface DropQuery<R> {
  readonly record: R;
  readonly to: DropPlace;
}
