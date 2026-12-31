<!-- A search that finds nothing, and three ways on: another spelling, fewer filters, or make it. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    SearchInput,
    Stack,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const THINGS = [
    { name: 'Greenhouse retrofit', kind: 'Project' },
    { name: 'Glass, 120 x 80', kind: 'Part' },
    { name: 'Install the glass', kind: 'Task' },
    { name: 'Porto Glass', kind: 'Company' },
    { name: 'Pump, 40 W', kind: 'Part' },
  ];
  const KINDS = ['All', 'Project', 'Task', 'Part'].map((value) => ({
    value,
    label: value,
  }));
  /** How many letters have to change to get from `a` to `b`. */
  function far(a: string, b: string) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++)
      row = row.reduce<number[]>(
        (next, up, j) => (
          next.push(
            j
              ? Math.min(
                  up + 1,
                  next[j - 1]! + 1,
                  row[j - 1]! + Number(a[i - 1] !== b[j - 1])
                )
              : i
          ),
          next
        ),
        []
      );
    return row[b.length]!;
  }
  const WORDS = [
    ...new Set(
      THINGS.flatMap(({ name }) => name.toLowerCase().match(/[a-z]{3,}/g) ?? [])
    ),
  ];

  let word = $state('gluss');
  let kind = $state('Task');
  let made = $state.raw<readonly { name: string; kind: string }[]>([]);
  const look = $derived(word.trim().toLowerCase());
  const fits = $derived(
    [...THINGS, ...made].filter(({ name }) => name.toLowerCase().includes(look))
  );
  const found = $derived(fits.filter((one) => kind === 'All' || one.kind === kind));
  const near = $derived(
    WORDS.map((is) => [far(look, is), is] as const).sort((a, b) => a[0] - b[0])[0]!
  );
</script>

<Stack gap={4} style="max-inline-size: 560px; margin-inline: auto">
  <SearchInput
    aria-label="Search everything"
    value={word}
    onChange={(next: string) => {
      word = next;
    }}
  />
  <ToggleGroup
    label="Kind"
    size="sm"
    items={KINDS}
    value={[kind]}
    onChange={([next]) => {
      if (next) kind = next;
    }}
    variant="segmented"
    emptiable={false}
    style="align-self: start"
  />
  {#if found.length}
    <ItemList divided aria-label="Found">
      {#each found as { name, kind: is } (name)}
        <li>
          <Item size="sm">
            <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
            <ItemActions><Badge size="sm">{is}</Badge></ItemActions>
          </Item>
        </li>
      {/each}
    </ItemList>
  {:else}
    <Empty style="margin-inline: auto">
      <EmptyTitle>Nothing for {word}</EmptyTitle>
      <EmptyDescription>
        {fits.length
          ? `There ${fits.length === 1 ? 'is one' : `are ${fits.length}`} among the other kinds.`
          : 'Look at the spelling, or make it.'}
      </EmptyDescription>
      <EmptyActions style="flex-wrap: wrap; justify-content: center">
        {#if fits.length > 0}
          <Button
            onPress={() => {
              kind = 'All';
            }}
          >
            Search all kinds
          </Button>
        {/if}
        {#if !fits.length && near[0] <= 2}
          <Button
            variant="primary"
            onPress={() => {
              word = near[1];
            }}
          >
            Search for {near[1]}
          </Button>
        {/if}
        <Button
          onPress={() => {
            made = [...made, { name: word.trim(), kind: 'Task' }];
            kind = 'Task';
          }}
        >
          Make a task {word}
        </Button>
      </EmptyActions>
    </Empty>
  {/if}
</Stack>
