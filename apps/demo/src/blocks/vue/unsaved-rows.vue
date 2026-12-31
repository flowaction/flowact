<!-- Rows that were changed and not saved: which, what was there before, and a bar to end it. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Button,
  NumberInput,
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
import { euros, ORDERS } from './orders.ts';

const FIRST: Readonly<Record<string, number>> = Object.fromEntries(
  ORDERS.slice(0, 5).map(({ id, sum }) => [id, sum])
);

const saved = shallowRef(FIRST);
const sums = shallowRef(FIRST);
const changed = computed(() =>
  Object.keys(saved.value).filter((id) => sums.value[id] !== saved.value[id])
);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 720px; margin-inline: auto">
    <TableScroll label="Orders">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Sum in euros</TableHead>
            <TableHead>Before</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="{ id, customer } in ORDERS.slice(0, 5)"
            :key="id"
            :data-selected="changed.includes(id) || undefined"
          >
            <TableCell>{{ id }}</TableCell>
            <TableCell>{{ customer }}</TableCell>
            <TableCell>
              <div style="inline-size: 110px">
                <NumberInput
                  size="sm"
                  :aria-label="`Sum of ${id}`"
                  :min="0"
                  :model-value="sums[id]!"
                  @update:model-value="
                    (next) => {
                      sums = { ...sums, [id]: next ?? 0 };
                    }
                  "
                />
              </div>
            </TableCell>
            <TableCell>
              <Stack
                v-if="changed.includes(id)"
                direction="row"
                :gap="2"
                align="center"
              >
                <Text as="s" tone="muted">{{ euros(saved[id]!) }}</Text>
                <Button
                  size="sm"
                  variant="ghost"
                  :aria-label="`Undo ${id}`"
                  @press="sums = { ...sums, [id]: saved[id]! }"
                >
                  Undo
                </Button>
              </Stack>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack
      direction="row"
      :gap="2"
      align="center"
      wrap
      role="region"
      aria-label="Changes"
      style="padding: 10px; border-radius: 8px; background: var(--fs-item-active-bg)"
    >
      <Text role="status" style="margin-inline-end: auto">
        {{
          changed.length
            ? `${changed.length} ${changed.length === 1 ? 'row' : 'rows'} not saved`
            : 'All saved'
        }}
      </Text>
      <Button
        size="sm"
        variant="ghost"
        :disabled="!changed.length"
        @press="sums = saved"
      >
        Undo all
      </Button>
      <Button
        size="sm"
        variant="primary"
        :disabled="!changed.length"
        @press="saved = sums"
      >
        Save
      </Button>
    </Stack>
  </Stack>
</template>
