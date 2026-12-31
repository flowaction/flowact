<!-- The same orders as a table where there is room, and as cards where there is none. -->
<script setup lang="ts">
import { ref, useTemplateRef, watchEffect } from 'vue';
import {
  Badge,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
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
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const WAYS = [
  { value: 'auto', label: 'By the room' },
  { value: 'cards', label: 'Cards' },
  { value: 'table', label: 'Table' },
];
const ROWS = ORDERS.slice(0, 5);

const way = ref('auto');
const wide = ref(true);
const box = useTemplateRef<HTMLDivElement>('box');
// The room of the block decides, not the window: it may stand in a narrow column.
watchEffect(
  (onCleanup) => {
    const look = new ResizeObserver(([entry]) => {
      wide.value = entry!.contentRect.width >= 560;
    });
    look.observe(box.value!);
    onCleanup(() => look.disconnect());
  },
  { flush: 'post' }
);
</script>

<template>
  <div ref="box">
    <Stack :gap="3">
      <ToggleGroup
        label="Show as"
        size="sm"
        :items="WAYS"
        :model-value="[way]"
        @update:model-value="
          ([next]) => {
            if (next) way = next;
          }
        "
        variant="segmented"
        :emptiable="false"
        style="align-self: start"
      />
      <TableScroll v-if="way === 'table' || (way === 'auto' && wide)" label="Orders">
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
            <TableRow v-for="one in ROWS" :key="one.id">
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
      <ItemList v-else style="display: grid; gap: 8px">
        <li v-for="one in ROWS" :key="one.id">
          <Item variant="outline" size="sm">
            <ItemContent>
              <ItemTitle>{{ one.customer }}</ItemTitle>
              <ItemDescription>{{ one.id }}, {{ dayText(one.day) }}</ItemDescription>
            </ItemContent>
            <ItemActions style="flex-direction: column; align-items: end; gap: 4px">
              <Text weight="medium">{{ euros(one.sum) }}</Text>
              <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            </ItemActions>
          </Item>
        </li>
      </ItemList>
    </Stack>
  </div>
</template>
