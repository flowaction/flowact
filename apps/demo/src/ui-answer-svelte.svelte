<!-- A Markdown answer that comes in bit by bit, Svelte. -->
<script lang="ts">
  import { Bubble, Button, Message, MessageContent, MessageScroller } from '@flowact/ui-svelte';
  import Answer from './outside/Answer.svelte';
  import { createTalk, type Line } from './ui-answer-setup.ts';

  let lines = $state.raw<readonly Line[]>([]);
  const ask = createTalk((next) => (lines = next));
</script>

<main class="ui-answer">
  <div class="talk">
    <MessageScroller>
      {#each lines as line (line.id)}
        <Message side={line.mine ? 'end' : 'start'} turn={line.mine} busy={!line.done}>
          <MessageContent>{#if line.mine}<Bubble>{line.text}</Bubble>{:else}<Answer text={line.text} done={line.done} />{/if}</MessageContent>
        </Message>
      {/each}
    </MessageScroller>
  </div>
  <Button variant="primary" onPress={() => void ask()}>Ask</Button>
</main>
