/** The board's cards as a table for the page a server sends. Reads the same options as `createKanban` and needs no DOM. */
import type { FirstViewOptions, FirstViewRow } from '@flowact/dom';
import { firstViewHtml, firstViewRows } from '@flowact/dom/internal';
import { COLLAPSED_WIDTH, deriveBoard } from './board.ts';
import { DEFAULT_MESSAGES } from './messages.ts';
import type { KanbanOptions } from './view.ts';

export interface KanbanFirstView<R> extends FirstViewOptions {
  /** A card's text. The app draws the cards, so only it knows what one says. A line break starts a new line. */
  readonly card: (record: R) => string;
}

/**
 * The board `createKanban` shows first with these options, as HTML: the columns side by side with their counts and
 * limits, a row per lane, and the text of each card in order, up to `first.rows` cards in a cell. Write it into the
 * element that `createKanban` is called with, which takes it out.
 */
export function kanbanFirstView<R>(options: Omit<KanbanOptions<R>, 'card' | 'editor'>, first: KanbanFirstView<R>): string {
  const { store } = options;
  const board = deriveBoard(store, options);
  const limit = firstViewRows(first);
  const shut = { columns: new Set(options.collapsed?.columns), lanes: new Set(options.collapsed?.lanes) };
  const rows = board.lanes.flatMap((lane, l): FirstViewRow[] => [
    ...(options.lane === undefined ? [] : [{ cells: [`${lane.label} ${lane.count}`], group: true }]),
    ...(options.lane !== undefined && shut.lanes.has(lane.id) ? [] : [{
      cells: board.cells[l]!.map(({ ids }, c) => {
        if (shut.columns.has(board.columns[c]!.id)) return [];
        const texts = ids.slice(0, limit).map((id) => first.card(store.get(id) as R));
        return ids.length > limit ? [...texts, `+${ids.length - limit}`] : texts;
      }),
    }]),
  ]);
  return firstViewHtml(
    {
      label: options.label ?? options.messages?.board ?? DEFAULT_MESSAGES.board,
      columns: board.columns.map((c) => ({ header: `${c.label} ${c.limit === null ? c.count : `${c.count} / ${c.limit}`}`, width: shut.columns.has(c.id) ? COLLAPSED_WIDTH : (options.columnWidth ?? 272) })),
      rows,
      // Without it a card is as tall as its text.
      ...(options.cardHeight !== 'auto' && { itemHeight: options.cardHeight }),
    },
    first,
  );
}
