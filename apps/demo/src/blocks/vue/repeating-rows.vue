<!-- As many lines as the offer needs: add, copy, or remove one, and the sum follows. -->
<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import {
  Button,
  DropdownMenu,
  Input,
  NumberInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  VisuallyHidden,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

interface Line {
  readonly id: number;
  readonly name: string;
  readonly count: number;
  readonly price: number;
}
const DOES = [
  { value: 'copy', label: 'Copy the line' },
  { value: 'remove', label: 'Remove the line', tone: 'danger' as const },
];

const lines = shallowRef<readonly Line[]>([
  { id: 1, name: 'Glass, 120 x 80', count: 24, price: 310 },
  { id: 2, name: 'Setting it in', count: 6, price: 420 },
]);
const table = useTemplateRef<HTMLDivElement>('table');
const next = computed(() => Math.max(0, ...lines.value.map(({ id }) => id)) + 1);
const change = (id: number, to: Partial<Line>) => {
  lines.value = lines.value.map((one) => (one.id === id ? { ...one, ...to } : one));
};
const add = () => {
  lines.value = [...lines.value, { id: next.value, name: '', count: 1, price: 0 }];
  // The new line is where the person goes on writing.
  requestAnimationFrame(() =>
    table.value?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus()
  );
};
const act = (what: string, line: Line) => {
  lines.value =
    what === 'copy'
      ? lines.value.flatMap((one) =>
          one === line ? [one, { ...one, id: next.value }] : [one]
        )
      : lines.value.filter((one) => one !== line);
};
</script>

<template>
  <Stack :gap="3">
    <div ref="table">
      <TableScroll label="Lines of the offer">
        <Table size="sm" style="white-space: nowrap">
          <TableHeader>
            <TableRow>
              <TableHead>What</TableHead>
              <TableHead>Count</TableHead>
              <TableHead>Price</TableHead>
              <TableHead align="end">Sum</TableHead>
              <TableHead><VisuallyHidden>Actions</VisuallyHidden></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="(line, i) in lines" :key="line.id">
              <TableCell style="min-inline-size: 170px; inline-size: 50%">
                <Input
                  :aria-label="`Line ${i + 1}, what`"
                  size="sm"
                  :model-value="line.name"
                  @update:model-value="(name) => change(line.id, { name })"
                />
              </TableCell>
              <TableCell>
                <div style="inline-size: 90px">
                  <NumberInput
                    :aria-label="`Line ${i + 1}, count`"
                    size="sm"
                    :min="1"
                    :model-value="line.count"
                    @update:model-value="
                      (count) => change(line.id, { count: count ?? 1 })
                    "
                  />
                </div>
              </TableCell>
              <TableCell>
                <div style="inline-size: 110px">
                  <NumberInput
                    :aria-label="`Line ${i + 1}, price`"
                    size="sm"
                    :min="0"
                    :step="10"
                    :model-value="line.price"
                    @update:model-value="
                      (price) => change(line.id, { price: price ?? 0 })
                    "
                  />
                </div>
              </TableCell>
              <TableCell align="end">{{ euros(line.count * line.price) }}</TableCell>
              <TableCell align="end">
                <DropdownMenu
                  align="end"
                  :items="DOES"
                  @select="(what) => act(what, line)"
                >
                  <template #trigger="props">
                    <Button
                      size="sm"
                      variant="ghost"
                      :aria-label="`More for line ${i + 1}`"
                      v-bind="props"
                    >
                      More
                    </Button>
                  </template>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell :colspan="3">Sum</TableCell>
              <TableCell align="end">
                {{ euros(lines.reduce((sum, one) => sum + one.count * one.price, 0)) }}
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </TableScroll>
    </div>
    <Stack direction="row"><Button @press="add">Add a line</Button></Stack>
  </Stack>
</template>
