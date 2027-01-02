<!-- Shows, hides, and orders the columns of a grid. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { createStore } from '@flowact/data';
import { Grid } from '@flowact/vue';
import type { ColumnDef } from '@flowact/grid';
import { Button, Checkbox, IconButton, Popover, Stack } from '@flowact/ui-vue';
import { dayText, euros, type Order, ORDERS } from './orders.ts';

const store = createStore<Order>({ getId: (one) => one.id, records: ORDERS });
const ALL: readonly ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', width: 170, value: (one) => one.id },
  { id: 'customer', header: 'Customer', width: 280, value: (one) => one.customer },
  {
    id: 'day',
    header: 'Day',
    width: 170,
    value: (one) => one.day,
    format: (day) => dayText(String(day)),
  },
  { id: 'state', header: 'State', width: 170, value: (one) => one.state },
  { id: 'region', header: 'Region', width: 170, value: (one) => one.region },
  {
    id: 'sum',
    header: 'Sum',
    width: 170,
    align: 'end',
    value: (one) => one.sum,
    format: (sum) => euros(Number(sum)),
  },
];
const FIRST = ALL.map(({ id, header }) => ({
  id,
  header: String(header),
  on: id !== 'region',
}));

const list = shallowRef(FIRST);
const columns = computed(() =>
  list.value.filter(({ on }) => on).map(({ id }) => ALL.find((one) => one.id === id)!)
);
const move = (i: number, by: number) => {
  list.value = list.value.map((one, at) =>
    at === i ? list.value[i + by]! : at === i + by ? list.value[i]! : one
  );
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" justify="end">
      <Popover title="Columns" align="end">
        <template #trigger="props">
          <Button v-bind="props">
            Columns, {{ columns.length }} of {{ ALL.length }}
          </Button>
        </template>
        <template #default>
          <Stack :gap="1">
            <Stack
              v-for="({ id, header, on }, i) in list"
              :key="id"
              direction="row"
              align="center"
              :gap="1"
            >
              <div style="flex: 1; min-inline-size: 150px">
                <Checkbox
                  :label="header"
                  :model-value="on"
                  :disabled="on && columns.length === 1"
                  @update:model-value="
                    (next) => {
                      list = list.map((one) =>
                        one.id === id ? { ...one, on: next } : one
                      );
                    }
                  "
                />
              </div>
              <IconButton
                size="sm"
                variant="ghost"
                :label="`${header} earlier`"
                :disabled="i === 0"
                @press="move(i, -1)"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M6 15l6-6 6 6" />
                </svg>
              </IconButton>
              <IconButton
                size="sm"
                variant="ghost"
                :label="`${header} later`"
                :disabled="i === list.length - 1"
                @press="move(i, 1)"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </IconButton>
            </Stack>
            <Button variant="ghost" @press="list = FIRST">
              Back to the first order
            </Button>
          </Stack>
        </template>
      </Popover>
    </Stack>
    <div style="height: 300px">
      <Grid
        :source="store"
        :columns="columns"
        :row-height="36"
        locale="en-US"
        label="Orders"
      />
    </div>
  </Stack>
</template>
