<!-- Tick rows, and they are the bars above the table. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { bar } from '@flowact/chart';
import { Plot } from '@flowact/vue';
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
} from '@flowact/ui-vue';
import { euros, type Order, ORDERS } from './orders.ts';

const X = [{ field: 'id' as const }];
const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const SERIES = [
  bar<Order>({ value: 'sum', label: 'Sum', radius: 3, labels: (sum) => euros(sum) }),
];
const ROWS = ORDERS.slice(0, 7);

const ids = shallowRef<readonly string[]>(['A-2041', 'A-2043', 'A-2044', 'A-2046']);
const shown = computed(() => ROWS.filter(({ id }) => ids.value.includes(id)));
</script>

<template>
  <Stack :gap="4">
    <Plot
      v-if="shown.length"
      :dataset="shown"
      label="Sum of the chosen orders"
      :x="X"
      :y="Y"
      :series="SERIES"
      :legend="false"
    />
    <Empty v-else><EmptyTitle>Tick a row to see it here</EmptyTitle></Empty>
    <TableScroll label="Orders">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label="All orders"
                :model-value="shown.length === ROWS.length"
                :indeterminate="shown.length > 0 && shown.length < ROWS.length"
                @update:model-value="
                  (on) => {
                    ids = on ? ROWS.map(({ id }) => id) : [];
                  }
                "
              />
            </TableHead>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Region</TableHead>
            <TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="one in ROWS"
            :key="one.id"
            :data-selected="ids.includes(one.id) || undefined"
          >
            <TableCell>
              <Checkbox
                :aria-label="`Order ${one.id}`"
                :model-value="ids.includes(one.id)"
                @update:model-value="
                  (on) => {
                    ids = on ? [...ids, one.id] : ids.filter((id) => id !== one.id);
                  }
                "
              />
            </TableCell>
            <TableCell>{{ one.id }}</TableCell>
            <TableCell>{{ one.customer }}</TableCell>
            <TableCell>{{ one.region }}</TableCell>
            <TableCell align="end">{{ euros(one.sum) }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
