<!-- One day as a list: what comes next, what is over, and the free time between. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Empty,
    EmptyActions,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Marker,
    Stack,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  interface Entry {
    readonly id: number;
    readonly from: number;
    readonly to: number;
    readonly name: string;
    readonly where: string;
  }
  const DAYS: readonly {
    readonly value: string;
    readonly label: string;
    readonly list: readonly Entry[];
  }[] = [
    {
      value: 'mon',
      label: 'Mon 18',
      list: [
        { id: 1, from: 480, to: 540, name: 'Site walk', where: 'Greenhouse' },
        { id: 2, from: 540, to: 720, name: 'Remove old frames', where: 'West side' },
        { id: 3, from: 840, to: 900, name: 'Call with Porto Glass', where: 'Phone' },
      ],
    },
    {
      value: 'tue',
      label: 'Tue 19',
      list: [
        { id: 4, from: 510, to: 570, name: 'Glass arrives', where: 'Gate' },
        { id: 5, from: 600, to: 660, name: 'Look at the pump', where: 'Cellar' },
        { id: 6, from: 660, to: 720, name: 'Plan the lights', where: 'Office' },
        { id: 7, from: 870, to: 960, name: 'Show Clara the door', where: 'Workshop' },
      ],
    },
    { value: 'wed', label: 'Wed 20', list: [] },
  ];
  const NOW = 630;
  const clock = (minute: number) =>
    `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  const long = (minutes: number) =>
    minutes < 60
      ? `${minutes} minutes`
      : `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;

  let day = $state('tue');
  const { list } = $derived(DAYS.find((one) => one.value === day)!);
</script>

<Stack gap={3} style="max-inline-size: 560px; margin-inline: auto">
  <ToggleGroup
    label="Day"
    items={DAYS.map(({ value, label }) => ({ value, label }))}
    value={[day]}
    onChange={([next]) => {
      if (next) day = next;
    }}
    variant="segmented"
    emptiable={false}
    style="align-self: start"
  />
  {#if list.length}
    <ItemList>
      {#each list as one, i (one.id)}
        {@const free = i ? one.from - list[i - 1]!.to : 0}
        {@const over = day === 'mon' || (day === 'tue' && one.to <= NOW)}
        {@const now = day === 'tue' && one.from <= NOW && one.to > NOW}
        {#if free > 0}
          <li><Marker>{long(free)} free</Marker></li>
        {/if}
        <li>
          <Item size="sm" variant={now ? 'outline' : 'plain'}>
            <Text size="sm" tone="muted" style="inline-size: 90px">
              {clock(one.from)} to {clock(one.to)}
            </Text>
            <ItemContent>
              <ItemTitle style="text-decoration: {over ? 'line-through' : ''}">
                {one.name}
              </ItemTitle>
              <ItemDescription>{one.where}</ItemDescription>
            </ItemContent>
            {#if now || over}
              <ItemActions>
                <Badge size="sm" tone={now ? 'primary' : 'success'}>
                  {now ? 'Now' : 'Over'}
                </Badge>
              </ItemActions>
            {/if}
          </Item>
        </li>
      {/each}
    </ItemList>
  {:else}
    <Empty>
      <EmptyTitle>Nothing on this day</EmptyTitle>
      <EmptyActions>
        <Button
          onPress={() => {
            day = 'tue';
          }}
        >
          Back to today
        </Button>
      </EmptyActions>
    </Empty>
  {/if}
</Stack>
