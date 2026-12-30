/**
 * The time value editor pages' record, fields, and editor options. The vanilla page and its React, Vue, Angular, and
 * Svelte pages edit the same values from this module: one record with an empty date-only field, a timed field in
 * `+hhmm` notation with milliseconds, a floating date-time without an offset, a floating time of day in minutes after
 * midnight, an empty date-only range, a timed range in `+hhmm` notation, a work estimate in seconds and a clock-time
 * length in milliseconds, edited in America/New_York or the `?zone=` display zone with `?hoursPerDay=` work hours a day
 * (default 8). A recurring series of the iCalendar fixture (`events.ics`, `?series=` UID, default the weekly
 * review in Europe/Berlin) takes its RRULE and EXDATE. Save writes each changed value back through its field, so the
 * record keeps the notation it was read in, and a changed recurrence through `icsWriter`. `?calendar=gantt` marks on
 * every date input the days off of the Gantt page's work calendar. `?messages=custom` replaces the editor's texts.
 * `?readOnly` makes every editor read-only, and `?recordZone=` passes the time and range
 * editors that original zone; `?recordEndZone=` gives a range end its own, the start keeping `?recordZone=`, and
 * `?floatingStart` makes a range start floating, its end staying zoned.
 * `?step=` passes them a time step in seconds, `?picker=` (`list` or `clock`) a time picker, `?shortcuts` the shortcut
 * lists below, `?segments` the package's own date and time sections in place of the browser's input, and `?dateGrid`
 * the date grid popup. `?months=` with it gives each range one grid of that many months. `?decorate` marks each 10th as having events, loads the 11th's mark until
 * `window.releaseMarks()`, throws for the 12th and rejects for the 13th, logging each call to `window.decorateCalls`.
 * The time and range editors take `?locale=` (default `en-US`, so the grid and picker text do not follow the browser's
 * locale), `?hourCycle=` and `?calendarSystem=`, and the grid's `?weekStart=` and `?weekNumbering=` (first day and
 * fewest days of week 1, as `0,1`); the recurrence editor's last date grid takes the same `?dateGrid`, `?locale=`,
 * `?calendarSystem=` and `?weekStart=`. `?dir=rtl` puts the form in a right-to-left host before any editor reads its
 * direction.
 */
import { icsFields, icsWriter, readIcs } from '@flowact/icalendar';
import { isoDate, isoDateTime, isoLocalDateTime, keyDuration, keyField, milliseconds, minutes, seconds, type DurationField, type TimeField, type TimeValue, type WallTime } from '@flowact/time';
import {
  changedValue,
  dateGrid as grid,
  segmentedInput as sections,
  type DateGridContext,
  type DateGridLimits,
  type DurationBasis,
  type RecurrenceEditorOptions,
  type RecurrenceValue,
  type TimeEditorMessages,
  type TimeEditorOptions,
  type TimePicker,
  type TimeRange,
  type TimeRangeEditorOptions,
} from '@flowact/time-editor';
import events from '../../../fixtures/contracts/icalendar/events.ics?raw';
import { calendar } from './gantt-scenario.ts';
import { customMessages } from './messages.ts';

interface Task {
  readonly id: string;
  readonly due: string | null;
  readonly start: string;
  readonly meeting: string;
  readonly standup: number;
  readonly planStart: string | null;
  readonly planEnd: string | null;
  readonly reviewStart: string;
  readonly reviewEnd: string;
  readonly estimate: number;
  readonly tracked: number;
}

const params = new URLSearchParams(location.search);
if (params.get('dir') === 'rtl') document.getElementById('form')!.dir = 'rtl';
const zone = params.get('zone') ?? 'America/New_York';
const hoursPerDay = Number(params.get('hoursPerDay') ?? 8);
const workDays = params.get('calendar') === 'gantt' ? { calendar } : {};
const readOnly = params.has('readOnly') ? { readOnly: true } : {};
const recordZone = params.has('recordZone') ? { recordZone: params.get('recordZone')! } : {};
const rangeZone = params.has('recordEndZone') ? { recordZone: { start: params.get('recordZone') ?? undefined, end: params.get('recordEndZone')! } } : recordZone;
const rangeFloating = params.has('floatingStart') ? { floating: { start: 'date-time' as const } } : {};
const step = params.has('step') ? { step: Number(params.get('step')) } : {};
const picker = params.has('picker') ? { picker: params.get('picker') as TimePicker } : {};
/**
 * `?gridMin=`, `?gridMax=`, `?gridOff=` (a comma list of `YYYY-MM-DD`), `?gridDisabled` and `?gridReadOnly` give every
 * date grid the same limits, as a host that owns the value does; `window.setGridLimits(next)` changes them, and the
 * next draw of a grid reads them. Without one of them the grids take the plain `dateGrid`, as they always did.
 */
const gridOff = new Set((params.get('gridOff') ?? '').split(',').filter(Boolean));
const gridDay = (iso: string): TimeValue => ({ wall: Date.parse(`${iso}T00:00:00Z`) as WallTime, dateOnly: true });
let gridLimits: DateGridLimits = {
  ...(params.has('gridMin') && { min: gridDay(params.get('gridMin')!) }),
  ...(params.has('gridMax') && { max: gridDay(params.get('gridMax')!) }),
  ...(gridOff.size > 0 && { unavailable: (day: TimeValue) => gridOff.has(new Date(day.wall).toISOString().slice(0, 10)) }),
  ...(params.has('gridDisabled') && { disabled: true }),
  ...(params.has('gridReadOnly') && { readOnly: true }),
};
Object.assign(window, { setGridLimits: (next: DateGridLimits) => (gridLimits = { ...gridLimits, ...next }) });
const limited = Object.keys(gridLimits).length > 0;
const dateGrid = params.has('dateGrid') ? { dateGrid: limited ? (context: DateGridContext) => grid({ ...context, limits: () => gridLimits }) : grid } : {};
const segments = params.has('segments') ? { segmentedInput: sections } : {};
const months = params.has('months') ? { months: Number(params.get('months')) } : {};
const dateText = {
  locale: params.get('locale') ?? 'en-US',
  ...(params.has('hourCycle') && { hourCycle: params.get('hourCycle') as NonNullable<TimeEditorOptions['hourCycle']> }),
  ...(params.has('calendarSystem') && { calendarSystem: params.get('calendarSystem')! }),
};
const [firstDay, minimalDays] = (params.get('weekNumbering') ?? '').split(',').map(Number);
const weeks = {
  ...(params.has('weekStart') && { weekStart: Number(params.get('weekStart')) }),
  ...(params.has('weekNumbering') && { weekNumbering: { firstDay: firstDay!, minimalDays: minimalDays! } }),
};
const decorateCalls: string[] = [];
const marksLoaded = new Promise<void>((release) => Object.assign(window, { decorateCalls, releaseMarks: release }));
const decorate: { decorate?: TimeEditorOptions['decorate'] } = params.has('decorate')
  ? {
      decorate: (d) => {
        decorateCalls.push(`${new Date(d.wall).toISOString().slice(0, 10)} ${d.dateOnly}`);
        const date = new Date(d.wall).getUTCDate();
        if (date === 10) return { className: 'has-events', label: 'Has events' };
        if (date === 12) throw new Error('mark failed');
        if (date === 13) return Promise.reject(new Error('mark failed'));
        return date === 11 ? marksLoaded.then(() => ({ label: 'Loaded events' })) : undefined;
      },
    }
  : {};
const DAY = 86_400_000;
const today = (now: WallTime) => now - (now % DAY);
const monday = (now: WallTime) => today(now) - ((new Date(now).getUTCDay() + 6) % 7) * DAY;
const day = (wall: number): TimeValue => ({ wall: wall as WallTime, dateOnly: true });
const TIME_SHORTCUTS: TimeEditorOptions['shortcuts'] = [
  { label: 'Today', value: (now) => day(today(now)) },
  { label: 'Next Monday 9:00', value: (now) => ({ wall: (monday(now) + 7 * DAY + 9 * 3_600_000) as WallTime, dateOnly: false }) },
  { label: 'Clear', value: () => null },
];
const RANGE_SHORTCUTS: TimeRangeEditorOptions['shortcuts'] = [{ label: 'This week', value: (now) => ({ start: day(monday(now)), end: day(monday(now) + 6 * DAY) }) }];
const shortcuts = params.has('shortcuts') ? { times: { shortcuts: TIME_SHORTCUTS }, ranges: { shortcuts: RANGE_SHORTCUTS } } : { times: {}, ranges: {} };
const MESSAGES: Partial<TimeEditorMessages> = {
  zone: (name, offset) => `Zeitzone ${name}, UTC${offset}`,
  incomplete: 'Wert vollständig eingeben',
  floating: 'Gleiche Uhrzeit in jeder Zeitzone',
  start: (label) => `${label}, Beginn`,
  end: (label) => `${label}, Ende`,
  workTotal: (hours, _minutes, perDay) => `${hours} Arbeitsstunden, ${perDay} Stunden pro Tag`,
  elapsed: 'Zeitdauer in Stunden und Minuten',
  elapsedTotal: (hours, minutes) => `${hours} Stunden ${minutes} Minuten Zeitdauer`,
  repeat: 'Wiederholen',
  pickUntil: 'Letztes Datum wählen',
  pickException: 'Auszulassendes Datum wählen',
  weekday: (day) => ({ MO: 'Montag', TU: 'Dienstag', WE: 'Mittwoch', TH: 'Donnerstag', FR: 'Freitag', SA: 'Samstag', SU: 'Sonntag' })[day],
};

const TIMES = {
  due: { label: 'Due', field: keyField<Task>('due', isoDate) },
  start: { label: 'Start', field: keyField<Task>('start', isoDateTime) },
  meeting: { label: 'Meeting', field: keyField<Task>('meeting', isoLocalDateTime) },
  standup: { label: 'Standup', field: keyField<Task>('standup', minutes) },
} satisfies Record<string, { label: string; field: TimeField<Task> }>;
const FLOATING: Partial<Record<keyof typeof TIMES, TimeEditorOptions['floating']>> = { meeting: 'date-time', standup: 'time' };
const RANGES = {
  plan: { label: 'Plan', start: keyField<Task>('planStart', isoDate), end: keyField<Task>('planEnd', isoDate) },
  review: { label: 'Review', start: keyField<Task>('reviewStart', isoDateTime), end: keyField<Task>('reviewEnd', isoDateTime) },
};
const DURATIONS = {
  estimate: { label: 'Estimate', field: keyDuration<Task>('estimate', seconds, 'work') },
  tracked: { label: 'Tracked', field: keyDuration<Task>('tracked', milliseconds, 'elapsed') },
} satisfies Record<string, { label: string; field: DurationField<Task> }>;
const ENDS = ['start', 'end'] as const;

export type TimeKey = keyof typeof TIMES;
export type RangeKey = keyof typeof RANGES;
export type DurationKey = keyof typeof DURATIONS;
export const TIME_KEYS = Object.keys(TIMES) as TimeKey[];
export const RANGE_KEYS = Object.keys(RANGES) as RangeKey[];
export const DURATION_KEYS = Object.keys(DURATIONS) as DurationKey[];

let record: Task = {
  id: 't1',
  due: null,
  start: '2026-03-02T09:00:00.000+0900',
  meeting: '2026-03-02T09:00',
  standup: 570,
  planStart: null,
  planEnd: null,
  reviewStart: '2026-03-02T09:00:00.000+0900',
  reviewEnd: '2026-03-02T17:00:00.000+0900',
  estimate: 57_600,
  tracked: 5_430_000,
};
let series = readIcs(events).records.find((r) => r.id === (params.get('series') ?? 'weekly-review@contract.example'))!;
// The series zone: DTSTART's TZID, else the display zone for a date or floating start.
const seriesZone = icsFields.start.zone(series) ?? zone;
let saves = 0;
let changes = 0;
/** Counts a wrapper's change callback: `onChange`, `update:modelValue` or `valueChange`. */
export const changed = (): void => void changes++;

/** What the editors show and Save writes, one value per field as the record reads now. */
export interface Values {
  readonly times: Record<TimeKey, TimeValue | null>;
  readonly ranges: Record<RangeKey, TimeRange>;
  readonly durations: Record<DurationKey, number | null>;
  readonly repeat: RecurrenceValue;
}
/** What Save gets: an editor's `read()` or a wrapper's bound value, undefined for a value not to write. */
export interface Entered {
  readonly times: Record<TimeKey, TimeValue | null | undefined>;
  readonly ranges: Record<RangeKey, TimeRange | undefined>;
  readonly durations: Record<DurationKey, number | null | undefined>;
  readonly repeat: RecurrenceValue | undefined;
}

const rangeOf = (key: RangeKey): TimeRange => ({ start: RANGES[key].start.read(record, zone) ?? null, end: RANGES[key].end.read(record, zone) ?? null });
const recurrenceOf = (): RecurrenceValue => ({ rrule: icsFields.rrule(series) ?? null, exdate: icsFields.exdate(series, seriesZone) ?? [] });
const map = <K extends string, T>(keys: readonly K[], f: (key: K) => T): Record<K, T> => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, T>;

export function values(): Values {
  return {
    times: map(TIME_KEYS, (k) => TIMES[k].field.read(record, zone) ?? null),
    ranges: map(RANGE_KEYS, rangeOf),
    durations: map(DURATION_KEYS, (k) => DURATIONS[k].field.read(record) ?? null),
    repeat: recurrenceOf(),
  };
}

/**
 * What the editor options follow at runtime (`TimeEditorDemo.retune`): the display zone of the time and range editors,
 * whether the editor texts are the custom ones, and labels in place of the default one by editor key. The record is
 * still read and written in the page's zone, and the recurrence keeps the series zone.
 */
export interface Tune {
  readonly zone: string;
  readonly messages: boolean;
  readonly labels: Partial<Record<TimeKey | RangeKey | DurationKey | 'repeat', string>>;
}
// One object, so a retune leaves the recurrence editor's `start` as it was.
const seriesStart = icsFields.start.read(series, seriesZone)!;
let tune: Tune = { zone, messages: customMessages, labels: {} };

const optionsOf = ({ zone, messages: custom, labels }: Tune) => {
  const messages = custom ? { messages: MESSAGES } : {};
  return {
    times: map(TIME_KEYS, (k): Omit<TimeEditorOptions, 'value'> => {
      const { label, field } = TIMES[k];
      return { label: labels[k] ?? label, dateOnly: field.dateOnly, zone, floating: FLOATING[k], ...workDays, ...readOnly, ...recordZone, ...step, ...picker, ...dateGrid, ...segments, ...decorate, ...dateText, ...weeks, ...shortcuts.times, ...messages };
    }),
    ranges: map(RANGE_KEYS, (k): Omit<TimeRangeEditorOptions, 'start' | 'end'> => ({ label: labels[k] ?? RANGES[k].label, dateOnly: RANGES[k].start.dateOnly, zone, ...workDays, ...readOnly, ...rangeZone, ...rangeFloating, ...step, ...picker, ...dateGrid, ...segments, ...decorate, ...months, ...dateText, ...weeks, ...shortcuts.ranges, ...messages })),
    durations: map(DURATION_KEYS, (k): DurationBasis & { readonly label: string; readonly readOnly?: boolean; readonly messages?: Partial<TimeEditorMessages> } => ({
      label: labels[k] ?? DURATIONS[k].label,
      ...(DURATIONS[k].field.basis === 'work' ? ({ basis: 'work', hoursPerDay, daysPerWeek: 5 } as const) : ({ basis: 'elapsed' } as const)),
      ...readOnly,
      ...messages,
    })),
    repeat: {
      label: labels.repeat ?? 'Recurrence',
      start: seriesStart,
      zone: seriesZone,
      ...(icsFields.start.zone(series) === undefined && { floating: 'date-time' }),
      ...workDays,
      ...dateGrid,
      ...segments,
      locale: dateText.locale,
      ...(dateText.calendarSystem && { calendarSystem: dateText.calendarSystem }),
      ...(weeks.weekStart !== undefined && { weekStart: weeks.weekStart }),
      ...readOnly,
      ...messages,
    } satisfies Omit<RecurrenceEditorOptions, 'value'>,
  };
};
export type Options = ReturnType<typeof optionsOf>;

/** Each editor's options but its value. Every page passes these, so a wrapper that drops one shows a different editor. */
export const options: Options = optionsOf(tune);
/** The options after `change`, which later changes add to. */
export const retune = (change: Partial<Tune>): Options => optionsOf((tune = { ...tune, ...change }));

const shown = { record: document.getElementById('saved') as HTMLElement, series: document.getElementById('saved-series') as HTMLElement };
const show = () => {
  shown.record.textContent = JSON.stringify(record, null, 2);
  shown.series.textContent = series.properties.join('\n');
};

/** Writes each entered value that differs from what its field reads, through the field, and shows the result. */
export function save(entered: Entered): void {
  saves++;
  for (const key of TIME_KEYS) {
    const value = changedValue(entered.times[key], TIMES[key].field.read(record, zone) ?? null);
    if (value !== undefined) record = TIMES[key].field.write(record, value, zone);
  }
  for (const key of RANGE_KEYS) {
    const range = entered.ranges[key];
    if (!range) continue;
    const was = rangeOf(key);
    for (const end of ENDS) {
      const value = changedValue(range[end], was[end]);
      if (value !== undefined) record = RANGES[key][end].write(record, value, zone);
    }
  }
  for (const key of DURATION_KEYS) {
    const value = changedValue(entered.durations[key], DURATIONS[key].field.read(record) ?? null);
    if (value !== undefined) record = DURATIONS[key].field.write(record, value);
  }
  const recurrence = changedValue(entered.repeat, recurrenceOf());
  if (recurrence) series = icsWriter.write(series, recurrence, seriesZone);
  show();
}

/** Shows the record, saves what `entered` gives on submit, and lets a test read it, the record, series, saves, and changes. */
export function mountPage(entered: () => Entered): void {
  show();
  document.getElementById('form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    save(entered());
  });
  Object.assign(window, { entered, record: () => record, series: () => series.properties, saves: () => saves, changes: () => changes });
}

export interface TimeEditorDemo {
  /** Sets every bound value from outside, as an app does when it loads another record. */
  set(next: Values): void;
  /** Passes the options after `change` (`retune`) to every editor; the vanilla page makes each editor again from the record. */
  retune(change: Partial<Tune>): void;
  /** Unmounts the framework app and with it every editor. */
  unmount(): void;
}
