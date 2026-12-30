/**
 * What the four Select and Combobox pages share: the lists, one row per option of the two components, and a pretend
 * server. Each framework draws the same rows, so one test file can drive all four. `held` is a value the page owns;
 * a row without it lets the component own its value. Every change lands in `window.log` as `name=value`.
 */
import type { ComboboxOptions, Item, ListEntry, ListStatus, SelectOptions } from '@flowact/ui';
import { log } from './ui-basics-setup.ts';

const DOT = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z';
const FLAG = 'M5 21V4h12l-2 4 2 4H5';

export const STATUS: readonly ListEntry[] = [
  { type: 'group', label: 'Open', items: [
    { value: 'todo', label: 'To do', icon: DOT, description: 'Nobody has started' },
    { value: 'doing', label: 'In progress', icon: DOT, description: 'Somebody is on it' },
    { value: 'blocked', label: 'Blocked', icon: DOT, disabled: true },
  ] },
  { type: 'separator' },
  { type: 'group', label: 'Closed', items: [{ value: 'done', label: 'Done', icon: '<path d="M20 6 9 17l-5-5"/>' }, { value: 'dropped', label: 'Dropped', icon: DOT }] },
];
export const PLAIN: readonly Item[] = [{ value: 'todo', label: 'To do' }, { value: 'doing', label: 'In progress' }, { value: 'done', label: 'Done' }];
export const LONG: readonly Item[] = Array.from({ length: 200 }, (_, n) => ({ value: `item-${n + 1}`, label: `Item ${n + 1}` }));
export const COUNTRIES: readonly ListEntry[] = [
  { type: 'group', label: 'Asia', items: [
    { value: 'kr', label: 'South Korea', icon: FLAG, keywords: ['한국'] },
    { value: 'jp', label: 'Japan', icon: FLAG, keywords: ['日本'], description: 'Tokyo' },
    { value: 'cn', label: 'China', icon: FLAG, keywords: ['中国'] },
  ] },
  { type: 'separator' },
  { type: 'group', label: 'Europe', items: [{ value: 'fr', label: 'France', icon: FLAG }, { value: 'de', label: 'Germany', icon: FLAG }, { value: 'es', label: 'Spain', icon: FLAG, disabled: true }] },
];
export const PEOPLE: readonly Item[] = ['Hollis Grant', 'Ines Moreau', 'Kofi Mensah', 'Wren Takahashi', 'Tomasz Wojcik'].map((label) => ({ value: label.split(' ')[0]!.toLowerCase(), label }));
export const TITLES: readonly Item[] = ['Designer', 'Engineer', 'Manager'].map((label) => ({ value: label, label }));

type Held = string | null | readonly string[];
export interface Case<P> {
  readonly name: string;
  readonly held?: Held;
  /** The page hears the change and keeps the old value. */
  readonly frozen?: true;
  readonly props: Partial<P> & Record<string, unknown>;
}

export const SELECTS: readonly Case<SelectOptions>[] = [
  { name: 'Status', held: null, props: { items: STATUS, clearable: true, placeholder: 'Choose status' } },
  { name: 'Own status', props: { items: PLAIN, defaultValue: 'doing', clearable: true } },
  { name: 'Labels', held: ['todo', 'doing', 'done'], props: { items: PLAIN, multiple: true, maxLabels: 2, clearable: true } },
  { name: 'Small', props: { items: PLAIN, size: 'sm', defaultValue: 'todo', clearable: true } },
  { name: 'Large', props: { items: PLAIN, size: 'lg', defaultValue: 'todo' } },
  { name: 'Read only', props: { items: PLAIN, defaultValue: 'done', readOnly: true, clearable: true } },
  { name: 'Disabled', props: { items: PLAIN, defaultValue: 'done', disabled: true } },
  { name: 'Invalid', props: { items: PLAIN, invalid: true } },
  { name: 'Unlisted', held: 'archived', props: { items: PLAIN } },
  { name: 'Unlisted named', held: 'archived', props: { items: PLAIN, labelFor: (value: string) => `Old: ${value}` } },
  { name: 'Long', props: { items: LONG, defaultValue: 'item-150' } },
  { name: 'Aligned', props: { items: PLAIN, defaultValue: 'done', alignItemWithTrigger: true } },
  { name: 'French', props: { items: PLAIN, clearable: true, messages: { placeholder: 'Choisir', clear: 'Vider' } } },
  { name: 'Frozen', held: 'todo', frozen: true, props: { items: PLAIN, clearable: true } },
];

export const COMBOBOXES: readonly Case<ComboboxOptions>[] = [
  { name: 'Country', held: null, props: { items: COUNTRIES, clearable: true, placeholder: 'Search countries' } },
  { name: 'Own country', props: { items: COUNTRIES, defaultValue: 'jp', clearable: true } },
  { name: 'People', held: ['ines', 'kofi'], props: { items: PEOPLE, multiple: true, maxSelected: 3, clearable: true, placeholder: 'Add a person' } },
  { name: 'Kept search', props: { items: PEOPLE, multiple: true, keepQuery: true, defaultValue: ['wren'] } },
  { name: 'Job title', held: null, props: { items: TITLES, freeText: true, clearable: true } },
  { name: 'Free tags', props: { items: TITLES, freeText: true, multiple: true } },
  { name: 'Starts with', props: { items: PEOPLE, filter: 'startsWith' } },
  { name: 'Own filter', props: { items: PEOPLE, filter: (item: Item, query: string) => item.label.toLowerCase().endsWith(query.toLowerCase()) } },
  { name: 'Small search', props: { items: PEOPLE, size: 'sm' } },
  { name: 'Large search', props: { items: PEOPLE, size: 'lg' } },
  { name: 'Read only search', props: { items: PEOPLE, defaultValue: 'kofi', readOnly: true, clearable: true } },
  { name: 'Disabled search', props: { items: PEOPLE, defaultValue: ['kofi'], multiple: true, disabled: true } },
  { name: 'Invalid search', props: { items: PEOPLE, invalid: true } },
  { name: 'Unlisted search', held: 'gone', props: { items: PEOPLE, labelFor: (value: string) => `Left: ${value}` } },
  { name: 'Long search', props: { items: LONG } },
  { name: 'French search', props: { items: PEOPLE, multiple: true, defaultValue: ['ines'], clearable: true, messages: { clear: 'Vider', open: 'Ouvrir', remove: (label: string) => `Retirer ${label}`, empty: 'Aucun résultat' } } },
  { name: 'Frozen search', held: 'ines', frozen: true, props: { items: PEOPLE, clearable: true } },
];

export function note(name: string, value: unknown): void {
  log.push(`${name}=${Array.isArray(value) ? value.join('+') : value === null ? '-' : String(value)}`);
}

const CITIES = ['Amsterdam', 'Athens', 'Berlin', 'Busan', 'Lisbon', 'London', 'Osaka', 'Paris', 'Prague', 'Seoul', 'Tokyo'];
/** A server that answers after 250 ms, forgets a question once a newer one comes, and fails for `fail`. */
export function citySearch(show: (items: readonly Item[], status: ListStatus) => void): (text: string) => void {
  let timer = 0;
  let last: readonly Item[] = [];
  return (text) => {
    clearTimeout(timer);
    show(last, 'loading');
    timer = window.setTimeout(() => {
      if (text === 'fail') return show((last = []), 'error');
      last = CITIES.filter((city) => city.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 6).map((city) => ({ value: city.toLowerCase(), label: city }));
      show(last, 'idle');
    }, 250);
  };
}

/** Saves a new tag after 200 ms. A name over 12 letters is refused. */
export const saveTag = (text: string): Promise<Item> =>
  new Promise((done, fail) => setTimeout(() => (text.length > 12 ? fail(new Error('too long')) : done({ value: text.toLowerCase(), label: text })), 200));

export function submitted(event: Pick<Event, 'preventDefault' | 'currentTarget'>): void {
  event.preventDefault();
  log.push(`submit ${new URLSearchParams([...new FormData(event.currentTarget as HTMLFormElement)] as [string, string][])}`);
}
