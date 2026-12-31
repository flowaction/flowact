<!-- One table in its four states: loading, failed, empty, and full. -->
<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyTitle,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  ToggleGroup,
} from '@flowact/ui-vue';
import { dayText, euros, ORDERS } from './orders.ts';

const STATES = ['Loading', 'Failed', 'Empty', 'Rows'].map((value) => ({
  value,
  label: value,
}));

const status = ref('Failed');
// Stands in for your request: it takes a second, then the rows are there.
watchEffect(
  (onCleanup) => {
    if (status.value !== 'Loading') return;
    const timer = setTimeout(() => {
      status.value = 'Rows';
    }, 2500);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="3">
    <ToggleGroup
      label="State"
      size="sm"
      :items="STATES"
      :model-value="[status]"
      @update:model-value="
        ([next]) => {
          if (next) status = next;
        }
      "
      variant="segmented"
      :emptiable="false"
      style="align-self: start"
    />
    <TableScroll label="Orders">
      <Table
        :aria-busy="status === 'Loading'"
        :style="{
          whiteSpace: 'nowrap',
          tableLayout: 'fixed',
          minInlineSize: `${status === 'Rows' ? 420 : 0}px`,
        }"
      >
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Day</TableHead>
            <TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template v-if="status === 'Rows'">
            <TableRow v-for="one in ORDERS.slice(0, 5)" :key="one.id">
              <TableCell>{{ one.id }}</TableCell>
              <TableCell>{{ one.customer }}</TableCell>
              <TableCell>{{ dayText(one.day) }}</TableCell>
              <TableCell align="end">{{ euros(one.sum) }}</TableCell>
            </TableRow>
          </template>
          <template v-if="status === 'Loading'">
            <TableRow v-for="width in [70, 90, 60, 80, 65]" :key="width">
              <TableCell v-for="n in [1, 2, 3, 4]" :key="n">
                <Skeleton :style="{ inlineSize: `${width}%` }" />
              </TableCell>
            </TableRow>
          </template>
          <TableRow v-if="status === 'Empty'">
            <TableCell :colspan="4">
              <Empty style="margin-inline: auto">
                <EmptyTitle>No orders yet</EmptyTitle>
                <EmptyDescription>
                  The first one shows up here by itself.
                </EmptyDescription>
              </Empty>
            </TableCell>
          </TableRow>
          <TableRow v-if="status === 'Failed'">
            <TableCell :colspan="4" style="white-space: normal">
              <Alert tone="danger" live="assertive">
                <AlertTitle>The orders did not load</AlertTitle>
                <AlertDescription>
                  The server did not answer in ten seconds.
                </AlertDescription>
                <AlertActions>
                  <Button size="sm" @press="status = 'Loading'">Try again</Button>
                </AlertActions>
              </Alert>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
