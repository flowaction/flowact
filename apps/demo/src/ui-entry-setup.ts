/** What the four pages of the newer entry components share, so each page draws the same thing. */
import type { Item, SortableItem, TreeViewItem } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export const PEOPLE: readonly Item[] = [
  { value: 'ana', label: 'Ana Silva', description: 'Design' },
  { value: 'andre', label: 'André Costa', keywords: ['lead'] },
  { value: 'bo', label: 'Bo Lind' },
  { value: 'cem', label: 'Cem Away', disabled: true },
  { value: 'chloe', label: 'Chloe Martin' },
];
/** Names that are written with an input method. */
export const TEAM: readonly Item[] = [
  { value: 'minjun', label: '김민준' },
  { value: 'sato', label: '佐藤さくら', keywords: ['さとう'] },
  { value: 'bo', label: 'Bo Lind' },
];
export const MENTION_WORDS = { list: 'Personnes', none: 'Personne', count: (count: number): string => `${count} noms` } as const;
/** A search somewhere else: the answer comes later. */
export const findPeople = (query: string, done: (items: readonly Item[]) => void): void => void setTimeout(() => done(PEOPLE.filter((one) => one.label.toLowerCase().startsWith(query.toLowerCase()))), 60);

export interface Room extends SortableItem {
  readonly size: number;
}
export const ROOMS: readonly Room[] = [
  { value: 'hall', label: 'Hall', size: 8 },
  { value: 'kitchen', label: 'Kitchen', size: 14 },
  { value: 'bath', label: 'Bath', size: 6 },
  { value: 'attic', label: 'Attic', size: 20 },
];
export const FIXED: readonly SortableItem[] = [
  { value: 'first', label: 'First', disabled: true },
  { value: 'second', label: 'Second' },
];
export const order = (items: readonly SortableItem[]): string => items.map((item) => item.value).join('+');

export const PLACES: readonly TreeViewItem[] = [
  { value: 'europe', label: 'Europe', children: [{ value: 'france', label: 'France', children: [{ value: 'lyon', label: 'Lyon' }, { value: 'nice', label: 'Nice' }] }, { value: 'malta', label: 'Malta' }] },
  { value: 'asia', label: 'Asia', children: [{ value: 'japan', label: 'Japan' }, { value: 'nepal', label: 'Nepal', disabled: true }] },
  { value: 'moon', label: 'Moon' },
];
/** A branch whose children come when it opens. */
export const FAR: readonly TreeViewItem[] = [{ value: 'saturn', label: 'Saturn', children: [] }, { value: 'mars', label: 'Mars' }];
export const loadFar = (put: (items: readonly TreeViewItem[]) => void) => async (value: string): Promise<void> => {
  change('load', value);
  await new Promise((done) => setTimeout(done, 50));
  put(FAR.map((item) => (item.value === value ? { ...item, children: [{ value: 'titan', label: 'Titan' }, { value: 'rhea', label: 'Rhea' }] } : item)));
};
