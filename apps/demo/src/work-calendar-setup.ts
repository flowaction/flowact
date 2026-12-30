/**
 * The work calendar editor pages' value and options. The vanilla page and its React, Vue, Angular, and Svelte pages
 * edit the same calendar: Monday to Friday 09:00-12:00 and 13:00-18:00, a two-day year-end holiday and New Year's Day
 * as named exceptions, and two weeks of short days as a named date range. Save writes what the editor entered, and
 * shows the spec it saved.
 * `?empty` starts from a calendar with no working time. `?readOnly` makes the editor read-only. `?messages=custom`
 * replaces its texts. `?dateGrid` adds the date grid popup to the first and last day inputs, and `?segments` the package's own
 * date and time sections in place of the browser's inputs. `?locale=` (default
 * `en-US`, so the text does not follow the browser's locale), `?hourCycle=`, `?calendarSystem=`, `?weekStart=` and
 * `?weekNumbering=` (first day and fewest days of week 1, as `0,1`) go to the editor. `?dir=rtl` puts the form in a
 * right-to-left host before the editor reads its direction. The vanilla page also takes `?host=dialog` and
 * `?host=shadow`, which put the editor in a modal `<dialog>` or in a shadow root, and `?disabled`, which wraps it in a
 * disabled fieldset.
 */
import type { CalendarSpec, DayHours } from '@flowact/scheduling';
import { changedCalendar, dateGrid as grid, segmentedInput as sections, type TimeEditorOptions, type WorkCalendarEditorOptions, type WorkCalendarMessages } from '@flowact/time-editor';

const params = new URLSearchParams(location.search);
if (params.get('dir') === 'rtl') document.getElementById('form')!.dir = 'rtl';

const DAY = 86_400_000;
const day = (year: number, month: number, date: number): number => Date.UTC(year, month - 1, date) / DAY;
const office: DayHours = [[540, 720], [780, 1080]];
const short: DayHours = [[540, 780]];
const WEEK: DayHours[] = [[], office, office, office, office, office, []];
const SHORT_WEEK: DayHours[] = [[], short, short, short, short, short, []];
const START: CalendarSpec = {
  week: WEEK,
  exceptions: [[day(2026, 12, 24), []], [day(2026, 12, 25), []], [day(2027, 1, 1), []]],
  exceptionNames: [[day(2026, 12, 24), 'Year end'], [day(2026, 12, 25), 'Year end'], [day(2027, 1, 1), 'New Year']],
  weeks: [{ from: day(2027, 1, 4), to: day(2027, 1, 18), week: SHORT_WEEK, name: 'Short days' }],
};
const NO_WORK: CalendarSpec = { week: [[], [], [], [], [], [], []] };

const MESSAGES: WorkCalendarMessages = {
  week: 'Wochenstunden',
  exceptions: 'Feiertage und Ausnahmen',
  dayOff: 'Arbeitsfrei',
  edit: 'Ändern',
  set: 'Übernehmen',
  cancel: 'Abbrechen',
  working: 'Arbeitstag',
  total: (hours) => `${hours} Std.`,
  action: (verb, what) => `${verb}: ${what}`,
};

/** What the editor options follow at runtime (`WorkCalendarDemo.retune`): its name and whether its texts are the custom ones. */
export interface Tune {
  readonly label: string;
  readonly messages: boolean;
}
let tune: Tune = { label: 'Working time', messages: params.get('messages') === 'custom' };

const [firstDay, minimalDays] = (params.get('weekNumbering') ?? '').split(',').map(Number);
const optionsOf = ({ label, messages }: Tune): Omit<WorkCalendarEditorOptions, 'value'> => ({
  label,
  locale: params.get('locale') ?? 'en-US',
  ...(params.has('hourCycle') && { hourCycle: params.get('hourCycle') as NonNullable<TimeEditorOptions['hourCycle']> }),
  ...(params.has('calendarSystem') && { calendarSystem: params.get('calendarSystem')! }),
  ...(params.has('weekStart') && { weekStart: Number(params.get('weekStart')) }),
  ...(params.has('weekNumbering') && { weekNumbering: { firstDay: firstDay!, minimalDays: minimalDays! } }),
  ...(params.has('dateGrid') && { dateGrid: grid }),
  ...(params.has('segments') && { segmentedInput: sections }),
  ...(params.has('readOnly') && { readOnly: true }),
  ...(messages && { messages: MESSAGES }),
});

/** The editor's options but its value. */
export type Options = Omit<WorkCalendarEditorOptions, 'value'>;
/** Every page passes these, so a wrapper that drops one shows a different editor. */
export const options: Options = optionsOf(tune);
/** The options after `change`, which later changes add to. */
export const retune = (change: Partial<Tune>): Options => optionsOf((tune = { ...tune, ...change }));

let stored: CalendarSpec = params.has('empty') ? NO_WORK : START;
let saves = 0;
let changes = 0;
/** Counts a change callback: `onChange`, `update:modelValue` or `valueChange`. */
export const changed = (): void => void changes++;
/** The calendar the editors start from, and what Save last wrote. */
export const value = (): CalendarSpec => stored;

const shown = () => document.getElementById('saved') as HTMLElement;
const show = (): void => void (shown().textContent = JSON.stringify(stored, null, 2));

/** Writes the entered calendar when it differs from the saved one, and shows the result. */
export function save(entered: CalendarSpec | undefined): void {
  saves++;
  const next = entered === undefined ? undefined : changedCalendar(entered, stored);
  if (next !== undefined) stored = next;
  show();
}

/** Shows the saved calendar, saves what `entered` gives on submit, and lets a test read it, the saves, and the changes. */
export function mountPage(entered: () => CalendarSpec | undefined): void {
  show();
  document.getElementById('form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    save(entered());
  });
  Object.assign(window, { entered, saved: () => stored, saves: () => saves, changes: () => changes });
}

export interface WorkCalendarDemo {
  /** Sets the bound value from outside, as an app does when it loads another project. */
  set(next: CalendarSpec): void;
  /** Passes the options after `change` (`retune`) to the editor; the vanilla page makes it again. */
  retune(change: Partial<Tune>): void;
  /** Unmounts the framework app and with it the editor. */
  unmount(): void;
}
