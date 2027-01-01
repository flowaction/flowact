/**
 * The Svelte Gantt's props, exports, the props whose change recreates it, and its snippet bar content and description
 * box. `critical`, `slack`, `constraints`, `conflictChoices`, `hideNonWorking`, `readOnly`, `today` and `project` go
 * through the Gantt's `update`, and `barColor` and `create` are passed once as a stable function that calls the latest
 * prop, so a new inline function is one redraw at most.
 */
import type { BarContentContext, BarContentFactory, Gantt as GanttEngine, GanttOptions, GanttTooltipContext, FirstViewOptions } from '@flowact/gantt';
import type { Snippet } from 'svelte';
import { mountSnippet, type AnyRecord, type GridProps, type Props } from './grid.ts';
import { GANTT, keysOf } from './options.ts';

export interface GanttProps<R = AnyRecord, U = AnyRecord> extends Props<Omit<GanttOptions<R, U>, 'barContent' | 'tooltip'>> {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  /** Snippets by column id that render that column's cells of the task grid, as in `Grid`. Read when `columns` is. */
  readonly cells?: GridProps<R>['cells'];
  /** Draws the content of every bar, in place of the empty bar. Read when the Gantt is created. */
  readonly bar?: Snippet<[BarContentContext<R>]> | undefined;
  /** Draws the description box of the bar the pointer rests on or the keyboard focuses. Read when the Gantt is created. */
  readonly tooltip?: Snippet<[GanttTooltipContext<R>]> | undefined;
}

/** Bar content that mounts `snippet` under `context`; a recycled bar gives it the next task. */
export function snippetBar(snippet: Snippet<[BarContentContext<AnyRecord>]>, context: Map<unknown, unknown>): BarContentFactory<AnyRecord> {
  return (el, ctx) => {
    const content = mountSnippet(el, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

/** A description box that mounts `snippet` under `context`; an open box gives it the task it follows. The core's `TooltipFactory`, named through the option so this package does not depend on `@flowact/dom`. */
export function snippetTooltip(snippet: Snippet<[GanttTooltipContext<AnyRecord>]>, context: Map<unknown, unknown>): NonNullable<GanttOptions<AnyRecord, AnyRecord>['tooltip']> {
  return (box, ctx) => {
    const content = mountSnippet(box, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

export interface GanttExports<R = AnyRecord> {
  /** The Gantt instance, from the first effect run until destroy. */
  engine(): GanttEngine<R> | null;
}

export const CREATE = [...keysOf(GANTT, 'recreate'), 'cells'] as const;
export const LIVE = keysOf(GANTT, 'live');
export const UPDATE = keysOf(GANTT, 'update');
export const OPTIONS = keysOf(GANTT, 'recreate', 'setter', 'update', 'live');
