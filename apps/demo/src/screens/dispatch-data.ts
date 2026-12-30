/**
 * Records of the dispatch screen: a week of service visits by nine technicians in three areas, and the visits nobody
 * has yet. The visits are laid out by rule from the lists below, so the page always opens on the same week. The names
 * are made up and no service or company is meant.
 */
import { createStore, type Id } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import { assignmentField, minuteFromCivil, WorkCalendar, type Assignment, type Minute } from '@flowact/scheduling';
import { keyField, minutes } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';

export interface Visit {
  readonly id: string;
  readonly name: string;
  readonly site: string;
  readonly area: string;
  readonly urgent: boolean;
  /** Minutes the visit takes, known before it has a time. */
  readonly minutes: number;
  /** The customer was told it is finished by then. */
  readonly due: Minute;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly who?: readonly Assignment[];
}
export interface Technician {
  readonly id: string;
  readonly name: string;
  readonly area: string;
}

export const calendar = new WorkCalendar({ week: [[], ...Array.from({ length: 5 }, () => [[480, 1080]] as const), []] });
/** `hour` may hold a fraction. */
const at = (day: number, hour: number): Minute => (minuteFromCivil({ year: 2027, month: 2, day, hour: 0 }) + hour * 60) as Minute;
/** Wednesday morning, fixed. */
export const NOW = at(3, 10);

export const AREAS = ['North', 'Center', 'Harbor'];
export const TECHNICIANS: readonly Technician[] = [
  ['Ines Moreau', 'North'], ['Tomas Berg', 'North'], ['Priya Nair', 'North'],
  ['Leo Fischer', 'Center'], ['Amara Diallo', 'Center'], ['Jonas Weber', 'Center'],
  ['Mei Tanaka', 'Harbor'], ['Oscar Lind', 'Harbor'], ['Sara Costa', 'Harbor'],
].map(([name, area]) => ({ id: name!.split(' ')[0]!.toLowerCase(), name: name!, area: area! }));

const WORK: readonly (readonly [name: string, minutes: number])[] = [
  ['Boiler service', 120], ['Leak repair', 90], ['Meter change', 60], ['Pump inspection', 150], ['Heat pump setup', 240], ['Radiator noise', 60], ['Filter change', 45], ['Pressure test', 90],
];
const SITES: Readonly<Record<string, readonly string[]>> = {
  North: ['Mill Lane 4', 'Birch Court', 'Hill School', 'Station Road 18', 'Oak Clinic'],
  Center: ['Market Hall', 'Queen Street 7', 'City Library', 'Bell House', 'Arcade 21'],
  Harbor: ['Pier 3', 'Net Loft', 'Harbor Hotel', 'Ferry Office', 'Dock Road 55'],
};

function build(): Visit[] {
  const visits: Visit[] = [];
  let n = 0;
  const next = (area: string, due: Minute, times?: { start: Minute; who: string }): number => {
    const i = n++;
    const [name, minutes] = WORK[(i * 5 + 2) % WORK.length]!;
    const sites = SITES[area]!;
    visits.push({
      id: `v${i + 1}`, name, site: sites[(i * 3) % sites.length]!, area, minutes, due, urgent: i % 11 === 3,
      ...(times && { start: times.start, end: (times.start + minutes) as Minute, who: [{ resource: times.who }] }),
    });
    return minutes;
  };
  // The ones nobody has: the most pressing first, as the list beside the timeline keeps their order.
  for (let i = 0; i < 12; i++) next(AREAS[i % 3]!, at(3 + Math.floor(i / 5), 12 + (i % 4) * 2));
  for (let day = 1; day <= 5; day++) {
    TECHNICIANS.forEach(({ id, area }, t) => {
      // Later days still have room.
      let hour = 8 + (t % 2) / 2;
      const until = day <= 3 ? 15 - (t % 3) : 12 + (t % 2);
      while (hour < until) hour += next(area, at(day, Math.min(18, Math.ceil(hour) + 3 + (n % 3))), { start: at(day, hour), who: id }) / 60 + 0.5;
    });
  }
  return visits;
}

export const VISITS: readonly Visit[] = build();
export const store = createStore<Visit>({ getId: (visit) => visit.id, historyLimit: 100, records: VISITS });
export const all = (): Visit[] => store.ids().map((id) => store.get(id)!);
export const whoOf = (visit: Visit): Technician | undefined => TECHNICIANS.find((t) => t.id === visit.who?.[0]?.resource);
export const isLate = (visit: Visit): boolean => visit.end !== undefined && visit.end > visit.due;

export const DAY = 1440;
export const wall = (t: number): WallTime => (t * 60_000) as WallTime;
const dayText = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeText = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
export const dayName = (t: number): string => dayText.format(t * 60_000);
export const time = (t: number): string => timeText.format(t * 60_000);
const length = (m: number) => (m % 60 ? `${m} min` : `${m / 60} h`);
export const title = (visit: Visit): string => (visit.start === undefined ? `${visit.urgent ? 'Urgent: ' : ''}${visit.name}, ${visit.site}, ${length(visit.minutes)}` : `${visit.name}, ${visit.site}`);

export const FIELDS = { start: keyField<Visit>('start', minutes), end: keyField<Visit>('end', minutes) };
/** A visit from the list lasts as long as it is known to take. */
export const takes = (visit: Visit): number => visit.minutes;
export const color = (visit: Visit): string | undefined => (isLate(visit) ? 'orange' : visit.urgent ? 'red' : undefined);
const assigned = assignmentField<Visit>('who');
/** Shades the free time of every technician, and refuses a drop that would book one twice. */
export const LOAD = { assignments: assigned, slots: true, refuseOverlap: true };
export const TEXT = { undated: 'Nobody yet', lane: 'Technician', none: 'No technician' };
export const PRESETS = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }];
export const AREA_ITEMS = AREAS.map((value) => ({ value, label: value }));
export const TECHNICIAN_ITEMS = TECHNICIANS.map((t) => ({ value: t.id, label: t.name }));
export const now = (): WallTime => wall(NOW);
export const today = Math.floor(NOW / DAY) * DAY;

/** Takes a visit off its technician and its day, back into the list. */
export function release(id: Id): void {
  store.transact((draft) => draft.update(id, ({ start: _start, end: _end, who: _who, ...visit }) => visit));
}
export const give = (id: Id, technician: Id) => store.transact((draft) => draft.update(id, (visit) => ({ ...visit, who: [{ resource: technician }] })));
export const setMinutes = (id: Id, m: number) => store.transact((draft) => draft.update(id, (visit) => ({ ...visit, minutes: m, ...(visit.start !== undefined && { end: (visit.start + m) as Minute }) })));

export function lanesOf(region: string | null) {
  const crew = TECHNICIANS.filter((t) => !region || t.area === region);
  return { records: { ids: () => crew.map((t) => t.id), get: (id: Id) => crew.find((t) => t.id === id) }, name: (t: Technician) => t.name, field: assignmentLanes(assigned), capacity: () => 1 };
}
export function queryOf(region: string | null, search: string, lateOnly: boolean) {
  const text = search.trim().toLowerCase();
  return { filter: (visit: Visit) => (!region || visit.area === region) && (!lateOnly || isLate(visit)) && `${visit.name} ${visit.site}`.toLowerCase().includes(text) };
}
/** The screen draws the cells of `name`, a button that opens the record, and of `who` and `marks`. */
export const COLUMNS: readonly ColumnDef<Visit>[] = [
  { id: 'name', header: 'Visit', width: 170, value: (visit) => visit.name },
  { id: 'site', header: 'Site', width: 150, value: (visit) => visit.site },
  { id: 'area', header: 'Area', width: 100, value: (visit) => visit.area },
  { id: 'who', header: 'Technician', width: 170, value: (visit) => whoOf(visit)?.name ?? null },
  { id: 'start', header: 'Starts', width: 110, value: (visit) => visit.start ?? null, format: (t) => (t === null ? '' : time(Number(t))) },
  { id: 'minutes', header: 'Takes', width: 90, align: 'end', value: (visit) => visit.minutes, format: (m) => length(Number(m)) },
  { id: 'due', header: 'Promised by', width: 120, value: (visit) => visit.due, format: (t) => time(Number(t)) },
  { id: 'marks', header: 'Marks', width: 160, value: (visit) => (isLate(visit) ? 'Late' : '') + (visit.urgent ? 'Urgent' : '') },
];

/** What the visits say now. `free` is the hours the technicians still have on `day`. */
export function summary(day: number) {
  const visits = all();
  const waiting = visits.filter((visit) => visit.start === undefined);
  const booked = visits.filter((visit) => visit.start !== undefined && visit.start >= day && visit.start < day + DAY).reduce((sum, visit) => sum + (visit.end! - visit.start!), 0);
  const free = TECHNICIANS.length * calendar.workBetween(day as Minute, (day + DAY) as Minute) - booked;
  return { visits, waiting: waiting.length, urgent: waiting.filter((visit) => visit.urgent).length, free: Math.round(free / 6) / 10, late: visits.filter(isLate).length };
}
