<!-- Press a bar, or choose it from the list, and read the orders it is made of. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { bar, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Badge,
  Column,
  Columns,
  Heading,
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
import { euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'] as const;
interface Part {
  readonly state: string;
  readonly sum: number;
}
const PARTS: readonly Part[] = STATES.map((state) => ({
  state,
  sum: ORDERS.filter((one) => one.state === state).reduce(
    (all, one) => all + one.sum,
    0
  ),
}));
const series = [bar<Part>({ value: 'sum', label: 'Sum', radius: 4 })];
const X = [{ field: 'state' as const }];
const Y = [{ size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const tooltip = plotTooltip();

const status = ref('Late');
const press = ({ index }: { index: number }) => {
  status.value = PARTS[index]!.state;
};
const rows = computed(() => ORDERS.filter((one) => one.state === status.value));
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Stack :gap="3">
        <ToggleGroup
          label="State"
          size="sm"
          :items="STATES.map((value) => ({ value, label: value }))"
          :model-value="[status]"
          @update:model-value="
            ([next]) => {
              if (next) status = next;
            }
          "
          variant="segmented"
          :emptiable="false"
        />
        <Plot
          :dataset="PARTS"
          label="Orders by state"
          :x="X"
          :y="Y"
          :series="series"
          :legend="false"
          :tooltip="tooltip"
          @press="press"
        />
      </Stack>
    </Column>
    <Column>
      <Stack :gap="3">
        <Stack direction="row" :gap="2" align="center">
          <Heading as="h3" :size="4">{{ status }}</Heading>
          <Badge size="sm" :tone="TONE[status as keyof typeof TONE]">
            {{ rows.length }}
          </Badge>
          <Text tone="muted" size="sm" style="margin-inline-start: auto" role="status">
            {{ euros(rows.reduce((all, one) => all + one.sum, 0)) }}
          </Text>
        </Stack>
        <TableScroll :label="`Orders, ${status}`">
          <Table size="sm" style="white-space: nowrap">
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead align="end">Sum</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="one in rows.slice(0, 7)" :key="one.id">
                <TableCell>{{ one.id }}</TableCell>
                <TableCell>{{ one.customer }}</TableCell>
                <TableCell align="end">{{ euros(one.sum) }}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableScroll>
      </Stack>
    </Column>
  </Columns>
</template>
