<!-- What a task waits for, how long after, and the date that follows. The plan moves with it. -->
<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import {
  Button,
  Combobox,
  Heading,
  IconButton,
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
  VisuallyHidden,
} from '@flowact/ui-vue';
import type { Predecessor } from '@flowact/scheduling';
import { DAY, dayText, isTask, makePlan } from './plan.ts';

const KINDS = [
  { value: 'FS', label: 'starts after it ends' },
  { value: 'SS', label: 'starts with it' },
  { value: 'FF', label: 'ends with it' },
];
const ID = 'lights';

const { store } = makePlan();
const version = ref(0);
onUnmounted(
  store.subscribe(() => {
    version.value++;
  })
);
// The store as it is now: what reads it here is drawn again when it changes.
const live = () => (void version.value, store);
const task = computed(() => live().get(ID)!);
const links = computed(() => task.value.preds ?? []);
const free = computed(() =>
  live()
    .ids()
    .map((id) => live().get(id)!)
    .filter(
      (one) =>
        isTask(one) &&
        one.id !== ID &&
        one.id !== 'check' &&
        !links.value.some(({ source }) => source === one.id)
    )
    .map((one) => ({ value: one.id, label: one.name }))
);
const write = (preds: readonly Predecessor[]) => {
  store.transact((draft) => draft.update(ID, { preds }));
};
const change = (at: number, next: Partial<Predecessor>) =>
  write(links.value.map((one, i) => (i === at ? { ...one, ...next } : one)));
</script>

<template>
  <Stack :gap="4">
    <Stack :gap="1">
      <Heading as="h3" :size="3">{{ task.name }}</Heading>
      <Text tone="muted" role="status">
        {{ dayText(task.start) }} to {{ dayText(task.end) }}
      </Text>
    </Stack>
    <TableScroll v-if="links.length" label="Waits for">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Waits for</TableHead>
            <TableHead>How</TableHead>
            <TableHead>Days between</TableHead>
            <TableHead><VisuallyHidden>Remove</VisuallyHidden></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="(link, i) in links" :key="String(link.source)">
            <TableCell>{{ live().get(link.source)!.name }}</TableCell>
            <TableCell>
              <Select
                :aria-label="`How it waits for ${live().get(link.source)!.name}`"
                size="sm"
                :items="KINDS"
                :model-value="link.type ?? 'FS'"
                @update:model-value="
                  (type: string | null) =>
                    type &&
                    change(i, { type: type as NonNullable<Predecessor['type']> })
                "
              />
            </TableCell>
            <TableCell>
              <div style="inline-size: 96px">
                <NumberInput
                  :aria-label="`Days after ${live().get(link.source)!.name}`"
                  size="sm"
                  :min="-5"
                  :max="20"
                  :model-value="(link.lag ?? 0) / DAY"
                  @update:model-value="(days) => change(i, { lag: (days ?? 0) * DAY })"
                />
              </div>
            </TableCell>
            <TableCell align="end">
              <IconButton
                size="sm"
                variant="ghost"
                :label="`Do not wait for ${live().get(link.source)!.name}`"
                @press="write(links.filter((one) => one !== link))"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </IconButton>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Text v-else tone="muted">
      It waits for nothing and can start with the project.
    </Text>
    <Stack direction="row" :gap="2" wrap>
      <Combobox
        aria-label="Wait for another task"
        placeholder="Wait for another task"
        :items="free"
        :model-value="null"
        @update:model-value="
          (source: string | null) => source && write([...links, { source }])
        "
      />
      <Button :disabled="!live().canUndo" @press="store.undo()">Undo</Button>
    </Stack>
  </Stack>
</template>
