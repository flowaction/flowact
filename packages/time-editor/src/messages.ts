import type { DurationUnits } from './duration.ts';
import type { RecurrenceMessages } from './recurrence-messages.ts';

/**
 * Replaceable texts of the editor. The defaults are English; a translation is a table passed as `messages`, with the
 * plural rules of its language in the functions that take a count. The date grid's month, year, weekday and date text
 * follows the `locale` and `calendarSystem` options instead.
 */
export interface TimeEditorMessages extends RecurrenceMessages {
  /** Shown next to a timed input: the display zone and its UTC offset at the entered time, such as `+09:00`. */
  zone(name: string, offset: string): string;
  /**
   * Shown after the display zone when the value's original zone (`recordZone`) is another: that zone and its UTC offset
   * at the entered time, the wall clock a field write saves in.
   */
  recordZone(name: string, offset: string): string;
  /** Shown when focus leaves an input that holds a partly entered value. */
  readonly incomplete: string;
  /** Read in place of the value of an empty section of a `segmentedInput` date or time. */
  readonly emptySegment: string;
  /** Shown next to a floating input in place of the zone: its wall clock is the same in every zone. */
  readonly floating: string;
  /** Shown when a DST gap skips the entered time: the wall time it is taken as, `hh:mm`, which the zone offset text matches. */
  gap(time: string): string;
  /** Accessible name of a range's start input; `label` names the range. */
  start(label: string): string;
  /** Accessible name of a range's end input; `label` names the range. */
  end(label: string): string;
  /** Shown on a range's end input when the end comes before the start. */
  readonly endBeforeStart: string;
  /**
   * Shown by the Grid, Gantt, Kanban and Scheduler when a time field refuses a write (`AmbiguousTimeError` of
   * `@flowact/time`): the time occurs twice in `zone`, and the field's wall clock with no offset names the first.
   */
  ambiguousTime(zone: string): string;
  /**
   * Shown by the Scheduler when deleting one instance of a series would write an exception the record's wall clock
   * cannot name: the instance's time occurs twice in `zone`, and the exception would remove the first.
   */
  ambiguousDelete(zone: string): string;
  /** Length of a date-only range, shown after it and describing its group: the number of days, the end day included. */
  rangeDays(days: number): string;
  /** Length of a timed range, shown after it and describing its group: the time between its ends as whole `hours` and the `minutes` left. */
  rangeTime(hours: number, minutes: number): string;
  /** Shown on a date input whose date has no working time in the `calendar` option, a day the Gantt shades. */
  readonly nonWorking: string;
  /**
   * Shown next to a work duration that reads: its length as whole `hours` and the `minutes` left, and the hours of a
   * work day it was read with.
   */
  workTotal(hours: number, minutes: number, hoursPerDay: number): string;
  /** Shown next to a clock-time duration whose text is not a length yet: it takes clock time in hours and minutes. */
  readonly elapsed: string;
  /** Shown next to a clock-time duration that reads: its length as whole `hours` and the `minutes` left. */
  elapsedTotal(hours: number, minutes: number): string;
  /**
   * The letters after each count of a shown length (`1d 4h`): week, day, hour, minute. Typed text takes these and the
   * English letters `w d h m`; a table letter that is another unit's English letter means the table's unit, and a
   * letter is read whole up to the next digit (`2mg` is never `2m` and a `g`). Whitespace in a letter shows but is not
   * read, so `' h'` shows `1 h`. One letter for every count, since typed text has to read back what is shown. The
   * letters must differ, ignoring case and whitespace, and hold no digit; a table that breaks this throws RangeError
   * when a length shows or reads. Records keep their own notation, such as `workUnits` English letters.
   */
  readonly units: DurationUnits;
  /** Shown when focus leaves a work duration whose text is not a length. */
  readonly invalidWork: string;
  /** Shown when focus leaves a clock-time duration whose text is not hours and minutes. */
  readonly invalidElapsed: string;
  /**
   * Shown on a number a write would not keep: an interval or a number of repeats past the largest safe integer, which
   * RFC 5545 digits need, a length whose milliseconds pass it, or a date and time past 9999-12-31, which ISO 8601 text
   * writes with no more than four year digits.
   */
  readonly tooLarge: string;
  /** Shown on a date and time before 0001-01-01, for a zoned value its UTC instant, which `@flowact/time` does not read back. */
  readonly tooEarly: string;
  /** Accessible name of the button that opens the time picker of the input named `label`, or the browser's own picker of a time input without one. */
  pickTime(label: string): string;
  /** Accessible name of the clock picker's hour hand. */
  readonly hours: string;
  /** Accessible name of the clock picker's minute hand. */
  readonly minutes: string;
  /** Accessible name of the clock picker's AM/PM control, there on a 12-hour cycle. Its value reads as `Intl` writes the period. */
  readonly dayPeriod: string;
  /** The clock picker's button that sets the time its hands show. */
  readonly setTime: string;
  /** Accessible name of the button that opens the shortcut list of the input or range named `label`, and of the list. */
  shortcuts(label: string): string;
  /**
   * Accessible name of the button after a date input that opens its date grid (`dateGrid` option), and of the grid's
   * dialog; without the grid, of the button that opens the browser's own picker of a date or date-and-time input.
   */
  pickDate(label: string): string;
  /** Accessible name of the button after a range's end input that opens the range's date grid (`months` option), and of the grid's dialog. */
  pickRange(label: string): string;
  /** Live text of a range's date grid after the first pick marked the start. */
  readonly pickEnd: string;
  /** Live text after a date grid pick wrote `date`, the picked day's full name such as `Monday, March 16, 2026`. */
  picked(date: string): string;
  /** Live text after a range's date grid wrote both ends, `first` and `last` the days' full names. */
  pickedRange(first: string, last: string): string;
  /** Accessible name of the date grid's button to the month before. */
  readonly previousMonth: string;
  /** Accessible name of the date grid's button to the month after. */
  readonly nextMonth: string;
  /** Head of the date grid's week number column. */
  readonly weekNumber: string;
  /** Accessible name of a date grid row's week number, the ISO 8601 week `week` of the row's Monday. */
  week(week: number): string;
  /** Description of a date grid day whose `decorate` mark is still loading. */
  readonly loading: string;
  /** Text and accessible name of the date grid's button that picks the month `month` of the focused day, as a range or its 1st. */
  pickMonth(month: string): string;
  /** Text and accessible name of the date grid's button that picks the year `year` of the focused day, as a range or its January 1. */
  pickYear(year: string): string;
  /** Accessible name of the date grid's month list, which shows another month of the shown year. */
  readonly showMonth: string;
  /** Accessible name of the date grid's year list, which shows the same month of another year. */
  readonly showYear: string;
  /** Accessible name of the button in an input group that empties the input or range named `label`. */
  clear(label: string): string;
}

/** The default texts of every editor but the recurrence editor, whose own are `RECURRENCE_MESSAGES`. */
export const DEFAULT_MESSAGES: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>> = {
  zone: (name, offset) => `${name} (UTC${offset})`,
  recordZone: (name, offset) => `Saved in ${name} (UTC${offset})`,
  incomplete: 'Enter a complete value',
  emptySegment: 'Empty',
  floating: 'Same time in every time zone',
  gap: (time) => `Skipped by a clock change, taken as ${time}`,
  start: (label) => `${label} start`,
  end: (label) => `${label} end`,
  endBeforeStart: 'End is before the start',
  ambiguousTime: (zone) => `This time occurs twice in ${zone} and this field can save only the earlier one`,
  ambiguousDelete: (zone) => `This time occurs twice in ${zone} and the series can skip only the earlier one`,
  rangeDays: (days) => `${days} ${days === 1 ? 'day' : 'days'}`,
  rangeTime: (hours, minutes) => `${hours} h${minutes ? ` ${minutes} min` : ''}`,
  nonWorking: 'Non-working day',
  workTotal: (hours, minutes, hoursPerDay) => `= ${hours} h${minutes ? ` ${minutes} min` : ''} of work at ${hoursPerDay} h a day`,
  elapsed: 'Clock time in hours and minutes',
  elapsedTotal: (hours, minutes) => `= ${hours} h${minutes ? ` ${minutes} min` : ''} of clock time`,
  units: { w: 'w', d: 'd', h: 'h', m: 'm' },
  invalidWork: 'Enter a length such as 1d 4h',
  invalidElapsed: 'Enter hours and minutes such as 12h 30m',
  tooLarge: 'Too large to save',
  tooEarly: 'Too early to save',
  pickTime: (label) => `Choose ${label} time`,
  hours: 'Hours',
  minutes: 'Minutes',
  dayPeriod: 'AM/PM',
  setTime: 'Set time',
  shortcuts: (label) => `${label} shortcuts`,
  pickDate: (label) => `Choose ${label} date`,
  pickRange: (label) => `Choose ${label} dates`,
  pickEnd: 'Start marked. Choose the end date',
  picked: (date) => `Chose ${date}`,
  pickedRange: (first, last) => `Chose ${first} to ${last}`,
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  weekNumber: 'Week',
  week: (week) => `Week ${week}`,
  loading: 'Loading',
  pickMonth: (month) => `Choose all of ${month}`,
  pickYear: (year) => `Choose all of ${year}`,
  showMonth: 'Month',
  showYear: 'Year',
  clear: (label) => `Clear ${label}`,
};
