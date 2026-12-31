<!-- Search, a filter, and an export over a table, with the count of what is left. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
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
} from '@flowact/ui-vue';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
  value,
  label: value,
}));
const FORMATS = [
  { value: 'Excel', label: 'Excel file' },
  { value: 'CSV', label: 'CSV file' },
];

const word = ref('');
const status = ref<string | null>(null);
const found = computed(() =>
  ORDERS.filter(
    (one) =>
      (!status.value || one.state === status.value) &&
      `${one.id} ${one.customer}`
        .toLowerCase()
        .includes(word.value.trim().toLowerCase())
  )
);
const clear = () => {
  word.value = '';
  status.value = null;
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" align="center" wrap>
      <div style="inline-size: 240px">
        <SearchInput
          aria-label="Search orders"
          placeholder="Order or customer"
          v-model="word"
        />
      </div>
      <Select
        aria-label="State"
        :items="STATES"
        placeholder="Every state"
        clearable
        v-model="status"
      />
      <Text tone="muted" size="sm" role="status" style="margin-inline-end: auto">
        {{ found.length }} of {{ ORDERS.length }}
      </Text>
      <DropdownMenu
        align="end"
        :items="FORMATS"
        @select="(as) => void toast(`${found.length} orders go to ${as}`)"
      >
        <template #trigger="props"><Button v-bind="props">Export</Button></template>
      </DropdownMenu>
    </Stack>
    <TableScroll v-if="found.length" label="Orders">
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
          <TableRow v-for="one in found.slice(0, 7)" :key="one.id">
            <TableCell>{{ one.id }}</TableCell>
            <TableCell>{{ one.customer }}</TableCell>
            <TableCell>{{ dayText(one.day) }}</TableCell>
            <TableCell>
              <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            </TableCell>
            <TableCell align="end">{{ euros(one.sum) }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Empty v-else>
      <EmptyTitle>No order matches</EmptyTitle>
      <EmptyActions><Button @press="clear">Clear the filters</Button></EmptyActions>
    </Empty>
  </Stack>
</template>
