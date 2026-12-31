<!-- Files as tiles, to choose several and do one thing with them. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  Empty,
  EmptyActions,
  EmptyTitle,
  NativeSelect,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const FILES = [
  { name: 'Roof, east side.pdf', size: 2.4, kind: 'PDF' },
  { name: 'West bay.jpg', size: 4.1, kind: 'JPG' },
  { name: 'Costs.xlsx', size: 0.3, kind: 'XLSX' },
  { name: 'Permit 4410.pdf', size: 0.8, kind: 'PDF' },
  { name: 'Pump.jpg', size: 3.2, kind: 'JPG' },
  { name: 'Offer, glass.pdf', size: 0.5, kind: 'PDF' },
];
const TONE = { PDF: 'danger', JPG: 'info', XLSX: 'success' } as Readonly<
  Record<string, 'danger' | 'info' | 'success'>
>;
const SORTS = [
  { value: 'name', label: 'By name' },
  { value: 'size', label: 'Largest first' },
];

const files = shallowRef(FILES);
const chosen = shallowRef<readonly string[]>(['West bay.jpg']);
const sort = ref('name');
const shown = computed(() =>
  [...files.value].sort((a, b) =>
    sort.value === 'name' ? a.name.localeCompare(b.name) : b.size - a.size
  )
);
const size = computed(() =>
  files.value
    .filter(({ name }) => chosen.value.includes(name))
    .reduce((sum, one) => sum + one.size, 0)
);
const remove = () => {
  const chosenBefore = chosen.value;
  const filesBefore = files.value;
  files.value = filesBefore.filter(({ name }) => !chosenBefore.includes(name));
  chosen.value = [];
  toast(`${chosenBefore.length} removed`, {
    action: {
      label: 'Undo',
      onPress: () => {
        files.value = filesBefore;
      },
    },
  });
};
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
        {{
          chosen.length
            ? `${chosen.length} chosen, ${size.toFixed(1)} MB`
            : `${files.length} files`
        }}
      </Text>
      <Button
        size="sm"
        :disabled="!chosen.length"
        @press="toast(`${chosen.length} files on their way`)"
      >
        Download
      </Button>
      <Button size="sm" :disabled="!chosen.length" @press="remove">Remove</Button>
      <div style="inline-size: 140px">
        <NativeSelect
          size="sm"
          aria-label="Order of the files"
          :items="SORTS"
          v-model="sort"
        />
      </div>
    </Stack>
    <ul
      style="
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 12px;
        margin: 0;
        padding: 0;
        list-style: none;
      "
    >
      <li v-for="{ name, size: mb, kind } in shown" :key="name">
        <Card
          :style="{
            outline: chosen.includes(name) ? '2px solid var(--fs-primary)' : undefined,
          }"
        >
          <CardContent>
            <Stack :gap="3">
              <div
                style="
                  display: grid;
                  place-items: center;
                  block-size: 72px;
                  border-radius: 6px;
                  background: var(--fs-item-active-bg);
                "
              >
                <Badge :tone="TONE[kind]!">{{ kind }}</Badge>
              </div>
              <Checkbox
                :label="name"
                :model-value="chosen.includes(name)"
                @update:model-value="
                  (next) => {
                    chosen = next
                      ? [...chosen, name]
                      : chosen.filter((one) => one !== name);
                  }
                "
              />
              <Text size="sm" tone="muted">{{ mb }} MB</Text>
            </Stack>
          </CardContent>
        </Card>
      </li>
    </ul>
    <Empty v-if="!files.length" style="margin-inline: auto">
      <EmptyTitle>No files left</EmptyTitle>
      <EmptyActions>
        <Button @press="files = FILES">Bring them back</Button>
      </EmptyActions>
    </Empty>
  </Stack>
</template>
