// The records, time fields and task grid columns of each representation. Every representation holds the same plan in
// Berlin wall clock: A 11-02 09:00 to 11-04 17:00 (3 work days), B the next work day, after A, and C a Saturday on the
// around-the-clock calendar.
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyDuration, keyField, minutes, seconds, workUnits } from '@flowact/time';

export const ZONE = 'Europe/Berlin';
const units = { hoursPerDay: 8, daysPerWeek: 5 };
/** Work minutes as the record keeps them, the engine's own length. */
const workMinutes = { parse: (raw) => raw, format: (m) => Math.round(m) };
const tasks = (a, b, c) => [
  { id: 'A', name: 'A', ...a },
  { id: 'B', name: 'B', preds: [{ source: 'A' }], ...b },
  { id: 'C', name: 'C', calendar: 'all-day', ...c },
];
const columns = (start, end, duration) => [
  { id: 'start', header: 'Start', time: start, width: 170 },
  { id: 'end', header: 'End', time: end, width: 170 },
  ...(duration ? [{ id: 'duration', header: 'Duration', duration, workDay: units, width: 90 }] : []),
];
/** Start and end time fields of one format, with the duration field if any, as both Gantt fields and columns. */
const timed = (format, duration, options) => {
  const start = keyField('start', format, options);
  const end = keyField('end', format, options);
  return { fields: { start, end, ...(duration && { duration }) }, columns: columns(start, end, duration) };
};
/** A Berlin wall clock in November as minutes since 1970. */
const M = (d, h) => Date.UTC(2026, 10, d, h) / 60_000;

export const REPS = {
  /** The engine's own form: wall-clock minutes and work minutes under keys. */
  minute: {
    fields: { start: 'start', end: 'end', duration: 'duration' },
    columns: columns(keyField('start', minutes), keyField('end', minutes), keyDuration('duration', workMinutes, 'work')),
    records: tasks({ start: M(2, 9), end: M(4, 17), duration: 1440 }, { start: M(5, 9), end: M(5, 17), duration: 480 }, { start: M(7, 9), end: M(7, 17), duration: 480 }),
    /** A summary whose children are not loaded, dated Monday 11-09 to Wednesday 11-11. */
    summary: { id: 'S', name: 'S', kind: 'summary', start: M(9, 9), end: M(11, 17), duration: 1440 },
  },
  /** Dates only, the end inclusive. No duration field. */
  date: {
    ...timed(isoDate),
    records: tasks({ start: '2026-11-02', end: '2026-11-04' }, { start: '2026-11-05', end: '2026-11-05' }, { start: '2026-11-07', end: '2026-11-07' }),
  },
  /** Instants with an offset, in two offset forms; the length in work units. */
  offset: {
    ...timed(isoDateTime, keyDuration('estimate', workUnits(units), 'work')),
    records: tasks(
      { start: '2026-11-02T09:00:00+01:00', end: '2026-11-04T17:00:00+01:00', estimate: '3d' },
      { start: '2026-11-05T09:00+0100', end: '2026-11-05T17:00+0100', estimate: '1d' },
      { start: '2026-11-07T09:00:00+01:00', end: '2026-11-07T17:00:00+01:00', estimate: '1d' },
    ),
  },
  /** Epoch ms as a number or a digit string; the length in seconds of work. */
  epoch: {
    ...timed(epochMs, keyDuration('estimate', seconds, 'work')),
    records: tasks(
      { start: Date.UTC(2026, 10, 2, 8), end: Date.UTC(2026, 10, 4, 16), estimate: 86400 },
      { start: String(Date.UTC(2026, 10, 5, 8)), end: String(Date.UTC(2026, 10, 5, 16)), estimate: '28800' },
      { start: Date.UTC(2026, 10, 7, 8), end: Date.UTC(2026, 10, 7, 16), estimate: 28800 },
    ),
  },
  /** Wall clocks no zone moves, with and without seconds. No duration field. */
  floating: {
    ...timed(isoLocalDateTime),
    records: tasks({ start: '2026-11-02T09:00', end: '2026-11-04T17:00' }, { start: '2026-11-05T09:00:00', end: '2026-11-05T17:00:00' }, { start: '2026-11-07T09:00', end: '2026-11-07T17:00' }),
  },
  /**
   * Engine minutes with split tasks: A works Monday and Tuesday, then Thursday; D, which holds no duration,
   * works Monday the 9th, then Wednesday and Thursday.
   */
  split: {
    fields: { start: 'start', end: 'end', duration: 'duration', segments: 'segments' },
    columns: columns(keyField('start', minutes), keyField('end', minutes), keyDuration('duration', workMinutes, 'work')),
    records: [
      ...tasks(
        { start: M(2, 9), end: M(5, 17), duration: 1440, segments: [{ start: M(2, 9), end: M(3, 17) }, { start: M(5, 9), end: M(5, 17) }] },
        { start: M(6, 9), end: M(6, 17), duration: 480 },
        { start: M(7, 9), end: M(7, 17), duration: 480 },
      ),
      { id: 'D', name: 'D', start: M(9, 9), end: M(12, 17), segments: [{ start: M(9, 9), end: M(9, 17) }, { start: M(11, 9), end: M(12, 17) }] },
    ],
  },
  /** Wall clocks in the record's own zone, New York, six hours behind Berlin in November. No duration field. */
  zone: {
    ...timed(isoLocalDateTime, undefined, { zone: 'tz' }),
    records: tasks(
      { start: '2026-11-02T03:00', end: '2026-11-04T11:00', tz: 'America/New_York' },
      { start: '2026-11-05T03:00', end: '2026-11-05T11:00', tz: 'America/New_York' },
      { start: '2026-11-07T03:00', end: '2026-11-07T11:00', tz: 'America/New_York' },
    ),
  },
};
