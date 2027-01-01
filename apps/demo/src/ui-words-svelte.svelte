<!-- A table that changes by words, Svelte. -->
<script lang="ts">
  import { Grid } from '@flowact/svelte';
  import { Bubble, Button, Message, MessageActions, MessageContent, MessageFooter, MessageScroller, MessageStatus, PromptInput } from '@flowact/ui-svelte';
  import { createViewTalk, type Line } from './outside/view-talk.ts';
  import { askModel, handOver, options, store, type Order } from './ui-words-setup.ts';

  let grid: ReturnType<typeof Grid<Order>>;
  let lines = $state.raw<readonly Line[]>([]);
  let busy = $state(false);
  const talk = createViewTalk(handOver(() => grid.engine()!), options, askModel, (next, waits) => ([lines, busy] = [next, waits]));
</script>

<main class="ui-words">
  <div class="grid"><Grid bind:this={grid} {...options} source={store} label="Orders" headerFilters onColumnStateChange={talk.changed} /></div>
  <div class="talk">
    <MessageScroller>
      {#each lines as line (line.id)}
        <Message side={line.mine ? 'end' : 'start'} turn={line.mine} busy={!line.done}>
          <MessageContent>
            <Bubble>{#if line.said.length > 1}<ul>{#each line.said as one (one)}<li>{one}</li>{/each}</ul>{:else}{line.said[0]}{/if}</Bubble>
            {#if line.refused.length}<Bubble variant="outline">Left out: {line.refused.join('. ')}.</Bubble>{/if}
            {#if line.undone !== undefined}
              <MessageFooter>
                <MessageStatus live="polite">{line.undone ? 'Undone' : ''}</MessageStatus>
                <MessageActions><Button size="xs" onPress={talk.turn}>{line.undone ? 'Apply again' : 'Undo'}</Button></MessageActions>
              </MessageFooter>
            {/if}
          </MessageContent>
        </Message>
      {/each}
    </MessageScroller>
    <PromptInput label="What to show" placeholder="Late orders of last month by region" {busy} onStop={talk.stop} onSubmit={({ text }) => void talk.ask(text)} />
  </div>
</main>
