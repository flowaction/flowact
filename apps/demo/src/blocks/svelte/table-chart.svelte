<!-- Tick rows, and they are the bars above the table. -->
<script lang="ts">
  import { bar } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Checkbox,
    Empty,
    EmptyTitle,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS } from './orders.ts';

  const X = [{ field: 'id' as const }];
  const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum)) }];
  const SERIES = [
    bar<Order>({ value: 'sum', label: 'Sum', radius: 3, labels: (sum) => euros(sum) }),
  ];
  const ROWS = ORDERS.slice(0, 7);

  let ids = $state.raw<readonly string[]>(['A-2041', 'A-2043', 'A-2044', 'A-2046']);
  const shown = $derived(ROWS.filter(({ id }) => ids.includes(id)));
</script>

<Stack gap={4}>
  {#if shown.length}
    <Plot
      dataset={shown}
      label="Sum of the chosen orders"
      x={X}
      y={Y}
      series={SERIES}
      legend={false}
    />
  {:else}
    <Empty><EmptyTitle>Tick a row to see it here</EmptyTitle></Empty>
  {/if}
  <TableScroll label="Orders">
    <Table size="sm" style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>
            <Checkbox
              aria-label="All orders"
              checked={shown.length === ROWS.length}
              indeterminate={shown.length > 0 && shown.length < ROWS.length}
              onChange={(on) => {
                ids = on ? ROWS.map(({ id }) => id) : [];
              }}
            />
          </TableHead>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Region</TableHead>
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each ROWS as one (one.id)}
          <TableRow data-selected={ids.includes(one.id) || undefined}>
            <TableCell>
              <Checkbox
                aria-label={`Order ${one.id}`}
                checked={ids.includes(one.id)}
                onChange={(on) => {
                  ids = on ? [...ids, one.id] : ids.filter((id) => id !== one.id);
                }}
              />
            </TableCell>
            <TableCell>{one.id}</TableCell>
            <TableCell>{one.customer}</TableCell>
            <TableCell>{one.region}</TableCell>
            <TableCell align="end">{euros(one.sum)}</TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
