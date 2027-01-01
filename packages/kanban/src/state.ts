import type { Id } from '@flowact/data';
import type { KanbanColumn } from './board.ts';
import type { CardDate } from './date.ts';
import type { KanbanMessages } from './messages.ts';
import type { Kanban, KanbanOptions } from './view.ts';

/**
 * What `kanbanScene` reads of a board and its public API does not give, the values of the moment of the call:
 * the options it was made with (store, card factory, lanes, column width, label), the column definitions with their WIP
 * policy, the card and lane heights, the `cardDate` text and overdue mark, each card's related cards, the messages, the
 * direction and the root its CSS variables are read on. By position, since names would cost `createKanban` the bytes of
 * each key.
 */
export type KanbanState<R> = readonly [
  options: KanbanOptions<R>,
  defs: ReadonlyMap<unknown, KanbanColumn>,
  cardHeight: number | 'auto',
  laneHeight: number,
  dateOf: ((record: R) => CardDate) | undefined,
  related: ReadonlyMap<Id, ReadonlySet<Id>>,
  messages: Required<KanbanMessages>,
  rtl: boolean,
  root: HTMLElement,
];

/** Registered by `createKanban`. A board's records read as unknown here. `src/index.ts` does not export it. */
export const STATE = new WeakMap<Kanban<unknown>, () => KanbanState<unknown>>();
