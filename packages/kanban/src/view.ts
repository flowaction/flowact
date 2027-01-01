/**
 * Framework-free Kanban board on a store: lanes x columns of virtualized cards, selection, pointer
 * and keyboard drag that plan and apply moves through the board model, and WIP state in the headers.
 * Each card element gets one view from the `card` factory; every view is destroyed exactly once.
 * Enter or a double click on a card opens its editor in a modal dialog; a save is one store transaction.
 */
import { historyKey, sameValue, type FieldOf, type Id, type Relation, type RelationField, type Scalar, type SortKey, type Store } from '@flowact/data';
import { onThemeChange, readDensity, type DropQuery, type MenuInfo, type OpenInfo, type ReadOnly, type RowView, type SelectionChange } from '@flowact/dom';
import { activeIn, announce as sayIn, placeInOrder, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, rootOf, watchMenu, dropFirstView } from '@flowact/dom/internal';
import { AmbiguousTimeError, type DateTextOptions, type TimeField, type WallTime } from '@flowact/time';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import { COLLAPSED_WIDTH, access, applyMove, deriveBoard, type Access, type Board, type BoardConfig, type KanbanColumn, type KanbanLane, type MoveRefusal, type WipState } from './board.ts';
import type { KanbanColumnChange, KanbanColumnEdit } from './column-edit.ts';
import type { KanbanColumnMessages } from './column-messages.ts';
import { cardDates, type CardDate } from './date.ts';
import { fieldEditor, type CardEditor, type CardEditorFactory, type CardField } from './editor.ts';
import { cardHeights, ESTIMATE, GAP, type CardHeights } from './heights.ts';
import { icon, ICON_STYLE, type IconMap } from './icons.ts';
import { adoptStyle, BADGE_CSS, BASE_CSS, FIELD_CSS, SURFACE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { noSelection, pruneSelection, selectCard, step, successor, type GridPos, type Selection, type StepKey } from './interaction.ts';
import { STATE, type KanbanState } from './state.ts';
import { STYLE } from './style.ts';
import { DEFAULT_MESSAGES, type KanbanMessages } from './messages.ts';

/** A card position: column and lane ids (lane null on a board without lanes) and the index among the cell's visible cards. */
export interface CardPlace {
  readonly column: Scalar;
  readonly lane: Scalar;
  readonly index: number;
}

export type CollapseKind = 'column' | 'lane';

/** The collapsed columns and lanes by id, as plain data. Every other one is open. */
export interface KanbanCollapsed {
  readonly columns?: readonly Scalar[];
  readonly lanes?: readonly Scalar[];
}

export interface DragInfo {
  /** The dragged cards in board order. */
  readonly ids: readonly Id[];
  readonly via: 'pointer' | 'keyboard';
}

/**
 * Board events by name, each passed to its `on…` option. Each user gesture fires each event at most once. Changes the board makes on its own
 * (a store write that removes the focused or selected cards, a setter that filters them out) fire too; a
 * method never reports the change it was asked to make. Every `dragStart` ends in exactly one `move`,
 * `moveRefused`, or `dragCancel`.
 */
export interface KanbanEvents {
  readonly selectionChange: SelectionChange;
  /** The card holding the board's tab stop changed; when it stops being shown, the nearest card in its column takes it. Null when no card holds it. */
  readonly focusChange: { readonly id: Id | null };
  readonly dragStart: DragInfo;
  /** Escape, a drop outside the open cells or where the cards already are, a collapse during the drag, or the dragged cards or cells vanishing. */
  readonly dragCancel: DragInfo;
  /** A drop the store accepted. `from[i]` is where `ids[i]` was; `to` is where the first card landed. */
  readonly move: DragInfo & { readonly from: readonly CardPlace[]; readonly to: CardPlace };
  /** A drop the board refused (WIP `block`, an undefined column or lane, or a plan stale twice); the store is unchanged. */
  readonly moveRefused: DragInfo & { readonly to: CardPlace; readonly refusal: MoveRefusal };
  /** The user collapsed or expanded a column or a lane. Every collapsed one, as `getCollapsed` gives them. */
  readonly collapsedChange: KanbanCollapsed;
  /**
   * The user moved or renamed a column (`columnEdit`). The board shows nothing new until the app passes `columns`, or a
   * list of its own, to `setColumns`; an app that does not leaves the board as it is.
   */
  readonly columnChange: KanbanColumnChange;
}

/** `onSelectionChange` and so on: one optional callback per event in `KanbanEvents`. */
export type KanbanCallbacks = {
  readonly [K in keyof KanbanEvents as `on${Capitalize<K>}`]?: (event: KanbanEvents[K]) => void;
};

/** The view of one card element. `update(record, index)` writes it, on first use and on every reuse. */
export interface CardView<R> extends RowView<R> {
  /**
   * For a view that writes after `update` returns, as a framework that renders in its next flush: writes what the last
   * `update` gave now. `kanbanScene` calls it before it reads the card's text.
   */
  flush?(): void;
}

export interface KanbanOptions<R> extends BoardConfig<R>, KanbanCallbacks {
  readonly store: Store<R>;
  /** Creates the view of one card element. */
  readonly card: (el: HTMLElement) => CardView<R>;
  /**
   * Card height in px, one for every card, or `'auto'` for cards as tall as what they hold. An `'auto'` card is measured
   * when it is drawn and whenever its size changes; one not drawn yet counts with an estimate.
   */
  readonly cardHeight: number | 'auto';
  /** Height of a lane's card area in px. Default: four cards, of 96 px each with `cardHeight: 'auto'`. */
  readonly laneHeight?: number;
  /** Column width in px. Default 272. */
  readonly columnWidth?: number;
  /** Accessible name of the board. Default "Kanban board". */
  readonly label?: string;
  /**
   * Controlled selection: the board shows these cards and reports gestures through `onSelectionChange` without
   * applying them; call `setSelection` to apply. Ids it does not hold are not drawn and not reported as a change.
   */
  readonly selection?: readonly Id[];
  /**
   * The user asked to open a card: a double click, Enter or Ctrl/Cmd+Enter on it (`part` `card`), once per gesture.
   * `preventDefault()` in the handler stops what the board itself does with that gesture (its card editor); without
   * the handler nothing changes. Read when the board is created.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asked for a menu on a card (`part` `card`): a right click, a long press lifted in place, or Shift+F10 or the menu key on
   * the focused card. The app draws its own at `x`, `y` (client pixels). `preventDefault()` on `event` stops the built-in menu.
   * Whether it is set is read when the view is created.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
  /**
   * Which cards may not be edited: `true` for the whole board, or a rule asked about each record. A locked card is
   * not dragged, by pointer, touch or keyboard, and opens no editor; it is still selected, opened and read out as
   * any other, is not marked disabled, and the app's own controls drawn inside it keep their keys.
   */
  readonly readOnly?: ReadOnly<R>;
  /**
   * Whether the record may be dropped in that cell, asked while a drag runs and at each keyboard step, and only
   * when the slot changes. A cell this refuses is drawn blocked and writes nothing. `to` carries the column and
   * the lane. The board's own rules, a WIP limit among them, are asked first.
   */
  readonly canDrop?: (drop: DropQuery<R>) => boolean;
  /**
   * Lets the user reorder the columns, by dragging a header or by keys, and rename one in place: pass `kanbanColumnEdit`
   * from this package. The app owns the columns: it hears of a change through `onColumnChange` and answers with
   * `setColumns`. No card changes by it. `readOnly: true` turns it off. Read when the board is created.
   */
  readonly columnEdit?: KanbanColumnEdit;
  /**
   * Whether the user may move or rename a column that way. False, or a text that says why, refuses: nothing is reported
   * through `onColumnChange`, and the board says it. Asked while a header is dragged, when its place changes, and before
   * a change is reported. Default: every change is allowed.
   */
  readonly canChangeColumn?: (change: KanbanColumnChange) => boolean | string;
  /** Replaces some or all of `DEFAULT_MESSAGES`, and of `DEFAULT_COLUMN_MESSAGES` with `columnEdit`. Read when the board is created. */
  readonly messages?: Partial<KanbanMessages & KanbanColumnMessages>;
  /**
   * Replaces the column and lane toggle icon (`chevron-right`, turned down when open) and the editor's remove icon (`x`)
   * with SVG path data or markup. Read when the board is created; other icons follow the preset's icon set.
   */
  readonly icons?: IconMap;
  /** Fields of the default card editor. Without them and without `editor`, cards have no editor. */
  readonly fields?: readonly CardField<R>[];
  /**
   * The columns and lanes collapsed at creation, as `getCollapsed` gave them. Every other one is open. Changed with
   * `setCollapsed`.
   */
  readonly collapsed?: KanbanCollapsed;
  /** Replaces the default card editor. */
  readonly editor?: CardEditorFactory<R>;
  /**
   * The zone whose wall clock the default editor shows and writes `time` fields in. Default: the runtime's zone. A board
   * several people edit should fix it to the project's zone, so everyone enters the same wall clock.
   */
  readonly zone?: string;
  /** The work calendar whose days off the default editor notes on a date entered in a `time` field. Display only. Default: none. */
  readonly calendar?: TimeEditorOptions['calendar'];
  /** Replaces some or all of the texts of the default editor's time inputs (`@flowact/time-editor` `DEFAULT_MESSAGES`). */
  readonly timeEditorMessages?: Partial<TimeEditorMessages>;
  /**
   * Adds a date grid to the default editor's date and date-and-time inputs: pass `dateGrid` from `@flowact/time-editor`.
   * The grid shows `locale`, `calendarSystem` and `weekStart`. Default: none, so its code is left out of a bundle that does not import it.
   */
  readonly dateGrid?: TimeEditorOptions['dateGrid'];
  /**
   * Shows the date and time inputs of the default editor as sections of the suite's own, the same in every browser: pass
   * `segmentedInput` from `@flowact/time-editor`. They follow `locale`, `hourCycle` and `calendarSystem`.
   * Default: the browser's own inputs, so its code is left out of a bundle that does not import it.
   */
  readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
  /** First day of a row in the default editor's date grid (`dateGrid`): 0 Sunday to 6 Saturday. Other values throw RangeError. Default: 1, Monday. */
  readonly weekStart?: number;
  /**
   * A time each card shows at its foot, below the card view's content: a date for a date-only value, a date and time
   * otherwise, in the board's `zone`, as `locale`, `hourCycle` and `calendarSystem` write it. Display only. Default: none.
   */
  readonly cardDate?: TimeField<R>;
  /**
   * The end of the time `cardDate` starts: the card shows both as one range text, as `Intl.DateTimeFormat`
   * `formatRange` writes it. A date-only end is the last day shown. Read only with `cardDate`; an empty end shows the
   * start alone, an empty start the end alone. Display only. Default: none.
   */
  readonly cardEnd?: TimeField<R>;
  /**
   * Marks a card overdue when the last date it shows (`cardEnd`, else `cardDate`) is before `now`, a date-only one when
   * its day is before today: the card gets `data-overdue` and its date an icon named `messages.overdue`. A function
   * picks the cards that can be overdue, so a done card can be left out; the board knows no status. Read when a card is
   * drawn. Default: false.
   */
  readonly overdue?: boolean | ((record: R) => boolean);
  /** The current wall time in the board's `zone`, for `overdue`. Default: the runtime's clock. */
  readonly now?: () => WallTime;
  /** BCP 47 locale of `cardDate` text. Default: the runtime's. */
  readonly locale?: string;
  /** Hour cycle of `cardDate` text. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /** `Intl` calendar id of `cardDate` text, such as `persian`. Changes the text only; values stay Gregorian. Default: the locale's. */
  readonly calendarSystem?: string;
  /**
   * Field holding a card's relations to other cards. A card shows how many cards it relates to in either direction,
   * the focused card's related cards are marked, and R and Shift R move focus through them. `kind` is not read. A
   * relation to a record missing from the store is not shown and stays in the record. Display only: nothing moves or
   * schedules from relations.
   */
  readonly relations?: FieldOf<R, readonly Relation[]> | RelationField<R>;
}

/**
 * The options `Kanban.update` changes on a board already on screen. A key the object leaves out keeps the value the
 * board has; a key set to `undefined` reads as the option's default, as creation does.
 */
export type KanbanUpdate<R> = { readonly [K in 'overdue' | 'now']?: KanbanOptions<R>[K] | undefined };

export interface Kanban<R> {
  /**
   * Applies `next` and draws the board again, keeping its scroll, selection and focus: what an app that toggles
   * `overdue`, or whose `card` view now draws differently, needs. With no argument it only draws again.
   */
  update(next?: KanbanUpdate<R>): void;
  /** The board's scrolling root element. */
  readonly element: HTMLElement;
  /** The board as last derived from the store. */
  getBoard(): Board<R>;
  /** The selected cards, as the board holds them: what the last `selectionChange` reported, or what was applied. */
  getSelection(): readonly Id[];
  /**
   * Shows these cards as selected, dropping ids the board does not hold and repeats. The last one left becomes the
   * anchor a Shift gesture extends from. Does not fire `selectionChange`, and the same ids again change nothing.
   */
  setSelection(ids: readonly Id[]): void;
  /**
   * The setters below update the board in place: cells whose column and lane stay keep their elements and
   * scroll, the board keeps the cell at its top start corner (top right in `rtl`) where it was, and focus and
   * selection stay on cards still shown. Selected or focused cards that are no longer shown are dropped and reported.
   */
  setColumns(columns: readonly KanbanColumn[]): void;
  setLanes(lanes: readonly KanbanLane[]): void;
  setFilter(filter: ((record: R) => boolean) | undefined): void;
  /**
   * Orders each cell by these keys, then rank (`BoardConfig.sort`); null orders by rank alone. While sorted, a drag
   * cannot reorder a cell: its drop slot sits where the sort puts the cards, and a drop writes only the column and lane.
   */
  setSort(keys: readonly SortKey<R>[] | null): void;
  /** Changes `cardHeight`. Keeps the card at the top of each cell there. */
  setCardHeight(height: number | 'auto'): void;
  isCollapsed(kind: CollapseKind, id: Scalar): boolean;
  setCollapsed(kind: CollapseKind, id: Scalar, collapsed: boolean): void;
  /** Shows exactly these columns and lanes collapsed, from `getCollapsed` or saved data. Ids the board does not hold are kept. */
  setCollapsed(collapsed: KanbanCollapsed): void;
  /** Every collapsed column and lane, as plain data for `collapsed` or `setCollapsed`. */
  getCollapsed(): KanbanCollapsed;
  /** Scrolls the card's cell and the board so the card is in view. False when the card is not shown (unknown, filtered out, or collapsed). */
  scrollToCard(id: Id): boolean;
  /** Scrolls the card into view and focuses it. False when the card is not shown. */
  focusCard(id: Id): boolean;
  destroy(): void;
}

const DRAG_THRESHOLD = 5;
const EDGE = 48;
const LTR_KEYS: Readonly<Record<string, StepKey>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'back', ArrowRight: 'forward', Home: 'home', End: 'end' };
/** Columns run right to left in `rtl`, so the arrows follow what the user sees. */
const RTL_KEYS: Readonly<Record<string, StepKey>> = { ...LTR_KEYS, ArrowLeft: 'forward', ArrowRight: 'back' };
type HeaderWip = 'ok' | 'at' | 'over' | 'blocked';
/** Puts every record in one cell, for ordering a few cards as a cell would. */
const ONE_CELL = { read: () => null, write: <T>(r: T): T => r };

interface Slot<R> {
  readonly el: HTMLElement;
  readonly view: RowView<R>;
  id: Id | null;
  record: R | undefined;
  index: number;
  /** Put in the page since the last measuring, with `cardHeight: 'auto'`. */
  fresh: boolean;
  /** The relation count marker, made on first use. */
  marker: HTMLElement | null;
  /** The `cardDate` text and overdue icon, made on first use. */
  date: HTMLElement | null;
}

interface CellView<R> {
  lane: number;
  column: number;
  readonly el: HTMLElement;
  readonly canvas: HTMLElement;
  readonly slots: Map<Id, Slot<R>>;
}

interface Header {
  readonly el: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly title: HTMLElement;
  readonly label: HTMLElement;
  readonly count: HTMLElement;
  readonly state: HTMLElement;
}

type Drag =
  | { readonly kind: 'idle' }
  /** A mouse or pen press: the drag starts once it moves `DRAG_THRESHOLD`. */
  | { readonly kind: 'press'; readonly id: Id; readonly x: number; readonly y: number }
  /** A touch press: the drag starts when `timer` fires, unless the touch moved or scrolled away first. */
  | { readonly kind: 'hold'; readonly id: Id; readonly x: number; readonly y: number; readonly timer: number }
  | {
      readonly kind: 'drag';
      readonly via: 'pointer' | 'keyboard';
      /** The card the drag started from; keyboard focus returns to it on cancel. */
      readonly from: Id;
      /** How announcements name the moving cards. */
      readonly name: string;
      ids: readonly Id[];
      moving: ReadonlySet<Id>;
      /** Visible ids per cell without the moving cards, `rest[lane][column]`. */
      rest: (readonly Id[])[][];
      target: GridPos | null;
      x: number;
      y: number;
      readonly ghost: HTMLElement | null;
    };

interface EditSession<R> {
  readonly id: Id;
  /** The record when the editor opened; a save writes only the fields whose draft differs from it. */
  readonly base: R;
  readonly dialog: HTMLDialogElement;
  /** The refusal message, a live alert. */
  readonly error: HTMLElement;
  readonly view: CardEditor<R>;
  /** The controls the last refused save marked invalid. */
  invalid: HTMLElement[];
}

let serial = 0;

export function createKanban<R>(container: HTMLElement, options: KanbanOptions<R>): Kanban<R> {
  if ('onCollapseChange' in options) throw new TypeError('onCollapseChange is now onCollapsedChange');
  const { store, card: factory } = options;
  const doc = container.ownerDocument;
  const win = doc.defaultView as Window;
  const uid = `fs-kb${++serial}`;
  let config: BoardConfig<R> = options;
  /** The heights of the cards with `cardHeight: 'auto'`, or null when `cardHeight` is the height of every card. */
  let heights: CardHeights | null = options.cardHeight === 'auto' ? cardHeights(ESTIMATE) : null;
  let cardHeight = options.cardHeight === 'auto' ? ESTIMATE : options.cardHeight;
  let slotH = cardHeight + GAP;
  const columnWidth = options.columnWidth ?? 272;
  const hasLanes = options.lane !== undefined;
  const fields = options.fields ?? [];
  for (const f of fields) if (f.duration?.basis === 'work' && !f.workDay) throw new Error(`Field "${f.key}" holds work durations: it needs workDay`);
  const { calendar, dateGrid, segmentedInput, locale, hourCycle, calendarSystem, weekStart } = options;
  if (weekStart !== undefined && (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6)) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
  const time = { zone: options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, messages: options.timeEditorMessages ?? {}, calendar, dateGrid, segmentedInput, locale, hourCycle, calendarSystem, weekStart };
  /** The card's date text and whether it is overdue, read again when `update` changes `overdue` or `now`. */
  const readDates = (): ((record: R) => CardDate) | undefined => options.cardDate && cardDates({ ...options, cardDate: options.cardDate }, time.zone);
  let dateOf = readDates();
  const makeEditor: CardEditorFactory<R> | undefined = options.editor ?? (fields.length ? (el, ctx) => fieldEditor(el, ctx, time, { store, messages: msgs, icons: options.icons }) : undefined);
  let defs = new Map<unknown, KanbanColumn>(options.columns.map((c) => [c.id, c]));
  const relationField = options.relations === undefined ? undefined : access(options.relations);

  /**
   * Four card slots scaled by the theme's `--fs-density`, rounded to whole slots: the card height is an
   * explicit option and does not scale, so a lane of 4 x density slots would end mid-card.
   */
  const laneDefault = (): number => Math.max(1, Math.round(4 * readDensity(container))) * (heights ? ESTIMATE + GAP : slotH) + GAP;
  let laneHeight = options.laneHeight ?? laneDefault();

  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [BASE_CSS, BADGE_CSS, FIELD_CSS, SURFACE_CSS, ICON_STYLE, STYLE]) adoptStyle(container, css);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    parent?.append(e);
    return e;
  };
  const msgs: Required<KanbanMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const root = el('div', 'fs-kb');
  // The host's direction at creation, pinned so a later change cannot flip the layout under the arrow keys.
  const rtl = win.getComputedStyle(container).direction === 'rtl';
  root.style.direction = rtl ? 'rtl' : 'ltr';
  const KEYS = rtl ? RTL_KEYS : LTR_KEYS;
  root.classList.toggle('fs-kb-auto', heights !== null);
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', options.label ?? msgs.board);
  const grid = el('div', 'fs-kb-grid', root);
  const notice = el('div', 'fs-kb-notice', root);
  notice.hidden = true;
  const live = el('div', 'fs-kb-sr', root);
  live.setAttribute('role', 'status');
  const help = el('div', '', root);
  help.id = `${uid}-help`;
  help.hidden = true;
  help.textContent = msgs.help(makeEditor !== undefined, relationField !== undefined);
  const selText = el('div', '', root);
  selText.id = `${uid}-sel`;
  selText.hidden = true;
  selText.textContent = msgs.selected;
  const ph = el('div', 'fs-kb-slot');
  ph.setAttribute('role', 'listitem');
  ph.setAttribute('aria-label', msgs.dropPosition);
  ph.tabIndex = -1;
  ph.style.height = `${cardHeight}px`;
  dropFirstView(container);
  container.append(root);

  let board: Board<R> = deriveBoard(store, config);
  let where = new Map<Id, GridPos>();
  let selection: Selection = noSelection;
  /** The app owns the selection: a gesture is reported, not applied, until it calls `setSelection`. */
  const controlled = options.selection !== undefined;
  let focusId: Id | null = null;
  let drag: Drag = { kind: 'idle' };
  let editing: EditSession<R> | null = null;
  /** Related cards of each card, both directions, without relations to itself or to missing records. */
  let related = new Map<Id, Set<Id>>();
  /** The card R started from and the related card it is on, so R keeps going through the first card's relations. */
  let tour: { from: Id; at: Id } | null = null;
  let structure = '';
  let cells: CellView<R>[][] = [];
  let colHeads: Header[] = [];
  let laneHeads: Header[] = [];
  /** Headers and cells by column and lane id, so a structure change keeps the elements that stay. */
  let headOf: Record<CollapseKind, Map<unknown, Header>> = { column: new Map(), lane: new Map() };
  let cellAt = new Map<unknown, Map<unknown, CellView<R>>>();
  const collapsed: Record<CollapseKind, ReadonlySet<Scalar>> = { column: new Set(options.collapsed?.columns), lane: new Set(options.collapsed?.lanes) };
  const collapsedState = (): KanbanCollapsed => ({ columns: [...collapsed.column], lanes: [...collapsed.lane] });
  const spare: Slot<R>[] = [];
  const slotOf = new WeakMap<Element, Slot<R>>();
  const cellOf = new WeakMap<Element, CellView<R>>();
  let slotSerial = 0;
  let dirty = false;
  let refreshFrame = 0;
  let scrollFrame = 0;
  let sizeFrame = 0;
  /**
   * What the board last scrolled to, a card or with a null id the drop place, while heights it has not measured yet can
   * still push it out of view. `at` is where the board and its cells were scrolled then; a scroll elsewhere ends it.
   */
  let goal: { readonly id: Id | null; readonly show: () => void; at: string } | null = null;
  let suppressClick = false;
  /** The element a card press landed on. Its touch events keep targeting it after the drag unmounts the card. */
  let pressTarget: EventTarget | null = null;
  let destroyed = false;

  const emit = <K extends keyof KanbanEvents>(name: K, event: KanbanEvents[K]): void => {
    const callback = options[`on${name.charAt(0).toUpperCase()}${name.slice(1)}` as keyof KanbanCallbacks] as ((e: KanbanEvents[K]) => void) | undefined;
    // As DOM event dispatch does, so a handler that throws does not stop the board halfway.
    try {
      callback?.(event);
    } catch (error) {
      win.reportError(error);
    }
  };
  /** Reports the selection if it differs from `before`. */
  const emitSelection = (before: Selection): void => {
    const { ids } = selection;
    if (ids.length !== before.ids.length || ids.some((id, i) => id !== before.ids[i])) emit('selectionChange', { ids });
  };
  const sameIds = (ids: readonly Id[]): boolean => ids.length === selection.ids.length && ids.every((id, i) => id === selection.ids[i]);
  /** The cards the board holds, without repeats, in the order given; the last is the anchor a Shift range starts from. */
  const asSelection = (ids: readonly Id[]): Selection => {
    const held = [...new Set(ids)].filter((id) => where.has(id));
    return { ids: held, anchor: held.at(-1) ?? null };
  };
  /**
   * A gesture's selection: applied and drawn, then reported. A controlled board only reports it. The same cards
   * again do neither. Returns what the gesture picked, which is what it announces.
   */
  const select = (next: Selection): Selection => {
    if (sameIds(next.ids)) return selection;
    if (!controlled) {
      selection = next;
      paint();
    }
    emit('selectionChange', { ids: next.ids });
    return next;
  };
  /** Reports that the user asked to open card `id`; returns whether the handler stopped what the board does next. */
  const opened = (id: Id, e: Event): boolean => {
    const record = store.get(id);
    if (!options.onOpen || record === undefined) return false;
    options.onOpen({ id, record, part: 'card', event: e });
    return e.defaultPrevented;
  };

  const relate = (field: Access<R, readonly Relation[]>): Map<Id, Set<Id>> => {
    const out = new Map<Id, Set<Id>>();
    const link = (a: Id, b: Id): void => {
      let set = out.get(a);
      if (!set) out.set(a, (set = new Set()));
      set.add(b);
    };
    for (const id of store.ids())
      for (const { source } of field.read(store.get(id) as R) ?? [])
        if (source !== id && store.has(source)) {
          link(id, source);
          link(source, id);
        }
    return out;
  };
  /** Board reading order: lane, column, then position in the cell. Both cards are on the board. */
  const byPlace = (a: Id, b: Id): number => {
    const pa = where.get(a) as GridPos;
    const pb = where.get(b) as GridPos;
    return pa.lane - pb.lane || pa.column - pb.column || pa.index - pb.index;
  };

  const laneLabel = (li: number): string => board.lanes[li]?.label ?? '';
  const colLabel = (ci: number): string => board.columns[ci]?.label ?? '';
  const cellName = (li: number, ci: number): string => (hasLanes ? `${colLabel(ci)}, ${laneLabel(li)}` : colLabel(ci));
  const open = (li: number, ci: number): boolean =>
    !collapsed.column.has(board.columns[ci]?.id as Scalar) && !(hasLanes && collapsed.lane.has(board.lanes[li]?.id as Scalar));
  const shown = (li: number, ci: number): readonly Id[] =>
    drag.kind === 'drag' ? (drag.rest[li]?.[ci] ?? []) : (board.cells[li]?.[ci]?.ids ?? []);

  const header = (kind: CollapseKind, id: Scalar): Header => {
    const h = el('div', kind === 'lane' ? 'fs-kb-lanehead' : 'fs-kb-colhead');
    const wrap = kind === 'lane' ? el('div', '', h) : h;
    const toggle = el('button', 'fs-btn fs-kb-toggle', wrap);
    toggle.type = 'button';
    Object.assign(toggle.dataset, { variant: 'ghost', size: 'xs', icon: '' });
    toggle.append(icon(container, 'chevron-right', options.icons));
    toggle.addEventListener('click', () => {
      setCollapsed(kind, id, !collapsed[kind].has(id));
      emit('collapsedChange', collapsedState());
    });
    const title = el('div', 'fs-kb-title', wrap);
    title.setAttribute('role', 'heading');
    title.setAttribute('aria-level', '2');
    const label = el('span', 'fs-kb-label', title);
    label.dir = 'auto';
    return { el: h, toggle, title, label, count: el('span', 'fs-badge fs-kb-count', title), state: el('span', 'fs-kb-state', title) };
  };

  /** The first cell shown in the board's scrollport, at its top start corner, with its viewport position. */
  const anchorCell = (): { cv: CellView<R>; x: number; y: number } | null => {
    const box = root.getBoundingClientRect();
    const left = box.left + root.clientLeft;
    for (const cv of cells.flat()) {
      const r = cv.el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > box.top + root.clientTop && r.right > left && r.left < left + root.clientWidth) return { cv, x: r.left, y: r.top };
    }
    return null;
  };

  /**
   * Matches headers and cells to the board's columns and lanes by id. Elements whose id stays are kept with
   * their scroll and mounted cards; the rest are created or removed. The first cell in the board's scrollport
   * keeps its viewport position, and focus stays on a kept element.
   */
  const build = (): void => {
    const anchor = anchorCell();
    const active = activeIn(root);
    const scrolls = cells.flat().map((cv) => [cv, cv.el.scrollTop] as const);
    const C = board.columns.length;
    const nextHead: typeof headOf = { column: new Map(), lane: new Map() };
    const nextCell = new Map<unknown, Map<unknown, CellView<R>>>();
    const order: HTMLElement[] = [];
    const head = (kind: CollapseKind, id: Scalar, area: string): Header => {
      const h = headOf[kind].get(id) ?? header(kind, id);
      nextHead[kind].set(id, h);
      h.el.style.gridArea = area;
      order.push(h.el);
      return h;
    };
    colHeads = board.columns.map((col, ci) => head('column', col.id, `1 / ${ci + 1}`));
    laneHeads = [];
    cells = board.lanes.map((lane, li) => {
      const row = hasLanes ? 2 + 2 * li : 2;
      if (hasLanes) laneHeads.push(head('lane', lane.id, `${row} / 1 / ${row + 1} / ${C + 1}`));
      const byColumn = new Map<unknown, CellView<R>>();
      nextCell.set(lane.id, byColumn);
      return board.columns.map((col, ci): CellView<R> => {
        let cv = cellAt.get(lane.id)?.get(col.id);
        if (!cv) {
          const cellEl = el('div', 'fs-kb-cell');
          cellEl.tabIndex = -1;
          const canvas = el('div', 'fs-kb-canvas', cellEl);
          // So a card is a child of its list: NVDA gives the arrow keys to a focused `listitem` only then.
          canvas.setAttribute('role', 'none');
          cv = { lane: li, column: ci, el: cellEl, canvas, slots: new Map() };
          cellOf.set(cellEl, cv);
        }
        cv.lane = li;
        cv.column = ci;
        cv.el.style.gridArea = `${hasLanes ? row + 1 : row} / ${ci + 1}`;
        byColumn.set(col.id, cv);
        order.push(cv.el);
        return cv;
      });
    });
    for (const kind of ['column', 'lane'] as const) for (const [id, h] of headOf[kind]) if (nextHead[kind].get(id) !== h) h.el.remove();
    for (const [laneId, row] of cellAt)
      for (const [colId, cv] of row) {
        if (nextCell.get(laneId)?.get(colId) === cv) continue;
        for (const slot of cv.slots.values()) release(slot);
        cv.slots.clear();
        cv.el.remove();
      }
    // Kept elements that stay in the same relative order are never moved, so they keep scroll and focus.
    order.forEach((e, i) => {
      const at = grid.children[i] ?? null;
      if (at !== e) grid.insertBefore(e, at);
    });
    headOf = nextHead;
    cellAt = nextCell;
    structure = key();
    grid.style.gridTemplateColumns = columnTemplate();
    for (const [cv, top] of scrolls) if (cv.el.isConnected && cv.el.scrollTop !== top) cv.el.scrollTop = top;
    if (anchor?.cv.el.isConnected) {
      const r = anchor.cv.el.getBoundingClientRect();
      root.scrollLeft += r.left - anchor.x;
      root.scrollTop += r.top - anchor.y;
    }
    if (active instanceof HTMLElement && active !== activeIn(root) && root.contains(active)) active.focus({ preventScroll: true });
  };
  const key = (): string => JSON.stringify([board.columns.map((c) => c.id), board.lanes.map((l) => l.id)]);
  const columnTemplate = (): string => board.columns.map((c) => (collapsed.column.has(c.id) ? `${COLLAPSED_WIDTH}px` : `${columnWidth}px`)).join(' ');

  /** Writes counts, WIP state, collapse state, and accessible names into headers and cells. */
  const decorate = (): void => {
    grid.style.gridTemplateColumns = columnTemplate();
    board.columns.forEach((col, ci) => {
      const h = colHeads[ci] as Header;
      // A column under its own limit still shows the worst of its per-lane limits, marked as a lane state.
      const worstCell = board.cells.reduce<WipState>((w, row) => {
        const c = row[ci]?.wip ?? 'ok';
        return c === 'over' || w === 'ok' ? c : w;
      }, 'ok');
      const inLane = col.wip === 'ok' && worstCell !== 'ok';
      const base = inLane ? worstCell : col.wip;
      const wip: HeaderWip = base !== 'ok' && defs.get(col.id)?.limit?.policy === 'block' ? 'blocked' : base;
      const stateText = wip === 'ok' ? '' : msgs.wip(wip, inLane);
      const shut = collapsed.column.has(col.id);
      h.el.dataset.wip = wip;
      h.el.classList.toggle('fs-collapsed', shut);
      h.label.textContent = col.label;
      h.count.textContent = col.limit === null ? String(col.count) : `${col.count} / ${col.limit}`;
      h.state.textContent = stateText;
      h.state.title = stateText;
      h.title.setAttribute('aria-label', msgs.column(col.label, col.count, col.limit, stateText));
      h.toggle.firstElementChild!.toggleAttribute('data-open', !shut);
      h.toggle.setAttribute('aria-expanded', String(!shut));
      h.toggle.setAttribute('aria-label', msgs.toggleColumn(shut, col.label));
    });
    board.lanes.forEach((lane, li) => {
      const shut = hasLanes && collapsed.lane.has(lane.id);
      const h = laneHeads[li];
      if (h) {
        h.label.textContent = lane.label;
        h.count.textContent = String(lane.count);
        h.title.setAttribute('aria-label', msgs.lane(lane.label, lane.count));
        h.toggle.firstElementChild!.toggleAttribute('data-open', !shut);
        h.toggle.setAttribute('aria-expanded', String(!shut));
        h.toggle.setAttribute('aria-label', msgs.toggleLane(shut, lane.label));
      }
      board.columns.forEach((col, ci) => {
        const cv = cells[li]?.[ci] as CellView<R>;
        const cell = board.cells[li]?.[ci];
        if (!cell) return;
        cv.el.hidden = shut;
        cv.el.style.height = `${laneHeight}px`;
        cv.el.classList.toggle('fs-collapsed', collapsed.column.has(col.id));
        cv.el.dataset.wip = cell.wip;
        cv.el.setAttribute('aria-label', msgs.cell(cellName(li, ci), cell.ids.length, cell.count, cell.limit, cell.wip === 'ok' ? '' : msgs.wip(cell.wip, false)));
      });
    });
  };

  /** Returns a card element to the pool; the caller drops it from its cell's map. */
  const release = (slot: Slot<R>): void => {
    slot.id = null;
    sizes.unobserve(slot.el);
    slot.el.remove();
    spare.push(slot);
  };
  const releaseAll = (): void => {
    for (const cv of cells.flat()) {
      for (const slot of cv.slots.values()) release(slot);
      cv.slots.clear();
    }
  };
  const acquire = (cv: CellView<R>): Slot<R> => {
    let slot = spare.pop();
    if (!slot) {
      const cardEl = el('div', 'fs-kb-card');
      cardEl.id = `${uid}-card${++slotSerial}`;
      cardEl.setAttribute('role', 'listitem');
      cardEl.setAttribute('aria-labelledby', cardEl.id);
      cv.canvas.append(cardEl);
      slot = { el: cardEl, view: factory(cardEl), id: null, record: undefined, index: -1, fresh: false, marker: null, date: null };
      slotOf.set(cardEl, slot);
    } else {
      cv.canvas.append(slot.el);
      slot.record = undefined;
    }
    if (heights) measure(slot);
    return slot;
  };

  const heightOf = (id: Id): number => heights?.of(id) ?? cardHeight;
  /** Where card `index` of `ids` starts below the first card's top, with no drop place among them. */
  const startOf = (ids: readonly Id[], index: number): number => heights?.start(ids, index) ?? index * slotH;
  /** The index the drop place has in the cell, or -1. */
  const gapOf = (cv: CellView<R>): number =>
    drag.kind === 'drag' && drag.target?.lane === cv.lane && drag.target.column === cv.column ? drag.target.index : -1;
  /** The height of the drop place: that of the card the drag started from. */
  const dropHeight = (): number => (drag.kind === 'drag' ? heightOf(drag.from) : cardHeight);
  /** Where card `index` is drawn on the cell's canvas, below the drop place when that comes first. */
  const topOf = (cv: CellView<R>, index: number): number => {
    const gap = gapOf(cv);
    return GAP + startOf(shown(cv.lane, cv.column), index) + (gap >= 0 && index >= gap ? dropHeight() + GAP : 0);
  };
  /** Puts the cell's mounted cards and its drop place where the heights say, and sizes the canvas. */
  const place = (cv: CellView<R>): void => {
    cv.canvas.style.height = `${topOf(cv, shown(cv.lane, cv.column).length)}px`;
    for (const slot of cv.slots.values()) slot.el.style.transform = `translateY(${topOf(cv, slot.index)}px)`;
    const gap = gapOf(cv);
    if (gap < 0) return;
    ph.style.height = `${dropHeight()}px`;
    ph.style.transform = `translateY(${GAP + startOf(shown(cv.lane, cv.column), gap)}px)`;
  };

  /** Starts measuring a card. Observed anew for each record, since a size that stays the same is not reported. */
  const measure = (slot: Slot<R>): void => {
    slot.fresh = true;
    sizes.observe(slot.el, { box: 'border-box' });
  };
  /** Where the board and its cells are scrolled. */
  const scrolled = (): string => [root.scrollLeft, root.scrollTop, ...cells.flat().map((cv) => cv.el.scrollTop)].join();
  /**
   * The card that keeps its place on the screen while heights change: the one the board scrolled to, else the first in
   * view, before one that came with this draw and that nobody has seen. None in a cell at its top, which stays there.
   */
  const held = (cv: CellView<R>): Slot<R> | undefined => {
    const { scrollTop } = cv.el;
    if (!heights || !scrollTop || !cv.slots.size) return undefined;
    const aimed = goal && goal.id !== null && cv.slots.get(goal.id);
    if (aimed) return aimed;
    const box = root.getBoundingClientRect();
    const canvas = cv.canvas.getBoundingClientRect().top;
    const from = Math.max(scrollTop, box.top + root.clientTop - canvas);
    const to = Math.min(scrollTop + cv.el.clientHeight, box.bottom - canvas);
    const seen = [...cv.slots.values()]
      .filter((slot) => slot.id !== null && topOf(cv, slot.index) < to && topOf(cv, slot.index) + heights!.of(slot.id) > from)
      .sort((a, b) => a.index - b.index);
    return seen.find((slot) => !slot.fresh) ?? seen[0];
  };
  /**
   * The sizes of the drawn cards, the first ones and every later change: content, text written after `update` by a
   * framework, a font, a column width. It runs after layout and before the frame is drawn, so cards move to their right
   * place before they are seen. Cards that came into view by it are drawn in the next frame: put in here, they would be
   * observed too late for this one, which browsers report as an error.
   */
  const sizes = new ResizeObserver((entries) => {
    if (!heights) return;
    const next = new Map<Id, number>();
    const keep = cells.flat().flatMap((cv) => {
      const slot = held(cv);
      return slot ? [{ cv, slot, top: topOf(cv, slot.index) }] : [];
    });
    for (const e of entries) {
      const slot = slotOf.get(e.target);
      // Whole px, so text stays sharp. A card of a hidden board, or one taken out, has none and keeps the height it had.
      const h = Math.ceil(e.borderBoxSize[0]?.blockSize ?? 0);
      if (!slot || slot.id === null || !h) continue;
      slot.fresh = false;
      next.set(slot.id, h);
    }
    if (!heights.set(next)) return;
    for (const cv of cells.flat()) place(cv);
    for (const { cv, slot, top } of keep) {
      const by = topOf(cv, slot.index) - top;
      if (by) cv.el.scrollTop += by;
    }
    if (goal) {
      goal.show();
      goal.at = scrolled();
    }
    sizeFrame ||= win.requestAnimationFrame(() => {
      sizeFrame = 0;
      paint();
      if (drag.kind === 'drag' && drag.via === 'pointer') retarget();
    });
  });

  /** The one card in the tab order: the focused card, else the first card of the first open cell. */
  const tabbable = (): Id | null => {
    if (focusId !== null) return focusId;
    for (const [li, row] of board.cells.entries()) for (const [ci, c] of row.entries()) if (open(li, ci) && c.ids.length) return c.ids[0] as Id;
    return null;
  };

  /** Mounts the cards of each cell that fall inside both the cell's and the board's scrollport. */
  const paint = (only?: CellView<R>): void => {
    const box = root.getBoundingClientRect();
    const top = box.top + root.clientTop;
    const bottom = top + root.clientHeight;
    const left = box.left + root.clientLeft;
    const right = left + root.clientWidth;
    const tab = tabbable();
    // With no card to hold the tab stop, the first open cell holds it so the board stays reachable.
    const tabCell = tab === null ? cells.flat().find((cv) => open(cv.lane, cv.column)) : undefined;
    const selected = new Set(selection.ids);
    const anchor = tour !== null && tour.at === focusId ? tour.from : focusId;
    const near = (anchor !== null && related.get(anchor)) || new Set<Id>();
    const target = drag.kind === 'drag' ? drag.target : null;
    const blocked = target !== null && drag.kind === 'drag' && dropRefusal(target, drag) !== null;
    // All layout reads first, so the writes below never force a layout in the loop.
    const reads = (only ? [only] : cells.flat()).map((cv) => [cv, cv.el.getBoundingClientRect(), cv.el.scrollTop] as const);
    for (const [cv, r, scrollTop] of reads) {
      const { lane: li, column: ci } = cv;
      const ids = shown(li, ci);
      cv.el.tabIndex = cv === tabCell ? 0 : -1;
      const gap = gapOf(cv);
      // A cell with no card takes focus itself, and NVDA keeps the arrow keys on a focused `list` but not on a `listbox`,
      // which it says as a list too.
      cv.el.setAttribute('role', ids.length || gap >= 0 ? 'list' : 'listbox');
      if (blocked && gap >= 0) cv.el.dataset.drop = 'blocked';
      else delete cv.el.dataset.drop;
      const want = new Map<Id, number>();
      if (open(li, ci) && r.height > 0 && r.right > left && r.left < right) {
        const from = Math.max(0, top - r.top) + scrollTop;
        const to = Math.min(r.height, bottom - r.top) + scrollTop;
        if (to > from) {
          // A card below the drop place is drawn lower than `ids` says, so the range starts that much higher.
          const { start, end } = heights?.range(ids, from - GAP - (gap >= 0 ? dropHeight() + GAP : 0), to) ?? { start: Math.max(0, Math.floor((from - GAP) / slotH) - 1), end: Math.min(ids.length, Math.ceil(to / slotH) + 1) };
          for (let i = start; i < end; i++) want.set(ids[i] as Id, i);
        }
      }
      // The tab stop stays mounted so focus and the tab order survive scrolling it out of view.
      const pin = tab === null || drag.kind === 'drag' ? undefined : where.get(tab);
      if (pin && pin.lane === li && pin.column === ci && tab !== null && open(li, ci)) want.set(tab, pin.index);
      for (const [id, slot] of cv.slots) {
        if (want.has(id)) continue;
        cv.slots.delete(id);
        release(slot);
      }
      /** The cards of this cell top to bottom, for the page order below; the drop place stands in the gap. */
      const order: Element[] = [];
      let above = 0;
      // The window above runs top to bottom; the tab stop below it can be anywhere, so the places are sorted.
      for (const [id, i] of [...want].sort((a, b) => a[1] - b[1])) {
        const record = store.get(id);
        if (record === undefined) continue;
        if (gap >= 0 && i < gap) above++;
        let slot = cv.slots.get(id);
        if (!slot) {
          slot = acquire(cv);
          slot.id = id;
          cv.slots.set(id, slot);
        }
        slot.el.style.height = heights ? '' : `${cardHeight}px`;
        slot.el.dataset.id = String(id);
        slot.el.tabIndex = id === tab ? 0 : -1;
        slot.el.setAttribute('aria-posinset', String(i + 1));
        slot.el.setAttribute('aria-setsize', String(ids.length));
        const isSelected = selected.has(id);
        slot.el.classList.toggle('fs-selected', isSelected);
        slot.el.setAttribute('aria-describedby', isSelected ? `${uid}-sel ${uid}-help` : `${uid}-help`);
        if (record !== slot.record || i !== slot.index) {
          slot.record = record;
          slot.index = i;
          slot.view.update(record, i);
          // Limit: overdue is judged when a card is drawn; a timer redraw is the upgrade if a board stays open past due times.
          if (dateOf) stamp(slot, dateOf(record));
        }
        slot.el.toggleAttribute('data-locked', locked(id));
        slot.el.classList.toggle('fs-kb-related', near.has(id));
        mark(slot, related.get(id)?.size ?? 0);
        order.push(slot.el);
      }
      if (gap >= 0) {
        if (ph.parentElement !== cv.canvas) cv.canvas.append(ph);
        order.splice(above, 0, ph);
      }
      place(cv);
      // The page order is the screen order, after a scroll recycled the elements out of it (WCAG 1.3.2).
      placeInOrder(order);
    }
    if (!target) ph.remove();
  };

  /** Shows the card's relation count; after the card view's update, which may have replaced the element's content. */
  const mark = (slot: Slot<R>, count: number): void => {
    if (count === 0) return void slot.marker?.remove();
    let m = slot.marker;
    if (!m) {
      m = slot.marker = el('span', 'fs-kb-rel');
      m.setAttribute('role', 'img');
    }
    if (m.dataset.count !== String(count)) {
      m.dataset.count = String(count);
      m.setAttribute('aria-label', msgs.related(count));
    }
    if (m.parentElement !== slot.el) slot.el.append(m);
  };

  /** Shows the card's `cardDate` text; after the card view's update, which may have replaced the element's content. */
  const stamp = (slot: Slot<R>, [text, late]: CardDate): void => {
    slot.el.toggleAttribute('data-overdue', late);
    if (!text) return void slot.date?.remove();
    if (!slot.date) (slot.date = el('span', 'fs-kb-date')).dir = 'auto';
    const d = slot.date;
    d.textContent = text;
    if (late) {
      const mark = el('span', 'fs-kb-late');
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', msgs.overdue);
      mark.append(icon(mark, 'alert'));
      d.prepend(mark);
    }
    if (d.parentElement !== slot.el) slot.el.append(d);
  };

  const slotFor = (id: Id | null): Slot<R> | undefined => {
    const p = id === null ? undefined : where.get(id);
    return p && id !== null ? cells[p.lane]?.[p.column]?.slots.get(id) : undefined;
  };

  /** Whether a card or the drop slot holds focus; only that focus is put back, a header button keeps its own. */
  const cardHasFocus = (): boolean => {
    const active = activeIn(root);
    return active === ph || (active !== null && slotOf.has(active) && root.contains(active));
  };

  /**
   * Repaints after the board or its open cells changed. When the tab-stop card, last at `at` on board `was`,
   * is no longer shown, the tab stop passes to the nearest card shown in its column (`successor`); with none,
   * focus goes to its cell, or to the button of the column or lane collapsed over it. Focus the board held is
   * put back. The caller reports a changed `focusId`.
   */
  const settle = (hadFocus: boolean, was: Board<R>, at: GridPos | undefined): void => {
    const prev = focusId;
    const p = focusId === null ? undefined : where.get(focusId);
    let fallback: HTMLElement | undefined;
    if (focusId !== null && !(p && open(p.lane, p.column))) {
      focusId = null;
      const column = at && was.columns[at.column]?.id;
      const lane = at && was.lanes[at.lane]?.id;
      const ci = board.columns.findIndex((c) => c.id === column);
      const li = board.lanes.findIndex((l) => l.id === lane);
      if (at && ci >= 0 && li >= 0) {
        const inColumn = (l: number): readonly Id[] => (open(l, ci) ? (board.cells[l]?.[ci]?.ids ?? []) : []);
        focusId = successor(was.cells[at.lane]?.[at.column]?.ids ?? [], { lane: li, index: at.index }, inColumn, board.lanes.length);
        const shut = collapsed.column.has(column as Scalar) ? headOf.column.get(column as Scalar) : headOf.lane.get(lane as Scalar);
        fallback = open(li, ci) ? cells[li]?.[ci]?.el : shut?.toggle;
      }
    }
    paint();
    if (!hadFocus) return;
    const keyboardDrag = drag.kind === 'drag' && drag.via === 'keyboard';
    if (!keyboardDrag && focusId !== null && focusId !== prev) reveal(focusId);
    const target = keyboardDrag ? ph : (slotFor(focusId)?.el ?? fallback);
    if (target && activeIn(root) !== target) target.focus({ preventScroll: true });
  };

  /** Re-derives the board from the store and repaints, keeping focus and selection on cards that still exist. */
  const refresh = (): void => {
    if (destroyed) return;
    dirty = false;
    win.cancelAnimationFrame(refreshFrame);
    goal = null;
    heights?.prune((id) => store.has(id));
    // Closing first puts focus back on the card, so the focus handling below passes it on.
    if (editing && !store.has(editing.id)) {
      closeEditor();
      announce(msgs.editDiscarded);
    }
    const hadFocus = cardHasFocus();
    const before = { selection, focusId };
    const was = board;
    const at = focusId === null ? undefined : where.get(focusId);
    let dropped: DragInfo | null = null;
    board = deriveBoard(store, config);
    if (relationField) related = relate(relationField);
    where = new Map();
    board.cells.forEach((row, lane) => row.forEach((c, column) => c.ids.forEach((id, index) => where.set(id, { lane, column, index }))));
    const exists = (id: Id): boolean => where.has(id);
    selection = pruneSelection(selection, exists);
    if (key() !== structure) {
      // Drag targets are lane and column indexes, which a structure change invalidates.
      dropped = endDrag();
      build();
    }
    if (drag.kind === 'drag') {
      const ids = drag.ids.filter(exists);
      if (ids.length) liftCards(drag, ids);
      else dropped = endDrag();
    }
    decorate();
    columnEdit?.drawn();
    settle(hadFocus, was, at);
    emitSelection(before.selection);
    if (focusId !== before.focusId) emit('focusChange', { id: focusId });
    if (dropped) emit('dragCancel', dropped);
  };

  const liftCards = (d: Extract<Drag, { kind: 'drag' }>, ids: readonly Id[]): void => {
    d.ids = ids;
    d.moving = new Set(ids);
    d.rest = board.cells.map((row) => row.map((c) => c.ids.filter((id) => !d.moving.has(id))));
  };

  const sameSet = (a: ReadonlySet<Scalar>, b: ReadonlySet<Scalar>): boolean => a.size === b.size && [...a].every((id) => b.has(id));
  /** Collapses or expands one column or lane, or shows exactly the given ones collapsed; a drag in progress is cancelled. */
  function setCollapsed(what: CollapseKind | KanbanCollapsed, id?: Scalar, shut?: boolean): void {
    let { column, lane } = collapsed;
    if (typeof what === 'object') [column, lane] = [new Set(what.columns), new Set(what.lanes)];
    else {
      const next = new Set(collapsed[what]);
      if (shut) next.add(id as Scalar);
      else next.delete(id as Scalar);
      if (what === 'column') column = next;
      else lane = next;
    }
    // By value: a wrapper hands back what `onCollapsedChange` reported.
    if (sameSet(column, collapsed.column) && sameSet(lane, collapsed.lane)) return;
    const hadFocus = cardHasFocus();
    const prev = focusId;
    collapsed.column = column;
    collapsed.lane = lane;
    cancel();
    decorate();
    settle(hadFocus, board, focusId === null ? undefined : where.get(focusId));
    if (focusId !== prev) emit('focusChange', { id: focusId });
  }

  const announce = (text: string): void => {
    sayIn(live, text);
  };
  const showNotice = (text: string | null): void => {
    notice.hidden = text === null;
    notice.textContent = text ?? '';
  };

  /** Whether this card is locked now: `readOnly` is read at each use, an app answering differently between draws. */
  const locked = (id: Id): boolean => {
    const rule = options.readOnly;
    if (typeof rule !== 'function') return rule === true;
    const r = store.get(id);
    return r !== undefined && rule(r);
  };
  /** Whether an edit may run: with no `id`, only whether the whole board is editable. */
  const editable = (id?: Id): boolean => options.readOnly !== true && (id === undefined || !locked(id));
  let dropAsked = '';
  let dropRefused = false;
  /** Whether `canDrop` refuses this slot for any held card. Asked only when the slot or the held cards change. */
  const refusesDrop = (t: GridPos, ids: readonly Id[]): boolean => {
    const ask = options.canDrop;
    if (!ask) return false;
    const place = placeOf(t);
    const key = `${ids.join()}:${String(place.lane)}:${String(place.column)}`;
    if (key !== dropAsked) {
      dropAsked = key;
      dropRefused = ids.some((id) => {
        const r = store.get(id);
        return r !== undefined && !ask({ record: r, to: { lane: place.lane, ...(place.column !== null && { column: place.column }) } });
      });
    }
    return dropRefused;
  };

  const refusalText = (r: MoveRefusal): string => {
    if (r.kind !== 'wip') return msgs.refused(r, '');
    const ci = board.columns.findIndex((c) => c.id === r.column);
    const li = board.lanes.findIndex((l) => l.id === r.lane);
    return msgs.refused(r, r.scope === 'cell' ? cellName(li, ci) : colLabel(ci));
  };

  const position = (t: GridPos, d: Extract<Drag, { kind: 'drag' }>): string =>
    msgs.position(cellName(t.lane, t.column), t.index + 1, (d.rest[t.lane]?.[t.column]?.length ?? 0) + 1);

  /** Why the board refuses a drop at the slot (a WIP limit, or a column or lane outside the definitions), or null. */
  const dropRefusal = (t: GridPos, d: Extract<Drag, { kind: 'drag' }>): MoveRefusal | null => {
    const plan = board.planMove(d.ids, placeOf(t));
    // The board's own rules first, so the app is asked only about slots the board itself allows.
    if (!plan.ok) return plan.refusal;
    return refusesDrop(t, d.ids) ? { kind: 'not-allowed' } : null;
  };

  /** The slot's position, and why the board refuses a drop there. */
  const slotText = (t: GridPos, d: Extract<Drag, { kind: 'drag' }>): string => {
    const refusal = dropRefusal(t, d);
    return `${position(t, d)}${refusal ? ` ${msgs.dropBlocked(refusalText(refusal))}` : ''}`;
  };

  const placeOf = (t: GridPos): CardPlace => ({ column: board.columns[t.column]?.id ?? null, lane: board.lanes[t.lane]?.id ?? null, index: t.index });

  /** Scrolls the cell so a card or drop place of `height` at `index` is in view. */
  const scrollCellTo = (li: number, ci: number, index: number, height: number): void => {
    const cv = cells[li]?.[ci];
    if (!cv) return;
    const y = GAP + startOf(shown(li, ci), index);
    const end = y + height + GAP - cv.el.clientHeight;
    if (y - GAP < cv.el.scrollTop) cv.el.scrollTop = y - GAP;
    // A card taller than its cell shows its top.
    else if (end > cv.el.scrollTop) cv.el.scrollTop = heights ? Math.min(end, y - GAP) : end;
  };
  const showDrop = (): void => {
    if (drag.kind !== 'drag' || !drag.target) return;
    scrollCellTo(drag.target.lane, drag.target.column, drag.target.index, dropHeight());
  };

  /** Scrolls the card's cell, then the board, so the card is in view below the sticky column headers, and mounts it. */
  const reveal = (id: Id): boolean => {
    if (!bring(id)) return false;
    paint();
    if (heights) goal = { id, show: () => void bring(id), at: scrolled() };
    return true;
  };
  const bring = (id: Id): boolean => {
    const p = where.get(id);
    const cv = p && cells[p.lane]?.[p.column];
    if (!p || !cv || !open(p.lane, p.column)) return false;
    const height = heightOf(id);
    scrollCellTo(p.lane, p.column, p.index, height);
    const box = root.getBoundingClientRect();
    const view = {
      top: box.top + root.clientTop + (colHeads[0]?.el.offsetHeight ?? 0),
      bottom: box.top + root.clientTop + root.clientHeight,
      left: box.left + root.clientLeft,
      right: box.left + root.clientLeft + root.clientWidth,
    };
    const cell = cv.el.getBoundingClientRect();
    const top = cv.canvas.getBoundingClientRect().top + GAP + startOf(shown(p.lane, p.column), p.index);
    const bottom = top + height;
    if (top < view.top) root.scrollTop -= view.top - top;
    else if (bottom > view.bottom) root.scrollTop += Math.min(bottom - view.bottom, top - view.top);
    // Inline x runs from the start edge, so a cell wider than the view shows its start in both directions.
    const [cs, ce, vs, ve] = rtl ? [-cell.right, -cell.left, -view.right, -view.left] : [cell.left, cell.right, view.left, view.right];
    const dx = cs < vs ? cs - vs : ce > ve ? Math.min(ce - ve, cs - vs) : 0;
    // Horizontal scroll is only ever moved by a physical delta: rtl `scrollLeft` origins have differed between engines, deltas have not.
    root.scrollLeft += rtl ? -dx : dx;
    return true;
  };

  /** Moves the board's tab stop to the card and focuses it. Reports `focusChange` unless `quiet`. */
  const focusCard = (id: Id, quiet = false): boolean => {
    const p = where.get(id);
    if (!p || !open(p.lane, p.column)) return false;
    const prev = focusId;
    focusId = id;
    reveal(id);
    slotFor(id)?.el.focus({ preventScroll: true });
    if (!quiet && id !== prev) emit('focusChange', { id });
    return true;
  };

  /** How announcements and the editor title name a card: its text, one line per part. */
  const cardName = (id: Id): string => slotFor(id)?.el.innerText.trim().replace(/\s*\n\s*/g, ', ') || msgs.card;

  /** Opens the card's editor in a modal dialog (APG dialog pattern). Escape or Cancel closes it without a write. */
  const openEditor = (id: Id): void => {
    const record = store.get(id);
    // The editor writes the record, so a locked card opens none; `onOpen` still reports the gesture.
    if (!makeEditor || editing || record === undefined || !editable(id)) return;
    const dialog = el('dialog', 'fs-dialog fs-kb-editor', root);
    const form = el('form', '', dialog);
    form.noValidate = true;
    const title = el('h2', 'fs-card-title', form);
    title.id = `${uid}-edit`;
    title.textContent = msgs.editCard(cardName(id));
    dialog.setAttribute('aria-labelledby', title.id);
    const body = el('div', 'fs-kb-fields', form);
    const error = el('div', 'fs-kb-error', form);
    error.id = `${uid}-edit-error`;
    error.setAttribute('role', 'alert');
    const actions = el('div', 'fs-dialog-foot fs-kb-actions', form);
    const cancelButton = el('button', 'fs-btn', actions);
    cancelButton.type = 'button';
    cancelButton.dataset.variant = 'outline';
    cancelButton.textContent = msgs.cancel;
    el('button', 'fs-btn', actions).textContent = msgs.save;
    /** Closing the dialog puts focus back on the card; when that card is gone, focus goes to the board's tab stop. */
    const cancel = (): void => {
      closeEditor();
      if (!root.contains(activeIn(root)) && !focusCard(id)) focusTabStop();
    };
    cancelButton.addEventListener('click', cancel);
    // The dialog's own Escape fires its close event a task later; this ends the session at once. A control that uses Escape itself prevents its default.
    dialog.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      cancel();
    });
    // Any other close the board did not make, such as a system back gesture.
    dialog.addEventListener('close', () => void (editing?.dialog === dialog && cancel()));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
    editing = { id, base: record, dialog, error, view: makeEditor(body, { record, fields }), invalid: [] };
    dialog.showModal();
  };

  /** Focuses the board's tab stop when focus left the board: the card holding it, else the cell holding it. */
  const focusTabStop = (): void => {
    if (root.contains(activeIn(root)) || (focusId !== null && focusCard(focusId))) return;
    cells.flat().find((cv) => cv.el.tabIndex === 0)?.el.focus({ preventScroll: true });
  };

  /** Ends the edit session; the dialog puts focus back where it was when it opened. */
  function closeEditor(): void {
    const s = editing;
    if (!s) return;
    editing = null;
    s.view.destroy?.();
    s.dialog.close();
    s.dialog.remove();
  }

  /** Checks the draft and writes it as one transaction. A refused draft keeps the dialog open with the reason, on the field when one is named. */
  const save = (): void => {
    const s = editing;
    if (!s) return;
    const { id, base, dialog, error } = s;
    for (const c of s.invalid) {
      c.removeAttribute('aria-invalid');
      if (c.getAttribute('aria-describedby') === error.id) c.removeAttribute('aria-describedby');
    }
    s.invalid = [];
    const refuse = (message: string, ...controls: (HTMLElement | null)[]): void => {
      error.textContent = message;
      for (const control of controls) {
        if (!control) continue;
        control.setAttribute('aria-invalid', 'true');
        if (!control.hasAttribute('aria-describedby')) control.setAttribute('aria-describedby', error.id);
        s.invalid.push(control);
      }
      s.invalid[0]?.focus();
    };
    try {
      // Read first: an editor that refuses a partly entered value says so in its own words, not the browser's.
      const draft = s.view.read();
      // A native control holding text it cannot turn into a value (letters in a number) reads as empty.
      const native = dialog.querySelector<HTMLInputElement>(':is(input, select, textarea):invalid');
      if (native) return refuse(native.validationMessage, native);
      const record = store.get(id) as R;
      // Only the fields the user changed, so an outside write to another field survives. On a field both
      // changed, this write comes last and wins.
      const patch = Object.fromEntries(Object.entries(draft).filter(([k, v]) => !sameValue(v, base[k as keyof R]))) as Partial<R>;
      const control = (key: string) => dialog.querySelector<HTMLElement>(`[name="${CSS.escape(key)}"]`);
      for (const f of fields) {
        const message = f.key in patch ? f.validate?.(patch[f.key], record) : null;
        if (message) return refuse(`${f.label}: ${message}`, control(f.key));
      }
      // A changed column or lane moves the card, so a blocking WIP limit refuses it as it refuses a drop.
      const next = { ...record, ...patch };
      const column = access(config.column);
      const lane = config.lane === undefined ? undefined : access(config.lane);
      const changed = (f: Access<R, Scalar> | undefined) => f !== undefined && !Object.is(f.read(next), f.read(record));
      const movedColumn = changed(column);
      const movedLane = changed(lane);
      const plan = (movedColumn || movedLane) && deriveBoard(store, config).planMove([id], {
        column: column.read(next) as Scalar,
        ...(lane !== undefined && { lane: lane.read(next) as Scalar }),
        index: 0,
      });
      if (plan && !plan.ok && plan.refusal.kind === 'wip') {
        // Marks the changed fields that led to the refused place: a column limit only the column, a cell limit both.
        const onLane = movedLane && plan.refusal.scope === 'cell';
        // An accessor field has no key, so no editor control to mark.
        const keys = [movedColumn && config.column, onLane && config.lane].flatMap((f) => (f === false || f === undefined || typeof f === 'object' ? [] : [String(f)]));
        const name = movedColumn !== onLane && keys.length === 1 ? fields.find((f) => f.key === keys[0])?.label : undefined;
        return refuse(`${name ? `${name}: ` : ''}${refusalText(plan.refusal)}`, ...keys.map(control));
      }
      if (Object.keys(patch).length) store.transact((d) => d.update(id, patch));
    } catch (err) {
      if (err instanceof AmbiguousTimeError) return refuse((time.messages.ambiguousTime ?? TIME_MESSAGES.ambiguousTime)(err.zone));
      return refuse(msgs.writeFailed(err));
    }
    closeEditor();
    // Before the store's own refresh, so focus follows the card if the write moved or hid it.
    refresh();
    if (focusId === id) focusCard(id, true);
    focusTabStop();
  };

  const pickUp = (id: Id, via: 'pointer' | 'keyboard', x: number, y: number): void => {
    const p = where.get(id);
    if (!p || !editable(id)) return void (p && announce(msgs.readOnly(cardName(id))));
    dropAsked = '';
    // A locked card in the selection is left behind rather than refusing the whole drag.
    const ids = (selection.ids.includes(id) ? selection.ids.filter((x) => where.has(x)).sort(byPlace) : [id]).filter((x) => editable(x));
    let ghost: HTMLElement | null = null;
    const source = slotFor(id)?.el;
    if (via === 'pointer' && source) {
      ghost = el('div', 'fs-kb-ghost', root);
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = `${source.offsetWidth}px`;
      const clone = source.cloneNode(true) as HTMLElement;
      clone.removeAttribute('id');
      ghost.append(clone);
      if (ids.length > 1) el('span', 'fs-kb-badge', ghost).textContent = String(ids.length);
    }
    const name = ids.length === 1 ? cardName(id) : msgs.cards(ids.length);
    const d: Extract<Drag, { kind: 'drag' }> = { kind: 'drag', via, from: id, name, ids: [], moving: new Set(), rest: [], target: null, x, y, ghost };
    liftCards(d, ids);
    drag = d;
    goal = null;
    showNotice(null);
    if (via === 'keyboard') {
      const before = (board.cells[p.lane]?.[p.column]?.ids ?? []).slice(0, p.index).filter((x) => !d.moving.has(x)).length;
      d.target = { lane: p.lane, column: p.column, index: config.sort?.length ? sortedSlot(d, p.lane, p.column) : before };
      paint();
      ph.focus({ preventScroll: true });
      announce(msgs.pickedUp(name, `${slotText(d.target, d)}${config.sort?.length ? ` ${msgs.sorted}` : ''}`));
    } else {
      moveGhost();
      d.target = hit(x, y);
      paint();
      if (config.sort?.length) announce(msgs.sorted);
      scrollFrame = win.requestAnimationFrame(autoScroll);
    }
    emit('dragStart', { ids: d.ids, via });
  };

  const moveGhost = (): void => {
    if (drag.kind === 'drag' && drag.ghost) drag.ghost.style.transform = `translate(${drag.x + 8}px, ${drag.y + 8}px)`;
  };

  /**
   * The drop slot under a viewport point, or null off the cells of open columns and lanes: the cards whose middle is
   * above the point in the cell as it was before the lift, less the lifted ones. A lifted card's own place maps to the
   * slot it left.
   */
  const hit = (x: number, y: number): GridPos | null => {
    if (drag.kind !== 'drag') return null;
    const cellEl = rootOf(root).elementFromPoint(x, y)?.closest('.fs-kb-cell');
    const cv = cellEl ? cellOf.get(cellEl) : undefined;
    if (!cv || !open(cv.lane, cv.column)) return null;
    if (config.sort?.length) return { lane: cv.lane, column: cv.column, index: sortedSlot(drag, cv.lane, cv.column) };
    const ids = board.cells[cv.lane]?.[cv.column]?.ids ?? [];
    const offset = y - cv.canvas.getBoundingClientRect().top - GAP;
    const above = heights?.above(ids, offset) ?? Math.max(0, Math.min(ids.length, Math.floor((offset - cardHeight / 2) / slotH) + 1));
    const lifted = drag.ids.filter((id) => {
      const p = where.get(id);
      return p?.lane === cv.lane && p.column === cv.column && p.index < above;
    }).length;
    return { lane: cv.lane, column: cv.column, index: above - lifted };
  };
  /** Where the sort puts the first dragged card among the other cards a cell shows. */
  const sortedSlot = (d: Extract<Drag, { kind: 'drag' }>, li: number, ci: number): number => {
    const first = d.ids[0] as Id;
    const pick = new Set([...(d.rest[li]?.[ci] ?? []), first]);
    const one = deriveBoard({ ids: () => store.ids().filter((id) => pick.has(id)), get: (id) => store.get(id) }, { column: ONE_CELL, columns: [], rank: config.rank, sort: config.sort ?? [] });
    return one.cells[0]?.[0]?.ids.indexOf(first) ?? 0;
  };
  const retarget = (): void => {
    if (drag.kind !== 'drag') return;
    const t = hit(drag.x, drag.y);
    const old = drag.target;
    if (t?.lane === old?.lane && t?.column === old?.column && t?.index === old?.index) return;
    drag.target = t;
    paint();
  };

  const autoScroll = (): void => {
    if (drag.kind !== 'drag' || drag.via !== 'pointer') return;
    const { x, y } = drag;
    const speed = (d: number): number => (d < EDGE ? Math.ceil((EDGE - Math.max(0, d)) / 3) : 0);
    let moved = false;
    let near = false;
    const nudge = (e: HTMLElement, axis: 'scrollTop' | 'scrollLeft', start: number, end: number): void => {
      const v = speed(end) - speed(start);
      if (!v) return;
      near = true;
      const before = e[axis];
      e[axis] += v;
      moved ||= e[axis] !== before;
    };
    const cellEl = rootOf(root).elementFromPoint(x, y)?.closest<HTMLElement>('.fs-kb-cell');
    if (cellEl) {
      const r = cellEl.getBoundingClientRect();
      nudge(cellEl, 'scrollTop', y - r.top, r.bottom - y);
    }
    const b = root.getBoundingClientRect();
    nudge(root, 'scrollTop', y - b.top, b.bottom - y);
    nudge(root, 'scrollLeft', x - b.left, b.right - x);
    if (moved) {
      paint();
      retarget();
    }
    // Inside an edge band only; a pointer move arms the loop again.
    scrollFrame = near ? win.requestAnimationFrame(autoScroll) : 0;
  };

  /** Ends a press or a drag; returns what was being dragged, so the caller reports how the drag ended. */
  const endDrag = (): DragInfo | null => {
    const ended = drag.kind === 'drag' ? { ids: drag.ids, via: drag.via } : null;
    if (drag.kind === 'drag') drag.ghost?.remove();
    if (drag.kind === 'hold') win.clearTimeout(drag.timer);
    drag = { kind: 'idle' };
    root.removeEventListener('touchmove', holdTouch);
    pressTarget?.removeEventListener('touchmove', holdTouch);
    pressTarget = null;
    win.cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerUp);
    win.removeEventListener('pointercancel', cancel);
    win.removeEventListener('keydown', onEscape, true);
    return ended;
  };

  /**
   * Focus after a drag: a keyboard drag ends on the card it started from. A pointer drag unmounts the pressed
   * card, which drops focus to the body; it goes back to that card, mounted as the tab stop, without scrolling.
   */
  const refocus = (via: DragInfo['via'], from: Id): void => {
    if (via === 'keyboard') focusCard(from);
    else if (focusId === from && (activeIn(root) ?? doc.body) === doc.body) slotFor(from)?.el.focus({ preventScroll: true });
  };

  function cancel(): void {
    const from = drag.kind === 'drag' ? drag.from : null;
    const ended = endDrag();
    if (!ended) return;
    paint();
    announce(msgs.moveCancelled);
    if (from !== null) refocus(ended.via, from);
    emit('dragCancel', ended);
  }

  const drop = (): void => {
    if (drag.kind !== 'drag') return;
    const { from, name, target: t } = drag;
    const at = t ? position(t, drag) : '';
    const origins = drag.ids.map((id) => placeOf(where.get(id) as GridPos));
    const ended = endDrag() as DragInfo;
    const done = (text: string, refused: boolean): void => {
      if (refused) showNotice(text);
      announce(text);
      refocus(ended.via, from);
    };
    if (!t) {
      paint();
      done(msgs.moveCancelled, false);
      return emit('dragCancel', ended);
    }
    const to = placeOf(t);
    for (let attempt = 0; ; attempt++) {
      const plan = board.planMove(ended.ids, to);
      if (plan.ok && !plan.patches.length) {
        paint();
        done(msgs.notMoved(name, at), false);
        return emit('dragCancel', ended);
      }
      // The same answer the cell was drawn blocked with, and in the same order as `dropRefusal`: the board's own
      // rules first, so the app is asked only about a cell the board allows. The drop writes nothing and says why.
      if (plan.ok && refusesDrop(t, ended.ids)) {
        paint();
        done(msgs.cannotMove(name, refusalText({ kind: 'not-allowed' })), true);
        return emit('dragCancel', ended);
      }
      let applied;
      try {
        applied = plan.ok ? applyMove(store, plan) : plan;
      } catch (err) {
        // A beforeCommit hook refused the write: nothing moved.
        paint();
        done(msgs.cannotMove(name, msgs.writeFailed(err)), true);
        return emit('dragCancel', ended);
      }
      if (applied.ok) {
        refresh();
        done(msgs.dropped(name, at), false);
        return emit('move', { ...ended, from: origins, to });
      }
      // A stale plan means the store moved since the last derive: derive again and plan once more.
      if (applied.refusal.kind !== 'stale' || attempt > 0) {
        refresh();
        done(msgs.cannotMove(name, refusalText(applied.refusal)), true);
        return emit('moveRefused', { ...ended, to, refusal: applied.refusal });
      }
      refresh();
    }
  };

  /** Moves focus to the next (`dir` 1) or previous related card shown, of the card the R tour started from. */
  const jump = (id: Id, dir: 1 | -1): void => {
    const from = tour?.at === id && related.has(tour.from) ? tour.from : id;
    const list = [...(related.get(from) ?? [])].filter((x) => {
      const p = where.get(x);
      return p !== undefined && open(p.lane, p.column);
    });
    if (!list.length) return announce(msgs.noRelated);
    list.sort(byPlace);
    const at = list.indexOf(id);
    const i = at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length;
    const next = list[i] as Id;
    tour = { from, at: next };
    focusCard(next);
    announce(msgs.relatedCard(i + 1, list.length));
  };

  /**
   * Whether the gesture came from a control the app drew in a card, which owns it: the board's own edit button is
   * out of the tab order, so no key starts there, and its click path is what opens the editor.
   */
  const inControl = (target: EventTarget | null): boolean => {
    const el = target as Element | null;
    return (el as HTMLElement | null)?.isContentEditable === true || el?.closest?.('input, select, textarea, button, a[href]') != null;
  };

  const cardId = (target: EventTarget | null): Id | null => {
    const cardEl = (target as Element | null)?.closest?.('.fs-kb-card');
    if (!cardEl || !root.contains(cardEl)) return null;
    return slotOf.get(cardEl)?.id ?? null;
  };

  function onPointerMove(e: PointerEvent): void {
    if (drag.kind === 'hold') {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > LONG_PRESS_TOLERANCE_PX) endDrag();
      return;
    }
    if (drag.kind === 'press') {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_THRESHOLD) return;
      pickUp(drag.id, 'pointer', e.clientX, e.clientY);
    }
    if (drag.kind !== 'drag') return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    moveGhost();
    retarget();
    if (!scrollFrame) scrollFrame = win.requestAnimationFrame(autoScroll);
  }
  function onPointerUp(e: PointerEvent): void {
    if (drag.kind !== 'drag') return void endDrag();
    // A touch's click comes in a later task than this event, so a timeout cannot cover it. The touchend comes right
    // after this event, at the pressed element, and canceling it makes the browser send no click or double click.
    if (e.pointerType === 'touch') pressTarget?.addEventListener('touchend', (t) => t.preventDefault(), { once: true });
    drop();
    // The click and double click that end a mouse or pen drag do nothing.
    suppressClick = true;
    win.setTimeout(() => void (suppressClick = false));
  }
  function onEscape(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }

  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag.kind !== 'idle') return;
    const id = cardId(e.target);
    if (id === null) return;
    const { clientX: x, clientY: y } = e;
    const hold = (): void => {
      root.addEventListener('touchmove', holdTouch, { passive: false });
      pressTarget?.addEventListener('touchmove', holdTouch, { passive: false });
    };
    const lift = (): void => {
      if (drag.kind !== 'hold') return;
      hold();
      pickUp(id, 'pointer', x, y);
    };
    drag = e.pointerType === 'touch' ? { kind: 'hold', id, x, y, timer: win.setTimeout(lift, LONG_PRESS_MS) } : { kind: 'press', id, x, y };
    pressTarget = e.target;
    if (drag.kind === 'press') hold();
    win.addEventListener('pointermove', onPointerMove);
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', cancel);
    win.addEventListener('keydown', onEscape, true);
  });

  // From a press in a scrolling cell WebKit scrolls that cell towards the pointer and selects text on its own, through
  // the drag and past an Escape. Only refusing the press stops it, so the focus the press gives is given here.
  root.addEventListener('mousedown', (e) => {
    const target = e.target as Element;
    if (e.button !== 0 || cardId(target) === null || inControl(target)) return;
    e.preventDefault();
    target.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
  });

  /**
   * Cards let the browser pan, so a touch that is not held scrolls. A pointer drag, and a pen press before it (a
   * stylus also sends touch events), must not start a pan, which would cancel the pointer. The listeners stay only
   * from the press or the lift until the drag ends, since one under a touch that only scrolls holds back the scroll.
   * Chrome decides at the first touchmove whether the touch is cancelable, from the listeners under it then: the
   * lifted card is gone by that move, so the root's listener covers it. The press target's listener still hears the
   * touch after the drag detaches that element.
   */
  function holdTouch(e: Event): void {
    if (drag.kind === 'press' || (drag.kind === 'drag' && drag.via === 'pointer')) e.preventDefault();
  }
  const offMenu = options.onMenu && watchMenu<R>(root, (target) => {
    const id = cardId(target);
    const record = id === null ? undefined : store.get(id);
    return id === null || record === undefined ? null : { id, record, part: 'card' };
  }, options.onMenu);
  root.addEventListener('contextmenu', (e) => {
    if (drag.kind === 'hold' || (drag.kind === 'drag' && drag.via === 'pointer')) e.preventDefault();
  });

  root.addEventListener('click', (e) => {
    if (suppressClick) return;
    const id = cardId(e.target);
    const p = id === null ? undefined : where.get(id);
    if (id === null || !p) return;
    const mode = e.ctrlKey || e.metaKey ? 'toggle' : e.shiftKey ? 'range' : 'replace';
    select(selectCard(selection, id, mode, board.cells[p.lane]?.[p.column]?.ids ?? []));
    if ((e.target as Element).closest('[data-fs-edit]')) openEditor(id);
  });

  root.addEventListener('focusin', (e) => {
    const id = cardId(e.target);
    if (id !== null && id !== tour?.at) tour = null;
    if (id === null || id === focusId) return;
    focusId = id;
    paint();
    emit('focusChange', { id });
  });

  root.addEventListener('keydown', (e) => {
    const k = KEYS[e.key];
    if (drag.kind === 'drag') {
      if (drag.via !== 'keyboard') return;
      if (k) {
        e.preventDefault();
        const d = drag;
        const from = d.target ?? { lane: 0, column: 0, index: 0 };
        const sorted = !!config.sort?.length;
        // A sorted cell offers one slot, where the sort puts the cards, so the arrows only change cells.
        const to = sorted ? step({ ...from, index: 0 }, k, (l, c) => (open(l, c) ? 1 : 0), board.lanes.length, board.columns.length) : step(from, k, (l, c) => (open(l, c) ? (d.rest[l]?.[c]?.length ?? 0) + 1 : 0), board.lanes.length, board.columns.length);
        const stay = sorted && to.lane === from.lane && to.column === from.column;
        d.target = sorted ? { ...to, index: sortedSlot(d, to.lane, to.column) } : to;
        showDrop();
        paint();
        ph.focus({ preventScroll: true });
        const intoView = (): void => ph.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        intoView();
        if (heights) goal = { id: null, show: () => (showDrop(), intoView()), at: scrolled() };
        announce(stay ? `${slotText(d.target, d)} ${msgs.sorted}` : slotText(d.target, d));
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        drop();
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault();
        cancel();
      }
      return;
    }
    // The editor dialog and a control the app drew in a card keep their own keys: their text undo, a button's Enter
    // and Space, the arrows of a field. The board acts on the card itself.
    const history = historyKey(e);
    const typing = inControl(e.target);
    if (history && !editing && !typing) {
      e.preventDefault();
      if (store[history]()) announce(msgs.history(history));
      return;
    }
    const cell = cellOf.get(e.target as Element);
    const id = typing ? null : cardId(e.target);
    const p = id === null ? undefined : where.get(id);
    const from = cell ? { lane: cell.lane, column: cell.column, index: 0 } : p;
    if (from && k) {
      // An empty open cell counts as one position, so arrows from a card or a cell stop on empty cells.
      e.preventDefault();
      const to = step(from, k, (l, c) => (open(l, c) ? Math.max(1, board.cells[l]?.[c]?.ids.length ?? 0) : 0), board.lanes.length, board.columns.length);
      const next = board.cells[to.lane]?.[to.column]?.ids[to.index];
      if (next !== undefined) focusCard(next);
      else cells[to.lane]?.[to.column]?.el.focus();
      return;
    }
    if (id === null || !p || drag.kind !== 'idle') return;
    if (e.key === ' ' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const picked = select(selectCard(selection, id, 'toggle', board.cells[p.lane]?.[p.column]?.ids ?? []));
      announce(msgs.selection(picked.ids.includes(id), picked.ids.length));
    } else if (e.key === ' ') {
      e.preventDefault();
      pickUp(id, 'keyboard', 0, 0);
    } else if (e.key === 'Enter' && !e.altKey && !e.shiftKey) {
      // Enter and Ctrl/Cmd+Enter both ask to open the card; the editor is what the board itself does with that.
      if (opened(id, e) || !makeEditor) return;
      e.preventDefault();
      openEditor(id);
    } else if (e.key.toLowerCase() === 'r' && relationField && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      jump(id, e.shiftKey ? -1 : 1);
    }
  });

  root.addEventListener('dblclick', (e) => {
    if (suppressClick) return;
    // A double click on a control in a card is the control's own, as its keys are.
    const id = inControl(e.target) ? null : cardId(e.target);
    if (id !== null && !opened(id, e)) openEditor(id);
  });

  root.addEventListener(
    'scroll',
    (e) => {
      const cv = e.target === root ? undefined : cellOf.get(e.target as Element);
      if (e.target !== root && !cv) return;
      if (goal && goal.at !== scrolled()) goal = null;
      paint(cv);
      if (drag.kind === 'drag' && drag.via === 'pointer') retarget();
    },
    { capture: true, passive: true },
  );
  const resize = new ResizeObserver(() => paint());
  resize.observe(root);

  const unsubscribe = store.subscribe(() => {
    if (dirty) return;
    dirty = true;
    refreshFrame = win.requestAnimationFrame(refresh);
  });

  const columnEdit = options.columnEdit?.({
    root,
    rtl,
    messages: options.messages,
    options: () => options,
    columns: () => config.columns,
    heads: () => config.columns.map((c) => headOf.column.get(c.id) as Header),
    busy: () => drag.kind !== 'idle' || editing !== null,
    changed: (change) => emit('columnChange', change),
    announce,
    notice: showNotice,
    cancelled: msgs.moveCancelled,
  });
  refresh();
  if (options.selection) {
    // After the first refresh, which is what fills `where`: an id no cell holds is not drawn and not reported.
    selection = asSelection(options.selection);
    paint();
  }

  const kanban: Kanban<R> = {
    update(next) {
      // The cast: with `exactOptionalPropertyTypes` an explicit undefined is not an absent key. Here it is the
      // option's default, which is what a caller holding no value for the key passes; an absent key keeps the value.
      if (next) options = { ...options, ...next } as typeof options;
      dateOf = readDates();
      refresh();
    },
    element: root,
    getBoard: () => board,
    getSelection: () => selection.ids,
    setSelection(ids) {
      const next = asSelection(ids);
      if (sameIds(next.ids)) return;
      selection = next;
      paint();
    },
    setColumns(columns) {
      config = { ...config, columns };
      defs = new Map(columns.map((c) => [c.id, c]));
      refresh();
    },
    setLanes(lanes) {
      config = { ...config, lanes };
      refresh();
    },
    setFilter(filter) {
      const { filter: _, ...rest } = config;
      config = filter ? { ...rest, filter } : rest;
      refresh();
    },
    setSort(keys) {
      const { sort: _, ...rest } = config;
      config = keys ? { ...rest, sort: keys } : rest;
      refresh();
    },
    setCardHeight(next) {
      if (next === 'auto' && heights) return;
      /** The card at the top of each cell, and how much of it is scrolled away. */
      const tops = cells.flat().map((cv) => {
        const ids = shown(cv.lane, cv.column);
        const { scrollTop } = cv.el;
        const i = heights?.at(ids, scrollTop) ?? Math.floor(scrollTop / slotH);
        const size = startOf(ids, i + 1) - startOf(ids, i);
        return [cv, ids, i, size ? (scrollTop - startOf(ids, i)) / size : 0] as const;
      });
      // The cards start from the height they had, so a board that turns to 'auto' moves only by what it measures.
      heights = next === 'auto' ? cardHeights(cardHeight) : null;
      sizes.disconnect();
      for (const slot of cells.flat().flatMap((cv) => [...cv.slots.values()])) if (heights) measure(slot);
      if (next !== 'auto') cardHeight = next;
      slotH = cardHeight + GAP;
      goal = null;
      root.classList.toggle('fs-kb-auto', heights !== null);
      if (options.laneHeight === undefined) laneHeight = laneDefault();
      ph.style.height = `${cardHeight}px`;
      decorate();
      paint();
      for (const [cv, ids, i, part] of tops) cv.el.scrollTop = Math.round(startOf(ids, i) + part * (startOf(ids, i + 1) - startOf(ids, i)));
      paint();
    },
    isCollapsed: (kind, id) => collapsed[kind].has(id),
    setCollapsed,
    getCollapsed: collapsedState,
    scrollToCard: reveal,
    focusCard: (id) => focusCard(id, true),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      closeEditor();
      endDrag();
      columnEdit?.destroy();
      offMenu?.();
      unsubscribe();
      offTheme();
      resize.disconnect();
      sizes.disconnect();
      win.cancelAnimationFrame(refreshFrame);
      win.cancelAnimationFrame(sizeFrame);
      releaseAll();
      for (const slot of spare.splice(0)) slot.view.destroy();
      root.remove();
    },
  };
  const offTheme = onThemeChange(container, () => {
    if (options.laneHeight !== undefined) return;
    laneHeight = laneDefault();
    decorate();
    paint();
  });
  STATE.set(kanban as Kanban<unknown>, () => [options, defs, heights ? 'auto' : cardHeight, laneHeight, dateOf, related, msgs, rtl, root] as KanbanState<unknown>);
  return kanban;
}
