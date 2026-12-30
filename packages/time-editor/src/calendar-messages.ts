/**
 * Replaceable texts of the work calendar editor, in their own table so a page with another editor does not carry
 * them. Every key is optional; `WORK_CALENDAR_MESSAGES` fills the rest. Weekday names, dates and times come from
 * `Intl` through the `locale`, `hourCycle` and `calendarSystem` options instead.
 */
export interface WorkCalendarMessages {
  /** Legend of the weekly hours part. */
  readonly week?: string;
  /** Legend of the holidays and exceptions part. */
  readonly exceptions?: string;
  /** Legend of the date range part. */
  readonly ranges?: string;
  /** Hours of a day with no working time. */
  readonly dayOff?: string;
  /** Button that adds one more pair of times to the day being edited. */
  readonly add?: string;
  /** Button that removes a row, and the verb in the accessible name of each remove button. */
  readonly remove?: string;
  /** Button that opens a row's entry form, and the verb in its accessible name. */
  readonly edit?: string;
  /** Button that takes what the open form holds. */
  readonly set?: string;
  /** Button that closes the open form and keeps the row as it was. */
  readonly cancel?: string;
  /** Accessible name of the start of a pair of times. */
  readonly start?: string;
  /** Accessible name of the end of a pair of times. */
  readonly end?: string;
  /** Label of the first day of an exception or a date range. */
  readonly from?: string;
  /** Label of the last day, which the range takes in. */
  readonly to?: string;
  /** Label of the name of an exception or a date range, such as a holiday's. */
  readonly name?: string;
  /** Legend of the weekday checkboxes that give other weekdays the hours being entered. */
  readonly also?: string;
  /** Button that opens an empty exception form. */
  readonly addException?: string;
  /** Button that opens an empty date range form. */
  readonly addRange?: string;
  /** Label of the checkbox that says the day has working time; off makes it a day off. */
  readonly working?: string;
  /** Accessible name of the select that chooses which year's exceptions the list shows. */
  readonly year?: string;
  /** The day's total after its hours. `hours` is the count already in the editor's locale, such as `7.5`. */
  readonly total?: (hours: string) => string;
  /** Accessible name of a row's button: the button's text and what it acts on, such as `Edit Monday`. */
  readonly action?: (verb: string, what: string) => string;
  /** Shown when a pair of times is missing one of them. */
  readonly incomplete?: string;
  /** Shown when the first or the last day of an exception or a range is missing. */
  readonly incompleteDate?: string;
  /** Shown when a pair starts and ends at the same time. */
  readonly emptyHours?: string;
  /** Shown when a pair ends before it starts: the entered `start`, midnight, and the entered `end`, each as the row shows them. */
  readonly overnight?: (start: string, midnight: string, end: string) => string;
  /** Shown when a pair of times covers time another pair of the same day already covers. */
  readonly overlapHours?: string;
  /** Shown when an exception or a range covers days another one already covers; `what` is its name and dates. */
  readonly overlap?: (what: string) => string;
  /** Shown when the last day comes before the first. */
  readonly backwards?: string;
  /** Shown when an exception would span more than a year; a date range is the way to enter those hours. */
  readonly tooLong?: string;
  /** Shown when a date range would span more than a hundred years. */
  readonly tooLongRange?: string;
  /** Shown on the open form's first control when the editor is read while the form holds an unfinished entry. */
  readonly pending?: string;
  /** Shown under the editor while the calendar has no working time at all. */
  readonly noWork?: string;
  /** Label of the checkbox that repeats an exception on the same date of every year. */
  readonly yearly?: string;
  /** Label of the year the repeat runs to, taken in. */
  readonly untilYear?: string;
  /** Says what the open repeat writes: whole days and the years holding them, both already in the editor's locale. */
  readonly writes?: (years: string, days: string) => string;
  /** Button that removes the exception from every year it repeats in. */
  readonly removeYearly?: string;
  /** Shown when the year the repeat runs to is missing, before the first day's year, or after 9999. */
  readonly badYear?: string;
}

/** The default texts of the work calendar editor, English. */
export const WORK_CALENDAR_MESSAGES: Required<WorkCalendarMessages> = {
  week: 'Weekly hours',
  exceptions: 'Holidays and exceptions',
  ranges: 'Hours for a date range',
  dayOff: 'Day off',
  add: 'Add hours',
  remove: 'Remove',
  edit: 'Edit',
  set: 'Set',
  cancel: 'Cancel',
  start: 'Start',
  end: 'End',
  from: 'First day',
  to: 'Last day',
  name: 'Name',
  also: 'Same hours on',
  addException: 'Add exception',
  addRange: 'Add date range',
  working: 'Working',
  year: 'Year',
  total: (hours) => `${hours} h`,
  action: (verb, what) => `${verb} ${what}`,
  incomplete: 'Enter both times.',
  incompleteDate: 'Enter both days.',
  emptyHours: 'Start and end are the same.',
  overnight: (start, midnight, end) => `Passes midnight. Enter ${start} to ${midnight} here and ${midnight} to ${end} on the next day.`,
  overlapHours: 'Overlaps other hours of this day.',
  overlap: (what) => `Overlaps ${what}.`,
  backwards: 'The last day is before the first.',
  tooLong: 'Longer than a year. Use hours for a date range.',
  tooLongRange: 'Longer than a hundred years.',
  pending: 'Set or cancel this entry first.',
  noWork: 'This calendar has no working time, so no task can be placed.',
  yearly: 'Every year',
  untilYear: 'Until year',
  writes: (years, days) => `Writes ${days} days, one set in each of ${years} years.`,
  removeYearly: 'Remove every year',
  badYear: 'Enter a year from the first day\'s year to 9999.',
};
