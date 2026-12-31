<!-- Change cells in place. A bar counts what is not saved yet, and saves or drops all of it. -->
<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import { createStore } from '@flowact/data';
import { Grid } from '@flowact/vue';
import type { ColumnDef } from '@flowact/grid';
import { Badge, Button, Stack, Text, toast } from '@flowact/ui-vue';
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

const saved = shallowRef<readonly Order[]>(ORDERS);
const store = createStore<Order>({
  getId: (one) => one.id,
  records: ORDERS,
  historyLimit: 100,
});
const version = ref(0);
onUnmounted(
  store.subscribe(() => {
    version.value++;
  })
);
// The store as it is now: what reads it here is drawn again when it changes.
const live = () => (void version.value, store);
const changed = computed(() =>
  saved.value.filter((one) => {
    const now = live().get(one.id)!;
    return now.customer !== one.customer || now.sum !== one.sum;
  })
);
const save = () => {
  const changedBefore = changed.value;
  saved.value = store.ids().map((id) => store.get(id)!);
  toast.success(
    `${changedBefore.length} ${changedBefore.length === 1 ? 'order' : 'orders'} saved`
  );
};
const drop = () =>
  store.transact((draft) =>
    changed.value.forEach(({ id, customer, sum }) =>
      draft.update(id, { customer, sum })
    )
  );
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 610px; margin-inline: auto">
    <div style="height: 320px">
      <Grid :source="store" :columns="columns" :row-height="38" label="Orders" />
    </div>
    <Stack
      direction="row"
      :gap="2"
      align="center"
      justify="between"
      wrap
      style="min-block-size: 40px"
    >
      <Text role="status">
        <template v-if="changed.length">
          <Badge tone="warning">{{ changed.length }}</Badge>
          not saved:
          {{
            changed
              .slice(0, 3)
              .map(({ id }) => id)
              .join(', ')
          }}{{ changed.length > 3 ? ' and more' : '' }}
        </template>
        <template v-else>Double-click a customer or a sum to change it.</template>
      </Text>
      <Stack direction="row" :gap="2">
        <Button :disabled="!changed.length" @press="drop">Drop</Button>
        <Button variant="primary" :disabled="!changed.length" @press="save">
          Save
        </Button>
      </Stack>
    </Stack>
  </Stack>
</template>
