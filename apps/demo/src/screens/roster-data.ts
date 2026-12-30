/**
 * Records of the roster screen: one week of early and late shifts of fourteen people in four roles, two days off that
 * were agreed before, and shifts nobody has. They are laid out by rule, so the page always opens on the same week. The
 * names are made up and no service or company is meant.
 */
import { bar, line } from '@flowact/chart';
import { createStore, type Id } from '@flowact/data';
import type { ColumnDef, GridPivot } from '@flowact/grid';
import { wallTime, type WallTime } from '@flowact/recurrence';
import type { EventFields, EventWriter } from '@flowact/scheduler';
import type { Assignment } from '@flowact/scheduling';
import { valueLanes } from '@flowact/timeline';

export interface Shift {
  readonly id: string;
  readonly kind: 'early' | 'late' | 'off';
  readonly role: string;
  readonly start: WallTime;
  readonly end: WallTime;
  readonly who?: readonly Assignment[];
}
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly role: string;
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** Monday to Sunday, fixed; today is the Wednesday. */
export const MONDAY = wallTime(2027, 2, 1);
export const DAYS = Array.from({ length: 7 }, (_, i) => (MONDAY + i * DAY) as WallTime);
export const NOW = (MONDAY + 2 * DAY + 10 * HOUR) as WallTime;

export const ROLES = [
  { key: 'kitchen', name: 'Kitchen', color: 'orange', needed: [3, 3, 3, 4, 4, 4, 3] },
  { key: 'floor', name: 'Floor', color: 'blue', needed: [3, 3, 3, 4, 5, 5, 4] },
  { key: 'bar', name: 'Bar', color: 'purple', needed: [1, 1, 2, 2, 3, 3, 2] },
  { key: 'desk', name: 'Desk', color: 'teal', needed: [1, 1, 1, 1, 2, 2, 1] },
] as const;
export const roleName = (key: string): string => ROLES.find((r) => r.key === key)?.name ?? '';

export const PEOPLE: readonly Person[] = [
  ['Ines Moreau', 'kitchen'], ['Tomas Berg', 'kitchen'], ['Priya Nair', 'kitchen'], ['Leo Fischer', 'kitchen'],
  ['Amara Diallo', 'floor'], ['Jonas Weber', 'floor'], ['Mei Tanaka', 'floor'], ['Oscar Lind', 'floor'], ['Sara Costa', 'floor'],
  ['Noah Kim', 'bar'], ['Lucia Romano', 'bar'], ['Emil Novak', 'bar'],
  ['Hana Sato', 'desk'], ['Felix Braun', 'desk'],
].map(([name, role]) => ({ id: name!.split(' ')[0]!.toLowerCase(), name: name!, role: role! }));

const HOURS = { early: [7, 15], late: [14, 22], off: [0, 24] } as const;

function build(): Shift[] {
  const shifts: Shift[] = [];
  const add = (kind: Shift['kind'], role: string, day: number, who?: string) => {
    const [from, to] = HOURS[kind];
    shifts.push({ id: `s${shifts.length + 1}`, kind, role, start: (DAYS[day]! + from * HOUR) as WallTime, end: (DAYS[day]! + to * HOUR) as WallTime, ...(who && { who: [{ resource: who }] }) });
  };
  const OFF: Readonly<Record<string, number>> = { tomas: 4, mei: 5 };
  PEOPLE.forEach(({ id, role }, p) => {
    // Two free days in a row, moved along by person; the early and late halves of the week change over once.
    const free = (p * 2) % 7;
    for (let day = 0; day < 7; day++) {
      if (OFF[id] === day) add('off', role, day, id);
      else if (day !== free && day !== (free + 1) % 7) add((p + (day > 3 ? 1 : 0)) % 2 ? 'late' : 'early', role, day, id);
    }
  });
  // Nobody has these yet.
  for (const [role, day, kind] of [['kitchen', 3, 'late'], ['floor', 4, 'late'], ['floor', 5, 'late'], ['bar', 5, 'late'], ['desk', 6, 'early']] as const) add(kind, role, day);
  return shifts;
}

export const store = createStore<Shift>({ getId: (shift) => shift.id, historyLimit: 100, records: build() });
export const all = (): Shift[] => store.ids().map((id) => store.get(id)!);
export const whoOf = (shift: Shift): Person | undefined => PEOPLE.find((p) => p.id === shift.who?.[0]?.resource);
export const hoursOf = (shift: Shift): number => (shift.end - shift.start) / HOUR;
export const dayOf = (shift: Shift): number => Math.floor((shift.start - MONDAY) / DAY);

/** Fewer hours than this between two shifts is too short a rest. */
export const REST = 11;
export interface Tight { readonly person: Person; readonly before: Shift; readonly after: Shift; readonly hours: number }
export function tightRests(shifts: readonly Shift[]): Tight[] {
  return PEOPLE.flatMap((person) => {
    const own = shifts.filter((s) => s.kind !== 'off' && whoOf(s) === person).sort((a, b) => a.start - b.start);
    return own.slice(1).flatMap((after, i) => {
      const before = own[i]!;
      const hours = (after.start - before.end) / HOUR;
      return hours < REST ? [{ person, before, after, hours }] : [];
    });
  });
}

const dayText = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
export const dayName = (t: WallTime): string => dayText.format(t);
const NAMES = { early: 'Early', late: 'Late', off: 'Day off' };
export const tightText = ({ person, before, after, hours }: Tight): string => `${person.name}: ${hours} h between ${NAMES[before.kind]} on ${dayName(before.start)} and ${NAMES[after.kind]} on ${dayName(after.start)}`;

export const FIELDS: EventFields<Shift> = { start: (shift) => shift.start, end: (shift) => shift.end };
export const WRITER: EventWriter<Shift> = {
  newId: () => crypto.randomUUID(),
  write: (shift, { start, end }) => ({ ...shift, ...(start !== undefined && { start }), ...(end !== undefined && { end }) }),
};
export const title = (shift: Shift): string => (shift.kind === 'off' ? NAMES.off : `${NAMES[shift.kind]}, ${roleName(shift.role)}`);
export const ROWS = {
  records: { ids: () => PEOPLE.map((p) => p.id), get: (id: Id) => PEOPLE.find((p) => p.id === id) },
  name: (p: Person) => p.name,
  assignments: 'who' as const,
  capacity: () => 1,
  refuseOverlap: true,
  fillDays: true,
};
export const GROUPS = { field: valueLanes<Shift, Id>('role'), list: ROLES, color: (shift: Shift) => (shift.kind === 'off' ? 'gray' : undefined) };
export const VIEWS = ['resource-week', 'resource-day'] as const;
export const TEXT = { unassigned: 'Nobody yet', resource: 'Person', view: (view: string) => (view === 'resource-week' ? 'Week' : 'Day') };
export const now = (): WallTime => NOW;

export const COLUMNS: ColumnDef<Shift>[] = [
  { id: 'role', header: 'Role', width: 130, value: (shift) => roleName(shift.role) },
  { id: 'who', header: 'Person', width: 150, value: (shift) => whoOf(shift)?.name ?? 'Nobody yet' },
  { id: 'day', header: 'Day', width: 84, value: dayOf, format: (day) => dayText.format(DAYS[Number(day)]) },
  { id: 'hours', header: 'Hours', type: 'number', width: 72, align: 'end', value: hoursOf },
];
export const PIVOT: GridPivot = { rows: ['role', 'who'], columns: ['day'], values: [{ column: 'hours', fn: 'sum' }] };
/** One value a day, so its header need not say how it is added up. */
export const HOURS_TEXT = { aggregate: () => '' };
export const WORKED = { filter: (shift: Shift) => shift.kind !== 'off' };

export interface DayRow { readonly day: string; readonly planned: number; readonly needed: number }
export const SERIES = [bar<DayRow>({ value: 'planned', label: 'Planned' }), line<DayRow>({ value: 'needed', label: 'Needed' })];
export const AXES = { x: [{ field: 'day' as const }], y: [{ label: 'People' }] };
export const PICK = [{ value: '', label: 'All' }, ...ROLES.map((r) => ({ value: r.key as string, label: r.name }))];

/** The people each role needs, by day. */
export type Needed = Readonly<Record<string, readonly number[]>>;
export const NEEDED: Needed = Object.fromEntries(ROLES.map((r) => [r.key, r.needed]));
export const withNeeded = (needed: Needed, role: string, day: number, n: number): Needed => ({ ...needed, [role]: needed[role]!.map((v, i) => (i === day ? n : v)) });
const planned = (shifts: readonly Shift[], key: string, day: number) => shifts.filter((s) => s.kind !== 'off' && s.role === key && whoOf(s) && dayOf(s) === day).length;

/** What the shifts say now, with the warnings a person reads before publishing them. */
export function summary(needed: Needed) {
  const shifts = all();
  const short = ROLES.flatMap((r) => DAYS.map((_, day) => Math.max(0, needed[r.key]![day]! - planned(shifts, r.key, day)))).reduce((a, b) => a + b, 0);
  const open = shifts.filter((s) => !whoOf(s)).length;
  const tight = tightRests(shifts);
  return {
    open,
    short,
    tight,
    hours: shifts.filter((s) => s.kind !== 'off' && whoOf(s)).reduce((sum, s) => sum + hoursOf(s), 0),
    warnings: [open && `${open} shifts have nobody.`, short && `${short} people are missing over the week.`, tight.length && `${tight.length} rests are too short.`].filter(Boolean).join(' '),
  };
}
/** The people planned and needed on each day, of one role or of all when `role` is empty. */
export function chartRows(needed: Needed, role: string): DayRow[] {
  const shifts = all();
  const keys = ROLES.map((r) => r.key as string).filter((key) => !role || key === role);
  return DAYS.map((d, day) => ({ day: dayName(d), planned: keys.reduce((n, key) => n + planned(shifts, key, day), 0), needed: keys.reduce((n, key) => n + needed[key]![day]!, 0) }));
}
