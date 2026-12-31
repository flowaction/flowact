<!-- The shape of a page while its data is on the way, in the places the data will take. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Skeleton,
    Stack,
    Stat,
    StatLabel,
    StatValue,
  } from '@flowact/ui-svelte';

  const NUMBERS = [
    ['Tasks', '42'],
    ['Late', '3'],
    ['People', '5'],
  ];
  const TASKS = [
    ['Install the glass', 'Kenji Arai', 'Jan 28'],
    ['Connect the heating', 'Ruth Okafor', 'Jan 26'],
    ['Hang the lights', 'Ines Moreau', 'Feb 2'],
  ] as const;

  let here = $state(false);
  $effect(() => {
    if (here) return;
    const timer = setTimeout(() => {
      here = true;
    }, 2500);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={5} role="region" aria-label="Project" aria-busy={!here}>
  <Columns columns={3} gap={4}>
    {#each NUMBERS as [label, value] (label)}
      <Stat>
        <StatLabel>{label}</StatLabel>
        <StatValue>
          {#if here}{value}{:else}
            <Skeleton style="inline-size: 56px" />
          {/if}
        </StatValue>
      </Stat>
    {/each}
  </Columns>
  <ItemList divided>
    {#each TASKS as [name, who, end] (name)}
      <li>
        <Item size="sm">
          <ItemMedia>
            {#if here}
              <Avatar name={who} size="md" decorative />
            {:else}
              <Skeleton shape="circle" />
            {/if}
          </ItemMedia>
          <ItemContent>
            {#if here}
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription>{who}</ItemDescription>
            {:else}
              <Stack gap={2}>
                <Skeleton style="inline-size: 55%" />
                <Skeleton style="inline-size: 30%" />
              </Stack>
            {/if}
          </ItemContent>
          <ItemActions>
            {#if here}{end}{:else}
              <Skeleton style="inline-size: 44px" />
            {/if}
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
  <Stack direction="row">
    <Button
      disabled={!here}
      onPress={() => {
        here = false;
      }}
    >
      Load it again
    </Button>
  </Stack>
</Stack>
