/** An event record of the example screens, and how the Scheduler reads and writes it. */
import type { WallTime } from '@flowact/recurrence';
import type { EventFields, EventWriter } from '@flowact/scheduler';

export interface Booked {
  readonly id: string;
  readonly title: string;
  readonly start: WallTime;
  readonly end: WallTime;
}

export const eventFields: EventFields<Booked> = { start: (r) => r.start, end: (r) => r.end };

export const eventWriter = <R extends Booked>(): EventWriter<R> => ({
  newId: () => crypto.randomUUID(),
  write: (record, { id, start, end, title }) => ({
    ...record,
    ...(id !== undefined && { id: String(id) }),
    ...(start !== undefined && { start }),
    ...(end !== undefined && { end }),
    ...(title !== undefined && { title: title ?? '' }),
  }),
});
