<!-- Choose several people by name or by team, and see who is chosen. -->
<script lang="ts">
  import { Checkbox, SearchInput, Stack, Tag, Text } from '@flowact/ui-svelte';

  const PEOPLE = [
    { name: 'Hana Seo', team: 'Office' },
    { name: 'Clara Mendes', team: 'Office' },
    { name: 'Kenji Arai', team: 'Glass' },
    { name: 'Mei Tanaka', team: 'Glass' },
    { name: 'Ola Berg', team: 'Wood' },
    { name: 'Lena Voss', team: 'Wood' },
  ];
  const TEAMS = [...new Set(PEOPLE.map(({ team }) => team))];

  let chosen = $state.raw<readonly string[]>(['Hana Seo', 'Kenji Arai']);
  let word = $state('');
  const shown = $derived(
    PEOPLE.filter(({ name, team }) =>
      `${name} ${team}`.toLowerCase().includes(word.trim().toLowerCase())
    )
  );
  const put = (names: readonly string[], on: boolean) => {
    chosen = on
      ? [...new Set([...chosen, ...names])]
      : chosen.filter((name) => !names.includes(name));
  };
</script>

<Stack gap={4} style="max-inline-size: 480px; margin-inline: auto">
  <Stack
    direction="row"
    gap={2}
    wrap
    role="group"
    aria-label="Chosen"
    style="min-block-size: 28px"
  >
    {#if chosen.length}{#each chosen as name (name)}
        <Tag label={name} removable onRemove={() => put([name], false)} />
      {/each}
    {:else}
      <Text tone="muted">Nobody yet</Text>
    {/if}
  </Stack>
  <SearchInput
    aria-label="Find people"
    placeholder="Name or team"
    value={word}
    onChange={(next: string) => {
      word = next;
    }}
  />
  {#each TEAMS as team (team)}
    {@const names = shown.filter((one) => one.team === team).map(({ name }) => name)}
    {@const on = names.filter((name) =>
      chosen.includes(name)
    ).length}{#if names.length > 0}
      <Stack gap={2}>
        <Checkbox
          label={`${team}, ${on} of ${names.length}`}
          checked={on === names.length}
          indeterminate={on > 0 && on < names.length}
          onChange={(next) => put(names, next)}
        />
        <Stack gap={2} style="padding-inline-start: 26px">
          {#each names as name (name)}
            <Stack direction="row" gap={2} align="center">
              <Checkbox
                label={name}
                checked={chosen.includes(name)}
                onChange={(next) => put([name], next)}
              />
            </Stack>
          {/each}
        </Stack>
      </Stack>
    {/if}
  {/each}
  {#if !shown.length}
    <Text role="status" tone="muted">Nobody has that name.</Text>
  {/if}
</Stack>
