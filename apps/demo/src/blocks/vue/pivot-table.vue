<!-- Choose what stands down the side, what stands on top, and what is added up. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Field,
  NativeSelect,
  Stack,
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
import { euros, ORDERS } from './orders.ts';

const SIDES = [
  { value: 'customer', label: 'Customer' },
  { value: 'region', label: 'Region' },
  { value: 'state', label: 'State' },
];
const WHAT = [
  { value: 'sum', label: 'Sum' },
  { value: 'count', label: 'Orders' },
];
type Side = 'customer' | 'region' | 'state';

const down = ref<Side>('region');
const over = ref<Side>('state');
const what = ref('sum');
const names = (side: Side) => [...new Set(ORDERS.map((one) => one[side]))].sort();
const value = (row?: string, column?: string) => {
  const list = ORDERS.filter(
    (one) =>
      (!row || one[down.value] === row) && (!column || one[over.value] === column)
  );
  return what.value === 'sum'
    ? list.reduce((sum, one) => sum + one.sum, 0)
    : list.length;
};
const show = (is: number) => (is ? (what.value === 'sum' ? euros(is) : is) : '');
// The two sides change places when one takes what the other has.
const pick = (which: 'down' | 'over', next: Side) => {
  if (which === 'down') {
    if (next === over.value) over.value = down.value;
    down.value = next;
  } else {
    if (next === down.value) down.value = over.value;
    over.value = next;
  }
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="end" wrap>
      <div style="inline-size: 130px">
        <Field label="Down the side">
          <NativeSelect
            :items="SIDES"
            :model-value="down"
            @update:model-value="(next) => pick('down', next as Side)"
          />
        </Field>
      </div>
      <div style="inline-size: 130px">
        <Field label="On top">
          <NativeSelect
            :items="SIDES"
            :model-value="over"
            @update:model-value="(next) => pick('over', next as Side)"
          />
        </Field>
      </div>
      <ToggleGroup
        label="Add up"
        :items="WHAT"
        :model-value="[what]"
        @update:model-value="
          ([next]) => {
            if (next) what = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </Stack>
    <TableScroll label="Orders added up">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>{{ SIDES.find((one) => one.value === down)!.label }}</TableHead>
            <TableHead v-for="name in names(over)" :key="name" align="end">
              {{ name }}
            </TableHead>
            <TableHead align="end">All</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="row in names(down)" :key="row">
            <TableHead scope="row">{{ row }}</TableHead>
            <TableCell v-for="column in names(over)" :key="column" align="end">
              {{ show(value(row, column)) }}
            </TableCell>
            <TableCell align="end">
              <strong>{{ show(value(row)) }}</strong>
            </TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All</TableCell>
            <TableCell v-for="column in names(over)" :key="column" align="end">
              {{ show(value(undefined, column)) }}
            </TableCell>
            <TableCell align="end">{{ show(value()) }}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </TableScroll>
  </Stack>
</template>
