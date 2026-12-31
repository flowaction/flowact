<!-- Build a filter line by line: a field, a rule, and a value, where all of them or one of them must be true. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  IconButton,
  Input,
  NumberInput,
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
  ToggleGroup,
} from '@flowact/ui-vue';
import { euros, type Order, ORDERS } from './orders.ts';

type Field = 'customer' | 'state' | 'sum';
interface Rule {
  readonly id: number;
  readonly field: Field;
  readonly is: string;
  readonly value: string;
}
const asItems = (list: readonly string[]) =>
  list.map((value) => ({ value, label: value }));
const FIELDS = [
  { value: 'customer', label: 'Customer' },
  { value: 'state', label: 'State' },
  { value: 'sum', label: 'Sum' },
];
const RULES: Readonly<Record<Field, readonly string[]>> = {
  customer: ['contains', 'starts with'],
  state: ['is', 'is not'],
  sum: ['is over', 'is under'],
};
const EMPTY: Readonly<Record<Field, string>> = {
  customer: '',
  state: 'Open',
  sum: '500',
};
const STATES = asItems(['Open', 'Packed', 'Sent', 'Late']);
const ALL = [
  { value: 'all', label: 'All of these' },
  { value: 'one', label: 'One of these' },
];
const passes = (order: Order, { field, is, value }: Rule) => {
  if (!value) return true;
  if (field === 'sum')
    return is === 'is over' ? order.sum > Number(value) : order.sum < Number(value);
  if (field === 'state') return (order.state === value) === (is === 'is');
  const name = order.customer.toLowerCase(),
    word = value.toLowerCase();
  return is === 'contains' ? name.includes(word) : name.startsWith(word);
};

const rules = shallowRef<readonly Rule[]>([
  { id: 1, field: 'state', is: 'is not', value: 'Sent' },
  { id: 2, field: 'sum', is: 'is over', value: '300' },
]);
const join = ref('all');
const change = (id: number, next: Partial<Rule>) => {
  rules.value = rules.value.map((one) => (one.id === id ? { ...one, ...next } : one));
};
const found = computed(() =>
  ORDERS.filter(
    (order) =>
      !rules.value.length ||
      (join.value === 'all'
        ? rules.value.every((rule) => passes(order, rule))
        : rules.value.some((rule) => passes(order, rule)))
  )
);
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Text>Show orders that match</Text>
      <ToggleGroup
        label="Match"
        :items="ALL"
        :model-value="[join]"
        @update:model-value="
          ([next]) => {
            if (next) join = next;
          }
        "
        variant="segmented"
        :emptiable="false"
        size="sm"
      />
    </Stack>
    <Stack :gap="2">
      <Stack
        v-for="({ id, field, is, value }, i) in rules"
        :key="id"
        role="group"
        :aria-label="`Rule ${i + 1}`"
        direction="row"
        :gap="2"
        align="center"
        wrap
      >
        <Select
          aria-label="Field"
          size="sm"
          :items="FIELDS"
          :model-value="field"
          @update:model-value="
            (next: string | null) =>
              next &&
              change(id, {
                field: next as Field,
                is: RULES[next as Field][0]!,
                value: EMPTY[next as Field],
              })
          "
        />
        <Select
          aria-label="Rule"
          size="sm"
          :items="asItems(RULES[field])"
          :model-value="is"
          @update:model-value="
            (next: string | null) => next && change(id, { is: next })
          "
        />
        <Select
          v-if="field === 'state'"
          aria-label="Value"
          size="sm"
          :items="STATES"
          :model-value="value"
          @update:model-value="
            (next: string | null) => next && change(id, { value: next })
          "
        />
        <div v-else-if="field === 'sum'" style="inline-size: 150px">
          <NumberInput
            aria-label="Value"
            size="sm"
            :min="0"
            :step="50"
            suffix="EUR"
            :model-value="value ? Number(value) : null"
            @update:model-value="
              (next) => change(id, { value: next === null ? '' : String(next) })
            "
          />
        </div>
        <Input
          v-else
          aria-label="Value"
          size="sm"
          :model-value="value"
          @update:model-value="(next) => change(id, { value: next })"
          style="inline-size: 150px"
        />
        <IconButton
          size="sm"
          variant="ghost"
          :label="`Remove rule ${i + 1}`"
          @press="rules = rules.filter((one) => one.id !== id)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </IconButton>
      </Stack>
      <Stack direction="row" :gap="2" align="center">
        <Button
          size="sm"
          @press="
            rules = [
              ...rules,
              {
                id: Math.max(0, ...rules.map((one) => one.id)) + 1,
                field: 'customer',
                is: 'contains',
                value: '',
              },
            ]
          "
        >
          Add a rule
        </Button>
        <Text tone="muted" size="sm" role="status">
          {{ found.length }} of {{ ORDERS.length }} orders
        </Text>
      </Stack>
    </Stack>
    <TableScroll label="Orders">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>State</TableHead>
            <TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template v-if="found.length">
            <TableRow v-for="one in found.slice(0, 5)" :key="one.id">
              <TableCell>{{ one.id }}</TableCell>
              <TableCell>{{ one.customer }}</TableCell>
              <TableCell>{{ one.state }}</TableCell>
              <TableCell align="end">{{ euros(one.sum) }}</TableCell>
            </TableRow>
          </template>
          <TableRow v-else>
            <TableCell :colspan="4">No order matches these rules.</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
