<!-- Rows in groups, with the sum of each group and of all. -->
<script lang="ts">
  import {
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS } from './orders.ts';

  const BY = [
    { value: 'region', label: 'Region' },
    { value: 'state', label: 'State' },
    { value: 'customer', label: 'Customer' },
  ] as const;
  const total = (list: readonly Order[]) => list.reduce((sum, one) => sum + one.sum, 0);

  let by = $state<'region' | 'state' | 'customer'>('region');
  let late = $state(false);
  const orders = $derived(ORDERS.filter((one) => !late || one.state === 'Late'));
  const groups = $derived(
    [...new Set(orders.map((one) => one[by]))]
      .map((name) => [name, orders.filter((one) => one[by] === name)] as const)
      .sort(([, a], [, b]) => total(b) - total(a))
  );
</script>

<Stack gap={3} style="max-inline-size: 720px; margin-inline: auto">
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <ToggleGroup
      label="Group by"
      size="sm"
      items={BY}
      value={[by]}
      onChange={([next]) => {
        if (next) by = next as typeof by;
      }}
      variant="segmented"
      emptiable={false}
    />
    <Switch
      label="Only late ones"
      checked={late}
      onChange={(next: boolean) => {
        late = next;
      }}
    />
  </Stack>
  <TableScroll label="Orders in groups">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>{BY.find(({ value }) => value === by)!.label}</TableHead>
          <TableHead align="end">Orders</TableHead>
          <TableHead align="end">Middle</TableHead>
          <TableHead align="end">Sum</TableHead>
          <TableHead align="end">Share</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each groups as [name, list] (name)}
          <TableRow>
            <TableCell>{name}</TableCell>
            <TableCell align="end">{list.length}</TableCell>
            <TableCell align="end">{euros(total(list) / list.length)}</TableCell>
            <TableCell align="end">{euros(total(list))}</TableCell>
            <TableCell align="end">
              {Math.round((total(list) / total(orders)) * 100)}%
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>All</TableCell>
          <TableCell align="end">{orders.length}</TableCell>
          <TableCell align="end">{euros(total(orders) / orders.length)}</TableCell>
          <TableCell align="end">{euros(total(orders))}</TableCell>
          <TableCell align="end">100%</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  </TableScroll>
</Stack>
