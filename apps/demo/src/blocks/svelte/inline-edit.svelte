<!-- Change cells in place. A bar counts what is not saved yet, and saves or drops all of it. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { createStore } from '@flowact/data';
  import { Grid } from '@flowact/svelte';
  import type { ColumnDef } from '@flowact/grid';
  import { Badge, Button, Stack, Text, toast } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS } from './orders.ts';

  const columns: ColumnDef<Order>[] = [
    { id: 'id', header: 'Order', width: 100, value: (one) => one.id },
    {
      id: 'customer',
      header: 'Customer',
      width: 220,
      value: (one) => one.customer,
      set: (one, name) => ({ ...one, customer: String(name) }),
    },
    { id: 'region', header: 'Region', width: 140, value: (one) => one.region },
    {
      id: 'sum',
      header: 'Sum',
      width: 140,
      align: 'end',
      type: 'number',
      value: (one) => one.sum,
      set: (one, sum) => ({ ...one, sum: Number(sum) }),
      format: (sum) => euros(Number(sum)),
    },
  ];

  let saved = $state.raw<readonly Order[]>(ORDERS);
  const store = createStore<Order>({
    getId: (one) => one.id,
    records: ORDERS,
    historyLimit: 100,
  });
  let version = $state(0);
  onMount(() =>
    store.subscribe(() => {
      version++;
    })
  );
  // The store as it is now: what reads it here is drawn again when it changes.
  const live = () => (void version, store);
  const changed = $derived(
    saved.filter((one) => {
      const now = live().get(one.id)!;
      return now.customer !== one.customer || now.sum !== one.sum;
    })
  );
  const save = () => {
    const changedBefore = changed;
    saved = store.ids().map((id) => store.get(id)!);
    toast.success(
      `${changedBefore.length} ${changedBefore.length === 1 ? 'order' : 'orders'} saved`
    );
  };
  const drop = () =>
    store.transact((draft) =>
      changed.forEach(({ id, customer, sum }) => draft.update(id, { customer, sum }))
    );
</script>

<Stack gap={3} style="max-inline-size: 610px; margin-inline: auto">
  <div style="height: 320px">
    <Grid source={store} {columns} rowHeight={38} label="Orders" />
  </div>
  <Stack
    direction="row"
    gap={2}
    align="center"
    justify="between"
    wrap
    style="min-block-size: 40px"
  >
    <Text role="status">
      {#if changed.length}
        <Badge tone="warning">{changed.length}</Badge> not saved: {changed
          .slice(0, 3)
          .map(({ id }) => id)
          .join(', ')}{changed.length > 3 ? ' and more' : ''}{:else}Double-click a
        customer or a sum to change it.{/if}
    </Text>
    <Stack direction="row" gap={2}>
      <Button disabled={!changed.length} onPress={drop}>Drop</Button>
      <Button variant="primary" disabled={!changed.length} onPress={save}>Save</Button>
    </Stack>
  </Stack>
</Stack>
