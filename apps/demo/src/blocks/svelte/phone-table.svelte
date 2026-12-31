<!-- The same orders as a table where there is room, and as cards where there is none. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Badge,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { dayText, euros, ORDERS, TONE } from './orders.ts';

  const WAYS = [
    { value: 'auto', label: 'By the room' },
    { value: 'cards', label: 'Cards' },
    { value: 'table', label: 'Table' },
  ];
  const ROWS = ORDERS.slice(0, 5);

  let way = $state('auto');
  let wide = $state(true);
  let box = $state<HTMLDivElement>();
  // The room of the block decides, not the window: it may stand in a narrow column.
  onMount(() => {
    const look = new ResizeObserver(([entry]) => {
      wide = entry!.contentRect.width >= 560;
    });
    look.observe(box!);
    return () => look.disconnect();
  });
</script>

<div bind:this={box}>
  <Stack gap={3}>
    <ToggleGroup
      label="Show as"
      size="sm"
      items={WAYS}
      value={[way]}
      onChange={([next]) => {
        if (next) way = next;
      }}
      variant="segmented"
      emptiable={false}
      style="align-self: start"
    />
    {#if way === 'table' || (way === 'auto' && wide)}
      <TableScroll label="Orders">
        <Table style="white-space: nowrap">
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Day</TableHead>
              <TableHead>State</TableHead>
              <TableHead align="end">Sum</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each ROWS as one (one.id)}
              <TableRow>
                <TableCell>{one.id}</TableCell>
                <TableCell>{one.customer}</TableCell>
                <TableCell>{dayText(one.day)}</TableCell>
                <TableCell>
                  <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
                </TableCell>
                <TableCell align="end">{euros(one.sum)}</TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </TableScroll>
    {:else}
      <ItemList style="display: grid; gap: 8px">
        {#each ROWS as one (one.id)}
          <li>
            <Item variant="outline" size="sm">
              <ItemContent>
                <ItemTitle>{one.customer}</ItemTitle>
                <ItemDescription>{one.id}, {dayText(one.day)}</ItemDescription>
              </ItemContent>
              <ItemActions style="flex-direction: column; align-items: end; gap: 4px">
                <Text weight="medium">{euros(one.sum)}</Text>
                <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
              </ItemActions>
            </Item>
          </li>
        {/each}
      </ItemList>
    {/if}
  </Stack>
</div>
