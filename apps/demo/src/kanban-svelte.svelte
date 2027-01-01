<!--
  The board of `kanban-scenario.ts` through the Svelte wrapper, with cards from a snippet whose component reads a
  value set above the board, and the default card editor. `?editor=custom` replaces the editor with a Svelte
  one-textarea editor of the title that reads the same value; `?editor=late` is that editor drawing its control a
  microtask after the dialog opens.
-->
<script lang="ts">
  import type { Id } from '@flowact/data';
  import type { Kanban as KanbanEngine, KanbanCollapsed, KanbanColumn, KanbanLane, KanbanMessages } from '@flowact/kanban';
  import { Kanban, type KanbanCardArgs, type KanbanExports } from '@flowact/svelte';
  import { setContext } from 'svelte';
  import KanbanCard from './kanban-card.svelte';
  import TitleEditor from './kanban-title-editor.svelte';
  import { callbacks, cardFields, customEditor, readOnly, signals, titleFilter, type boardOptions, type KanbanTime, type Task, type TaskSort } from './kanban-scenario.ts';

  const { options }: { options: ReturnType<typeof boardOptions> } = $props();
  setContext('parent-value', 'parent');

  // The page passes `options` once, so the initial value is the value.
  // svelte-ignore state_referenced_locally
  const fields = cardFields(options);
  // svelte-ignore state_referenced_locally
  let columns = $state.raw<readonly KanbanColumn[]>(options.columns);
  let text = $state<string | null>(null);
  // svelte-ignore state_referenced_locally
  let lanes = $state.raw<readonly KanbanLane[]>(options.lanes ?? []);
  // svelte-ignore state_referenced_locally
  let cardHeight = $state(options.cardHeight);
  // svelte-ignore state_referenced_locally
  let messages = $state.raw<Partial<KanbanMessages> | undefined>(options.messages);
  // svelte-ignore state_referenced_locally
  let sort = $state.raw<TaskSort>(options.sort);
  let selection = $state.raw(signals.selection);
  let collapsed = $state.raw<KanbanCollapsed>();
  // One state per option, so a change to one reruns only what reads it.
  // svelte-ignore state_referenced_locally
  let zone = $state(options.zone);
  // svelte-ignore state_referenced_locally
  let calendar = $state.raw(options.calendar);
  // svelte-ignore state_referenced_locally
  let timeEditorMessages = $state.raw(options.timeEditorMessages);
  let board: KanbanExports | undefined;
  const late = new URLSearchParams(location.search).get('editor') === 'late';

  export const setColumns = (c: readonly KanbanColumn[]): void => void (columns = c);
  export const setText = (t: string | null): void => void (text = t);
  export const setLanes = (l: readonly KanbanLane[]): void => void (lanes = l);
  export const setCardHeight = (height: number | 'auto'): void => void (cardHeight = height);
  export const setMessages = (m: Partial<KanbanMessages>): void => void (messages = m);
  export const setSort = (k: TaskSort): void => void (sort = k);
  export const setCollapsed = (next: KanbanCollapsed): void => void (collapsed = next);
  export const setSelection = (ids: readonly Id[]): void => void (selection = ids);
  export const setTime = (t: KanbanTime): void => {
    if ('zone' in t) zone = t.zone;
    if ('calendar' in t) calendar = t.calendar;
    if ('timeEditorMessages' in t) timeEditorMessages = t.timeEditorMessages;
  };
  export const engine = (): KanbanEngine<Task> | null | undefined => board?.engine();
</script>

{#snippet card({ record }: KanbanCardArgs)}
  <KanbanCard task={record} />
{/snippet}

<Kanban
  bind:this={board}
  {...options}
  {...callbacks}
  onSelectionChange={signals.onSelectionChange}
  onOpen={signals.onOpen}
  onMenu={signals.onMenu}
  {selection}
  {collapsed}
  {zone}
  {calendar}
  {timeEditorMessages}
  {columns}
  {sort}
  {lanes}
  {cardHeight}
  {messages}
  fields={readOnly ? undefined : fields}
  editor={customEditor || late ? TitleEditor : undefined}
  filter={text === null ? undefined : titleFilter(text)}
  {card}
/>
