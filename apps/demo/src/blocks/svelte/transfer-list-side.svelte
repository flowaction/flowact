<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    Checkbox,
    Heading,
    SearchInput,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  let {
    title,
    items,
    does,
    onMove,
  }: {
    title: string;
    items: readonly string[];
    does: string;
    onMove: (items: readonly string[]) => void;
  } = $props();
  let word = $state('');
  let ticked = $state.raw<readonly string[]>([]);
  const shown = $derived(
    items.filter((one) => one.toLowerCase().includes(word.trim().toLowerCase()))
  );
  const chosen = $derived(shown.filter((one) => ticked.includes(one)));
  const every = $derived(shown.length > 0 && chosen.length === shown.length);
</script>

<Card size="sm">
  <CardContent>
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center" justify="between">
        <Heading as="h3" size={4}>{title}</Heading>
        <Text size="sm" tone="muted" role="status">
          {chosen.length ? `${chosen.length} of ${items.length}` : items.length}
        </Text>
      </Stack>
      <SearchInput
        aria-label={`Search in ${title}`}
        size="sm"
        placeholder="Search"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
      <Checkbox
        label="All of them"
        checked={every}
        indeterminate={!every && chosen.length > 0}
        disabled={!shown.length}
        onChange={() => {
          ticked = every ? [] : shown;
        }}
      />
      <Stack
        as="ul"
        aria-label={title}
        gap={2}
        style="margin: 0; padding: 0; list-style: none; block-size: 190px; overflow: auto"
      >
        {#if shown.length}{#each shown as one (one)}
            <li>
              <Checkbox
                label={one}
                checked={ticked.includes(one)}
                onChange={(on) => {
                  ticked = on ? [...ticked, one] : ticked.filter((is) => is !== one);
                }}
              />
            </li>
          {/each}
        {:else}
          <Text as="li" tone="muted" size="sm">Nothing here</Text>
        {/if}
      </Stack>
      <Button
        size="sm"
        disabled={!chosen.length}
        onPress={() => {
          onMove(chosen);
          ticked = [];
        }}
      >
        {does}
      </Button>
    </Stack>
  </CardContent>
</Card>
