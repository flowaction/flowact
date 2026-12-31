<!-- A page of rows at a time, as many as you like, in the order you choose. -->
<script lang="ts">
  import {
    Button,
    NativeSelect,
    Pagination,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  } from '@flowact/ui-svelte';
  import { dayText, euros, ORDERS } from './orders.ts';

  const SIZES = ['5', '8', '12'].map((value) => ({ value, label: `${value} rows` }));
  const HEADS = [
    { id: 'id', label: 'Order' },
    { id: 'customer', label: 'Customer' },
    { id: 'day', label: 'Day' },
    { id: 'sum', label: 'Sum' },
  ] as const;

  let page = $state(1);
  let size = $state('5');
  let sort = $state.raw<{ by: (typeof HEADS)[number]['id']; down: boolean }>({
    by: 'id',
    down: false,
  });
  const rows = $derived(
    [...ORDERS].sort(
      (a, b) => (a[sort.by] < b[sort.by] ? -1 : 1) * (sort.down ? -1 : 1)
    )
  );
  const from = $derived((page - 1) * Number(size));
</script>

<Stack gap={3}>
  <TableScroll label="Orders">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          {#each HEADS as { id, label } (id)}
            <TableHead
              align={id === 'sum' ? 'end' : 'start'}
              sort={sort.by === id ? (sort.down ? 'descending' : 'ascending') : 'none'}
            >
              <Button
                size="sm"
                variant="ghost"
                onPress={() => {
                  sort = { by: id, down: sort.by === id && !sort.down };
                  page = 1;
                }}
              >
                {label}
              </Button>
            </TableHead>
          {/each}
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each rows.slice(from, from + Number(size)) as one (one.id)}
          <TableRow>
            <TableCell>{one.id}</TableCell>
            <TableCell>{one.customer}</TableCell>
            <TableCell>{dayText(one.day)}</TableCell>
            <TableCell align="end">{euros(one.sum)}</TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Stack direction="row" gap={2} align="center">
      <div style="inline-size: 110px">
        <NativeSelect
          aria-label="Rows on a page"
          size="sm"
          items={SIZES}
          value={size}
          onChange={(next) => {
            const fromBefore = from;
            size = next;
            page = Math.floor(fromBefore / Number(next)) + 1;
          }}
        />
      </div>
      <Text size="sm" tone="muted" role="status">
        {from + 1} to {Math.min(from + Number(size), rows.length)} of {rows.length}
      </Text>
    </Stack>
    <Pagination
      {page}
      onPageChange={(next: number) => {
        page = next;
      }}
      total={rows.length}
      pageSize={Number(size)}
      size="sm"
    />
  </Stack>
</Stack>
