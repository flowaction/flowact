import { XmlScanner } from '@flowact/export';
import type { CalendarSpec, Minute, Predecessor } from '@flowact/scheduling';
import type { WallTime } from '@flowact/time';
import { editCalendars } from './calendars.ts';
import { put } from './fields.ts';
import { slot } from './order.ts';
import { ELAPSED_FORMATS, elapsedFormat, integer, isBlankRow, link, LINK_TYPES, mspdiText, PERCENT_FORMATS, taskLevel, truthy, WORK_FORMATS, type MspdiElement, type MspdiFile, type MspdiRecord, type MspdiTask } from './read.ts';
import { LOCAL, writeTime } from './time.ts';

/** The store's current records, in store order. A kind left out is written as `file` has it. */
export interface MspdiEdits {
  readonly tasks?: readonly MspdiTask[];
  readonly resources?: readonly MspdiRecord[];
  /** The project `StatusDate` as a wall-clock `Minute`: undefined leaves the element as read, null takes it away. */
  readonly statusDate?: Minute | null;
  /** Work calendars to write, by `Calendar` UID; a calendar left out keeps every byte it was read with. */
  readonly calendars?: ReadonlyMap<string, CalendarSpec>;
}

/** Characters XML 1.0 does not allow: C0 controls but tab, LF and CR, U+FFFE, U+FFFF and unpaired surrogates. */
const NOT_XML = /[\0-\x08\x0B\x0C\x0E-\x1F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\r': '&#13;' };
const NONE: MspdiTask = { name: 'Task', id: '', children: [], predecessors: [], assignments: [] };

type Parent = MspdiElement & { readonly children: readonly MspdiElement[] };

function byId<R extends MspdiRecord>(kind: string, list: readonly R[]): Map<string, R> {
  const out = new Map<string, R>();
  for (const r of list) {
    if (out.has(r.id)) throw new RangeError(`MSPDI: two ${kind} records have id ${r.id}`);
    out.set(r.id, r);
  }
  return out;
}

const idList = (list: readonly MspdiRecord[]) => list.map((r) => r.id).join();

/**
 * A task record to add to the store: a `UID` one above every task of `file`, blank rows included, and of `tasks`,
 * and `name` as its `Name`. Its other elements come from the field accessors, and `writeMspdi` numbers it. A UID deleted
 * from `file` is not reused with this `file`. MSPDI keeps no next-UID counter, so a file written and read again can give
 * out its old highest UID. Add each to the store before making the next, or two get the same UID.
 */
export function newMspdiTask(file: MspdiFile, tasks: readonly MspdiRecord[], options: { name?: string } = {}): MspdiTask {
  const id = String(1 + [...items(file.project, 'Tasks', 'Task').map(uid), ...tasks.map((t) => t.id)].reduce((max, id) => Math.max(max, Number(id)), -1));
  const children = [{ name: 'UID', text: id }, ...(options.name === undefined ? [] : [{ name: 'Name', text: mspdiName(options.name) }])];
  return { name: 'Task', id, children, predecessors: [], assignments: [] };
}

/** The trimmed text of a readable MSPDI date-time child, else undefined. Such texts sort as their times. */
function dateText(e: MspdiElement, name: string): string | undefined {
  const t = mspdiText(e, name)?.trim();
  return t !== undefined && LOCAL.test(t) ? t : undefined;
}

/** `PT{h}H{m}M{s}S` from `start` to `finish` read as wall clocks, or undefined. */
function elapsed(start: string | undefined, finish: string | undefined): string | undefined {
  if (start === undefined || finish === undefined) return undefined;
  const seconds = (Date.parse(`${finish}Z`) - Date.parse(`${start}Z`)) / 1000;
  if (!(seconds >= 0)) return undefined;
  return `PT${Math.floor(seconds / 3600)}H${Math.floor(seconds / 60) % 60}M${seconds % 60}S`;
}

/** The work minutes of a `PT{h}H{m}M{s}S` text, or undefined. */
const workMinutes = (text: string | undefined): number | undefined => {
  const m = /^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(text?.trim() ?? '');
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) + Number(m[3] ?? 0) / 60 : undefined;
};
export const workText = (minutes: number) => `PT${Math.floor(minutes / 60)}H${Math.floor(minutes % 60)}M0S`;

/**
 * `task` with the elements that follow from its date edits: an elapsed `Duration` from the new wall
 * clocks, a `RemainingDuration` that equalled the read `Duration`, and the dates of assignments that spanned the task.
 * What a task did follows its actual dates: a new `ActualFinish` leaves no work, and an edit of what it did or how
 * long it is counts `ActualDuration` again where the task had one.
 */
function derive(read: MspdiTask, task: MspdiTask, projectFormat: string | undefined): MspdiTask {
  const start = mspdiText(task, 'Start');
  const finish = mspdiText(task, 'Finish');
  const moved = start !== mspdiText(read, 'Start') || finish !== mspdiText(read, 'Finish');
  let r = task;
  if (moved && ELAPSED_FORMATS.has(mspdiText(r, 'DurationFormat')?.trim() ?? projectFormat ?? '')) {
    r = put(r, 'Duration', elapsed(dateText(r, 'Start'), dateText(r, 'Finish')) ?? mspdiText(r, 'Duration'));
  }
  const duration = mspdiText(r, 'Duration');
  const remaining = mspdiText(read, 'RemainingDuration');
  // An edit that wrote the work left itself keeps it: only a length that moved on its own carries over.
  const left = mspdiText(r, 'RemainingDuration') === remaining;
  if (left && duration !== undefined && duration !== mspdiText(read, 'Duration') && remaining !== undefined && remaining === mspdiText(read, 'Duration')) {
    r = put(r, 'RemainingDuration', duration);
  }
  if (mspdiText(r, 'ActualFinish') !== undefined && mspdiText(read, 'ActualFinish') === undefined) {
    r = put(r, 'RemainingDuration', workText(0));
    if (mspdiText(r, 'PercentComplete') === mspdiText(read, 'PercentComplete')) r = put(r, 'PercentComplete', '100');
  }
  // Only what the task did: a plain date edit writes no ActualDuration, so a file read without the actual fields is unchanged.
  const did = ['ActualStart', 'ActualFinish', 'RemainingDuration'].some((n) => mspdiText(r, n) !== mspdiText(read, n));
  const [whole, over] = [workMinutes(mspdiText(r, 'Duration')), workMinutes(mspdiText(r, 'RemainingDuration'))];
  if (did && mspdiText(read, 'ActualDuration') !== undefined && whole !== undefined && over !== undefined) {
    r = put(r, 'ActualDuration', workText(Math.max(0, whole - over)));
  }
  if (!moved) return r;
  const readAssignments = new Map(read.assignments.map((a) => [a.id, a]));
  const spans = (a: MspdiRecord | undefined) => a !== undefined && mspdiText(a, 'Start') === mspdiText(read, 'Start') && mspdiText(a, 'Finish') === mspdiText(read, 'Finish');
  const assignments = r.assignments.map((a) => (spans(readAssignments.get(a.id)) ? put(put(a, 'Start', start ?? mspdiText(a, 'Start')), 'Finish', finish ?? mspdiText(a, 'Finish')) : a));
  return assignments.every((a, i) => a === r.assignments[i]) ? r : { ...r, assignments };
}

/** The `PredecessorLink` children of `task` following its `predecessors`, links to `deleted` tasks dropped. */
function relink(task: MspdiTask, deleted: ReadonlySet<string>): MspdiTask {
  const pending = task.predecessors.filter((p) => !deleted.has(String(p.source)));
  const typeOf = (p: Predecessor) => String(LINK_TYPES.indexOf(p.type ?? 'FS'));
  const unitOf = (p: Predecessor) => (p.lag ? (p.lagUnit ?? 'work') : 'work');
  // Tenths of a minute, or the percentage itself. `LinkLag` is an integer either way.
  const lagText = (p: Predecessor) => String(Math.round((p.lag ?? 0) * (unitOf(p) === 'percent' ? 1 : 10)));
  const formats = { work: WORK_FORMATS, elapsed: ELAPSED_FORMATS, percent: PERCENT_FORMATS };
  const lagFormat = (p: Predecessor) => {
    const unit = unitOf(p);
    return unit === 'work' ? '7' : unit === 'percent' ? '19' : elapsedFormat(p.lag ?? 0);
  };
  const children: MspdiElement[] = [];
  for (const c of task.children) {
    const read = c.name === 'PredecessorLink' ? link(c) : undefined;
    if (!read) {
      children.push(c);
      continue;
    }
    const i = pending.findIndex((p) => String(p.source) === read.source);
    if (i < 0) continue;
    const p = pending.splice(i, 1)[0]!;
    let e = c as Parent;
    if ((p.type ?? 'FS') !== read.type) e = put(e, 'Type', typeOf(p));
    if ((p.lag ?? 0) !== (read.lag ?? 0) || unitOf(p) !== unitOf(read)) {
      e = put(e, 'LinkLag', lagText(p));
      // A format of the lag's own unit stays as it was found.
      const format = mspdiText(e, 'LagFormat')?.trim();
      const keep = !p.lag || (format === undefined ? unitOf(p) === 'work' : formats[unitOf(p)].has(format));
      if (!keep) e = put(e, 'LagFormat', lagFormat(p));
    }
    children.push(e);
  }
  for (const p of pending) {
    const lag = p.lag ? [{ name: 'LinkLag', text: lagText(p) }, { name: 'LagFormat', text: lagFormat(p) }] : [];
    const e = { name: 'PredecessorLink', children: [{ name: 'PredecessorUID', text: String(p.source) }, { name: 'Type', text: typeOf(p) }, ...lag] };
    children.splice(slot('Task', children, 'PredecessorLink'), 0, e);
  }
  return children.length === task.children.length && children.every((c, i) => c === task.children[i]) ? task : { ...task, children };
}

interface Place {
  readonly level: number;
  readonly number: string;
}

/**
 * `tasks` in outline order (a task, then its children in store order) with their `OutlineLevel` and
 * `OutlineNumber`. A root task read at level 0 is the project summary task: `0`, with its children at level 1.
 */
function outline(tasks: readonly MspdiTask[], ids: ReadonlyMap<string, MspdiTask>, read: ReadonlyMap<string, MspdiTask>): [MspdiTask, Place][] {
  const children = new Map<string | undefined, MspdiTask[]>();
  for (const t of tasks) {
    if (t.parent !== undefined && !ids.has(t.parent)) throw new RangeError(`MSPDI: task ${t.id} has parent ${t.parent}, which is not a task`);
    const list = children.get(t.parent);
    if (list) list.push(t);
    else children.set(t.parent, [t]);
  }
  const roots = children.get(undefined) ?? [];
  const zero = roots.some((t) => read.has(t.id) && taskLevel(read.get(t.id)!) === 0);
  // The file outline reads every task after a level 0 task as below it.
  if (zero && roots.length > 1) throw new RangeError('MSPDI: with a level 0 project summary task, every other task must be below it');
  const out: [MspdiTask, Place][] = [];
  // A stack, not recursion: a chain of parents can be deeper than the call stack.
  const stack: [MspdiTask, number, string][] = [];
  const push = (list: readonly MspdiTask[], level: number, prefix: string) => {
    for (let i = list.length - 1; i >= 0; i--) stack.push([list[i]!, level, level === 0 ? '0' : `${prefix}${i + 1}`]);
  };
  push(roots, zero ? 0 : 1, '');
  for (let top = stack.pop(); top; top = stack.pop()) {
    const [t, level, number] = top;
    out.push([t, { level, number }]);
    push(children.get(t.id) ?? [], level + 1, level === 0 ? '' : `${number}.`);
  }
  if (out.length !== tasks.length) throw new RangeError('MSPDI: the task parents make a cycle');
  return out;
}

/**
 * `task` at `place` in row `id`: `ID`, `OutlineNumber` and `OutlineLevel` rewritten where their value differs, all three
 * added on a new task, and `OutlineLevel` added where the outline would read another level. A `WBS` that equalled the
 * read `OutlineNumber` follows it.
 */
function renumber(task: MspdiTask, read: MspdiTask | undefined, place: Place, id: number): MspdiTask {
  const set = (r: MspdiTask, name: string, text: string, same: (old: string | undefined) => boolean) => {
    const old = mspdiText(r, name);
    return (read === undefined || old !== undefined) && !same(old) ? put(r, name, text) : r;
  };
  const level = String(place.level);
  let r = set(task, 'ID', String(id), (old) => integer(old) === String(id));
  r = set(r, 'OutlineNumber', place.number, (old) => old?.trim() === place.number);
  r = set(r, 'OutlineLevel', level, (old) => integer(old) === level);
  if (taskLevel(r) !== place.level) r = put(r, 'OutlineLevel', level);
  const wbs = read && mspdiText(read, 'WBS');
  const number = mspdiText(r, 'OutlineNumber');
  return wbs !== undefined && wbs === mspdiText(read!, 'OutlineNumber') && number !== wbs ? put(r, 'WBS', number) : r;
}

/** The `item` children of every `group` child of `project`, in file order. */
const items = (project: MspdiElement, group: string, item: string) =>
  (project.children ?? []).filter((g) => g.name === group).flatMap((g) => g.children?.filter((c) => c.name === item) ?? []);

const uid = (e: MspdiElement) => integer(mspdiText(e, 'UID'));

/** The indexes of a longest strictly rising run among the `values` that are at least 0. */
function rising(values: readonly number[]): Set<number> {
  // `tails[k]` is the index of the lowest value that ends a run of k + 1; `prev[i]` the index before `i` in its run.
  const tails: number[] = [];
  const prev: number[] = [];
  values.forEach((v, i) => {
    if (v < 0) return;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (values[tails[mid]!]! < v) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo ? tails[lo - 1]! : -1;
    tails[lo] = i;
  });
  const out = new Set<number>();
  for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]!) out.add(i);
  return out;
}

/**
 * `project` with its `group` elements holding `list` as their `item` children, so they read in `list` order. Each group
 * and element other than an `item` stays. The most read items that keep their file order stay in place; every other item
 * goes right after the one before it in `list`, the first at the first read item's place. With no read item, `list` goes
 * at the end of the first group, or in a new group at its schema place.
 */
function regroup(project: Parent, group: string, item: string, list: readonly MspdiElement[]): Parent {
  const order = new Map(items(project, group, item).map((e, k) => [uid(e), k]));
  if (!order.size) {
    const i = project.children.findIndex((c) => c.name === group);
    const g = project.children[i];
    if (!g) return list.length ? { ...project, children: project.children.toSpliced(slot(project.name, project.children, group), 0, { name: group, children: list }) } : project;
    if (!list.length) return project;
    // An element without children that gets some is written as a new element: `<Tasks/>` has no end tag to keep.
    return { ...project, children: project.children.with(i, g.children ? { ...g, children: [...g.children, ...list] } : { name: g.name, children: list }) };
  }
  const stay = rising(list.map((e) => order.get(uid(e)) ?? -1));
  // The items written at each read item's place: the one that stays there, then those that follow it. -1 is before the first.
  const at = new Map<number, MspdiElement[]>();
  let k = -1;
  list.forEach((e, i) => {
    if (stay.has(i)) k = order.get(uid(e))!;
    const here = at.get(k);
    if (here) here.push(e);
    else at.set(k, [e]);
  });
  let n = 0;
  const place = () => [...(n ? [] : (at.get(-1) ?? [])), ...(at.get(n++) ?? [])];
  const children = project.children.map((g) => (g.name === group && g.children ? { ...g, children: g.children.flatMap((c) => (c.name === item ? place() : [c])) } : g));
  return { ...project, children };
}

/** `project` with `FinishDate`, and `StartDate` when scheduled from the finish, kept at the task bounds. */
function projectDates(project: Parent, read: readonly MspdiTask[], tasks: readonly MspdiTask[], deleted: boolean): Parent {
  const was = new Map(read.map((t) => [t.id, t]));
  const bound = (out: Parent, element: string, child: string, last: boolean) => {
    const pick = (list: readonly MspdiTask[]) =>
      list
        .map((t) => dateText(t, child))
        .filter((t) => t !== undefined)
        .reduce<string | undefined>((a, b) => (a === undefined || (last ? b > a : b < a) ? b : a), undefined);
    const changed = deleted || tasks.some((t) => mspdiText(t, child) !== mspdiText(was.get(t.id) ?? NONE, child));
    const at = dateText(project, element);
    const now = changed && at !== undefined && at === pick(read) ? pick(tasks) : undefined;
    return now === undefined ? out : put(out, element, now);
  };
  const fromFinish = mspdiText(project, 'ScheduleFromStart') !== undefined && !truthy(mspdiText(project, 'ScheduleFromStart'));
  const out = bound(project, 'FinishDate', 'Finish', true);
  return fromFinish ? bound(out, 'StartDate', 'Start', false) : out;
}

/** The longest `Name` the Project 2007 schema holds, on a task, a resource, a calendar and a calendar exception. */
const NAME_LIMIT = 512;
const NOT_XML_ALL = new RegExp(NOT_XML.source, 'g');

/**
 * `name` as a file can carry it: a run of tabs and line breaks becomes one space, because a tab in a name is reported
 * to stop a Project import; every character XML 1.0 cannot hold goes, so that one name cannot stop the whole export;
 * the ends are trimmed; and 512 characters is the most the schema allows, cut without splitting a surrogate pair.
 * A name that needs none of this comes back as it is.
 */
export function mspdiName(name: string): string {
  const flat = name.replace(/[\t\n\r]+/g, ' ').replace(NOT_XML_ALL, '').trim();
  if (flat.length <= NAME_LIMIT) return flat;
  const cut = flat.slice(0, NAME_LIMIT);
  return (/[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut).trimEnd();
}

/** `text` as XML content. Throws RangeError for a character XML 1.0 cannot hold. */
export function escapeXml(text: string): string {
  const bad = NOT_XML.exec(text);
  if (bad) throw new RangeError(`MSPDI: U+${bad[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')} cannot be written in XML`);
  return text.replace(/[&<>\r]/g, (c) => ESCAPES[c]!);
}

/** The text a tokenizer reads from element content `inner`. */
function contentText(inner: string): string {
  if (!/[&<\r]/.test(inner)) return inner;
  const s = new XmlScanner(`<a>${inner}</a>`);
  let text = '';
  for (let t = s.next(); t !== 'end'; t = s.next()) if (t === 'text') text += s.text;
  return text;
}

/** The line end and indentation at the end of `before`. */
function lineOf(before: string): string {
  const m = /(\r\n|\r|\n)([ \t]*)[^\r\n]*$/.exec(before);
  return m ? m[1]! + m[2]! : /[ \t]*$/.exec(before)![0];
}

/**
 * The MSPDI text of `file` with the store's records. Every element whose text is unchanged is written as it
 * was read, byte for byte: quotes, attribute order, entities, CDATA, comments and CRLF stay. An element whose text
 * changed keeps its tags and gets the escaped new text; a new element goes at its schema place with its neighbour's
 * line end and indentation. Dates follow edits as `derive` lists. Added, deleted and moved tasks, links and
 * assignments are written as follows: tasks in outline order, renumbered only when the outline changed, each blank row
 * (`IsNull` 1) below the task it was read below, or the nearest one above that is left, and new assignments numbered
 * after the file's. An edited calendar keeps every element the edit does not speak for, as `editCalendars` lists. No
 * locale or `Intl` is used, so the same input writes the same text everywhere. Throws RangeError for two records with
 * one id, a task whose `UID` is not its id or is a blank row's, a parent that is not a task, a cycle of parents, a
 * second root beside a level 0 task, a character XML cannot hold, added, removed or moved resources, or a calendar edit
 * `editCalendars` refuses.
 */
export function writeMspdi(file: MspdiFile, edits: MspdiEdits = {}): string {
  const tasks = edits.tasks ?? file.tasks;
  const ids = byId('task', tasks);
  const resources = byId('resource', edits.resources ?? file.resources);
  if (idList(file.resources) !== idList([...resources.values()])) throw new RangeError('MSPDI: adding, removing or moving resources is not written');
  for (const t of tasks) if (integer(mspdiText(t, 'UID')) !== t.id) throw new RangeError(`MSPDI: task ${t.id} has UID ${mspdiText(t, 'UID')}`);
  const read = new Map(file.tasks.map((t) => [t.id, t]));
  const deleted = new Set(file.tasks.filter((t) => !ids.has(t.id)).map((t) => t.id));
  const moved = idList(file.tasks) !== idList(tasks) || tasks.some((t, i) => t.parent !== file.tasks[i]!.parent);

  const projectFormat = mspdiText(file.project, 'DurationFormat')?.trim();
  const readAssignments = items(file.project, 'Assignments', 'Assignment');
  const owned = new Set(file.tasks.flatMap((t) => t.assignments.map((a) => a.id)));
  let next = 1 + readAssignments.reduce((max, a) => Math.max(max, Number(uid(a) ?? 0)), 0);
  // The blank rows below each task still there, and at undefined those above the first.
  const blanks = new Map<string | undefined, MspdiElement[]>();
  let above: string | undefined;
  for (const row of items(file.project, 'Tasks', 'Task')) {
    const id = uid(row)!;
    if (!isBlankRow(row)) {
      if (ids.has(id)) above = id;
      continue;
    }
    if (ids.has(id)) throw new RangeError(`MSPDI: task ${id} has the UID of a blank row`);
    const below = blanks.get(above);
    if (below) below.push(row);
    else blanks.set(above, [row]);
  }
  const placed: [MspdiTask, Place?][] = moved ? outline(tasks, ids, read) : tasks.map((t) => [t]);
  // A blank row counts in `ID`, which is the row number.
  let row = placed[0]?.[1]?.level === 0 ? 0 : 1;
  const rows: MspdiElement[] = [];
  const addBlanks = (after: string | undefined) => {
    for (const b of blanks.get(after) ?? []) {
      const id = String(row++);
      const old = mspdiText(b, 'ID');
      rows.push(moved && old !== undefined && integer(old) !== id ? put(b as Parent, 'ID', id) : b);
    }
  };
  addBlanks(undefined);
  const written = placed.map(([t, place]) => {
    const was = read.get(t.id);
    let r = relink(t, deleted);
    if (place) r = renumber(r, was, place, row);
    row++;
    r = derive(was ?? NONE, r, projectFormat);
    if (!r.assignments.every((a) => owned.has(a.id))) {
      const task = r.id;
      r = { ...r, assignments: r.assignments.map((a) => (owned.has(a.id) ? a : { ...put(put(a, 'UID', String(next)), 'TaskUID', task), id: String(next++) })) };
    }
    rows.push(r);
    addBlanks(t.id);
    return r;
  });

  const now = new Map(written.flatMap((t) => t.assignments.map((a) => [a.id, a])));
  const assignments = [
    // In file order: kept, dropped, or as written when no read task held it.
    ...readAssignments.flatMap((a) => {
      const id = uid(a)!;
      return !owned.has(id) ? [a] : now.has(id) ? [now.get(id)!] : [];
    }),
    ...written.flatMap((t) => t.assignments.filter((a) => !owned.has(a.id))),
  ];
  // A root with no child elements reads as text and holds no records, so it writes back as read.
  const editedCalendars = editCalendars(file, edits.calendars ?? new Map());
  let project: MspdiElement = file.project;
  if (file.project.children) {
    let p: Parent = { ...file.project, children: file.project.children };
    if (editedCalendars.size) p = regroup(p, 'Calendars', 'Calendar', items(p, 'Calendars', 'Calendar').map((c) => editedCalendars.get(uid(c)!) ?? c));
    p = regroup(p, 'Tasks', 'Task', rows);
    p = regroup(p, 'Resources', 'Resource', items(p, 'Resources', 'Resource').map((c) => resources.get(uid(c)!)!));
    p = regroup(p, 'Assignments', 'Assignment', assignments);
    if (edits.statusDate !== undefined) p = put(p, 'StatusDate', edits.statusDate === null ? undefined : writeTime({ wall: (edits.statusDate * 60_000) as WallTime, dateOnly: false }, 'UTC'));
    project = projectDates(p, file.tasks, written, deleted.size > 0);
  } else if (tasks.length || edits.statusDate !== undefined) throw new RangeError('MSPDI: a root without child elements cannot take tasks or a status date');
  const indent = (line: string) => line.replace(/^[\r\n]+/, '');

  /** `outer` is the parent's line end and indentation; undefined for the root. */
  const write = (e: MspdiElement, before: string, outer?: string): string => {
    const { raw, children } = e;
    if (!children) {
      const text = e.text ?? '';
      if (raw?.inner !== undefined && contentText(raw.inner) === text) return raw.before + raw.open + raw.inner + raw.close;
      if (!raw) return `${before}<${e.name}>${escapeXml(text)}</${e.name}>`;
      const open = raw.close ? raw.open : raw.open.replace(/\s*\/>$/, '>');
      const close = raw.close || `</${/^<([^\s/>]+)/.exec(raw.open)![1]}>`;
      return raw.before + open + escapeXml(text) + close;
    }
    const line = lineOf(raw?.before ?? before);
    // One indentation step for a child with no sibling to copy: this element's indentation past its parent's.
    const own = indent(line);
    const up = outer === undefined ? undefined : indent(outer);
    const step = up !== undefined && own.length > up.length && own.startsWith(up) ? own.slice(up.length) : '  ';
    const kids = children.map((c, i) => {
      if (c.raw) return write(c, '', line);
      const near = children.slice(0, i).findLast((s) => s.raw) ?? children.slice(i + 1).find((s) => s.raw);
      return write(c, near ? lineOf(near.raw!.before) : line + step, line);
    });
    return raw ? raw.before + raw.open + kids.join('') + (raw.after ?? '') + raw.close : `${before}<${e.name}>${kids.join('')}${line}</${e.name}>`;
  };
  return write(project, '') + file.trailing;
}
