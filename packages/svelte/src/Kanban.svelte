<!--
  Svelte wrapper over the framework-free Kanban board. The `card` snippet renders each card, and an `editor`
  component renders in the board's editor dialog, both mounted with the contexts of this component. Changes
  of `columns`, `lanes`, `filter`, `sort`, and `cardHeight` go through the board's setters, so the board, its scroll,
  selection, and focus survive them; a change of a prop without a setter recreates the board.
-->
<script lang="ts" generics="R">
  import { createKanban, type CardEditorContext, type Kanban as KanbanEngine } from '@flowact/kanban';
  import { kanbanFirstView } from '@flowact/first-view';
  import { getAllContexts, untrack } from 'svelte';
  import FirstView from './FirstView.svelte';
  import { watch } from './Grid.svelte';
  import { dialogEditor } from './grid.ts';
  import { CREATE, LIVE, OPTIONS, snippetCards, UPDATE, type KanbanProps } from './kanban.ts';
  import { useInLanguage } from './language.ts';
  import { defined, given, keep, live as liveOf, picked } from './options.ts';

  const props: KanbanProps<R> = $props();
  const filled = useInLanguage('kanban', () => props);
  const context = getAllContexts();
  let current: KanbanEngine<R> | null = null;
  // A prop built again with the content it had is no change, and a `live` prop recreates only when it is set, unset or given another value: a derived list whose values stay the same does not rerun the attachment.
  let kept: readonly unknown[] = [];
  const remake = $derived.by(() => (kept = keep(kept, [...CREATE.map((k) => filled[k]), ...given(props, LIVE)])));

  export function engine(): KanbanEngine<R> | null {
    return current;
  }

  /** The attachment reads the props without a setter, so a change to one reruns it and recreates the board. */
  function attach(host: HTMLElement): () => void {
    // Set through CSSOM: a style attribute in the markup is an inline style that a strict CSP blocks.
    host.style.height = '100%';
    void remake;
    const board = untrack(() => {
      return createKanban<R>(host, {
        ...defined(filled, OPTIONS),
        ...liveOf(() => props, LIVE),
        card: snippetCards(() => props.card, context),
        ...(props.editor && { editor: dialogEditor<CardEditorContext<R>>(props.editor, context) }),
        onSelectionChange: (e) => props.onSelectionChange?.(e),
        onOpen: (o) => props.onOpen?.(o),
        ...(props.onMenu && { onMenu: (m) => props.onMenu?.(m) }),
        onFocusChange: (e) => props.onFocusChange?.(e),
        onDragStart: (e) => props.onDragStart?.(e),
        onDragCancel: (e) => props.onDragCancel?.(e),
        onMove: (e) => props.onMove?.(e),
        onMoveRefused: (e) => props.onMoveRefused?.(e),
        onCollapsedChange: (e) => props.onCollapsedChange?.(e),
        onColumnChange: (e) => props.onColumnChange?.(e),
      });
    });
    current = board;
    // One draw for a change of an option or a new inline function; none for any other render.
    watch(() => [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])], () => board.update(picked(props, UPDATE)));
    watch(() => props.columns, (c) => board.setColumns(c));
    watch(() => props.lanes, (l) => board.setLanes(l ?? []));
    watch(() => props.filter, (f) => board.setFilter(f));
    watch(() => props.sort, (k) => board.setSort(k ?? null));
    watch(() => props.cardHeight, (height) => board.setCardHeight(height));
    watch(() => props.selection, (s) => s && board.setSelection(s));
    watch(() => props.collapsed, (c) => c && board.setCollapsed(c));
    return () => {
      board.destroy();
      current = null;
    };
  }
</script>

<div {@attach attach}><FirstView first={props.firstView} html={() => kanbanFirstView(defined(filled, OPTIONS), props.firstView!)} /></div>
