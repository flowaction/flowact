/**
 * The Svelte scheduler's props, exports, the props whose change recreates it, and its snippet event content and
 * description box. `title`, `create`, `now`, `blocked`, `readOnly`, `canDrop` and `canLink` are passed once as a stable function that calls the latest prop, so a new inline function is one redraw at most.
 */
import type { EventContentContext, EventContentFactory, EventEditorFactory, Occurrence, Scheduler as SchedulerEngine, SchedulerOptions, SchedulerResourceContentFactory, SchedulerResourceContext, SchedulerTooltipContext, FirstViewOptions } from '@flowact/scheduler';
import type { Component, Snippet } from 'svelte';
import { mountSnippet, type AnyRecord, type Props } from './grid.ts';
import { keysOf, SCHEDULER } from './options.ts';

/**
 * The core options, with a component in place of the `editor` factory, the factory as `editorFactory`, and a snippet in
 * place of the `eventContent` and `resourceContent` factories. Svelte components and snippets are plain functions like the core factories, so
 * one prop cannot take both.
 */
export interface SchedulerProps<R = AnyRecord, U = AnyRecord> extends Props<Omit<SchedulerOptions<R, U>, 'editor' | 'eventContent' | 'resourceContent' | 'tooltip'>> {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  readonly firstView?: boolean | FirstViewOptions | undefined;
  /**
   * Replaces the default event editor. Gets `record` and `occurrence`, and calls `onchange` with every new draft, a patch
   * of the record. Read when the scheduler is created.
   */
  readonly editor?: Component<{ record: R; occurrence: Occurrence; onchange: (draft: Partial<R>) => void }> | undefined;
  /** Replaces the default event editor with the core factory, `SchedulerOptions.editor`. Ignored when `editor` is set. Read when the scheduler is created. */
  readonly editorFactory?: EventEditorFactory<R> | undefined;
  /** Renders the visible content of each drawn event. Read when the scheduler is created. */
  readonly event?: Snippet<[EventContentContext<R>]> | undefined;
  /** Renders a resource in its row or column header, in place of its name. Read when the scheduler is created. */
  readonly resource?: Snippet<[SchedulerResourceContext<U>]> | undefined;
  /** Draws the description box of the event the pointer rests on or the keyboard focuses. Read when the scheduler is created. */
  readonly tooltip?: Snippet<[SchedulerTooltipContext<R>]> | undefined;
}

export interface SchedulerExports<R = AnyRecord> {
  /** The scheduler instance, from the first effect run until destroy. */
  engine(): SchedulerEngine<R> | null;
}

export const CREATE = keysOf(SCHEDULER, 'recreate');
export const LIVE = keysOf(SCHEDULER, 'live');
export const OPTIONS = keysOf(SCHEDULER, 'recreate', 'setter', 'live');

/** Event content that mounts `snippet` under `context`; a recycled element gives it the next event. */
export function snippetContent(snippet: Snippet<[EventContentContext<AnyRecord>]>, context: Map<unknown, unknown>): EventContentFactory<AnyRecord> {
  return (el, ctx) => {
    const content = mountSnippet(el, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

/** Resource content that mounts `snippet` under `context`; a recycled row gives it the next resource. */
export function snippetResource<U>(snippet: Snippet<[SchedulerResourceContext<U>]>, context: Map<unknown, unknown>): SchedulerResourceContentFactory<U> {
  return (el, ctx) => {
    const content = mountSnippet(el, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}

/** A description box that mounts `snippet` under `context`; an open box gives it the event it follows. The core's `TooltipFactory`, named through the option so this package does not depend on `@flowact/dom`. */
export function snippetTooltip(snippet: Snippet<[SchedulerTooltipContext<AnyRecord>]>, context: Map<unknown, unknown>): NonNullable<SchedulerOptions<AnyRecord, AnyRecord>['tooltip']> {
  return (box, ctx) => {
    const content = mountSnippet(box, snippet, ctx, context);
    return { update: content.set, destroy: content.unmount };
  };
}
