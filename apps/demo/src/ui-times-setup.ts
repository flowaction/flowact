/** What the four pages of times share: the limits, the presets, the rows of the long list and the menu. */
import { createVirtualController, type DateRange, type MenuEntry, type PickerPreset } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export { change, mountPage } from './ui-basics-setup.ts';
export { said, submitted, weekend } from './ui-feedback-setup.ts';

/** `days` later, as the calendar counts them. */
const after = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const last = (days: number) => (today: string): DateRange => ({ start: after(today, 1 - days), end: today });
export const RANGES: readonly PickerPreset<DateRange | null>[] = [
  { label: 'Today', value: last(1) },
  { label: 'Last 7 days', value: last(7) },
  { label: 'Last 30 days', value: last(30) },
  { label: 'Launch week', value: { start: '2026-12-14', end: '2026-12-18' } },
];
export const DAYS: readonly PickerPreset<string | null>[] = [
  { label: 'Today', value: (today) => today },
  { label: 'In a week', value: (today) => after(today, 7) },
];
export const NOW: readonly PickerPreset<string | null>[] = [
  { label: 'Now', value: (now) => now },
  { label: 'Noon', value: '12:00' },
  { label: 'Closing', value: '23:00' },
];
export const lunch = (time: string): boolean => time >= '12:00' && time < '13:00';
export const early = (time: string, date: string): boolean => date === '2026-12-28' && time < '10:00';
export const summer = (month: string): boolean => ['07', '08'].includes(month.slice(5));
export const TIME_GERMAN = { time: 'Uhrzeit', clear: (label: string) => `${label} leeren`, pickTime: (label: string) => `${label} wählen`, unavailable: 'Diese Uhrzeit ist nicht frei' };
export const MONTH_GERMAN = { month: 'Monat', placeholder: 'Monat wählen', previousYear: 'Voriges Jahr', nextYear: 'Nächstes Jahr', year: 'Jahr' };
/** The part of the page the second switch colors: the head, which is there before any framework draws. */
export const MODE_BOX = document.querySelector<HTMLElement>('.demo-head') ?? document.body;
export const MODE_GERMAN = { label: 'Farbmodus', system: 'System', light: 'Hell', dark: 'Dunkel' };

export interface Line {
  readonly id: string;
  readonly text: string;
}
const WORDS = 'The row grows with its text, so no two of them have to be the same height.';
export const makeLines = (count: number): readonly Line[] => Array.from({ length: count }, (_, n) => ({ id: `line-${n + 1}`, text: `Line ${n + 1}. ${`${WORDS} `.repeat((n * 7) % 5)}`.trim() }));
/** Rows that came in above the first one. */
export const makeOlder = (count: number): readonly Line[] => Array.from({ length: count }, (_, n) => ({ id: `older-${n + 1}`, text: `Older ${n + 1}` }));
export const lineKey = (line: Line): string => line.id;
export const controller = createVirtualController();

export const MENU: readonly MenuEntry[] = [
  { label: 'Save as draft', value: 'draft' },
  { label: 'Save and close', value: 'close', shortcut: 'mod+s' },
  { type: 'separator' },
  { label: 'Discard', value: 'discard', tone: 'danger' },
];
export const chosen = (value: string): void => change('menu', value);

export const WHO = [{ value: 'ines', label: 'Ines' }, { value: 'omar', label: 'Omar' }];
