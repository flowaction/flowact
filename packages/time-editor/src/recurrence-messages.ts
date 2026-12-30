import type { Frequency, Weekday } from '@flowact/recurrence';

/** Replaceable texts of the recurrence editor (`createRecurrenceEditor`), part of `TimeEditorMessages`. */
export interface RecurrenceMessages {
  /** Label of a recurrence's frequency choice. */
  readonly repeat: string;
  /** A frequency choice: how often the rule repeats, or null when the record does not repeat. */
  frequency(freq: Frequency | null): string;
  /** Label of a recurrence's interval: the number of `freq` periods between repeats. */
  interval(freq: Frequency): string;
  /** Label of a weekly rule's weekday group. */
  readonly weekdays: string;
  /** A weekday's name, by its RFC 5545 code. */
  weekday(day: Weekday): string;
  /** Label of a yearly rule's month. */
  readonly month: string;
  /** A month's name, 1 January to 12 December. */
  monthName(month: number): string;
  /** Label of a monthly or yearly rule's choice of a day of the month or a weekday of the month. */
  readonly repeatsOn: string;
  /** A monthly or yearly rule's choice: a day of the month (BYMONTHDAY), or its nth or last weekday (BYDAY=2TU). */
  repeatsOnKind(kind: 'day' | 'weekday'): string;
  /** Label of a monthly or yearly rule's day of the month. */
  readonly monthDay: string;
  /** Label of which weekday of the month a monthly or yearly rule takes. */
  readonly occurrence: string;
  /** Which weekday of the month: 1 to 4, or -1 for the last. */
  ordinal(nth: 1 | 2 | 3 | 4 | -1): string;
  /** Label of a monthly or yearly rule's weekday. */
  readonly weekdayOfMonth: string;
  /** Shown on a yearly rule's day of the month that its month does not have. */
  readonly noSuchDay: string;
  /** Label of a recurrence's end choice. */
  readonly ends: string;
  /** An end choice: no end, after a number of repeats, or on a last date. */
  ending(kind: 'never' | 'count' | 'until'): string;
  /** Label of the number of repeats. */
  readonly count: string;
  /** Label of the last date. */
  readonly until: string;
  /** Shown on an interval or a number of repeats that is not a whole number of 1 or more. */
  readonly wholeNumber: string;
  /** Shown on a weekly rule's weekdays when none is chosen. */
  readonly noWeekday: string;
  /** Shown on a last date before the series start. */
  readonly untilBeforeStart: string;
  /**
   * Shown for a rule read with parts the editor does not edit: those parts as RRULE text, kept as read, and the rule's
   * frequency, which they mean something only with (`BYDAY=-1FR` is the month's or the year's last Friday).
   */
  keptParts(parts: string, freq: Frequency): string;
  /** Label of a recurrence's exception dates, the instances it skips. */
  readonly exceptions: string;
  /** Label of the date input that adds an exception. */
  readonly exceptionDate: string;
  /** The button that adds the entered exception date. */
  readonly addException: string;
  /** Accessible name of the button that removes an exception, shown as `date`: `yyyy-mm-dd`, then ` hh:mm` for a timed series. */
  removeException(date: string): string;
  /** Accessible name of the button after a repeat editor's last date input that opens its date grid, else the browser's picker, and of the grid's dialog. */
  readonly pickUntil: string;
  /** Accessible name of the button after a repeat editor's date to skip input that opens the browser's date picker. */
  readonly pickException: string;
}

const FREQUENCY: Record<Frequency, string> = {
  YEARLY: 'Yearly',
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  DAILY: 'Daily',
  HOURLY: 'Hourly',
  MINUTELY: 'Every minute',
};
const UNIT: Record<Frequency, string> = { YEARLY: 'years', MONTHLY: 'months', WEEKLY: 'weeks', DAILY: 'days', HOURLY: 'hours', MINUTELY: 'minutes' };
const WEEKDAY: Record<Weekday, string> = { MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday', SA: 'Saturday', SU: 'Sunday' };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ORDINAL = { 1: 'First', 2: 'Second', 3: 'Third', 4: 'Fourth', [-1]: 'Last' };
const END = { never: 'Never', count: 'After a number of times', until: 'On a date' };

/** The recurrence editor's default texts, apart from `DEFAULT_MESSAGES` so that only that editor's bundle carries them. */
export const RECURRENCE_MESSAGES: Required<RecurrenceMessages> = {
  repeat: 'Repeat',
  frequency: (freq) => (freq ? FREQUENCY[freq] : 'Does not repeat'),
  interval: (freq) => `Interval in ${UNIT[freq]}`,
  weekdays: 'On',
  weekday: (day) => WEEKDAY[day],
  month: 'Month',
  monthName: (month) => MONTH[month - 1]!,
  repeatsOn: 'Repeats on',
  repeatsOnKind: (kind) => (kind === 'day' ? 'Day of the month' : 'Weekday of the month'),
  monthDay: 'Day',
  occurrence: 'Which',
  ordinal: (nth) => ORDINAL[nth],
  weekdayOfMonth: 'Weekday',
  noSuchDay: 'This month has no such day',
  ends: 'Ends',
  ending: (kind) => END[kind],
  count: 'Number of times',
  until: 'Last date',
  wholeNumber: 'Enter a whole number of 1 or more',
  noWeekday: 'Choose at least one day',
  untilBeforeStart: 'The last date is before the start',
  keptParts: (parts) => `Also repeats by ${parts}, kept as read`,
  exceptions: 'Skipped dates',
  exceptionDate: 'Date to skip',
  addException: 'Skip date',
  removeException: (date) => `Remove ${date}`,
  pickUntil: 'Choose last date',
  pickException: 'Choose date to skip',
};
