<!-- Search, a filter, and an export over a table, with the count of what is left. -->
<script lang="ts">
  import {
    Badge,
    Button,
    DropdownMenu,
    Empty,
    EmptyActions,
    EmptyTitle,
    SearchInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    toast,
  } from '@flowact/ui-svelte';
  import { dayText, euros, ORDERS, TONE } from './orders.ts';

  const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
    value,
    label: value,
  }));
  const FORMATS = [
    { value: 'Excel', label: 'Excel file' },
    { value: 'CSV', label: 'CSV file' },
  ];

  let word = $state('');
  let status = $state<string | null>(null);
  const found = $derived(
    ORDERS.filter(
      (one) =>
        (!status || one.state === status) &&
        `${one.id} ${one.customer}`.toLowerCase().includes(word.trim().toLowerCase())
    )
  );
  const clear = () => {
    word = '';
    status = null;
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={2} align="center" wrap>
    <div style="inline-size: 240px">
      <SearchInput
        aria-label="Search orders"
        placeholder="Order or customer"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
    </div>
    <Select
      aria-label="State"
      items={STATES}
      placeholder="Every state"
      clearable
      value={status}
      onChange={(next) => {
        status = next;
      }}
    />
    <Text tone="muted" size="sm" role="status" style="margin-inline-end: auto">
      {found.length} of {ORDERS.length}
    </Text>
    <DropdownMenu
      align="end"
      items={FORMATS}
      onSelect={(as) => void toast(`${found.length} orders go to ${as}`)}
    >
      {#snippet trigger(props)}
        <Button {...props}>Export</Button>
      {/snippet}
    </DropdownMenu>
  </Stack>
  {#if found.length}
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
          {#each found.slice(0, 7) as one (one.id)}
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
    <Empty>
      <EmptyTitle>No order matches</EmptyTitle>
      <EmptyActions><Button onPress={clear}>Clear the filters</Button></EmptyActions>
    </Empty>
  {/if}
</Stack>
