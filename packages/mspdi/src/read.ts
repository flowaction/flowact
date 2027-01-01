import { ImportError, XmlScanner } from '@flowact/export';
import type { LinkType, Predecessor, TaskDurationUnit } from '@flowact/scheduling';

/** One element as read: its local name and either its text or its child elements, with its source for writing back. */
export interface MspdiElement {
  /** Local name; a prefix is dropped. */
  readonly name: string;
  /** Text of an element without child elements: references and CDATA expanded, line ends read as LF. */
  readonly text?: string;
  /** Child elements of an element that has any, in file order. */
  readonly children?: readonly MspdiElement[];
  /** Slices of the source text, set on elements read from a file. */
  readonly raw?: MspdiRaw;
}

/** Source slices of one element, CRLF kept: `before + open + (inner, or each child's source + after) + close`. */
export interface MspdiRaw {
  /** From the end of the previous sibling (or the parent's start tag) to this start tag: space, comments, PIs. */
  readonly before: string;
  /** The start tag with its attributes and quotes, or the whole empty-element tag. */
  readonly open: string;
  /** Content of an element without child elements. */
  readonly inner?: string;
  /** The end tag, or '' after an empty-element tag. */
  readonly close: string;
  /** Of an element with child elements: from the end of the last child to the end tag. */
  readonly after?: string;
}

/** A Task, Resource, Calendar or Assignment element as a store record. */
export interface MspdiRecord extends MspdiElement {
  /** The `UID` read as an integer, in decimal: `007` and `7` are both '7'. */
  readonly id: string;
  readonly children: readonly MspdiElement[];
}

export interface MspdiTask extends MspdiRecord {
  /** The nearest earlier task of a lower outline level; none on a root task. */
  readonly parent?: string;
  /** The `PredecessorLink`s within this project that have a known link type. */
  readonly predecessors: readonly Predecessor[];
  /** The `Assignment` records whose `TaskUID` is this task, in file order. */
  readonly assignments: readonly MspdiRecord[];
  /**
   * `elapsed` where the task's `DurationFormat`, or the project's where it has none, is an elapsed one: its lengths
   * are clock time, not work time. Absent for a work format, which is what a file without one means.
   */
  readonly durationUnit?: TaskDurationUnit;
}

export interface MspdiFile {
  /** The root `Project`; its `Tasks`, `Resources`, `Assignments` and `Calendars` hold the record objects below. */
  readonly project: MspdiElement;
  /** Every task but the blank rows (`IsNull` 1), which stay in `project` alone and are written back in their places. */
  readonly tasks: readonly MspdiTask[];
  readonly resources: readonly MspdiRecord[];
  readonly calendars: readonly MspdiRecord[];
  /** The source after the root end tag. */
  readonly trailing: string;
}

export type MspdiErrorCode = 'not-mspdi' | 'bad-uid' | 'duplicate-uid';

export class MspdiError extends Error {
  override readonly name = 'MspdiError';
  readonly code: MspdiErrorCode;
  constructor(code: MspdiErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

declare const TextDecoder: new (label: string, options: { fatal: boolean; ignoreBOM: boolean }) => { decode(bytes: Uint8Array): string };

/** Text of the first child element named `name`. */
export const mspdiText = (element: MspdiElement, name: string): string | undefined => element.children?.find((c) => c.name === name)?.text;

/** Link types by their MSPDI `Type` number. */
export const LINK_TYPES: readonly LinkType[] = ['FF', 'FS', 'SF', 'SS'];
/**
 * `DurationFormat` and `LagFormat` numbers that count working time (the work rows of the MSPDI contract's format
 * table). 21 and 53 are the "null" display format Project 2010 and later write on most tasks: no unit to show, but
 * the value is still work time.
 */
export const WORK_FORMATS = new Set(['3', '5', '7', '9', '11', '21', '35', '37', '39', '41', '43', '53']);
/** The elapsed rows of that table: clock time, whatever the calendar works. */
export const ELAPSED_FORMATS = new Set(['4', '6', '8', '10', '12', '36', '38', '40', '42', '44']);
/** The elapsed `DurationFormat` or `LagFormat` for `minutes` of clock time: whole days 8, whole hours 6, else minutes 4. */
export const elapsedFormat = (minutes: number): string => (minutes % 1440 === 0 ? '8' : minutes % 60 === 0 ? '6' : '4');
/** The percent rows, `%`, `e%`, `%?` and `e%?`: a `LinkLag` in one is the percentage itself, not tenths of a minute. */
export const PERCENT_FORMATS = new Set(['19', '20', '51', '52']);

/** An xsd:boolean read as true: `1` or `true`. */
export const truthy = (text: string | undefined) => text?.trim() === '1' || text?.trim() === 'true';

/** An xsd:integer as a decimal string, or undefined. */
export function integer(text: string | undefined): string | undefined {
  const t = text?.trim();
  if (!t || !/^[+-]?\d+$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isSafeInteger(n) ? String(n) : undefined;
}

function decode(input: string | Uint8Array): string {
  if (typeof input === 'string') return input;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input);
  } catch {
    throw new ImportError('bad-xml', 'MSPDI: the bytes are not UTF-8');
  }
}

/**
 * Reads MSPDI (Microsoft Project XML) text or UTF-8 bytes. Every element keeps its source slices, so a file written
 * back without edits is the same text. Dates are not parsed here; the field accessors do that.
 */
export function readMspdi(input: string | Uint8Array): MspdiFile {
  const xml = decode(input);
  const encoding = /^﻿?<\?xml\s[^>]*?\bencoding\s*=\s*["']([^"']*)["']/.exec(xml)?.[1];
  if (encoding !== undefined && encoding.toLowerCase() !== 'utf-8') throw new ImportError('bad-xml', `MSPDI: encoding ${encoding} is not UTF-8`);
  const at = new Map<MspdiElement, number>();
  const root = tree(xml, at);
  if (root.element.name !== 'Project') throw new MspdiError('not-mspdi', `MSPDI: the root element at ${at.get(root.element)} is ${root.element.name}, not Project`);
  return fileOf(root.element, root.trailing, at);
}

/**
 * The file of a `Project` element, whose groups get the records in place of their elements. A `Resource` or `Calendar`
 * that is a record already is held as it is. `at` has the source offset of each element, for the errors.
 */
export function fileOf(project: MspdiElement, trailing: string, at?: Map<MspdiElement, number>): MspdiFile {
  const where = (e: MspdiElement) => `${e.name} at ${at?.get(e)}`;

  /** Replaces each `item` under `group` with a record built from it, in place, so the tree holds the records. */
  const records = <R extends MspdiRecord>(group: string, item: string, make: (e: MspdiElement, id: string) => R): R[] => {
    const out: R[] = [];
    const seen = new Set<string>();
    for (const g of project.children ?? []) {
      if (g.name !== group || !g.children) continue;
      const kids = g.children as MspdiElement[];
      kids.forEach((e, i) => {
        if (e.name !== item) return;
        const id = e.children && integer(mspdiText(e, 'UID'));
        if (id === undefined) throw new MspdiError('bad-uid', `MSPDI: ${where(e)} has no integer UID`);
        if (seen.has(id)) throw new MspdiError('duplicate-uid', `MSPDI: ${where(e)} repeats UID ${id}`);
        seen.add(id);
        const r = make(e, id);
        at?.set(r, at.get(e)!);
        kids[i] = r;
        out.push(r);
      });
    }
    return out;
  };

  const record = (e: MspdiElement, id: string) => ('id' in e ? e : { ...e, id }) as MspdiRecord;
  const byTask = new Map<string, MspdiRecord[]>();
  for (const a of records('Assignments', 'Assignment', record)) {
    const task = integer(mspdiText(a, 'TaskUID'));
    if (task === undefined) continue;
    const held = byTask.get(task);
    if (held) held.push(a);
    else byTask.set(task, [a]);
  }
  // A blank row of the task list has no place in the outline: Project writes it at OutlineLevel 0, or at none.
  const outline: { level: number; id: string }[] = [];
  const projectFormat = mspdiText(project, 'DurationFormat')?.trim();
  const clocked = (e: MspdiElement) => ELAPSED_FORMATS.has(mspdiText(e, 'DurationFormat')?.trim() ?? projectFormat ?? '');
  const tasks = records('Tasks', 'Task', (e, id): MspdiTask => {
    if (isBlankRow(e)) return { ...e, id, predecessors: [], assignments: [] } as unknown as MspdiTask;
    const level = taskLevel(e);
    while (outline.length && outline.at(-1)!.level >= level) outline.pop();
    const parent = outline.at(-1)?.id;
    outline.push({ level, id });
    return { ...e, id, ...(parent === undefined ? {} : { parent }), ...(clocked(e) && { durationUnit: 'elapsed' as const }), predecessors: links(e), assignments: byTask.get(id) ?? [] } as MspdiTask;
  }).filter((t) => !isBlankRow(t));
  return { project, tasks, resources: records('Resources', 'Resource', record), calendars: records('Calendars', 'Calendar', record), trailing };
}

/** Whether a `Task` element is a blank row of the task list, which holds a row number and no task. */
export const isBlankRow = (task: MspdiElement) => truthy(mspdiText(task, 'IsNull'));

/** `OutlineLevel`, else the depth of `OutlineNumber` (`0` is level 0), else 1. */
export function taskLevel(task: MspdiElement): number {
  const level = integer(mspdiText(task, 'OutlineLevel'));
  if (level !== undefined) return Number(level);
  const number = mspdiText(task, 'OutlineNumber')?.trim();
  return number === undefined || number === '' ? 1 : number === '0' ? 0 : number.split('.').length;
}

const links = (task: MspdiElement): Predecessor[] => (task.children ?? []).flatMap((c) => (c.name === 'PredecessorLink' ? (link(c) ?? []) : []));

/** A `PredecessorLink` within this project with a known link type, else undefined. */
export function link(e: MspdiElement): Predecessor | undefined {
  if (mspdiText(e, 'CrossProject')?.trim() === '1') return undefined;
  const source = integer(mspdiText(e, 'PredecessorUID'));
  const typeText = mspdiText(e, 'Type');
  const type = typeText === undefined ? 'FS' : LINK_TYPES[Number(integer(typeText) ?? NaN)];
  if (source === undefined || type === undefined) return undefined;
  const lagText = integer(mspdiText(e, 'LinkLag'));
  const format = mspdiText(e, 'LagFormat')?.trim();
  if (format !== undefined && PERCENT_FORMATS.has(format)) {
    // The engine has no elapsed percent, so 20 and 52 count work time as 19 and 51 do; the element keeps its format.
    const percent = Number(lagText ?? 0);
    return percent ? { source, type, lag: percent, lagUnit: 'percent' } : { source, type };
  }
  // Whole minutes, as the engine takes only those; the element keeps its tenths until the lag is edited.
  const known = format === undefined || WORK_FORMATS.has(format) || ELAPSED_FORMATS.has(format);
  const lag = lagText !== undefined && known ? Math.round(Number(lagText) / 10) : 0;
  if (!lag) return { source, type };
  return format !== undefined && ELAPSED_FORMATS.has(format) ? { source, type, lag, lagUnit: 'elapsed' } : { source, type, lag };
}

interface Open {
  readonly name: string;
  readonly start: number;
  readonly before: string;
  readonly open: string;
  readonly children: MspdiElement[];
  text: string;
}

/** The element tree of `xml`, every element with its source slices; `at` gets each element's start offset. */
function tree(xml: string, at: Map<MspdiElement, number>): { element: MspdiElement; trailing: string } {
  const s = new XmlScanner(xml);
  const stack: Open[] = [];
  let gap = 0;
  let root: MspdiElement | undefined;
  for (let t = s.next(); t !== 'end'; t = s.next()) {
    if (t === 'text') {
      if (stack.length) stack.at(-1)!.text += s.text;
    } else if (t === 'open') {
      if (root && !stack.length) throw new ImportError('bad-xml', `XML: a second root element at ${s.start}`);
      stack.push({ name: s.name, start: s.start, before: xml.slice(gap, s.start), open: xml.slice(s.start, s.end), children: [], text: '' });
      gap = s.end;
    } else {
      const o = stack.pop()!;
      const close = xml.slice(s.start, s.end);
      const element: MspdiElement = o.children.length
        ? { name: o.name, children: o.children, raw: { before: o.before, open: o.open, close, after: xml.slice(gap, s.start) } }
        : { name: o.name, text: o.text, raw: { before: o.before, open: o.open, inner: xml.slice(gap, s.start), close } };
      at.set(element, o.start);
      gap = s.end;
      if (stack.length) stack.at(-1)!.children.push(element);
      else root = element;
    }
  }
  if (!root) throw new ImportError('bad-xml', 'XML: no root element');
  return { element: root, trailing: xml.slice(gap) };
}
