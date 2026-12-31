<script lang="ts">
  import { Heading, Kbd, KbdGroup, SearchInput, Stack, Text } from '@flowact/ui-svelte';

  const GROUPS = [
    {
      name: 'Everywhere',
      keys: [
        ['Search', ['Ctrl', 'K']],
        ['This list', ['?']],
        ['Undo', ['Ctrl', 'Z']],
      ],
    },
    {
      name: 'In the plan',
      keys: [
        ['Add a task', ['N']],
        ['Come back to today', ['T']],
        ['Move a day later', ['Alt', 'Right']],
        ['Make it a day longer', ['Alt', 'Shift', 'Right']],
      ],
    },
    {
      name: 'In a table',
      keys: [
        ['Change the cell', ['Enter']],
        ['Choose the row', ['Space']],
        ['Copy', ['Ctrl', 'C']],
      ],
    },
  ] as const;

  let word = $state('');
  const found = $derived(
    GROUPS.map(({ name, keys }) => ({
      name,
      keys: keys.filter(([what, press]) =>
        [what, ...press].join(' ').toLowerCase().includes(word.trim().toLowerCase())
      ),
    })).filter(({ keys }) => keys.length)
  );
</script>

<Stack gap={5}>
  <SearchInput
    aria-label="Search shortcuts"
    placeholder="Undo, or Ctrl"
    value={word}
    onChange={(next: string) => {
      word = next;
    }}
  />
  {#each found as { name, keys } (name)}
    <Stack gap={2}>
      <Heading as="h3" size={4}>{name}</Heading>
      <Stack as="ul" gap={2} style="margin: 0; padding: 0; list-style: none">
        {#each keys as [what, press] (what)}
          <Stack as="li" direction="row" gap={3} align="center" justify="between">
            <Text>{what}</Text>
            <KbdGroup>
              {#each press as key (key)}
                <Kbd>{key}</Kbd>
              {/each}
            </KbdGroup>
          </Stack>
        {/each}
      </Stack>
    </Stack>
  {/each}
  {#if !found.length}
    <Text tone="muted" role="status">No shortcut for that yet.</Text>
  {/if}
</Stack>
