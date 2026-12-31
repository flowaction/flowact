<script lang="ts">
  import { Button, Input, Stack, Text } from '@flowact/ui-svelte';

  let {
    label,
    text,
    onKeep,
  }: { label: string; text: string; onKeep: (next: string) => void } = $props();
  let draft = $state<string>();
  let box = $state<HTMLDivElement>();
  const end = (keep: boolean) => {
    if (keep && draft !== undefined) onKeep(draft.trim());
    draft = undefined;
    requestAnimationFrame(() => box?.querySelector('button')?.focus());
  };
</script>

<div bind:this={box}>
  {#if draft === undefined}
    <Button
      variant="ghost"
      size="sm"
      aria-label={`${text || 'Add'}, change ${label.toLowerCase()}`}
      onPress={() => {
        draft = text;
      }}
      style="justify-content: start; font-weight: 400"
    >
      {#if text}{text}{:else}
        <Text as="span" tone="muted">Add</Text>
      {/if}
    </Button>
  {:else}
    <Stack
      direction="row"
      gap={2}
      onkeydown={(event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          end(event.key === 'Enter');
        }
      }}
    >
      <div style="flex: 1">
        <Input
          autofocus
          size="sm"
          aria-label={label}
          value={draft}
          onChange={(next) => {
            draft = next;
          }}
        />
      </div>
      <Button size="sm" variant="primary" onPress={() => end(true)}>Keep</Button>
      <Button size="sm" variant="ghost" onPress={() => end(false)}>Cancel</Button>
    </Stack>
  {/if}
</div>
