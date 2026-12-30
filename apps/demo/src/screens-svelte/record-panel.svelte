<!-- The open record of a screen: beside the views while there is room, so they are seen to follow an edit, else over them. -->
<script lang="ts">
  import { Button, Heading, Sheet, Stack, Text } from '@flowact/ui-svelte';
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { returnFocus } from '../screens/return-focus.ts';

  /** `title` undefined when no record is open. */
  const { title, note, onClose, children }: { title: string | undefined; note: string; onClose: () => void; children: Snippet } = $props();
  const wide = new MediaQuery('min-width: 1100px');
</script>

{#if !wide.current}
  <Sheet title={title ?? ''} description={note} bind:open={() => title !== undefined, (open) => open || onClose()}>{@render children()}</Sheet>
{:else if title !== undefined}
  <aside class="work-side" aria-label="Open record">
    <Stack direction="row" justify="between" align="start" gap={2}>
      <Stack gap={1}>
        <Heading as="h2" size={4}>{title}</Heading>
        <Text size="sm" tone="muted">{note}</Text>
      </Stack>
      <Button size="sm" variant="ghost" onPress={() => { returnFocus(); onClose(); }}>Close</Button>
    </Stack>
    {@render children()}
  </aside>
{/if}
