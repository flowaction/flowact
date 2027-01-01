/**
 * The Svelte Kanban board's props, exports, the props whose change recreates it, and its snippet cards.
 * `overdue` goes through the board's `update` and `now` is passed once as a stable function that calls the latest prop.
 */
import type { CardField, Kanban as KanbanEngine, KanbanOptions, KanbanFirstView } from '@flowact/kanban';
import { flushSync, type Component, type Snippet } from 'svelte';
import { mountSnippet, type AnyRecord, type Props } from './grid.ts';
import { KANBAN, keysOf } from './options.ts';

/** What the `card` snippet gets. */
export interface KanbanCardArgs<R = AnyRecord> {
  readonly record: R;
  /** The card's position in its cell. */
  readonly index: number;
}

/** The core options, with a snippet in place of the `card` factory and a component in place of the `editor` factory. */
export interface KanbanProps<R = AnyRecord> extends Props<Omit<KanbanOptions<R>, 'card' | 'editor'>> {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `card` gives the text of a card, which only the app knows. At most `rows` cards in a cell, default 50; `nonce` is the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: KanbanFirstView<R> | undefined;
  /** Renders each card. Read when a card element is first filled. */
  readonly card: Snippet<[KanbanCardArgs<R>]>;
  /**
   * Replaces the default card editor. Gets `record` and `fields` (the `fields` prop), and calls `onchange` with every new
   * draft, a patch of the record. Read when the board is created.
   */
  readonly editor?: Component<{ record: R; fields: readonly CardField<R>[]; onchange: (draft: Partial<R>) => void }> | undefined;
}

export interface KanbanExports<R = AnyRecord> {
  /** The board instance, from the first effect run until destroy. */
  engine(): KanbanEngine<R> | null;
}

export const CREATE = keysOf(KANBAN, 'recreate');
export const LIVE = keysOf(KANBAN, 'live');
export const UPDATE = keysOf(KANBAN, 'update');
export const OPTIONS = keysOf(KANBAN, 'recreate', 'setter', 'update', 'live');

/** Card elements that mount the `card` snippet `read` returns under `context` on their first record. */
export function snippetCards(read: () => Snippet<[KanbanCardArgs]>, context: Map<unknown, unknown>): KanbanOptions<AnyRecord>['card'] {
  return (el) => {
    let card: ReturnType<typeof mountSnippet<KanbanCardArgs>> | undefined;
    return {
      update(record, index) {
        if (card) card.set({ record, index });
        else card = mountSnippet(el, read(), { record, index }, context);
      },
      flush: flushSync,
      destroy: () => card?.unmount(),
    };
  };
}
