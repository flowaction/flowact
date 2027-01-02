/**
 * The task dialog in sections: what `taskEditor` shows, and sections for assignments, for links both ways and for the
 * calendar and constraints of the task. `taskSections` is a `GanttOptions.editor`, so the dialog, the save and its one
 * undo step stay with the Gantt, and every section is an export of its own.
 */
import type { Id } from '@flowact/data';
import { assignmentField, readField, writeField, type Assignment, type LinkType, type Minute, type Predecessor, type Preview } from '@flowact/scheduling';
import { createDurationEditor, DEFAULT_MESSAGES, formatLag, lagOf, parseLag, type LagText } from '@flowact/time-editor';
import { icon } from '@flowact/time-editor/icons';
import { findPath } from '@flowact/timeline/internal';
import { adoptStyle } from '@flowact/ui-css';
import type { GanttRefusal } from './edit.ts';
import type { SaveEffect } from './messages.ts';
import { changedKeys, constraintPart, invalidIn, ioOf, labeled, taskPart, Unread, writable, type TaskEditor, type TaskEditorContext, type TaskEditorFactory, type TaskSectionIo } from './task-editor.ts';
import { formatMinute } from './tasks.ts';
import { bookable, bookedWork, fixedOf, scaleUnits, spreadWork, writeWork, type WorkSpan } from './work.ts';

/** A section in the open dialog. */
export interface TaskSectionView<R> {
  readonly title: string;
  /** What the section holds, in a few words beside its title, where it is read while the section is shut. */
  summary?(): string;
  /**
   * `record` with what the section holds, `record` itself where the user changed nothing. Each section gets what the
   * one before it gave. Called while the user types, to say what a save would do, and by the save; so it changes
   * nothing else. A throw refuses the save: a `TaskFieldError` shows its text at its field.
   */
  write(record: R): R;
  /** Other records the save changes, as `TaskEditor.related`. Asked after `write`. */
  related?(): ReadonlyMap<Id, (record: R) => R>;
  /** Called once when the dialog closes. */
  destroy?(): void;
}

/** Fills `el` with one section of the dialog, or answers null where the task has nothing for it, and then it is left out. */
export type TaskSection<R> = (el: HTMLElement, ctx: TaskEditorContext<R>) => TaskSectionView<R> | null;

/** Why a section refuses what was entered, and the control that holds it: the text shows there and the focus goes there. */
export class TaskFieldError extends Error {
  readonly field: HTMLElement | undefined;
  constructor(message: string, field?: HTMLElement) {
    super(message);
    this.name = 'TaskFieldError';
    this.field = field;
  }
}

const CSS = `.fs-gantt-editor:has(.fs-gantt-section){box-sizing:border-box;width:min(560px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding-bottom:0}
.fs-gantt-editor:has(.fs-gantt-section) .fs-dialog-foot{position:sticky;bottom:0;z-index:1;margin:0;padding:12px 0 calc(var(--fs-card-pad) + 4px);background:var(--fs-pop-bg);border-top:1px solid var(--fs-border)}
.fs-gantt-section{min-width:0;border-top:1px solid var(--fs-border)}
.fs-gantt-section>summary{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;list-style:none;border-radius:var(--fs-radius-sm,4px)}
.fs-gantt-section>summary::-webkit-details-marker{display:none}
.fs-gantt-section>summary:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring);outline-offset:-2px}
.fs-gantt-section[open]>summary>.fs-icon{rotate:90deg}
.fs-gantt-section>summary>.fs-label{flex:none}
.fs-gantt-section>summary>.fs-gantt-held{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fs-muted-fg);font-size:calc(12px * var(--fs-text-scale,1))}
.fs-gantt-section>div{display:grid;gap:12px;padding-bottom:16px}
.fs-gantt-entries{display:grid;gap:12px;min-width:0;margin:0;padding:0;border:0}
.fs-gantt-entries>legend{padding:0;margin-bottom:8px}
.fs-gantt-entry{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) auto;gap:4px 8px;align-items:start}
.fs-gantt-entry>*,.fs-gantt-entry .fs-field,.fs-gantt-entry :is(input,select){min-width:0}
.fs-gantt-entry .fs-field{box-sizing:border-box;width:100%}
.fs-gantt-entry :is(input,select){text-overflow:ellipsis}
.fs-gantt-entry>.fs-btn{margin-top:calc(1.3em + 4px)}
.fs-gantt-entry>[role=alert]{grid-column:1/-1}
.fs-gantt-entries>.fs-btn{justify-self:start}
.fs-gantt-effect:empty{display:none}
.fs-gantt-entry:has([name=linkType]){grid-template-columns:minmax(0,1.6fr) minmax(0,1.5fr) minmax(0,1fr) auto}
@media (max-width:520px){.fs-gantt-entry{grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto}.fs-gantt-entry:has([name=linkType]){grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) auto}.fs-gantt-entry>:first-child{grid-column:1/-1}}`;

/** Ids of the texts beside fields, one for each in the page. */
let serial = 0;

/**
 * A `GanttOptions.editor` whose dialog has `sections`, in their order: those of this package and the app's own. The
 * first is open and the others open on their titles. Each is there only where the task has something for it.
 */
export function taskSections<R>(sections: readonly TaskSection<R>[]): TaskEditorFactory<R> {
  return (el, ctx): TaskEditor<R> => {
    const io = ioOf(ctx, 'taskSections');
    const { messages: msg } = io;
    const { record } = ctx;
    const doc = el.ownerDocument;
    adoptStyle(el, CSS);
    interface Shown {
      readonly box: HTMLDetailsElement;
      readonly body: HTMLElement;
      readonly view: TaskSectionView<R>;
      readonly effect: HTMLElement;
      readonly held: HTMLElement;
    }
    const shown: Shown[] = [];
    for (const make of sections) {
      const box = doc.createElement('details');
      box.className = 'fs-gantt-section';
      const head = doc.createElement('summary');
      const body = doc.createElement('div');
      box.append(head, body);
      el.append(box);
      const view = make(body, ctx);
      if (!view) {
        box.remove();
        continue;
      }
      head.append(icon(head, 'chevron-right'));
      const title = doc.createElement('span');
      title.className = 'fs-label';
      title.textContent = view.title;
      const held = doc.createElement('span');
      held.className = 'fs-gantt-held';
      held.textContent = view.summary?.() ?? '';
      head.append(title, held);
      const effect = doc.createElement('p');
      effect.className = 'fs-help fs-gantt-effect';
      effect.setAttribute('role', 'status');
      body.append(effect);
      box.open = shown.length === 0;
      shown.push({ box, body, view, effect, held });
    }

    /** The draft of every section, each on top of the one before it, and the other records they change. */
    const draft = (failed?: (at: Shown, err: unknown) => never): { readonly next: R; readonly related: Map<Id, (record: R) => R> } => {
      let next = record;
      const related = new Map<Id, (record: R) => R>();
      for (const at of shown) {
        try {
          next = at.view.write(next);
          for (const [id, change] of at.view.related?.() ?? []) {
            const before = related.get(id);
            related.set(id, before ? (r) => change(before(r)) : change);
          }
        } catch (err) {
          if (failed) return failed(at, err);
          throw err;
        }
      }
      return { next, related };
    };

    /** What a save of the draft would do elsewhere, or why it would be refused; empty while the draft does not read. */
    const effectOf = async (): Promise<string> => {
      let now: ReturnType<typeof draft>;
      try {
        now = draft();
      } catch {
        return '';
      }
      const { next, related } = now;
      const patch = changedKeys(record, next);
      const { id, scheduler, reader } = io;
      if (id === undefined || (!Object.keys(patch).length && !related.size)) return '';
      const writes = [...related.keys()].map(io.nameOf);
      let result: Preview | undefined;
      try {
        result = await scheduler?.preview((d) => {
          d.update(id, () => next);
          for (const [other, change] of related) d.update(other, change);
        });
      } catch {
        // A scheduler that cannot preview leaves the save to say what it refuses.
      }
      if (result && !result.ok) return msg.refused(result.refusal, io.nameOf);
      const moved = [...(result?.tasks ?? [])].filter(([other, at]) => {
        const r = io.store.get(other);
        // A summary spans its tasks, so it is not a move of its own.
        return other !== id && r !== undefined && reader.kind(r) !== 'summary' && (reader.times.start(r) !== at.start || reader.times.end(r) !== at.end);
      });
      const locked = moved.find(([other]) => !io.editable(other));
      if (locked) return msg.readOnly(io.nameOf(locked[0]));
      const own = result?.tasks.get(id);
      const finish = result && io.finish(result.tasks);
      const day = (t: Minute, end: boolean): string => (io.dateOnly ? formatMinute((end ? t - 1 : t) as Minute).slice(0, 10) : formatMinute(t));
      const effect: SaveEffect = {
        ...(own && { dates: { start: day(own.start, false), end: day(own.end, io.kind !== 'milestone') } }),
        ...(finish && { finish: { before: day(finish.before, true), after: day(finish.after, true) } }),
        moves: moved.map(([other]) => io.nameOf(other)),
        writes,
      };
      return own || effect.moves.length || writes.length ? msg.saveEffect(effect) : '';
    };

    /** Takes the refusal of a field away, and the field's mark with it. */
    let clear = (): void => {};
    let timer = 0;
    let asked = 0;
    const edited = (e: Event): void => {
      const at = shown.find((s) => s.body.contains(e.target as Node));
      if (!at) return;
      clear();
      at.held.textContent = at.view.summary?.() ?? '';
      clearTimeout(timer);
      const mine = ++asked;
      // Typing goes on for a moment, and a large plan takes a few milliseconds to schedule.
      timer = setTimeout(() => {
        void effectOf().then((text) => {
          if (mine !== asked) return;
          for (const s of shown) if (s !== at && s.effect.textContent) s.effect.textContent = '';
          if (at.effect.textContent !== text) at.effect.textContent = text;
        });
      }, 200) as unknown as number;
    };
    el.addEventListener('input', edited);
    el.addEventListener('change', edited);

    const failed = (at: Shown, err: unknown): never => {
      at.box.open = true;
      if (err instanceof Unread) throw invalidIn(at.body);
      if (!(err instanceof TaskFieldError)) throw err;
      const field = err.field;
      const note = doc.createElement('p');
      note.className = 'fs-help is-error';
      note.id = `fs-gantt-section${++serial}`;
      note.setAttribute('role', 'alert');
      const spot = field?.closest('.fs-gantt-entry');
      if (spot) spot.append(note);
      else if (field) (field.closest('.fs-gantt-field') ?? field).after(note);
      else at.body.append(note);
      note.textContent = err.message;
      const described = field?.getAttribute('aria-describedby') ?? null;
      field?.setAttribute('aria-invalid', 'true');
      field?.setAttribute('aria-describedby', [described, note.id].filter(Boolean).join(' '));
      field?.closest('.fs-field')?.classList.add('is-invalid');
      clear = () => {
        clear = () => {};
        note.remove();
        field?.removeAttribute('aria-invalid');
        field?.closest('.fs-field')?.classList.remove('is-invalid');
        if (described === null) field?.removeAttribute('aria-describedby');
        else field?.setAttribute('aria-describedby', described);
      };
      field?.focus();
      // The text stands at the field, so the dialog's own line stays empty.
      throw new Error('');
    };

    let related: ReadonlyMap<Id, (record: R) => R> = new Map();
    return {
      read() {
        clear();
        const now = draft(failed);
        related = now.related;
        return changedKeys(record, now.next);
      },
      related: () => related,
      destroy() {
        clearTimeout(timer);
        asked++;
        for (const { view } of shown) view.destroy?.();
      },
    };
  };
}

/** An element in `host` for a field that names its own controls, with `label` over it. */
function captioned(host: HTMLElement, label: string): HTMLElement {
  const slot = host.ownerDocument.createElement('div');
  slot.className = 'fs-gantt-field';
  const caption = host.ownerDocument.createElement('span');
  caption.className = 'fs-label';
  // The controls carry the same words as their names.
  caption.setAttribute('aria-hidden', 'true');
  caption.textContent = label;
  slot.append(caption);
  host.append(slot);
  return slot;
}

/** Name, dates, length and progress, as in `taskEditor`. */
export function generalSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> {
  const io = ioOf(ctx, 'generalSection');
  const part = taskPart(el, ctx.record, io);
  for (const [selector, label] of [['.fs-gantt-field:not(label)', io.messages.durationColumn], ['.fs-gantt-time-fields', io.messages.datesField]] as const) {
    const field = el.querySelector(`:scope > ${selector}`);
    if (!field) continue;
    const slot = captioned(el, label);
    field.before(slot);
    slot.append(field);
  }
  return { title: io.messages.generalSection, ...part };
}

const button = (doc: Document, label: string): HTMLButtonElement => {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = 'fs-btn';
  b.dataset.variant = 'outline';
  b.dataset.size = 'sm';
  b.textContent = label;
  return b;
};

interface Rows<T> {
  readonly list: T[];
  /** Adds the row `make` fills, before the button that adds one. */
  add(make: (el: HTMLElement) => T): T;
}

/** A list of rows in `el`, each with a button that removes it, and the button `label` that adds `fresh` to it. */
function rowList<T extends { readonly el: HTMLElement; readonly name: () => string; readonly focus: () => void; readonly fixed?: boolean }>(
  el: HTMLElement,
  io: TaskSectionIo<never>,
  label: string,
  fresh: (el: HTMLElement) => T,
  max = Infinity,
  legend?: string,
): Rows<T> {
  const doc = el.ownerDocument;
  const box = doc.createElement('fieldset');
  box.className = 'fs-gantt-entries';
  if (legend) {
    const head = doc.createElement('legend');
    head.className = 'fs-label';
    head.textContent = legend;
    box.append(head);
  }
  const more = button(doc, label);
  box.append(more);
  el.append(box);
  const list: T[] = [];
  const changed = (): void => {
    more.hidden = list.length >= max;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const add = (make: (el: HTMLElement) => T): T => {
    const row = doc.createElement('div');
    row.className = 'fs-gantt-entry';
    row.setAttribute('role', 'group');
    more.before(row);
    const made = make(row);
    const out = button(doc, '');
    out.dataset.icon = '';
    out.dataset.variant = 'ghost';
    out.dataset.size = '';
    out.disabled = made.fixed === true;
    out.append(icon(out, 'x'));
    row.append(out);
    const named = (): void => {
      row.setAttribute('aria-label', made.name());
      out.setAttribute('aria-label', io.messages.removeRow(made.name()));
      out.title = io.messages.removeRow(made.name());
    };
    named();
    row.addEventListener('change', named);
    out.addEventListener('click', () => {
      const at = list.indexOf(made);
      list.splice(at, 1);
      row.remove();
      changed();
      const next = list[Math.min(at, list.length - 1)];
      if (next && !next.fixed) next.focus();
      else more.focus();
    });
    list.push(made);
    more.hidden = list.length >= max;
    return made;
  };
  more.addEventListener('click', () => {
    add(fresh).focus();
    changed();
  });
  return { list, add };
}

/** Units as the field shows them: a percentage to four places, which is what `readUnits` reads back. */
const percentOf = (units: number): string => String(Math.round(units * 1e6) / 1e4);
/** `50`, `50%`, `12.5` or `12,5` as units; undefined for anything else. */
const readUnits = (text: string): number | undefined => {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(text);
  return m ? Number(m[1]!.replace(',', '.')) / 100 : undefined;
};

/** The time a task works in once `record` is written: the length where there is one, unless the edit moved only the end. */
function spanOf<R>(io: TaskSectionIo<R>, was: R, record: R): WorkSpan | undefined {
  const { times } = io.reader;
  if (!io.span || io.span.single) return undefined;
  const start = times.start(record);
  const end = times.end(record);
  const duration = times.duration(record);
  const split = times.segments(record)?.segments && times.segments(record)!.kept;
  if (start === undefined) return io.span;
  const resized = end !== undefined && end !== times.end(was) && duration === times.duration(was);
  const to = split || resized || duration === undefined ? end : io.reader.calendarOf(record).add(start, duration);
  return to === undefined || to <= start ? undefined : { start, end: to, ...(split && { segments: split }) };
}

/**
 * Who works on the task, with how many units and how much work, where the Gantt has `resources` and a
 * `fields.assignments` it can write. Typed work sets the units; typed units are an edit of units, which a task with a
 * `fields.fixed` value answers as the schedule says. Such a task also shows its whole work where `fields.work` maps it.
 */
export function assignmentSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null {
  const io = ioOf(ctx, 'assignmentSection');
  const { fields, resources, reader, messages: msg } = io;
  const { record } = ctx;
  const mapped = writable<R, unknown>(fields.assignments);
  if (mapped === undefined || !resources || io.kind !== 'task') return null;
  const doc = el.ownerDocument;
  const field = assignmentField(fields.assignments!);
  const was = field.read(record);
  const span = spanOf(io, record, record);
  const cal = io.calendar!;
  const fixed = fixedOf(fields, record);
  const names = new Map<Id, string>();
  for (const id of resources.records.ids()) {
    const r = resources.records.get(id);
    if (r !== undefined) names.set(id, resources.name?.(r) ?? String(id));
  }
  // A resource the list does not hold is still on the task, so it is shown by its id and kept.
  for (const { resource } of was) if (!names.has(resource)) names.set(resource, String(resource));
  const ids = [...names.keys()];
  if (ids.length === 0) return null;
  const length = { basis: 'work' as const, ...io.workDay, messages: { ...DEFAULT_MESSAGES, ...io.timeEditorMessages } };
  /** A length field of `value` minutes under `label` in `slot`. */
  const workInput = (slot: HTMLElement, label: string, name: string, value: number | null) => {
    const editor = createDurationEditor(slot, { ...length, label, value });
    editor.element.querySelector('input')!.name = name;
    return editor;
  };

  const row = (host: HTMLElement, from: Assignment) => {
    let now = from;
    const who = doc.createElement('select');
    who.name = 'resource';
    ids.forEach((id, k) => who.add(new Option(names.get(id)!, String(k), false, id === from.resource)));
    labeled(host, msg.resourceColumn, who);
    const units = doc.createElement('input');
    units.name = 'units';
    units.type = 'text';
    units.inputMode = 'decimal';
    units.autocomplete = 'off';
    labeled(host, msg.unitsField, units);
    let shown = '';
    const showUnits = (): void => void (units.value = shown = percentOf(now.units ?? 1));
    showUnits();
    const slot = span && bookable(span, from, cal) > 0 ? captioned(host, msg.workField) : null;
    let work: ReturnType<typeof createDurationEditor> | null = null;
    let typed = false;
    let minutes = 0;
    const showWork = (): void => {
      work?.destroy();
      minutes = Math.round(bookedWork(span!, now, cal));
      work = workInput(slot!, msg.workField, 'work', minutes);
    };
    if (slot) showWork();
    who.addEventListener('change', () => (now = { ...now, resource: ids[Number(who.value)]! }));
    units.addEventListener('input', () => {
      const next = readUnits(units.value);
      if (next === undefined || units.value === shown) return;
      // From the assignment as it was: a 0 on the way to another value would leave its periods nothing to grow from.
      const had = from.units ?? 1;
      now = { ...(had > 0 ? scaleUnits(from, next / had) : { ...from, units: next }), resource: now.resource };
      shown = units.value;
      // On a task that keeps its work, other units mean another length, so the work shown stands.
      if (slot && (fixed === undefined || fixed === 'duration')) showWork();
    });
    slot?.addEventListener('input', () => {
      const next = work!.read();
      if (typeof next !== 'number' || next === minutes) return;
      minutes = next;
      typed = true;
      now = { ...spreadWork(span!, from, cal, next), resource: now.resource };
      showUnits();
    });
    return {
      el: host,
      name: () => names.get(now.resource)!,
      focus: () => who.focus(),
      read(): Assignment {
        if (readUnits(units.value) === undefined) throw new TaskFieldError(msg.notUnits(units.value), units);
        if (work && typeof work.read() !== 'number') throw work.read() === null ? new TaskFieldError(length.messages.invalidWork, work.element.querySelector('input')!) : new Unread();
        return now;
      },
      get typed() {
        return typed;
      },
      destroy: () => work?.destroy(),
    };
  };
  const rows: Rows<ReturnType<typeof row>> = rowList(el, io as unknown as TaskSectionIo<never>, msg.addAssignment, (host) => {
    const free = ids.find((id) => !rows.list.some((r) => r.name() === names.get(id))) ?? ids[0]!;
    return row(host, { resource: free });
  }, field.max);
  for (const a of was) rows.add((host) => row(host, a));

  const held = fields.work === undefined || fixed === undefined ? undefined : (typeof fields.work === 'object' ? fields.work.read(record) : (record[fields.work] as number | undefined)) ?? null;
  const total = held === undefined ? null : workInput(captioned(el, msg.totalWork), msg.totalWork, 'totalWork', held);
  return {
    title: msg.assignmentSection,
    summary: () => rows.list.map((r) => r.name()).join(', '),
    write(next) {
      const list = rows.list.map((r) => r.read());
      const typed = rows.list.some((r) => r.typed);
      if (list.length !== was.length || list.some((a, i) => a !== was[i])) {
        const at = spanOf(io, record, next);
        next = writeWork(reader, next, at, { span: at, list } as Parameters<typeof writeWork>[3], typed);
      }
      if (total) {
        const work = total.read();
        if (work === undefined) throw new Unread();
        if (work !== held) next = writeField<R, number>(next, fields.work as never, work ?? undefined);
      }
      return next;
    },
    destroy() {
      for (const r of rows.list) r.destroy();
      total?.destroy();
    },
  };
}

const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

/**
 * The links into the task and out of it, with their type and lag, where `fields.predecessors` is one the Gantt can
 * write. A link out is written on the successor, in the save of this task, so one undo takes both back.
 */
export function linkSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null {
  const io = ioOf(ctx, 'linkSection');
  const { fields, store, reader, id: self, messages: msg } = io;
  const { record } = ctx;
  const field = writable<R, unknown>(fields.predecessors) as keyof R | undefined;
  if (field === undefined) return null;
  const doc = el.ownerDocument;
  const how: LagText = { ...io.workDay, units: msg.units, elapsed: msg.elapsed };
  const predsOf = (id: Id): readonly Predecessor[] => reader.times.predecessors(store.get(id) as R) ?? [];

  // A task is named by its name, with its id where two have the same one.
  const count = new Map<string, number>();
  const key = (text: string): string => text.trim().toLowerCase();
  const others = store.ids().filter((id) => id !== self);
  for (const id of others) count.set(key(io.nameOf(id)), (count.get(key(io.nameOf(id))) ?? 0) + 1);
  const byText = new Map<string, Id>();
  const textOf = (id: Id): string => {
    const name = store.has(id) ? io.nameOf(id) : (io.unloaded?.(id)?.name ?? String(id));
    return name.trim() !== '' && (count.get(key(name)) ?? 0) + (store.has(id) ? 0 : 1) === 1 ? name : `${name} (${String(id)})`.trim();
  };
  for (const id of others) byText.set(key(textOf(id)), id);

  const choices = doc.createElement('datalist');
  choices.id = `fs-gantt-section${++serial}`;
  el.append(choices);
  // Filled when a task field is first reached: a plan of thousands of tasks should not slow every opening.
  el.addEventListener('focusin', (e) => {
    if ((e.target as HTMLInputElement).name === 'linkTask' && !choices.childElementCount) choices.append(...others.map((id) => new Option('', textOf(id))));
  });

  const row = (host: HTMLElement, from?: { readonly other: Id; readonly pred: Predecessor; readonly at: number }, locked = false) => {
    const task = doc.createElement('input');
    task.name = 'linkTask';
    task.type = 'text';
    task.autocomplete = 'off';
    task.setAttribute('list', choices.id);
    if (from) {
      task.value = textOf(from.other);
      byText.set(key(task.value), from.other);
    }
    labeled(host, msg.taskField, task);
    const type = doc.createElement('select');
    type.name = 'linkType';
    for (const t of LINK_TYPES) type.add(new Option(`${t} ${msg.linkTypeName(t)}`, t, false, t === (from?.pred.type ?? 'FS')));
    labeled(host, msg.linkTypeField, type);
    const lag = doc.createElement('input');
    lag.name = 'lag';
    lag.type = 'text';
    lag.autocomplete = 'off';
    const wasLag = from ? formatLag(lagOf(from.pred), how) : '';
    lag.value = wasLag;
    labeled(host, msg.lagField, lag);
    for (const control of [task, type, lag]) control.disabled = locked;
    return {
      el: host,
      from,
      task,
      fixed: locked,
      name: () => task.value.trim() || msg.taskField,
      focus: () => task.focus(),
      /** The link as entered, the one it was where nothing of it changed; null for a new row left empty. */
      read(item: number): { readonly other: Id; readonly pred: Predecessor } | null {
        if (!from && task.value.trim() === '' && lag.value.trim() === '') return null;
        const other = byText.get(key(task.value));
        if (other === undefined) throw new TaskFieldError(msg.notPredecessor(item, task.value, 'task'), task);
        const read = lag.value === wasLag ? lagOf(from?.pred ?? {}) : parseLag(lag.value, how);
        if (read === undefined) throw new TaskFieldError(msg.notPredecessor(item, lag.value, 'lag'), lag);
        if (from && other === from.other && type.value === (from.pred.type ?? 'FS') && lag.value === wasLag) return from;
        const { lag: _lag, lagUnit: _unit, ...rest } = from?.pred ?? { source: other };
        return { other, pred: { ...rest, type: type.value as LinkType, ...(read?.lag && { lag: read.lag, ...(read.lagUnit !== 'work' && { lagUnit: read.lagUnit }) }) } };
      },
    };
  };
  const shared = io as unknown as TaskSectionIo<never>;
  const into = rowList(el, shared, msg.addPredecessor, (host) => row(host), Infinity, msg.predecessorColumn);
  // Read once: an accessor may build its list anew at every read.
  const was = reader.times.predecessors(record) ?? [];
  was.forEach((pred, at) => into.add((host) => row(host, { other: pred.source, pred, at })));
  const out = self === undefined ? null : rowList(el, shared, msg.addSuccessor, (host) => row(host), Infinity, msg.successorField);
  for (const other of self === undefined ? [] : others) predsOf(other).forEach((pred, at) => pred.source === self && out!.add((host) => row(host, { other, pred, at }, !io.editable(other))));
  const wasOut = out ? [...out.list] : [];

  let related = new Map<Id, (record: R) => R>();
  const put = (r: R, list: readonly Predecessor[]): R => writeField<R, readonly Predecessor[]>(r, field as never, list);
  const refuse = (refusal: GanttRefusal, at: HTMLElement): never => {
    throw new TaskFieldError(msg.refused(refusal, io.nameOf), at);
  };
  return {
    title: msg.linkSection,
    summary: () => [...into.list, ...(out?.list ?? [])].filter((r) => r.task.value.trim()).map((r) => r.name()).join(', '),
    write(next) {
      related = new Map();
      type Entry = { readonly row: (typeof into.list)[number]; readonly other: Id; readonly pred: Predecessor };
      const read = (rows: typeof into.list): Entry[] => rows.flatMap((r, i) => (((x) => (x ? [{ row: r, ...x }] : []))(r.read(i + 1))));
      const preds = read(into.list);
      const succs = read(out?.list ?? []).map((e) => ({ ...e, pred: { ...e.pred, source: self! } }));
      const intoChanged = preds.length !== was.length || preds.some((e, i) => e.pred !== was[i]);
      /** Links out as they were, by successor, then as they are. */
      const gone = wasOut.filter((r) => !succs.some((e) => e.row === r && e.other === r.from!.other));
      const moved = succs.filter((e) => e.row.from?.other !== e.other || (e.row.from.pred.type ?? 'FS') !== (e.pred.type ?? 'FS') || lagOf(e.row.from.pred).lag !== lagOf(e.pred).lag || lagOf(e.row.from.pred).lagUnit !== lagOf(e.pred).lagUnit);
      if (!intoChanged && gone.length === 0 && moved.length === 0) return next;

      // Checked here, where the field is known. The schedule checks the same again, with the tree and the calendars.
      const after = new Map<Id, Id[]>();
      const link = (source: Id, target: Id): void => void (after.get(source)?.push(target) ?? after.set(source, [target]));
      for (const other of others) for (const p of predsOf(other)) if (p.source !== self) link(p.source, other);
      for (const [list, mine] of [[preds, true], [succs, false]] as const) {
        list.forEach((e, i) => {
          if (e.other === self) refuse({ kind: 'self' }, e.row.task);
          if (list.findIndex((x) => x.other === e.other && (x.pred.type ?? 'FS') === (e.pred.type ?? 'FS')) !== i) refuse({ kind: 'duplicate' }, e.row.task);
          if (!mine && moved.includes(e as never) && !io.editable(e.other)) throw new TaskFieldError(msg.readOnly(io.nameOf(e.other)), e.row.task);
        });
      }
      if (self !== undefined) {
        for (const e of preds) link(e.other, self);
        for (const e of succs) link(self, e.other);
        for (const [list, mine] of [[preds, true], [succs, false]] as const)
          for (const e of list) {
            const [source, target] = mine ? [e.other, self] : [self, e.other];
            const path = findPath((id) => after.get(id) ?? [], target, source);
            if (path) refuse({ kind: 'cycle', cycles: [{ tasks: path, links: [] }] }, e.row.task);
          }
      }

      for (const target of new Set([...gone.map((r) => r.from!.other), ...moved.map((e) => e.other)])) {
        const dropped = new Set(gone.filter((r) => r.from!.other === target).map((r) => r.from!.at));
        const replaced = new Map(moved.flatMap((e) => (e.other === target && e.row.from?.other === target ? [[e.row.from.at, e.pred] as const] : [])));
        const added = moved.flatMap((e) => (e.other === target && e.row.from?.other !== target ? [e.pred] : []));
        related.set(target, (r) => put(r, [...(reader.times.predecessors(r) ?? []).flatMap((p, i) => (dropped.has(i) ? [] : [replaced.get(i) ?? p])), ...added]));
      }
      return intoChanged ? put(next, preds.map((e) => ({ ...e.pred, source: e.other }))) : next;
    },
    related: () => related,
  };
}

/** The work calendar of the task, where `fields.calendar` and `calendars` give a choice, and its constraints. */
export function calendarSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null {
  const io = ioOf(ctx, 'calendarSection');
  const { fields, messages: msg } = io;
  const { record } = ctx;
  const field = io.elapsed ? undefined : (writable<R, unknown>(fields.calendar) as keyof R | undefined);
  const was = field === undefined ? undefined : readField<R, string>(record, field);
  const keys = [...io.reader.calendars.keys()].filter((k) => !k.startsWith('\0'));
  if (was !== undefined && !keys.includes(was)) keys.unshift(was);
  const picked = field === undefined || keys.length === 0 ? null : el.ownerDocument.createElement('select');
  if (picked) {
    picked.name = 'calendar';
    picked.add(new Option(msg.ownCalendarNone, '', false, was === undefined));
    keys.forEach((k, i) => picked.add(new Option(msg.calendarName(k), String(i), false, k === was)));
    labeled(el, msg.calendarField, picked);
  }
  const constraints = constraintPart(el, record, io);
  if (!picked && !constraints) return null;
  return {
    title: msg.calendarSection,
    summary: () => [...el.querySelectorAll<HTMLSelectElement>(':scope select')].filter((s) => s.value !== '').map((s) => s.selectedOptions[0]!.text).join(', '),
    write(next) {
      const key = picked ? (picked.value === '' ? undefined : keys[Number(picked.value)]) : was;
      if (key !== was) next = writeField<R, string>(next, field as never, key);
      return constraints ? constraints.write(next) : next;
    },
    destroy: () => constraints?.destroy(),
  };
}
