<!-- Rows that were changed and not saved: which, what was there before, and a bar to end it. -->
<script lang="ts">
  import {
    Button,
    NumberInput,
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
  import { euros, ORDERS } from './orders.ts';

  const FIRST: Readonly<Record<string, number>> = Object.fromEntries(
    ORDERS.slice(0, 5).map(({ id, sum }) => [id, sum])
  );

  let saved = $state.raw(FIRST);
  let sums = $state.raw(FIRST);
  const changed = $derived(Object.keys(saved).filter((id) => sums[id] !== saved[id]));
</script>

<Stack gap={3} style="max-inline-size: 720px; margin-inline: auto">
  <TableScroll label="Orders">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Sum in euros</TableHead>
          <TableHead>Before</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each ORDERS.slice(0, 5) as { id, customer } (id)}
          {@const on = changed.includes(id)}
          <TableRow data-selected={on || undefined}>
            <TableCell>{id}</TableCell>
            <TableCell>{customer}</TableCell>
            <TableCell>
              <div style="inline-size: 110px">
                <NumberInput
                  size="sm"
                  aria-label={`Sum of ${id}`}
                  min={0}
                  value={sums[id]!}
                  onChange={(next) => {
                    sums = { ...sums, [id]: next ?? 0 };
                  }}
                />
              </div>
            </TableCell>
            <TableCell>
              {#if on}
                <Stack direction="row" gap={2} align="center">
                  <Text as="s" tone="muted">{euros(saved[id]!)}</Text>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Undo ${id}`}
                    onPress={() => {
                      sums = { ...sums, [id]: saved[id]! };
                    }}
                  >
                    Undo
                  </Button>
                </Stack>
              {/if}
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
  <Stack
    direction="row"
    gap={2}
    align="center"
    wrap
    role="region"
    aria-label="Changes"
    style="padding: 10px; border-radius: 8px; background: var(--fs-item-active-bg)"
  >
    <Text role="status" style="margin-inline-end: auto">
      {changed.length
        ? `${changed.length} ${changed.length === 1 ? 'row' : 'rows'} not saved`
        : 'All saved'}
    </Text>
    <Button
      size="sm"
      variant="ghost"
      disabled={!changed.length}
      onPress={() => {
        sums = saved;
      }}
    >
      Undo all
    </Button>
    <Button
      size="sm"
      variant="primary"
      disabled={!changed.length}
      onPress={() => {
        saved = sums;
      }}
    >
      Save
    </Button>
  </Stack>
</Stack>
