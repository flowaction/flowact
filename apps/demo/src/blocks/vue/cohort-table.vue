<!-- Of the customers who came in a month, how many are still here later. The darker the cell, the more stayed. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';

const GROUPS = [
  { month: 'August', new: 120, left: [81, 70, 64, 61, 59] },
  { month: 'September', new: 146, left: [84, 72, 67, 63] },
  { month: 'October', new: 98, left: [77, 61, 55] },
  { month: 'November', new: 164, left: [88, 79] },
  { month: 'December', new: 152, left: [90] },
];
const AS = [
  { value: 'share', label: 'Percent' },
  { value: 'people', label: 'People' },
];
const MONTHS = [1, 2, 3, 4, 5];

const unit = ref('share');
const mean = (i: number) => {
  const known = GROUPS.filter(({ left }) => left[i] !== undefined);
  const people = known.reduce((sum, one) => sum + one.new, 0);
  return known.reduce((sum, one) => sum + one.left[i]! * one.new, 0) / people;
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text tone="muted" size="sm">
        After one month, {{ Math.round(mean(0)) }}% of the customers are still here.
        After five, {{ Math.round(mean(4)) }}%.
      </Text>
      <ToggleGroup
        label="Show as"
        size="sm"
        :items="AS"
        :model-value="[unit]"
        @update:model-value="
          ([next]) => {
            if (next) unit = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </Stack>
    <TableScroll label="Customers who stay">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Came in</TableHead>
            <TableHead align="end">New</TableHead>
            <TableHead v-for="n in MONTHS" :key="n" align="center">
              {{ n === 1 ? '1 month' : `${n} months` }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="one in GROUPS" :key="one.month">
            <TableCell>{{ one.month }}</TableCell>
            <TableCell align="end">{{ one.new }}</TableCell>
            <TableCell
              v-for="(n, i) in MONTHS"
              :key="n"
              align="center"
              :style="{
                background:
                  one.left[i] === undefined
                    ? undefined
                    : `color-mix(in oklab, var(--fs-primary) ${Math.round((one.left[i] - 45) * 0.9)}%, transparent)`,
              }"
            >
              {{
                one.left[i] === undefined
                  ? ''
                  : unit === 'share'
                    ? `${one.left[i]}%`
                    : Math.round((one.left[i] / 100) * one.new)
              }}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
