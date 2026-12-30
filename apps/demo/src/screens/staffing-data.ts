/**
 * Records of the staffing screen: a company of four departments with their teams, the people in them, and the work each
 * person is booked on over eight weeks. They are laid out by rule, so the page always opens on the same weeks. The names
 * are made up and no company is meant.
 */
import { createStore, type Id, type Relation } from '@flowact/data';
import { listEdges, orthogonal, tree, type LayoutGraph } from '@flowact/graph';
import type { ColumnDef } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import { assignmentField, minuteFromCivil, WorkCalendar, type Assignment, type Minute } from '@flowact/scheduling';
import { keyField, minutes } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';

export interface Unit {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  /** The line that is drawn to it. */
  readonly from: readonly Relation[];
}
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly job: string;
  readonly unit: string;
  readonly office: string;
  /** The share of a full week this person works. */
  readonly share: number;
}
export interface Booking {
  readonly id: string;
  readonly name: string;
  readonly start: Minute;
  readonly end: Minute;
  readonly who: readonly Assignment[];
}

const TEAMS: Readonly<Record<string, readonly string[]>> = {
  Product: ['Research', 'Interface', 'Writing'],
  Engineering: ['Platform', 'Web', 'Mobile', 'Quality'],
  Operations: ['Hosting', 'Security'],
  Customers: ['Support', 'Training', 'Sales'],
};
const idOf = (name: string) => name.toLowerCase();
export const ROOT = 'company';
export const UNITS: readonly Unit[] = [
  { id: ROOT, name: 'Lakeside', from: [] },
  ...Object.keys(TEAMS).map((name) => ({ id: idOf(name), name, parent: ROOT, from: [{ source: ROOT }] })),
  ...Object.entries(TEAMS).flatMap(([parent, teams]) => teams.map((name) => ({ id: idOf(name), name, parent: idOf(parent), from: [{ source: idOf(parent) }] }))),
];
export const TEAM_UNITS = UNITS.filter((unit) => !UNITS.some((other) => other.parent === unit.id));
export const unitOf = (id: string): Unit => UNITS.find((unit) => unit.id === id)!;
/** From the company down to the unit. */
export function pathOf(id: string): Unit[] {
  const unit = unitOf(id);
  return [...(unit.parent ? pathOf(unit.parent) : []), unit];
}
export const within = (unit: string, id: string): boolean => pathOf(unit).some((one) => one.id === id);

const FIRST = ['Ines', 'Tomas', 'Priya', 'Leo', 'Amara', 'Jonas', 'Mei', 'Oscar', 'Sara', 'Noah', 'Lucia', 'Emil'];
const LAST = ['Moreau', 'Berg', 'Nair', 'Fischer', 'Diallo', 'Weber', 'Tanaka', 'Lind', 'Costa', 'Kim', 'Romano'];
const JOBS: Readonly<Record<string, readonly string[]>> = {
  product: ['Lead', 'Designer', 'Researcher', 'Writer'], engineering: ['Lead', 'Developer', 'Developer', 'Tester'], operations: ['Lead', 'Administrator', 'Analyst'], customers: ['Lead', 'Adviser', 'Trainer', 'Adviser'],
};
const OFFICES = ['Lyon', 'Oslo', 'Porto'];

export const calendar = new WorkCalendar({ week: [[], ...Array.from({ length: 5 }, () => [[540, 1020]] as const), []] });
const MONDAY = minuteFromCivil({ year: 2027, month: 2, day: 1, hour: 0 });
const WEEK = 7 * 1440;
/** Wednesday of the first week, fixed. */
export const NOW = (MONDAY + 2 * 1440 + 600) as Minute;
const WORK = ['Checkout', 'Search', 'Invoices', 'Mobile app', 'New website', 'Data move', 'Audit', 'Help pages', 'Partner access', 'Reports'];

function build(): { people: Person[]; work: Booking[] } {
  const people: Person[] = [];
  const work: Booking[] = [];
  TEAM_UNITS.forEach((team, t) => {
    const size = 4 + ((t * 5) % 3);
    for (let i = 0; i < size; i++) {
      const n = people.length;
      const jobs = JOBS[team.parent!]!;
      const id = `p${n + 1}`;
      people.push({ id, name: `${FIRST[(n * 5) % FIRST.length]} ${LAST[(n * 7) % LAST.length]}`, job: i ? jobs[1 + ((i - 1) % (jobs.length - 1))]! : 'Lead', unit: team.id, office: OFFICES[n % 3]!, share: n % 7 === 3 ? 0.6 : 1 });
      // One or two pieces of work one after the other, and for every fifth person another on top of them.
      const add = (from: number, weeks: number, units: number) => work.push({ id: `b${work.length + 1}`, name: WORK[(n * 3 + work.length) % WORK.length]!, start: (MONDAY + from * WEEK + 540) as Minute, end: (MONDAY + (from + weeks - 1) * WEEK + 4 * 1440 + 1020) as Minute, who: [{ resource: id, units }] });
      const first = 2 + (n % 3);
      add(0, first, people[n]!.share);
      if (n % 4 !== 2) add(first, 2 + (n % 2), people[n]!.share / (n % 2 ? 1 : 2));
      if (n % 5 === 1) add(1, 2, 0.5);
    }
  });
  return { people, work };
}

const records = build();
export const people = createStore<Person>({ getId: (person) => person.id, historyLimit: 100, records: records.people });
export const work = createStore<Booking>({ getId: (booking) => booking.id, historyLimit: 100, records: records.work });
export const everyone = (): Person[] => people.ids().map((id) => people.get(id)!);
export const bookings = (): Booking[] => work.ids().map((id) => work.get(id)!);
export const personOf = (booking: Booking): string => String(booking.who[0]!.resource);

/** The most of a full week a person is booked for at one time. */
export function peak(person: string, all: readonly Booking[]): number {
  const own = all.filter((booking) => personOf(booking) === person);
  return Math.max(0, ...own.map((at) => own.filter((other) => other.start <= at.start && at.start < other.end).reduce((sum, other) => sum + (other.who[0]!.units ?? 1), 0)));
}

export const now = (): WallTime => (NOW * 60_000) as WallTime;
export const FIELDS = { start: keyField<Booking>('start', minutes), end: keyField<Booking>('end', minutes) };
const booked = assignmentField<Booking>('who');
export const LOAD = { assignments: booked };
export const title = (booking: Booking): string => (booking.who[0]!.units === 1 ? booking.name : `${booking.name}, ${Math.round((booking.who[0]!.units ?? 1) * 100)}%`);
export const TEXT = { lane: 'Person' };

export const units = createStore<Unit>({ getId: (unit) => unit.id, records: UNITS });
export const TREE = { id: (unit: Unit) => unit.id, parent: 'parent' as const, edges: { ...listEdges(units, (unit) => unit.id, 'from'), writable: false } };
export const SIZE = { width: 132, height: 44 };
export const layout = (graph: LayoutGraph) => orthogonal(graph, tree(graph, { direction: 'right', nodeGap: 8, layerGap: 28 }), { sides: 'left-right', margin: 8 });
export const unitText = (id: Id) => ({ name: unitOf(String(id)).name });

/** The last edit of either store is the one `undo` takes back. */
const STORES = [people, work] as const;
const edits: (0 | 1)[] = [];
STORES.forEach((store, i) => store.subscribe((tx) => void (tx.origin !== 'undo' && tx.origin !== 'redo' && edits.push(i as 0 | 1))));
export function undo(): void {
  const last = edits.pop();
  if (last !== undefined) void STORES[last]!.undo();
}

/** The most each person is booked for at one time. */
export type Load = ReadonlyMap<string, number>;
export const loads = (): Load => {
  const all = bookings();
  return new Map(everyone().map((person) => [person.id, peak(person.id, all)]));
};
export const isOver = (person: Person, load: Load): boolean => load.get(person.id)! > person.share + 0.001;
export const homeOf = (person: Person): string => `${person.job}, ${pathOf(person.unit).slice(1).map((one) => one.name).join(' / ')}`;

export function queryOf(unit: string, search: string, overOnly: boolean, load: Load) {
  const text = search.trim().toLowerCase();
  return { filter: (person: Person) => within(person.unit, unit) && (!overOnly || isOver(person, load)) && `${person.name} ${person.job} ${person.office}`.toLowerCase().includes(text) };
}
export const lanesOf = (shown: readonly Person[]) => ({ records: { ids: () => shown.map((person) => person.id), get: (id: Id) => people.get(id) }, name: (person: Person) => person.name, field: assignmentLanes(booked), capacity: (person: Person) => person.share });
export function inLanesOf(shown: readonly Person[]) {
  const ids = new Set(shown.map((person) => person.id));
  return (booking: Booking): boolean => ids.has(personOf(booking));
}
/** The screen draws the cells of `name`, with a card about the person, and of `load`, a badge. */
export const columnsOf = (load: Load): ColumnDef<Person>[] => [
  { id: 'name', header: 'Name', width: 170, value: (person) => person.name },
  { id: 'job', header: 'Job', width: 110, value: (person) => person.job },
  { id: 'unit', header: 'Team', width: 110, value: (person) => unitOf(person.unit).name, type: 'set', options: TEAM_UNITS.map((team) => team.name), set: (person, name) => ({ ...person, unit: TEAM_UNITS.find((team) => team.name === name)?.id ?? person.unit }) },
  { id: 'office', header: 'Office', width: 96, value: (person) => person.office },
  { id: 'load', header: 'Booked', width: 110, align: 'end', value: (person) => load.get(person.id)! / person.share },
];
