import { asMinute } from '@flowact/scheduling';
import { mspdiCalendars } from './calendars.ts';
import { elapsedFormat, integer, LINK_TYPES, readMspdi, type MspdiFile } from './read.ts';
import { block, nameLines, period } from './tasks.ts';
import { readTime } from './time.ts';
import { escapeXml, mspdiName, workText } from './write.ts';

export interface XerProject {
  /** The `proj_id` of the project. */
  readonly id: string;
  /** The project's short name, its ID on screen. */
  readonly code: string;
  /** The name of the project's top WBS row, else `code`. */
  readonly name: string;
  /** The `id` of the project in this file that this one is a saved baseline of. */
  readonly baselineOf?: string;
  /** The plan in the shape `readMspdi` gives, for `mspdiFields`, `mspdiCalendars` and `writeMspdi`. */
  readonly file: MspdiFile;
}

/** What the reader left out of one table: the whole table where it does not know it, else the columns named here. */
export interface XerUnread {
  readonly table: string;
  readonly rows: number;
  /** The unread columns that hold a value in some row; absent for a table that is not read at all. */
  readonly fields?: readonly string[];
}

/** One row that was read in part or left out, and why. */
export interface XerProblem {
  /** The line of the file, from 1. */
  readonly line: number;
  readonly message: string;
}

export interface XerFile {
  /** The version the header line names. */
  readonly version: string;
  /** The encoding the bytes were read with; absent for a text. */
  readonly encoding?: string;
  readonly projects: readonly XerProject[];
  readonly unread: readonly XerUnread[];
  readonly problems: readonly XerProblem[];
}

export interface XerOptions {
  /** The encoding of bytes that are not UTF-8 or UTF-16, by its WHATWG name; `windows-1252` without one. */
  readonly encoding?: string;
}

export type XerErrorCode = 'not-xer' | 'bad-encoding' | 'bad-line';

/** A file that cannot be read. `line` is the line that stopped the reader, from 1. */
export class XerError extends Error {
  override readonly name = 'XerError';
  readonly code: XerErrorCode;
  readonly line: number;
  constructor(code: XerErrorCode, line: number, message: string) {
    super(`XER: line ${line}: ${message}`);
    this.code = code;
    this.line = line;
  }
}

declare const TextDecoder: new (label: string, options: { fatal: boolean }) => { decode(bytes: Uint8Array): string };

/** The columns read, by table. Anything else that holds a value is reported in `unread`. */
const READ = {
  PROJECT: ['proj_id', 'proj_short_name', 'clndr_id', 'last_recalc_date', 'plan_start_date', 'plan_end_date', 'scd_end_date', 'orig_proj_id', 'sum_base_proj_id'],
  CALENDAR: ['clndr_id', 'clndr_name', 'default_flag', 'base_clndr_id', 'day_hr_cnt', 'week_hr_cnt', 'clndr_data'],
  SCHEDOPTIONS: ['proj_id', 'sched_calendar_on_relationship_lag'],
  PROJWBS: ['wbs_id', 'proj_id', 'parent_wbs_id', 'seq_num', 'proj_node_flag', 'wbs_short_name', 'wbs_name'],
  TASK: [
    ...['task_id', 'proj_id', 'wbs_id', 'clndr_id', 'task_code', 'task_name', 'task_type', 'duration_type', 'status_code', 'complete_pct_type', 'phys_complete_pct'],
    ...['target_drtn_hr_cnt', 'remain_drtn_hr_cnt', 'act_work_qty', 'remain_work_qty', 'act_equip_qty', 'remain_equip_qty'],
    ...['act_start_date', 'act_end_date', 'early_start_date', 'early_end_date', 'restart_date', 'reend_date', 'target_start_date', 'target_end_date'],
    ...['suspend_date', 'resume_date', 'cstr_type', 'cstr_date', 'cstr_type2'],
  ],
  TASKPRED: ['task_id', 'pred_task_id', 'pred_type', 'lag_hr_cnt'],
  RSRC: ['rsrc_id', 'rsrc_name', 'rsrc_short_name', 'rsrc_type', 'clndr_id'],
  RSRCRATE: ['rsrc_id', 'max_qty_per_hr', 'start_date'],
  TASKRSRC: [
    ...['taskrsrc_id', 'task_id', 'rsrc_id', 'target_qty', 'act_reg_qty', 'act_ot_qty', 'remain_qty', 'target_qty_per_hr', 'remain_qty_per_hr'],
    ...['act_start_date', 'act_end_date', 'restart_date', 'reend_date', 'target_start_date', 'target_end_date'],
  ],
} as const;
type Table = keyof typeof READ;
const isRead = (name: string): name is Table => Object.hasOwn(READ, name);

/** `ConstraintType` numbers by constraint. Both "on" and "mandatory" hold the date, as the format has one kind. */
const CONSTRAINTS: Readonly<Record<string, string>> = { CS_ALAP: '1', CS_MSO: '2', CS_MANDSTART: '2', CS_MEO: '3', CS_MANDFIN: '3', CS_MSOA: '4', CS_MSOB: '5', CS_MEOA: '6', CS_MEOB: '7' };
/** `Type` and `EffortDriven` by what an edit keeps: the length, the work, or the units. */
const KEEPS: Readonly<Record<string, readonly [string, string]>> = { DT_FixedDrtn: ['1', '0'], DT_FixedDUR2: ['1', '0'], DT_FixedQty: ['2', '1'], DT_FixedRate: ['0', '1'] };

/** Day 0 of the day numbers in calendar data, 1899-12-30, as an epoch day. */
const SERIAL_ZERO = -25_569;
/** More hours than any plan holds; past it the minutes stop being exact. */
const MOST_HOURS = 1e8;

/** One `%R` line of a read table, its cells by column. */
class Row<T extends Table = Table> {
  readonly table: T;
  readonly line: number;
  private readonly at: ReadonlyMap<string, number>;
  private readonly cells: readonly string[];
  constructor(table: T, line: number, at: ReadonlyMap<string, number>, cells: readonly string[]) {
    this.table = table;
    this.line = line;
    this.at = at;
    this.cells = cells;
  }
  fail(message: string): never {
    throw new XerError('bad-line', this.line, `${this.table}: ${message}`);
  }
  /** The cell, or undefined when it is empty or the table has no such column. */
  text(field: (typeof READ)[T][number]): string | undefined {
    return this.cells[this.at.get(field) ?? -1]?.trim() || undefined;
  }
  /** A number with a point or a comma as its decimal sign; the format writes no thousands separators. */
  number(field: (typeof READ)[T][number]): number | undefined {
    const text = this.text(field);
    if (text === undefined) return undefined;
    const n = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN;
    return Math.abs(n) <= MOST_HOURS ? n : this.fail(`${field} ${JSON.stringify(text)} is not a number`);
  }
  /** Hours as whole minutes. */
  minutes(field: (typeof READ)[T][number]): number | undefined {
    const hours = this.number(field);
    return hours === undefined ? undefined : Math.round(hours * 60);
  }
  /** `YYYY-MM-DD`, with or without a time and its seconds, as the other reader's `YYYY-MM-DDTHH:MM:SS`. */
  date(field: (typeof READ)[T][number]): string | undefined {
    const text = this.text(field);
    if (text === undefined) return undefined;
    const m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[ T](\d\d?):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?$/.exec(text);
    const two = (part: string | undefined) => (part ?? '').padStart(2, '0');
    const at = m ? `${m[1]}-${two(m[2])}-${two(m[3])}T${two(m[4])}:${two(m[5])}:${two(m[6])}` : '';
    return readTime(at, 'UTC') ? at : this.fail(`${field} ${JSON.stringify(text)} is not a date`);
  }
  /** A record number, in decimal. */
  ref(field: (typeof READ)[T][number]): string | undefined {
    const text = this.text(field);
    return text === undefined ? undefined : (integer(text) ?? this.fail(`${field} ${JSON.stringify(text)} is not a whole number`));
  }
  /** A record number the row cannot do without. */
  need(field: (typeof READ)[T][number]): string {
    return this.ref(field) ?? this.fail(`the row has no ${field}`);
  }
}

function decode(input: string | Uint8Array, encoding: string | undefined): { text: string; encoding?: string } {
  if (typeof input === 'string') return { text: input.replace(/^\uFEFF/, '') };
  const marked = input[0] === 0xff && input[1] === 0xfe ? 'utf-16le' : input[0] === 0xfe && input[1] === 0xff ? 'utf-16be' : 'utf-8';
  // The header names no encoding. Text of another one is next to never valid UTF-8, so that is tried first.
  for (const label of new Set([marked, encoding ?? 'windows-1252'])) {
    const decoder = new TextDecoder(label, { fatal: true });
    try {
      return { text: decoder.decode(input), encoding: label.toLowerCase() };
    } catch {
      // The next one.
    }
  }
  throw new XerError('bad-encoding', 1, `the bytes are not ${encoding ?? 'text'}`);
}

/** The rows of every read table, and what the other tables held. */
function readTables(text: string, problems: XerProblem[]) {
  const rows = new Map<Table, Row[]>();
  const unread = new Map<string, { rows: number; fields?: Set<string> }>();
  const lines = text.split(/\r\n|\n|\r/);
  const header = lines[0]!.split('\t');
  if (header[0] !== 'ERMHDR') throw new XerError('not-xer', 1, 'the file does not start with ERMHDR');
  let table: string | undefined;
  let fields: string[] | undefined;
  let at: ReadonlyMap<string, number> = new Map();
  let ended = false;
  for (let i = 1; i < lines.length && !ended; i++) {
    const line = i + 1;
    const bad = (message: string): never => {
      throw new XerError('bad-line', line, message);
    };
    const cells = lines[i]!.split('\t');
    const mark = cells.shift()!.trim();
    if (mark === '%E') ended = true;
    else if (mark === '%T') {
      table = cells[0]?.trim() || bad('%T names no table');
      fields = undefined;
      if (!unread.has(table)) unread.set(table, { rows: 0, ...(isRead(table) && { fields: new Set<string>() }) });
    } else if (table !== undefined && !isRead(table)) {
      // A table nobody reads may hold text with line breaks of its own, so only its rows are counted.
      if (mark === '%R') unread.get(table)!.rows++;
    } else if (mark === '%F') {
      if (table === undefined || fields) bad('%F without a %T line before it');
      fields = cells.map((c) => c.trim());
      at = new Map(fields.map((f, k) => [f, k]));
    } else if (mark === '%R') {
      if (table === undefined || !fields) return bad('%R without %T and %F lines before it');
      if (cells.length > fields.length) bad(`${table}: the row has ${cells.length} cells for ${fields.length} columns`);
      // Some files leave out the empty cells at the end of a row.
      if (cells.length < fields.length) problems.push({ line, message: `${table}: the row has ${cells.length} cells for ${fields.length} columns, so the rest are read as empty` });
      const name = table as Table;
      const left = unread.get(name)!;
      left.rows++;
      const known: readonly string[] = READ[name];
      cells.forEach((c, k) => {
        if (c.trim() && !known.includes(fields![k]!)) left.fields!.add(fields![k]!);
      });
      let list = rows.get(name);
      if (!list) rows.set(name, (list = []));
      list.push(new Row(name, line, at, cells));
    } else if (mark || cells.length) bad(`${table === undefined ? '' : `${table}: `}the line starts with none of %T, %F, %R and %E`);
  }
  if (!ended) throw new XerError('bad-line', lines.length, 'the file ends without its %E line, so a part of it is missing');
  return { header, rows, unread };
}

/** One `(0||name(key|value|...)(children))` of calendar data. */
interface Node {
  readonly name: string;
  readonly values: ReadonlyMap<string, string>;
  readonly children: Node[];
}

/** The tree calendar data holds, or undefined when it is broken. DEL characters stand for its line breaks. */
function parseNodes(data: string): Node | undefined {
  const text = data.replace(/\x7f/g, ' ');
  const open = /\s*\(\s*\d*\|\|([^()|]*)\(([^()]*)\)\s*\(/y;
  const shut = /\s*\)\s*\)\s*/y;
  const stack: Node[] = [];
  for (let at = 0; ; ) {
    open.lastIndex = shut.lastIndex = at;
    const m = open.exec(text);
    if (m) {
      const parts = m[2]!.split('|').map((p) => p.trim());
      const node: Node = { name: m[1]!.trim(), values: new Map(parts.flatMap((p, i) => (i % 2 ? [] : [[p, parts[i + 1] ?? ''] as const]))), children: [] };
      stack.at(-1)?.children.push(node);
      stack.push(node);
      at = open.lastIndex;
    } else {
      const node = shut.test(text) ? stack.pop() : undefined;
      if (!node) return undefined;
      at = shut.lastIndex;
      if (!stack.length) return at === text.length ? node : undefined;
    }
  }
}

/** `8:00`, `08:00` or `08:00 AM` as `HH:MM:SS`. */
function clock(text: string | undefined): string | undefined {
  const m = /^(\d\d?):(\d\d)(?::\d\d)?\s*([AP]M)?$/i.exec(text ?? '');
  if (!m) return undefined;
  const hour = m[3] ? (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0) : Number(m[1]);
  return hour < 24 && Number(m[2]) < 60 ? `${String(hour).padStart(2, '0')}:${m[2]}:00` : undefined;
}

type CalendarRow = Row<'CALENDAR'>;

/** The `Calendar` element of a row. */
function calendarLines(row: CalendarRow, problems: XerProblem[]): string[] {
  const data = row.text('clndr_data');
  const root = data === undefined ? undefined : (parseNodes(data) ?? row.fail('clndr_data is broken'));
  const hours = (spans: readonly Node[]): string[] => {
    const times = spans.map(({ values }) => {
      const from = clock(values.get('s'));
      const to = clock(values.get('f'));
      if (from === undefined || to === undefined || (to !== '00:00:00' && to <= from)) return row.fail(`clndr_data has the working time ${values.get('s')} to ${values.get('f')}`);
      return block('WorkingTime', [`<FromTime>${from}</FromTime>`, `<ToTime>${to}</ToTime>`]);
    });
    return times.length ? ['<DayWorking>1</DayWorking>', ...block('WorkingTimes', times.flat())] : ['<DayWorking>0</DayWorking>'];
  };
  const part = (name: string) => root?.children.find((c) => c.name === name)?.children;
  const week = part('DaysOfWeek');
  if (!week) problems.push({ line: row.line, message: 'CALENDAR: no week days in clndr_data, so Monday to Friday from 08:00 to 16:00 is used' });
  const standard: Node[] = [{ name: '', values: new Map([['s', '08:00'], ['f', '16:00']]), children: [] }];
  const days = Array.from({ length: 7 }, (_, i) => {
    const spans = week ? (week.find((d) => d.name === String(i + 1))?.children ?? []) : i % 6 ? standard : [];
    return block('WeekDay', [`<DayType>${i + 1}</DayType>`, ...hours(spans)]);
  });
  const exceptions = (part('Exceptions') ?? []).map((e): [number, string[]] => {
    const serial = integer(e.values.get('d'));
    const day = Number(serial ?? NaN) + SERIAL_ZERO;
    if (!(Math.abs(day) < 1e6)) row.fail(`clndr_data has the exception day ${e.values.get('d')}`);
    return [day, block('Exception', [...period(day, day), '<Occurrences>1</Occurrences>', '<Type>1</Type>', ...hours(e.children)])];
  });
  const base = row.ref('base_clndr_id');
  return block('Calendar', [
    `<UID>${row.need('clndr_id')}</UID>`,
    ...nameLines(row.text('clndr_name')),
    `<IsBaseCalendar>${base === undefined ? 1 : 0}</IsBaseCalendar>`,
    `<BaseCalendarUID>${base ?? -1}</BaseCalendarUID>`,
    ...block('WeekDays', days.flat()),
    ...(exceptions.length ? block('Exceptions', exceptions.sort((a, b) => a[0] - b[0]).flatMap(([, lines]) => lines)) : []),
  ]);
}

/** The `Resource` element of a row, with the units its rates give it over time. */
function resourceLines(row: Row<'RSRC'>, index: number, rates: readonly Row<'RSRCRATE'>[]): string[] {
  const limits = rates
    .flatMap((r) => {
      const units = r.number('max_qty_per_hr');
      if (units !== undefined && units < 0) r.fail('max_qty_per_hr is below 0');
      return units === undefined ? [] : [{ units, from: r.date('start_date') }];
    })
    .sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''))
    .filter((l, i, all) => l.units !== all[i - 1]?.units && l.from !== all[i + 1]?.from);
  const calendar = row.ref('clndr_id');
  const short = row.text('rsrc_short_name');
  const periods = limits.map((l, i) =>
    block('AvailabilityPeriod', [`<AvailableFrom>${(i && l.from) || '1984-01-01T00:00:00'}</AvailableFrom>`, `<AvailableTo>${limits[i + 1]?.from ?? '2049-12-31T23:59:00'}</AvailableTo>`, `<AvailableUnits>${l.units}</AvailableUnits>`]),
  );
  return block('Resource', [
    `<UID>${row.need('rsrc_id')}</UID>`,
    `<ID>${index + 1}</ID>`,
    ...nameLines(row.text('rsrc_name') ?? short),
    `<Type>${row.text('rsrc_type') === 'RT_Mat' ? 0 : 1}</Type>`,
    ...(short === undefined ? [] : [`<Initials>${escapeXml(mspdiName(short))}</Initials>`]),
    ...(limits.length ? [`<MaxUnits>${Math.max(...limits.map((l) => l.units))}</MaxUnits>`] : []),
    ...(calendar === undefined ? [] : [`<CalendarUID>${calendar}</CalendarUID>`]),
    ...(periods.length > 1 ? block('AvailabilityPeriods', periods.flat()) : []),
  ]);
}

/** A row of the outline: a WBS row or an activity, with what it takes from its children filled in later. */
interface Entry {
  readonly uid: string;
  readonly parent: Entry | undefined;
  readonly level: number;
  readonly lines: readonly string[];
  readonly task?: Activity;
  start?: string;
  finish?: string;
}

interface Activity {
  readonly row: Row<'TASK'>;
  readonly start?: string;
  readonly finish?: string;
  readonly done: boolean;
}

/**
 * Reads a Primavera XER text or its bytes. Each project comes out as the `MspdiFile` that `readMspdi` gives for a
 * project XML file, so the same field accessors, calendars and writer work on it. Bytes are read as UTF-8 or UTF-16
 * and, where they are neither, in `options.encoding`.
 *
 * Throws `XerError` with the line for a line that is broken: a row with more cells than columns, a number, a
 * date or a calendar that cannot be read, a record number used twice, or a file cut off before its end. Tables and
 * columns that are not read are in `unread`, and rows that name something the file does not hold are in `problems`.
 */
export function readXer(input: string | Uint8Array, options: XerOptions = {}): XerFile {
  const { text, encoding } = decode(input, options.encoding);
  const problems: XerProblem[] = [];
  const { header, rows, unread } = readTables(text, problems);
  const all = <T extends Table>(table: T) => (rows.get(table) ?? []) as unknown as readonly Row<T>[];
  const problem = (row: { readonly line: number; readonly table: Table }, message: string) => void problems.push({ line: row.line, message: `${row.table}: ${message}` });
  /** The rows of `table` by record number, each number once. */
  const index = <T extends Table>(table: T, id: (typeof READ)[T][number]) => {
    const out = new Map<string, Row<T>>();
    for (const row of all(table)) {
      const key = row.need(id);
      const first = out.get(key);
      if (first) row.fail(`${id} ${key} is on line ${first.line} too`);
      out.set(key, row);
    }
    return out;
  };
  const group = <T extends Table>(list: Iterable<Row<T>>, by: (row: Row<T>) => string) => {
    const out = new Map<string, Row<T>[]>();
    for (const row of list) {
      const key = by(row);
      const held = out.get(key);
      if (held) held.push(row);
      else out.set(key, [row]);
    }
    return out;
  };

  const projectRows = index('PROJECT', 'proj_id');
  const calendarRows = index('CALENDAR', 'clndr_id');
  const taskRows = index('TASK', 'task_id');
  const wbsRows = index('PROJWBS', 'wbs_id');
  const resourceRows = index('RSRC', 'rsrc_id');
  const ofProject = (row: Row<'TASK'> | Row<'PROJWBS'>) => {
    const id = (row as Row<'TASK'>).need('proj_id');
    return projectRows.has(id) ? id : row.fail(`proj_id ${id} is not in the file`);
  };
  const tasksOf = group(taskRows.values(), ofProject);
  const wbsOf = group(wbsRows.values(), ofProject);
  const ratesOf = group(all('RSRCRATE'), (r) => r.need('rsrc_id'));
  const lagOf = new Map(all('SCHEDOPTIONS').map((r) => [r.need('proj_id'), r.text('sched_calendar_on_relationship_lag')]));

  const calendars = [...calendarRows.values()].flatMap((r) => calendarLines(r, problems));
  const resources = [...resourceRows.values()].flatMap((r, i) => resourceLines(r, i, ratesOf.get(r.need('rsrc_id')) ?? []));
  const shared = mspdiCalendars(readMspdi(block('Project', block('Calendars', calendars)).join('\n'))).calendars;
  const standard = [...calendarRows.values()].find((r) => r.text('default_flag') === 'Y') ?? calendarRows.values().next().value;
  const calendarId = (row: Row<'PROJECT'> | Row<'TASK'>) => {
    const id = (row as Row<'TASK'>).ref('clndr_id');
    if (id === undefined || calendarRows.has(id)) return id;
    problem(row, `clndr_id ${id} is not in the file, so the default calendar is used`);
    return undefined;
  };

  const linksOf = new Map<string, string[]>();
  for (const row of all('TASKPRED')) {
    const to = row.need('task_id');
    const from = row.need('pred_task_id');
    const target = taskRows.get(to);
    const source = taskRows.get(from);
    const type = LINK_TYPES.indexOf((row.text('pred_type') ?? 'PR_FS').replace('PR_', '') as (typeof LINK_TYPES)[number]);
    const lag = row.minutes('lag_hr_cnt') ?? 0;
    if (!target || !source) problem(row, `task ${target ? from : to} is not in the file, so the link is left out`);
    else if (target.need('proj_id') !== source.need('proj_id')) problem(row, `the link from ${from} to ${to} joins two projects, so it is left out`);
    else if (type < 0) problem(row, `pred_type ${row.text('pred_type')} is not known, so the link is left out`);
    else {
      const format = lagOf.get(target.need('proj_id')) === 'rcal_24Hour' ? elapsedFormat(lag) : '7';
      const lines = block('PredecessorLink', [`<PredecessorUID>${from}</PredecessorUID>`, `<Type>${type}</Type>`, '<CrossProject>0</CrossProject>', `<LinkLag>${lag * 10}</LinkLag>`, `<LagFormat>${format}</LagFormat>`]);
      const held = linksOf.get(to);
      if (held) held.push(...lines);
      else linksOf.set(to, lines);
    }
  }

  const work = (name: string, minutes: number) => `<${name}>${workText(Math.max(0, minutes))}</${name}>`;
  const dated = (name: string, at: string | undefined) => (at === undefined ? [] : [`<${name}>${at}</${name}>`]);

  const assignmentsOf = new Map<string, string[]>();
  for (const row of index('TASKRSRC', 'taskrsrc_id').values()) {
    const task = row.need('task_id');
    const resource = row.ref('rsrc_id');
    const owner = taskRows.get(task);
    if (!owner) problem(row, `task ${task} is not in the file, so the assignment is left out`);
    else if (resource === undefined) problem(row, 'the assignment names a role and no resource, so it is left out');
    else if (!resourceRows.has(resource)) problem(row, `resource ${resource} is not in the file, so the assignment is left out`);
    else {
      const material = resourceRows.get(resource)!.text('rsrc_type') === 'RT_Mat';
      const done = (row.minutes('act_reg_qty') ?? 0) + (row.minutes('act_ot_qty') ?? 0);
      const left = row.minutes('remain_qty');
      const total = left === undefined && !done ? (row.minutes('target_qty') ?? 0) : done + (left ?? 0);
      const units = material ? total / 60 : (row.number('target_qty_per_hr') ?? row.number('remain_qty_per_hr') ?? 1);
      const actualEnd = row.date('act_end_date');
      const actualStart = row.date('act_start_date');
      const project = owner.need('proj_id');
      const lines = block('Assignment', [
        `<UID>${row.need('taskrsrc_id')}</UID>`,
        `<TaskUID>${task}</TaskUID>`,
        `<ResourceUID>${resource}</ResourceUID>`,
        ...dated('ActualFinish', actualEnd),
        ...dated('ActualStart', actualStart),
        ...(material ? [] : [work('ActualWork', done)]),
        ...dated('Finish', actualEnd ?? row.date('reend_date') ?? row.date('target_end_date')),
        ...(material ? [] : [work('RemainingWork', total - done)]),
        ...dated('Start', actualStart ?? row.date('restart_date') ?? row.date('target_start_date')),
        `<Units>${Math.max(0, units)}</Units>`,
        ...(material ? [] : [work('Work', total)]),
      ]);
      const held = assignmentsOf.get(project);
      if (held) held.push(...lines);
      else assignmentsOf.set(project, lines);
    }
  }

  /** The dates an activity is drawn at: what happened, else what the last schedule run left, else what was planned. */
  const activities = new Map<string, Activity>();
  for (const [id, row] of taskRows) {
    const actualStart = row.date('act_start_date');
    const actualEnd = row.date('act_end_date');
    const done = actualEnd !== undefined || row.text('status_code') === 'TK_Complete';
    let start = actualStart ?? row.date('early_start_date') ?? row.date('restart_date') ?? row.date('target_start_date');
    let finish = actualEnd ?? row.date('early_end_date') ?? row.date('reend_date') ?? row.date('target_end_date');
    if (row.text('task_type') === 'TT_Mile') finish = start ??= finish;
    else if (row.text('task_type') === 'TT_FinMile') start = finish ??= start;
    if (start !== undefined && finish !== undefined && finish < start) {
      problem(row, `the finish ${finish} is before the start ${start}, so the start is used for both`);
      finish = start;
    }
    activities.set(id, { row, done, ...(start !== undefined && { start }), ...(finish !== undefined && { finish }) });
  }

  const baselinesOf = (id: string, row: Row<'PROJECT'>) => {
    const main = row.ref('sum_base_proj_id');
    const list = [...projectRows].filter(([other, r]) => other !== id && (other === main || r.ref('orig_proj_id') === id));
    return list.sort(([a], [b]) => Number(b === main) - Number(a === main)).map(([other]) => other);
  };
  const baselineOf = new Map<string, string>();
  for (const [id, row] of projectRows) for (const other of baselinesOf(id, row)) if (!baselineOf.has(other) && baselineOf.get(id) !== other) baselineOf.set(other, id);

  const projects = [...projectRows].map(([id, row]): XerProject => {
    const calendar = calendarId(row) ?? standard?.ref('clndr_id');
    const calendarRow = calendar === undefined ? undefined : calendarRows.get(calendar);
    const tasks = tasksOf.get(id) ?? [];
    const taskIds = new Set(tasks.map((t) => t.need('task_id')));
    const wbs = wbsOf.get(id) ?? [];
    const code = row.text('proj_short_name') ?? id;

    const saved = new Map<string, string[]>();
    [...baselineOf].filter(([, of]) => of === id).forEach(([other], n) => {
      for (const t of tasksOf.get(other) ?? []) {
        const { start, finish } = activities.get(t.need('task_id'))!;
        const key = t.text('task_code');
        if (key === undefined || start === undefined || finish === undefined) continue;
        saved.set(key, [...(saved.get(key) ?? []), ...block('Baseline', [`<Number>${n}</Number>`, `<Start>${start}</Start>`, `<Finish>${finish}</Finish>`])]);
      }
    });

    // Activities and WBS rows number apart, so a WBS row whose number an activity has gets a new one.
    let next = Math.max(0, ...[...wbs.map((w) => w.need('wbs_id')), ...taskIds].map(Number));
    const wbsIds = new Map(wbs.map((w) => [w.need('wbs_id'), w]));
    const childrenOf = group(wbs, (w) => {
      const up = w.ref('parent_wbs_id');
      return up !== undefined && wbsIds.has(up) ? up : '';
    });
    const placed = group(tasks, (t) => {
      const up = t.ref('wbs_id');
      if (up !== undefined && wbsIds.has(up)) return up;
      if (up !== undefined) problem(t, `wbs_id ${up} is not in the project, so the activity is at the top level`);
      return '';
    });
    const entries: Entry[] = [];
    const add = (rowsAt: readonly Row<'TASK'>[] | undefined, parent: Entry | undefined) => {
      for (const t of rowsAt ?? []) {
        const uid = t.need('task_id');
        entries.push({ uid, parent, level: (parent?.level ?? 0) + 1, task: activities.get(uid)!, lines: nameAndCode(t.text('task_name') ?? t.text('task_code'), t.text('task_code')) });
      }
    };
    const inOrder = (list: readonly Row<'PROJWBS'>[] | undefined) => [...(list ?? [])].sort((a, b) => (a.number('seq_num') ?? 0) - (b.number('seq_num') ?? 0));
    add(placed.get(''), undefined);
    const stack = inOrder(childrenOf.get('')).reverse().map((w) => ({ w, parent: undefined as Entry | undefined }));
    let seen = 0;
    for (let top = stack.pop(); top; top = stack.pop()) {
      seen++;
      const own = top.w.need('wbs_id');
      const entry: Entry = { uid: taskIds.has(own) ? String(++next) : own, parent: top.parent, level: (top.parent?.level ?? 0) + 1, lines: nameAndCode(top.w.text('wbs_name') ?? top.w.text('wbs_short_name'), top.w.text('wbs_short_name')) };
      entries.push(entry);
      add(placed.get(own), entry);
      stack.push(...inOrder(childrenOf.get(own)).reverse().map((w) => ({ w, parent: entry })));
    }
    if (seen < wbs.length) {
      const reached = new Set(entries.map((e) => e.uid));
      wbs.find((w) => !reached.has(w.need('wbs_id')) && !taskIds.has(w.need('wbs_id')))?.fail('the row is above itself in the WBS');
      wbs[0]!.fail('the WBS has a row above itself');
    }
    for (const e of entries.toReversed()) {
      if (e.task?.start !== undefined) e.start = e.task.start;
      if (e.task?.finish !== undefined) e.finish = e.task.finish;
      const up = e.parent;
      if (!up) continue;
      if (e.start !== undefined && !(up.start !== undefined && up.start <= e.start)) up.start = e.start;
      if (e.finish !== undefined && !(up.finish !== undefined && up.finish >= e.finish)) up.finish = e.finish;
    }

    const minuteAt = (at: string) => asMinute(Math.floor(Date.parse(`${at}Z`) / 60_000));
    /** The minutes worked between two dates, by the calendar the file gives. */
    const worked = (from: string | undefined, to: string | undefined, on = calendar) => {
      const days = shared.get(on ?? '');
      return from === undefined || to === undefined || !days ? 0 : days.workBetween(minuteAt(from), minuteAt(to));
    };
    const activityLines = ({ row: t, start, finish, done }: Activity, place: readonly string[]): string[] => {
      const type = t.text('task_type');
      const milestone = type === 'TT_Mile' || type === 'TT_FinMile';
      // A level of effort and a WBS summary take their dates from other activities, which no engine here works out.
      const held = type === 'TT_LOE' || type === 'TT_WBS';
      const own = calendarId(t);
      const planned = t.minutes('target_drtn_hr_cnt');
      const actualStart = t.date('act_start_date');
      const started = actualStart !== undefined || done;
      const left = milestone || done ? 0 : (t.minutes('remain_drtn_hr_cnt') ?? planned);
      const span = started || held ? worked(start, finish, own) : 0;
      const length = milestone ? 0 : span || (started ? planned : left) || 0;
      const [fixed, driven] = KEEPS[t.text('duration_type') ?? ''] ?? [];
      const actualWork = (t.minutes('act_work_qty') ?? 0) + (t.minutes('act_equip_qty') ?? 0);
      const allWork = actualWork + (t.minutes('remain_work_qty') ?? 0) + (t.minutes('remain_equip_qty') ?? 0);
      const kind = t.text('complete_pct_type');
      const physical = t.number('phys_complete_pct');
      const share = kind === 'CP_Phys' ? (physical ?? 0) / 100 : kind === 'CP_Units' ? actualWork / (allWork || 1) : planned ? 1 - (left ?? 0) / planned : 0;
      // A task that has not started has no progress, and rounding alone takes none to 100.
      const percent = done || (started && share >= 1) ? 100 : started ? Math.min(99, Math.max(0, Math.round(share * 100))) : 0;
      const pause = t.date('suspend_date');
      const resume = t.date('resume_date');
      const split = !done && start !== undefined && finish !== undefined && pause !== undefined && resume !== undefined && start < pause && pause < resume && resume < finish;
      const constraint = t.text('cstr_type');
      const constraintDate = t.date('cstr_date');
      const code = constraint === undefined ? undefined : CONSTRAINTS[constraint];
      const holds = code === '1' || (code !== undefined && constraintDate !== undefined);
      if (constraint !== undefined && !holds) problem(t, `the constraint ${constraint}${code === undefined ? ' is not known' : ' has no date'}, so it is left out`);
      if (t.text('cstr_type2') !== undefined) problem(t, `a task here holds one constraint, so the second one, ${t.text('cstr_type2')}, is left out`);
      return [
        ...(held ? ['<Manual>1</Manual>'] : []),
        ...(fixed === undefined ? [] : [`<Type>${fixed}</Type>`]),
        ...place,
        ...dated('Start', start),
        ...dated('Finish', finish),
        work('Duration', length),
        ...(held ? [...dated('ManualStart', start), ...dated('ManualFinish', finish), work('ManualDuration', length)] : []),
        '<DurationFormat>7</DurationFormat>',
        ...(allWork ? [work('Work', allWork)] : []),
        ...(split ? [`<Stop>${pause}</Stop>`, `<Resume>${resume}</Resume>`] : []),
        ...(driven === undefined ? [] : [`<EffortDriven>${driven}</EffortDriven>`]),
        `<Milestone>${milestone ? 1 : 0}</Milestone>`,
        '<Summary>0</Summary>',
        `<PercentComplete>${percent}</PercentComplete>`,
        ...dated('ActualStart', actualStart),
        ...dated('ActualFinish', t.date('act_end_date')),
        ...(started ? [work('ActualDuration', length - (left ?? 0))] : []),
        ...(actualWork ? [work('ActualWork', actualWork)] : []),
        ...(left === undefined ? [] : [work('RemainingDuration', left)]),
        ...(allWork ? [work('RemainingWork', allWork - actualWork)] : []),
        ...(holds ? [`<ConstraintType>${code}</ConstraintType>`] : []),
        ...(own === undefined ? [] : [`<CalendarUID>${own}</CalendarUID>`]),
        ...(holds && code !== '1' ? dated('ConstraintDate', constraintDate) : []),
        // Only a resource dependent activity works by the calendars of its resources.
        `<IgnoreResourceCalendar>${type === 'TT_Rsrc' ? 0 : 1}</IgnoreResourceCalendar>`,
        ...(physical === undefined ? [] : [`<PhysicalPercentComplete>${Math.round(physical)}</PhysicalPercentComplete>`]),
        ...(linksOf.get(t.need('task_id')) ?? []),
        ...(saved.get(t.text('task_code') ?? '') ?? []),
      ];
    };
    const taskLines = entries.flatMap((e, i) => {
      const [name, wbsText] = e.lines;
      const head = [`<UID>${e.uid}</UID>`, `<ID>${i + 1}</ID>`, name!];
      const place = [...(wbsText === undefined ? [] : [wbsText]), `<OutlineLevel>${e.level}</OutlineLevel>`];
      if (!e.task) {
        const length = worked(e.start, e.finish);
        return block('Task', [...head, ...place, ...dated('Start', e.start), ...dated('Finish', e.finish), ...(e.start === undefined ? [] : [work('Duration', length), '<DurationFormat>7</DurationFormat>']), '<Milestone>0</Milestone>', '<Summary>1</Summary>']);
      }
      return block('Task', [...head, ...activityLines(e.task, place)]);
    });

    const bounds = entries.filter((e) => e.parent === undefined);
    const first = bounds.reduce<string | undefined>((a, { start: b }) => (b !== undefined && !(a !== undefined && a <= b) ? b : a), undefined);
    const last = bounds.reduce<string | undefined>((a, { finish: b }) => (b !== undefined && !(a !== undefined && a >= b) ? b : a), undefined);
    const topRow = wbs.find((w) => w.text('proj_node_flag') === 'Y');
    const name = topRow?.text('wbs_name') ?? code;
    const currency = header[8]?.trim();
    const body = [
      '<SaveVersion>14</SaveVersion>',
      ...nameLines(code),
      `<Title>${escapeXml(mspdiName(name))}</Title>`,
      '<ScheduleFromStart>1</ScheduleFromStart>',
      ...dated('StartDate', row.date('plan_start_date') ?? first),
      ...dated('FinishDate', row.date('scd_end_date') ?? last ?? row.date('plan_end_date')),
      `<CurrencyCode>${currency && /^[A-Z]{3}$/.test(currency) ? currency : 'USD'}</CurrencyCode>`,
      ...(calendar === undefined ? [] : [`<CalendarUID>${calendar}</CalendarUID>`]),
      `<MinutesPerDay>${calendarRow?.minutes('day_hr_cnt') || 480}</MinutesPerDay>`,
      `<MinutesPerWeek>${calendarRow?.minutes('week_hr_cnt') || 2400}</MinutesPerWeek>`,
      ...dated('StatusDate', row.date('last_recalc_date')),
      ...(calendars.length ? block('Calendars', calendars) : []),
      ...(taskLines.length ? block('Tasks', taskLines) : []),
      ...(resources.length ? block('Resources', resources) : []),
      ...(assignmentsOf.has(id) ? block('Assignments', assignmentsOf.get(id)!) : []),
    ].map((l) => `  ${l}`);
    const file = readMspdi(['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<Project xmlns="http://schemas.microsoft.com/project">', ...body, '</Project>', ''].join('\n'));
    const of = baselineOf.get(id);
    return { id, code, name, ...(of !== undefined && { baselineOf: of }), file };
  });

  return {
    version: header[1]?.trim() ?? '',
    ...(encoding !== undefined && { encoding }),
    projects,
    unread: [...unread].flatMap(([table, { rows: count, fields }]) => (count && (!fields || fields.size) ? [{ table, rows: count, ...(fields && { fields: [...fields] }) }] : [])),
    problems: problems.sort((a, b) => a.line - b.line),
  };
}

/** The `Name` and the `WBS` element of an outline row; `WBS` holds the activity ID or the WBS code. */
function nameAndCode(name: string | undefined, code: string | undefined): string[] {
  return [`<Name>${escapeXml(mspdiName(name ?? ''))}</Name>`, ...(code === undefined ? [] : [`<WBS>${escapeXml(mspdiName(code))}</WBS>`])];
}
