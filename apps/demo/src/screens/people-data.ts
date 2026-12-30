/** Records of the people screen, and how the Scheduler reads them. The names of people are of the past, and no company is meant. */
import { createStore } from '@flowact/data';
import { wallTime, type WallTime } from '@flowact/recurrence';
import { WorkCalendar, type Assignment } from '@flowact/scheduling';
import { eventWriter, type Booked } from './events.ts';

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
}
export interface Shift extends Booked {
  readonly assigned?: readonly Assignment[];
}

const HOUR = 3_600_000;
export const MONDAY = wallTime(2027, 1, 11);
const PEOPLE: readonly Person[] = [
  { id: 'ada', name: 'Ada Lovelace', team: 'design' },
  { id: 'grace', name: 'Grace Hopper', team: 'design' },
  { id: 'linus', name: 'Linus Pauling', team: 'build' },
  { id: 'mary', name: 'Mary Jackson', team: 'build' },
  { id: 'omar', name: 'Omar Khayyam', team: 'build' },
];
export const TEAMS = [
  { value: 'design', label: 'Design' },
  { value: 'build', label: 'Build' },
];
const shift = (id: string, title: string, day: number, from: number, to: number, who?: string): Shift => ({
  id,
  title,
  start: (MONDAY + (day * 24 + from) * HOUR) as WallTime,
  end: (MONDAY + (day * 24 + to) * HOUR) as WallTime,
  ...(who && { assigned: [{ resource: who }] }),
});
export const store = createStore<Shift>({
  getId: (record) => record.id,
  historyLimit: 50,
  records: [
    shift('s1', 'Site survey', 0, 9, 17, 'ada'),
    shift('s2', 'Floor plans', 1, 9, 17, 'grace'),
    shift('s3', 'Floor plans', 2, 9, 13, 'ada'),
    shift('s4', 'Groundwork', 0, 9, 17, 'linus'),
    shift('s5', 'Groundwork', 1, 9, 17, 'mary'),
    shift('s6', 'Deliveries', 3, 10, 12, 'omar'),
    shift('s7', 'Roof check', 4, 13, 17),
  ],
});
const day = [[540, 1020]] as const;
export const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
export const writer = eventWriter<Shift>();
export const title = (record: Shift) => record.title;
export const create = () => ({ id: crypto.randomUUID(), title: 'New work', start: MONDAY, end: MONDAY });
/** How many shifts nobody has. */
export const openCount = () => store.ids().filter((id) => !store.get(id)?.assigned?.length).length;
/** The people of `team`, or everyone, as the rows of the Scheduler. */
export const rowsOf = (team: string | null) => ({
  records: createStore<Person>({ getId: (person) => person.id, records: PEOPLE.filter((person) => !team || person.team === team) }),
  assignments: 'assigned' as const,
  name: (person: Person) => person.name,
  refuseOverlap: true,
});
