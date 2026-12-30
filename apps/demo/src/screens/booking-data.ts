/** Bookings of the room, and the times still free. */
import { createStore } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { eventWriter, type Booked } from './events.ts';

const HOUR = 3_600_000;
export const at = (date: string, hour: number) => (Date.parse(`${date}T00:00Z`) + hour * HOUR) as WallTime;
export const FIRST = '2027-01-11';
const booking = (id: string, title: string, date: string, from: number, to: number): Booked => ({ id, title, start: at(date, from), end: at(date, to) });
export const store = createStore<Booked>({
  getId: (record) => record.id,
  historyLimit: 50,
  records: [booking('b1', 'Design review', FIRST, 10, 12), booking('b2', 'Interview', FIRST, 14, 15), booking('b3', 'Planning', '2027-01-13', 9, 11)],
});
export const HOURS = { from: 9, to: 17 };
export const writer = eventWriter<Booked>();
export const title = (record: Booked) => record.title;
export const weekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00Z`).getUTCDay());

/** The full hours of `date` with no booking, as the items of a toggle group. */
export function freeTimes(date: string | null) {
  if (!date) return [];
  const taken = store.ids().map((id) => store.get(id)!);
  return Array.from({ length: HOURS.to - HOURS.from }, (_, i) => HOURS.from + i)
    .filter((hour) => !taken.some((one) => one.start < at(date, hour + 1) && one.end > at(date, hour)))
    .map((hour) => ({ value: String(hour), label: `${String(hour).padStart(2, '0')}:00` }));
}
/** Takes the room for the hour from `hour` on. */
export const book = (title: string, date: string, hour: number) => store.transact((draft) => draft.add(booking(crypto.randomUUID(), title, date, hour, hour + 1)));
