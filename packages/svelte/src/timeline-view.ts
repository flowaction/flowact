/**
 * The Svelte Timeline view's props, exports, the props whose change recreates it, and its snippet item content and description box.
 * `hideNonWorking` goes through the view's `update`, and `title`, `itemColor`, `canDrop`, a `readOnly` or `defaultDuration` given as a function are passed once as a stable function that calls the latest prop.
 */
import type { ItemContentContext, ItemContentFactory, TimelineView as TimelineEngine, TimelineViewOptions, TimelineViewTooltipContext, FirstViewOptions } from '@flowact/timeline-view';
import type { Snippet } from 'svelte';
import { mountSnippet, type AnyRecord, type Props } from './grid.ts';
import { keysOf, TIMELINE_VIEW } from './options.ts';

export interface TimelineViewProps<R = AnyRecord, L = AnyRecord, P = AnyRecord> extends Props<Omit<TimelineViewOptions<R, L, P>, 'itemContent' | 'tooltip'>> {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  /** Renders the visible content of each drawn item, in place of its title. Read when the view is created. */
  readonly item?: Snippet<[ItemContentContext<R>]> | undefined;
  /** Draws the description box of the item the pointer rests on or the keyboard focuses. Read when the view is created. */
  readonly tooltip?: Snippet<[TimelineViewTooltipContext<R>]> | undefined;
}

/** Item content that mounts `snippet` under `context`; a recycled box gives it the next item. */
export function snippetContent(snippet: Snippet<[ItemContentContext<AnyRecord>]>, context: Map<unknown, unknown>): ItemContentFactory<AnyRecord> {
  return (el, ctx) => {
    const content = mountSnippet(el, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

/** A description box that mounts `snippet` under `context`; an open box gives it the item it follows. The core's `TooltipFactory`, named through the option so this package does not depend on `@flowact/dom`. */
export function snippetTooltip(snippet: Snippet<[TimelineViewTooltipContext<AnyRecord>]>, context: Map<unknown, unknown>): NonNullable<TimelineViewOptions<AnyRecord, AnyRecord, AnyRecord>['tooltip']> {
  return (box, ctx) => {
    const content = mountSnippet(box, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

export interface TimelineViewExports<R = AnyRecord> {
  /** The view instance, from the first effect run until destroy. */
  engine(): TimelineEngine<R> | null;
}

export const CREATE = keysOf(TIMELINE_VIEW, 'recreate');
export const LIVE = keysOf(TIMELINE_VIEW, 'live');
export const UPDATE = keysOf(TIMELINE_VIEW, 'update');
export const OPTIONS = keysOf(TIMELINE_VIEW, 'recreate', 'setter', 'update', 'live');
