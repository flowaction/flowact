/** Copy, cut, paste and duplicate of whole tasks (`GanttOptions.clipboard`). */
import type { Draft, Id, Store } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import type { PlainGrid } from '@flowact/grid';
import { writeField, type Minute, type Predecessor } from '@flowact/scheduling';
import { dropIndex, isWithin, type GanttRefusal, type RowPlace } from './edit.ts';
import type { BarInfo, GanttOptions } from './gantt.ts';
import type { GanttMessages } from './messages.ts';
import { formatMinute, type TaskReader, type TaskSpan } from './tasks.ts';

/** What `Gantt.copyTasks` takes. */
export interface TaskCopy {
  /** The tasks. Default: the focused bar, or every selected task when it is one of them or the focus is in the table or elsewhere. */
  readonly ids?: readonly Id[];
  /** Cuts instead: the next paste moves the tasks. Until then they stay where they are. Default false. */
  readonly cut?: boolean;
}

/** Where tasks go: before the task `id`, after it, or into it as its first children. */
export interface TaskPlace {
  readonly id: Id;
  readonly place: RowPlace;
}

/** What the Gantt hands its clipboard. */
export interface TaskClipboardContext<R> {
  readonly root: HTMLElement;
  readonly bars: HTMLElement;
  readonly gridEl: HTMLElement;
  readonly store: Store<R>;
  readonly reader: TaskReader<R>;
  readonly msg: Required<GanttMessages>;
  /** The options as they are now. */
  options(): GanttOptions<R, never>;
  announce(text: string): void;
  /** A drag, a dialog or a keyboard edit is under way. */
  busy(): boolean;
  editable(id?: Id): boolean;
  sayLocked(id: Id): unknown;
  refuse(id: Id, refusal: GanttRefusal): void;
  notify(id: Id, text: string): void;
  refusesParent(id: Id, parent: Id | undefined): boolean;
  parentIdOf(id: Id): Id | undefined;
  nameOf(id: Id): string;
  spanOf(id: Id): TaskSpan | undefined;
  barInfo(id: Id, span: TaskSpan): BarInfo;
  save(id: Id, write: (d: Draft<R>) => void, text: () => string, edit?: (d: Pick<Draft<R>, 'get' | 'update'>) => void): void;
  selected(): readonly Id[];
  /** The task of the focused bar, and the one of the table row `el` is in. */
  barId(): Id | undefined;
  rowId(el: Element | null): Id | undefined;
  readonly grid: PlainGrid<R>;
  focusBar(id: Id): boolean;
  later(): void;
}

/** What the Gantt calls of its clipboard. */
export interface TaskClipboardPart {
  /** Whether `id` waits for a paste to move it. */
  isCut(id: Id): boolean;
  copy(take?: TaskCopy): number;
  paste(at?: TaskPlace): number;
  duplicate(ids?: readonly Id[]): number;
  destroy(): void;
}

/** The `clipboard` option's type; `taskClipboard` is the one there is. */
export type TaskClipboard<R> = (context: TaskClipboardContext<R>) => TaskClipboardPart;

interface Copied {
  readonly id: Id;
  /** The record as it was copied. */
  readonly record: unknown;
  /** No task above it was copied with it. */
  readonly root: boolean;
}

/**
 * What the last copy or cut took, shared by every Gantt on the page, so that one pastes into another over the same
 * store (held weakly, so a view that is gone frees it). `text` is what the system clipboard got with it: a paste of
 * any other text is not this copy.
 */
let clipboard: { readonly store?: WeakRef<object>; readonly tasks: readonly Copied[]; readonly cut: boolean; readonly text: string } = { tasks: [], cut: false, text: '' };

const lines = (text: string): string => text.replace(/\r\n/gu, '\n');
/** A field takes its own copy and paste, one an app draws in a cell or a bar included. */
const isField = (el: Element): boolean => (el as HTMLElement).isContentEditable || el.matches('input,textarea,select');

/**
 * The `clipboard` option: Ctrl/Cmd+C, X and V on tasks, and the `copyTasks`, `pasteTasks` and `duplicateTasks` of the
 * Gantt. A separate export, so a Gantt without it does not bundle it.
 */
export function taskClipboard<R>(core: TaskClipboardContext<R>): TaskClipboardPart {
  const { root, bars, gridEl, grid, store, reader, msg, options, announce, parentIdOf } = core;
  const { fields, times } = reader;
  const doc = root.ownerDocument;

  /** The task of the focused bar or table cell. */
  const focused = (): Id | undefined => {
    const on = activeIn(root);
    const id = bars.contains(on) ? core.barId() : gridEl.contains(on) ? core.rowId(on) : undefined;
    return id !== undefined && store.has(id) ? id : undefined;
  };
  /** Moves the focus to task `id`, on the side that has it. */
  const focus = (id: Id): void => {
    const cell = activeIn(gridEl);
    const row = grid.getRows().indexOf(id);
    if (!gridEl.contains(cell)) core.focusBar(id);
    else if (row >= 0) grid.focusCell(row, Number(cell!.getAttribute('aria-colindex') ?? 1) - 1);
  };
  /** One line of the text: the name, and the start and end as the cells show them. */
  const line = (id: Id): string => {
    const span = core.spanOf(id);
    const b = span && core.barInfo(id, span);
    const dates = !b ? ['', ''] : b.dateOnly ? [b.start, (b.end - 1) as Minute].map((t) => formatMinute(t).slice(0, 10)) : [formatMinute(b.start), formatMinute(b.end)];
    return [core.nameOf(id).replace(/\s+/gu, ' ').trim(), ...dates].join('\t');
  };

  /** `ids` with everything under them, in the order of the store, which is the order of siblings. */
  const taken = (ids: readonly Id[]): Copied[] => {
    const want = new Set(ids);
    const under = (id: Id | undefined): boolean => {
      const seen = new Set<Id>();
      for (let at = id; at !== undefined && !seen.has(at); at = parentIdOf(at)) {
        if (want.has(at)) return true;
        seen.add(at);
      }
      return false;
    };
    return store.ids().flatMap((id) => (under(id) ? [{ id, record: store.get(id), root: !under(parentIdOf(id)) }] : []));
  };
  const picked = (ids?: readonly Id[]): readonly Id[] => {
    if (ids) return ids;
    const [on, all] = [focused(), core.selected()];
    // In the table the selected rows go, as the grid's own copy takes them; a bar outside the selection goes alone.
    return on === undefined || all.includes(on) || (all.length && gridEl.contains(activeIn(root))) ? all : [on];
  };
  const roots = (tasks: readonly Copied[]): Id[] => tasks.filter((t) => t.root).map((t) => t.id);

  /** Takes the tasks; a cut leaves out the ones the app locked, and says so when that leaves none. */
  const take = (ids: readonly Id[], cut: boolean, text?: string): number => {
    let tasks = taken(ids);
    if (cut) {
      const open = roots(tasks).filter((id) => core.editable(id));
      if (tasks.length && !open.length) core.sayLocked(tasks[0]!.id);
      tasks = taken(open);
    }
    if (!tasks.length) return 0;
    clipboard = { store: new WeakRef(store), tasks, cut, text: lines(text ?? tasks.map((t) => line(t.id)).join('\n')) };
    // The bars of a cut fade, and those of the cut before it come back.
    core.later();
    announce((cut ? msg.cut : msg.copied)(tasks.length));
    return tasks.length;
  };

  /** The tasks a paste here would add or move now. */
  const held = (): readonly Copied[] => (clipboard.store?.deref() !== store ? [] : clipboard.cut ? taken(roots(clipboard.tasks).filter((id) => store.has(id))) : clipboard.tasks);

  /**
   * Puts `tasks` at `to`, all in one transaction and so one undo step: the records themselves for a cut, else what
   * `createCopy` makes of each, under the copy of its parent and linked to the copies of its predecessors.
   */
  const put = (tasks: readonly Copied[], cut: boolean, to?: TaskPlace): number => {
    const make = options().createCopy;
    if (!cut && !make) return 0;
    const target = to?.id ?? focused() ?? core.selected().at(-1);
    if (!core.editable()) {
      if (target !== undefined) core.sayLocked(target);
      return 0;
    }
    if (core.busy() || (target !== undefined && store.get(target) === undefined)) return 0;
    if (!tasks.length) {
      announce(msg.pasteNothing);
      return 0;
    }
    const place = to?.place ?? 'after';
    const tree = fields.parent;
    const parent = target === undefined || tree === undefined ? undefined : place === 'into' ? target : parentIdOf(target);
    const tops = roots(tasks);
    const moved = new Set(cut ? tops : []);
    const index = target === undefined ? undefined : dropIndex(store.ids().filter((id) => !moved.has(id)), '', target, place, parentIdOf);
    const at = (i: number): number | undefined => (index === undefined ? undefined : index + i);
    const under = (r: R, p: Id | undefined): R => (tree === undefined || reader.read<Id>(r, tree) === p ? r : writeField<R, Id>(r, tree as keyof R, p));
    const was = store.version;
    let last = tops.at(-1)!;
    if (cut) {
      const shut = tops.find((id) => !core.editable(id));
      if (shut !== undefined) return core.sayLocked(shut), 0;
      const around = tops.find((id) => isWithin(parentIdOf, target, id));
      if (around !== undefined) return core.refuse(around, { kind: 'subtree' }), 0;
      const barred = tops.find((id) => core.refusesParent(id, parent));
      if (barred !== undefined) return core.notify(barred, msg.cannotDrop(core.nameOf(barred))), 0;
      core.save(
        tops[0]!,
        (d) => {
          const records = tops.map((id) => d.get(id) as R);
          for (const id of tops) d.remove(id);
          records.forEach((r, i) => d.add(under(r, parent), at(i)));
        },
        () => msg.pasted(tasks.length, 0),
        // The parents alone, as a row drag gives them: the order moves no date.
        tops.some((id) => parentIdOf(id) !== parent) ? (d) => tops.forEach((id) => d.update(id, (r) => under(r, parent))) : undefined,
      );
    } else {
      const made: R[] = [];
      for (const { id, record, root } of tasks) {
        const r = make!(record as R);
        if (r === null || (root && options().canDrop?.({ record: r, to: tree === undefined ? {} : { parent: parent ?? null } }) === false)) {
          const name = reader.read<string>(record as R, fields.name) ?? String(id);
          if (target === undefined) announce(msg.cannotDrop(name));
          else core.notify(target, msg.cannotDrop(name));
          return 0;
        }
        made.push(r);
      }
      const links = typeof fields.predecessors === 'function' ? undefined : fields.predecessors;
      let linked = 0;
      core.save(
        target ?? tasks[0]!.id,
        (d) => {
          const ids = new Map(tasks.map((t, i) => [t.id, d.add(made[i] as R, at(i))]));
          for (const t of tasks) {
            const id = ids.get(t.id)!;
            if (t.root) last = id;
            d.update(id, (r) => {
              const next = under(r, t.root ? parent : ids.get(reader.read<Id>(t.record as R, tree)!));
              const all = links === undefined ? undefined : times.predecessors(next);
              if (!all?.length) return next;
              const own = all.flatMap((p) => (ids.has(p.source) ? [{ ...p, source: ids.get(p.source)! }] : []));
              linked += own.length;
              return writeField<R, readonly Predecessor[]>(next, links as keyof R, own);
            });
          }
        },
        () => msg.pasted(tasks.length, linked),
      );
    }
    if (store.version === was) return 0;
    if (cut) clipboard = { tasks: [], cut: false, text: '' };
    // On the last one, so that a second paste goes after the first.
    if (focused() !== undefined || bars.contains(activeIn(root))) focus(last);
    return tasks.length;
  };

  /**
   * The browser sends these to the document when focus is on something that takes no text, so the document listens
   * and the Gantt acts while it holds focus. In the table the grid's own text copy comes first: it has written the
   * selected rows by now, and this takes their tasks beside it. With no row selected the text of the cell is all.
   */
  const onCopy = (e: ClipboardEvent): void => {
    const on = activeIn(root);
    if (!on || isField(on) || core.busy()) return;
    const cut = e.type === 'cut';
    if (gridEl.contains(on) && !cut) {
      if (e.defaultPrevented && core.selected().length) take(core.selected(), false, e.clipboardData?.getData('text/plain'));
      return;
    }
    if (e.defaultPrevented || focused() === undefined) return;
    e.preventDefault();
    if (take(picked(), cut)) e.clipboardData?.setData('text/plain', clipboard.text);
  };
  /** Ahead of the grid, which reads any text into cells: in the table only the text of the last copy is tasks. */
  const onPaste = (e: ClipboardEvent): void => {
    const on = activeIn(root);
    if (!on || isField(on) || core.busy() || focused() === undefined || !(clipboard.cut || options().createCopy)) return;
    const text = lines(e.clipboardData?.getData('text/plain') ?? '');
    const own = held().length > 0 && (!text || text === clipboard.text);
    if (gridEl.contains(on) && !own) return;
    e.preventDefault();
    e.stopPropagation();
    put(own ? held() : [], own && clipboard.cut);
  };
  doc.addEventListener('copy', onCopy);
  doc.addEventListener('cut', onCopy);
  doc.addEventListener('paste', onPaste, true);

  return {
    isCut: (id) => clipboard.cut && clipboard.store?.deref() === store && clipboard.tasks.some((t) => t.id === id),
    copy({ ids, cut = false } = {}) {
      const n = core.busy() ? 0 : take(picked(ids), cut);
      // Best effort: a page may be refused the system clipboard, and then the Gantt's own copy is what a paste reads.
      if (n) void doc.defaultView?.navigator.clipboard?.writeText(clipboard.text).catch(() => {});
      return n;
    },
    paste: (at) => put(held(), clipboard.cut, at),
    duplicate(ids) {
      const tasks = taken(picked(ids));
      return tasks.length ? put(tasks, false, { id: roots(tasks).at(-1)!, place: 'after' }) : 0;
    },
    destroy() {
      doc.removeEventListener('copy', onCopy);
      doc.removeEventListener('cut', onCopy);
      doc.removeEventListener('paste', onPaste, true);
    },
  };
}
