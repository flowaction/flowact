<!-- Rows in groups, with the sum of each group and of all. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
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
} from '@flowact/ui-vue';
import { euros, type Order, ORDERS } from './orders.ts';

const BY = [
  { value: 'region', label: 'Region' },
  { value: 'state', label: 'State' },
  { value: 'customer', label: 'Customer' },
] as const;
const total = (list: readonly Order[]) => list.reduce((sum, one) => sum + one.sum, 0);

const by = ref<'region' | 'state' | 'customer'>('region');
const late = ref(false);
const orders = computed(() =>
  ORDERS.filter((one) => !late.value || one.state === 'Late')
);
const groups = computed(() =>
  [...new Set(orders.value.map((one) => one[by.value]))]
    .map(
      (name) => [name, orders.value.filter((one) => one[by.value] === name)] as const
    )
    .sort(([, a], [, b]) => total(b) - total(a))
);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 720px; margin-inline: auto">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <ToggleGroup
        label="Group by"
        size="sm"
        :items="BY"
        :model-value="[by]"
        @update:model-value="
          ([next]) => {
            if (next) by = next as typeof by;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
      <Switch label="Only late ones" v-model="late" />
    </Stack>
    <TableScroll label="Orders in groups">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>{{ BY.find(({ value }) => value === by)!.label }}</TableHead>
            <TableHead align="end">Orders</TableHead>
            <TableHead align="end">Middle</TableHead>
            <TableHead align="end">Sum</TableHead>
            <TableHead align="end">Share</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="[name, list] in groups" :key="name">
            <TableCell>{{ name }}</TableCell>
            <TableCell align="end">{{ list.length }}</TableCell>
            <TableCell align="end">{{ euros(total(list) / list.length) }}</TableCell>
            <TableCell align="end">{{ euros(total(list)) }}</TableCell>
            <TableCell align="end">
              {{ Math.round((total(list) / total(orders)) * 100) }}%
            </TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All</TableCell>
            <TableCell align="end">{{ orders.length }}</TableCell>
            <TableCell align="end">
              {{ euros(total(orders) / orders.length) }}
            </TableCell>
            <TableCell align="end">{{ euros(total(orders)) }}</TableCell>
            <TableCell align="end">100%</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </TableScroll>
  </Stack>
</template>
