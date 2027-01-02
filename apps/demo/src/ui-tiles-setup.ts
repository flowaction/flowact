/** What the four pages of TileLayout share, so each page draws the same thing. */
import type { TileItem, TileLayoutMessages, TilePlace } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export interface Card extends TileItem {
  readonly text: string;
}
export const CARDS: readonly Card[] = [
  { id: 'sales', label: 'Sales', text: 'Sold this month' },
  { id: 'orders', label: 'Orders', text: 'Orders to send' },
  { id: 'tasks', label: 'Tasks', text: 'A long list', minWidth: 3, minHeight: 2 },
  { id: 'team', label: 'Team', text: 'Who is in today' },
];
/** The cards with other texts, as data that comes in puts them there. */
export const fresh = (): readonly Card[] => CARDS.map((card) => ({ ...card, text: `${card.text}, again` }));
/** Lets the tests bring data in, as `window.refresh()`. */
export const onRefresh = (run: () => void): void => void Object.assign(window, { refresh: run });
const START: readonly TilePlace[] = [
  { id: 'sales', x: 0, y: 0, width: 6, height: 3 },
  { id: 'orders', x: 6, y: 0, width: 6, height: 3 },
  { id: 'tasks', x: 0, y: 3, width: 4, height: 4 },
  { id: 'team', x: 4, y: 3, width: 8, height: 4 },
];
const KEY = 'ui-tiles';
/** The layout of the last visit, as an app reads it back. */
export const saved = (): readonly TilePlace[] => JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? START;

export const text = (layout: readonly TilePlace[]): string => layout.map((p) => `${p.id} ${p.x},${p.y} ${p.width}x${p.height}`).join(' | ');
export const note = (name: string, layout: readonly TilePlace[]): void => change(name, text(layout));
export const save = (layout: readonly TilePlace[]): void => {
  note('layout', layout);
  localStorage.setItem(KEY, JSON.stringify(layout));
};

export const FEW: readonly Card[] = [
  { id: 'head', label: 'Head', text: 'Stays', fixed: true },
  { id: 'left', label: 'Left', text: 'One' },
  { id: 'right', label: 'Right', text: 'Two' },
];
export const FEW_PLACES: readonly TilePlace[] = [
  { id: 'head', x: 0, y: 0, width: 6, height: 2 },
  { id: 'left', x: 0, y: 2, width: 3, height: 3 },
  { id: 'right', x: 3, y: 2, width: 3, height: 3 },
];
export const TILE_WORDS: Partial<TileLayoutMessages> = { move: (label) => `Déplacer ${label}`, moveRight: 'Vers la droite' };
export const ROWS: readonly number[] = Array.from({ length: 30 }, (_, at) => at + 1);
