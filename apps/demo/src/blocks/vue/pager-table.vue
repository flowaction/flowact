<!-- A page of rows at a time, as many as you like, in the order you choose. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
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
} from '@flowact/ui-vue';
import { dayText, euros, ORDERS } from './orders.ts';

const SIZES = ['5', '8', '12'].map((value) => ({ value, label: `${value} rows` }));
const HEADS = [
  { id: 'id', label: 'Order' },
  { id: 'customer', label: 'Customer' },
  { id: 'day', label: 'Day' },
  { id: 'sum', label: 'Sum' },
] as const;

const page = ref(1);
const size = ref('5');
const sort = shallowRef<{ by: (typeof HEADS)[number]['id']; down: boolean }>({
  by: 'id',
  down: false,
});
const rows = computed(() =>
  [...ORDERS].sort(
    (a, b) =>
      (a[sort.value.by] < b[sort.value.by] ? -1 : 1) * (sort.value.down ? -1 : 1)
  )
);
const from = computed(() => (page.value - 1) * Number(size.value));
</script>

<template>
  <Stack :gap="3">
    <TableScroll label="Orders">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead
              v-for="{ id, label } in HEADS"
              :key="id"
              :align="id === 'sum' ? 'end' : 'start'"
              :sort="sort.by === id ? (sort.down ? 'descending' : 'ascending') : 'none'"
            >
              <Button
                size="sm"
                variant="ghost"
                @press="
                  sort = { by: id, down: sort.by === id && !sort.down };
                  page = 1;
                "
              >
                {{ label }}
              </Button>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="one in rows.slice(from, from + Number(size))" :key="one.id">
            <TableCell>{{ one.id }}</TableCell>
            <TableCell>{{ one.customer }}</TableCell>
            <TableCell>{{ dayText(one.day) }}</TableCell>
            <TableCell align="end">{{ euros(one.sum) }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Stack direction="row" :gap="2" align="center">
        <div style="inline-size: 110px">
          <NativeSelect
            aria-label="Rows on a page"
            size="sm"
            :items="SIZES"
            :model-value="size"
            @update:model-value="
              (next) => {
                const fromBefore = from;
                size = next;
                page = Math.floor(fromBefore / Number(next)) + 1;
              }
            "
          />
        </div>
        <Text size="sm" tone="muted" role="status">
          {{ from + 1 }} to {{ Math.min(from + Number(size), rows.length) }} of
          {{ rows.length }}
        </Text>
      </Stack>
      <Pagination
        v-model:page="page"
        :total="rows.length"
        :page-size="Number(size)"
        size="sm"
      />
    </Stack>
  </Stack>
</template>
