import {
  epochMs, isoDate, isoDateTime, isoLocalDateTime, keyField, readBound, writeBound, type TimeValue,
} from 'flowact/time';

/** A record as one service sends it: four date keys in three notations, and a zone of its own for the meeting. */
interface Issue {
  readonly id: string;
  /** The first day of work, with no time in it. */
  readonly startOn: string | null;
  /** The last day of work. A date-only end runs through this day. */
  readonly due: string | null;
  /** An instant, written with the offset it was saved with. */
  readonly created: string;
  /** An instant as a number. */
  readonly updatedAt: number;
  /** A wall clock with no offset, read in the zone the next key names. */
  readonly meetsAt: string | null;
  readonly meetsZone: string | null;
}

const startOn = keyField<Issue>('startOn', isoDate);
const due = keyField<Issue>('due', isoDate);
const created = keyField<Issue>('created', isoDateTime);
const updated = keyField<Issue>('updatedAt', epochMs);
const meets = keyField<Issue>('meetsAt', isoLocalDateTime, { zone: 'meetsZone' });

/** The zone the screen shows times in. Values read as wall-clock milliseconds in this zone. */
const zone = 'Europe/Berlin';
const DAY = 86_400_000;

export function read(issue: Issue): void {
  const day = due.read(issue, zone); // { wall, dateOnly: true }, null when the key is empty
  const at = created.read(issue, zone); // { wall, dateOnly: false }
  const seen = updated.read(issue, zone);
  const meeting = meets.read(issue, zone); // the Berlin wall clock of the New York time in the record
  console.log(day, at, seen, meeting);
}

/** Writing gives a copy. Only that one key changes, and it keeps the notation it arrived in. */
export function postpone(issue: Issue, days: number): Issue {
  const now = due.read(issue, zone);
  if (!now) return issue;
  return due.write(issue, { ...now, wall: (now.wall + days * DAY) as TimeValue['wall'] }, zone);
}

/**
 * A date-only end means through that day, so a span that ends on the 3rd ends at 00:00 on the 4th. `readBound` is
 * what the Gantt and the Scheduler measure a bar with, and `writeBound` puts an edited bar back in the record's
 * own notation: a date-only field keeps a date, and a timed field keeps the time.
 */
export function lengthInDays(issue: Issue): number | null {
  const start = startOn.read(issue, zone);
  const end = due.read(issue, zone);
  if (!start || !end) return null;
  return (readBound(end, true) - readBound(start, false)) / DAY;
}

export function moveEnd(issue: Issue, to: number): Issue {
  const next = writeBound(due.read(issue, zone) ?? undefined, to, true);
  return next ? due.write(issue, next, zone) : issue;
}
