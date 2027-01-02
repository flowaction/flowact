/**
 * The Svelte grid's types and the parts that need no runes: snippet cells and component editors,
 * both mounted with `mount` under the contexts of the `Grid` component, and the dialog editors of the
 * Kanban board and the scheduler.
 */
import type { Scalar } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import type { CellContext, CellEditor, ColumnDef, ColumnPanel as ColumnPanelEngine, ColumnPanelOptions, EditorContext, EditorFactory, FilterPanel as FilterPanelEngine, FilterPanelOptions, Grid as GridEngine, GridOptions, PivotPanel as PivotPanelEngine, PivotPanelOptions, RowDetailContext, RowDetailFactory, FirstViewOptions } from '@flowact/grid';
import { flushSync, mount, unmount, type Component, type Snippet } from 'svelte';
import Cell from './Cell.svelte';
import { COLUMN_PANEL, FILTER_PANEL, GRID, keysOf, PIVOT_PANEL } from './options.ts';

/**
 * Any record: what a props type written without its record type takes, and what the code below, which only passes
 * records on, reads. Record callbacks are contravariant, so `unknown` would reject typed columns.
 */
export type AnyRecord = any;

/** What a `cells` snippet gets. */
export interface GridCellArgs<R = AnyRecord> {
  readonly value: Scalar;
  readonly record: R;
  readonly column: ColumnDef<R>;
}

export interface GridEditor {
  /** Gets the props `value` (the starting draft), `typed`, `column`, and `record`, and calls `onchange` with every new draft. */
  readonly component: Component<any>;
  /** Keys the editor keeps for itself, such as Shift+Enter in a multiline editor. Other keys commit (Enter, Tab) or cancel (Escape). */
  readonly ownsKey?: (e: KeyboardEvent) => boolean;
  /** True for an element outside the editor that is part of it, such as a list drawn under the body: focus there does not end the edit. An element named by the editor's `aria-controls` or `aria-owns` needs no answer. */
  readonly ownsFocus?: (el: Element) => boolean;
}

/** Optional props also take `undefined`, which a template passes for a prop it sometimes leaves out. */
export type Props<T> = { readonly [K in keyof T]: undefined extends T[K] ? T[K] | undefined : T[K] };

export interface GridProps<R = AnyRecord> extends Props<Omit<GridOptions<R>, 'editors' | 'rowDetail'>> {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  /** Draws the detail area of a record. See `GridOptions.rowDetail`. Read when the grid is created. */
  readonly rowDetail?: Snippet<[RowDetailContext<R>]> | undefined;
  /** Snippets by column id that render that column's cells. Read when `columns` is. */
  readonly cells?: Readonly<Record<string, Snippet<[GridCellArgs<R>]>>> | undefined;
  /** Svelte editors by the name a column gives in `editor`. Names are read when the grid is created. */
  readonly editors?: Readonly<Record<string, GridEditor>> | undefined;
}

export interface GridExports<R = AnyRecord> {
  /** The grid instance, from the first effect run until destroy. */
  engine(): GridEngine<R> | null;
}

export const FOCUSABLE = 'input, select, textarea, button, [contenteditable], [tabindex]';

export const CREATE = keysOf(GRID, 'recreate');
export const OPTIONS = keysOf(GRID, 'recreate', 'setter');

export type PivotPanelProps<R = AnyRecord> = Props<PivotPanelOptions<R>>;

export interface PivotPanelExports<R = AnyRecord> {
  /** The panel instance, from the first effect run until destroy. */
  engine(): PivotPanelEngine<R> | null;
}

export const PANEL_CREATE = keysOf(PIVOT_PANEL, 'recreate');
export const PANEL_OPTIONS = keysOf(PIVOT_PANEL, 'recreate', 'setter');

export type FilterPanelProps<R = AnyRecord> = Props<FilterPanelOptions<R>>;

export interface FilterPanelExports<R = AnyRecord> {
  /** The panel instance, from the first effect run until destroy. */
  engine(): FilterPanelEngine<R> | null;
}

export const FILTER_CREATE = keysOf(FILTER_PANEL, 'recreate');
export const FILTER_OPTIONS = keysOf(FILTER_PANEL, 'recreate', 'setter');

export type ColumnPanelProps<R = AnyRecord> = Props<ColumnPanelOptions<R>>;

export interface ColumnPanelExports<R = AnyRecord> {
  /** The panel instance, from the first effect run until destroy. */
  engine(): ColumnPanelEngine<R> | null;
}

export const COLUMN_CREATE = keysOf(COLUMN_PANEL, 'recreate');
export const COLUMN_OPTIONS = keysOf(COLUMN_PANEL, 'recreate', 'setter');

/** Mounts `snippet` with `args`, or `component` with `args` as props, into `el` under `context`; `set` gives a snippet the next arguments. */
function mountCell<T extends object>(el: HTMLElement, props: { snippet: Snippet<[T]>; args: T } | { component: Component<any>; args: T }, context: Map<unknown, unknown>): { set(next: T): void; unmount(): void } {
  // tsc sees a `.svelte` import as untyped, as in index.ts.
  const component = Cell as unknown as Component<typeof props, { set(next: T): void; settled(): boolean }>;
  const cell = mount(component, { target: el, props, context });
  return {
    set: (next) => cell.set(next),
    unmount() {
      // `mount` leaves effects to Svelte's next flush; unmounting before it would drop their teardowns, `onDestroy` among them.
      if (!cell.settled()) flushSync();
      void unmount(cell);
    },
  };
}

/** Mounts `snippet` with `args` into `el` under `context`; `set` gives it the next arguments. */
export function mountSnippet<T extends object>(el: HTMLElement, snippet: Snippet<[T]>, args: T, context: Map<unknown, unknown>): { set(next: T): void; unmount(): void } {
  return mountCell(el, { snippet, args }, context);
}

/** The detail area of a record that mounts `snippet` with `context`. */
export function snippetDetail(snippet: Snippet<[RowDetailContext<AnyRecord>]>, context: Map<unknown, unknown>): RowDetailFactory<AnyRecord> {
  return (el, at) => {
    const content = mountSnippet(el, snippet, at, context);
    return { update: content.set, unmount: content.unmount };
  };
}

/** Columns with a snippet in `cells` become columns whose `mount` renders the snippet with `context`. */
export function cellColumns(columns: readonly ColumnDef<AnyRecord>[], cells: GridProps['cells'], context: Map<unknown, unknown>): ColumnDef<AnyRecord>[] {
  return columns.map((c) => {
    const snippet = cells?.[c.id];
    if (!snippet) return c;
    const args = (at: CellContext<AnyRecord>): GridCellArgs => ({ value: at.value, record: at.record, column: c });
    return {
      ...c,
      mount(el: HTMLElement, at: CellContext<AnyRecord>) {
        const cell = mountSnippet(el, snippet, args(at), context);
        return { update: (next: CellContext<AnyRecord>) => cell.set(args(next)), unmount: cell.unmount };
      },
    };
  });
}

/** Calls `found` each time a change inside `el` makes another element the first `selector` match. Returns the stop. */
function watchControl(el: HTMLElement, selector: string, found: (control: HTMLElement) => void): () => void {
  let last = el.querySelector<HTMLElement>(selector);
  const observer = new MutationObserver(() => {
    const c = el.querySelector<HTMLElement>(selector);
    if (c && c !== last) found(c);
    last = c;
  });
  observer.observe(el, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/**
 * The editor of a Kanban or Scheduler editor dialog from `component`, mounted into the dialog under `context`. It gets
 * the factory's context as props and `onchange`, which it calls with each new draft, a patch of the record. The dialog
 * focuses a control drawn when it opens; a control drawn later takes focus when it appears, unless focus is already in
 * the editor.
 */
export function dialogEditor<C extends object>(component: Component<any>, context: Map<unknown, unknown>): (el: HTMLElement, ctx: C) => { read(): Partial<AnyRecord>; destroy(): void } {
  return (el, ctx) => {
    let draft: Partial<AnyRecord> = {};
    const instance = mountCell(el, { component, args: { ...ctx, onchange: (v: Partial<AnyRecord>) => void (draft = v) } }, context);
    const selector = `[autofocus], ${FOCUSABLE}`;
    const stop = el.querySelector(selector)
      ? () => {}
      : watchControl(el, selector, (c) => {
          if (!el.contains(activeIn(el))) c.focus();
          stop();
        });
    return {
      read: () => draft,
      destroy() {
        stop();
        instance.unmount();
      },
    };
  };
}

/**
 * A Svelte editor renders synchronously into its own host element. The ARIA the grid pushes goes on the control that
 * was focused last inside it, also after focus leaves it, else on the first focusable element, and the focus the grid
 * gives goes where the ARIA is. A control drawn later, such as one under `{#if}`, gets the ARIA when no control in the
 * editor has had focus, and the focus when the grid asked for it before the editor had a control.
 */
export function svelteEditor(editor: () => GridEditor | undefined, context: Map<unknown, unknown>): EditorFactory<AnyRecord> {
  return (ctx: EditorContext<AnyRecord>): CellEditor => {
    const spec = editor();
    if (!spec) throw new Error(`No Svelte editor for column ${ctx.column.id}`);
    const el = ctx.doc.createElement('div');
    let draft: Scalar = ctx.typed ?? ctx.value;
    const onchange = (v: Scalar): void => {
      draft = v;
      ctx.changed();
    };
    const instance = mountCell(el, { component: spec.component, args: { value: draft, typed: ctx.typed, column: ctx.column, record: ctx.record, onchange } }, context);
    const control = (): HTMLElement | null => el.querySelector<HTMLElement>(FOCUSABLE);
    let aria: Readonly<Record<string, string>> = {};
    let carrier: HTMLElement | null = null;
    let last: HTMLElement | null = null;
    el.addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLElement && e.target !== el) last = e.target;
    });
    /** The last control focused inside the editor while it is still there, else the first focusable one. */
    const target = (): HTMLElement | null => (last && el.contains(last) ? last : control());
    /** Puts `next` on `c` and takes the ARIA off the element that had it, so one element carries it. */
    const place = (c: HTMLElement | null, next: Readonly<Record<string, string>>): void => {
      for (const name of Object.keys(aria)) carrier?.removeAttribute(name);
      for (const [name, value] of Object.entries(next)) c?.setAttribute(name, value);
      carrier = c;
      aria = next;
    };
    let focusLater = false;
    const stop = watchControl(el, FOCUSABLE, (c) => {
      if (focusLater) c.focus({ preventScroll: true });
      focusLater = false;
      place(target(), aria);
    });
    return {
      el,
      read: () => draft,
      ...(spec.ownsKey && { ownsKey: spec.ownsKey }),
      ...(spec.ownsFocus && { ownsFocus: spec.ownsFocus }),
      focus() {
        const c = carrier && el.contains(carrier) ? carrier : control();
        c?.focus({ preventScroll: true });
        focusLater = c === null;
      },
      aria: (next) => place(target(), next),
      destroy() {
        stop();
        instance.unmount();
      },
    };
  };
}
