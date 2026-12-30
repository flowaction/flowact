import { createStore } from 'flowact/data';
import { createGantt, type GanttFields } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar, type WorkDuration } from 'flowact/scheduling';
import { isoDate, keyField, type TimeFormat, type WallTime } from 'flowact/time';
import { adoptStyle, TOKENS_CSS } from 'flowact/ui-css';

/**
 * Records in the shape another library asked for, kept exactly as they are: no renaming, no copy into a model of
 * the suite's own, and no conversion before they are stored.
 */
interface Task {
  readonly id: string;
  readonly text: string;
  /** `YYYY-MM-DD HH:mm:ss`, the notation that library saves. */
  readonly start_date: string;
  /** Length in days. */
  readonly duration: number;
  /** 0 to 1. */
  readonly progress: number;
  readonly parent?: string;
  readonly type?: 'task' | 'project' | 'milestone';
}

interface Link {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  /** '0' finish to start, '1' start to start, '2' finish to finish, '3' start to finish. */
  readonly type: '0' | '1' | '2' | '3';
}

const links: readonly Link[] = [];
const LINK_TYPES = { 0: 'FS', 1: 'SS', 2: 'FF', 3: 'SF' } as const;

const MINUTE = 60_000;
const DAY = 86_400_000;
const DAY_MINUTES = 8 * 60;
const workday = [[9 * 60, 17 * 60]] as const;
const calendar = new WorkCalendar({ week: [[], workday, workday, workday, workday, workday, []] });

/** The date notation of those records, read and written in place. */
const spaced: TimeFormat<string> = {
  parse(raw) {
    const [date = '', time = '00:00:00'] = raw.split(' ');
    const [year = 0, month = 0, day = 0] = date.split('-').map(Number);
    const [hour = 0, minute = 0] = time.split(':').map(Number);
    if (!year || !month || !day) return undefined;
    return { wall: (minuteFromCivil({ year, month, day, hour, minute }) * MINUTE) as WallTime, dateOnly: false };
  },
  format(value) {
    const at = new Date(value.wall);
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
    return `${date} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}:00`;
  },
};

/** Days in the record, working minutes to the views. An edit writes days back. */
const duration: WorkDuration<Task> = {
  basis: 'work',
  read: (task) => task.duration * DAY_MINUTES,
  write: (task, minutes) => ({ ...task, duration: (minutes ?? 0) / DAY_MINUTES }),
};

/**
 * The mapping. Each key of `fields` says where that part of a task lives: a key name, a field object, or a
 * function. What the records do not have is left out, and nothing is written to a field that is not mapped.
 */
const fields: GanttFields<Task> = {
  start: keyField<Task>('start_date', spaced),
  duration,
  name: 'text',
  parent: 'parent',
  progress: 'progress',
  kind: {
    read: (task) => (task.type === 'project' ? 'summary' : task.type === 'milestone' ? 'milestone' : 'task'),
    write: (task, kind) => ({ ...task, type: kind === 'summary' ? 'project' : kind }),
  },
  // Dependencies are their own list there, so a task's predecessors are read out of it.
  predecessors: (task) =>
    links
      .filter((link) => link.target === task.id)
      .map((link) => ({ source: link.source, type: LINK_TYPES[Number(link.type) as 0 | 1 | 2 | 3] })),
};

const store = createStore<Task>({ getId: (task) => task.id, records: [] });
adoptStyle(document.documentElement, TOKENS_CSS);

createGantt(document.getElementById('app') as HTMLElement, {
  store,
  calendar,
  fields,
  columns: [{ id: 'text', header: 'Task', value: (task) => task.text }],
  label: 'Project plan',
});

/**
 * An all-day end that is exclusive, which is what FullCalendar and others document: `end: '2026-03-05'`
 * is shown through 03-04. A date-only end is inclusive here, so the notation moves the day back when it reads
 * and forward when it writes. The record keeps the day it had, and a record nobody edited is written back
 * unchanged.
 */
export const exclusiveDay: TimeFormat<string> = {
  dateOnly: true,
  parse(raw, zone) {
    const value = isoDate.parse(raw, zone);
    return value ? { ...value, wall: (value.wall - DAY) as WallTime } : value;
  },
  format(value, zone, prev) {
    return isoDate.format({ ...value, wall: (value.wall + DAY) as WallTime }, zone, prev);
  },
};

interface CalendarEvent {
  readonly id: string;
  readonly title: string;
  readonly start: string;
  /** The day after the last day of the event. */
  readonly end: string;
  readonly allDay: boolean;
}

export const eventStart = keyField<CalendarEvent>('start', isoDate);
export const eventEnd = keyField<CalendarEvent>('end', exclusiveDay);
