<!-- Several records open at once, each in a tab that keeps its text and can be closed. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  DropdownMenu,
  Empty,
  EmptyActions,
  EmptyTitle,
  Heading,
  Stack,
  Tabs,
  Textarea,
} from '@flowact/ui-vue';

const ALL = [
  { id: 'glass', name: 'Install the glass', text: 'Six days, from January 21.' },
  { id: 'heating', name: 'Connect the heating', text: 'Waits for the valve.' },
  { id: 'lights', name: 'Hang the lights', text: 'After the glass.' },
  { id: 'check', name: 'Final check', text: 'With Clara, on February 5.' },
];

const open = shallowRef<readonly string[]>(['glass', 'heating', 'lights']);
const at = ref('heating');
const texts = shallowRef<Readonly<Record<string, string>>>(
  Object.fromEntries(ALL.map(({ id, text }) => [id, text]))
);
const here = computed(() => ALL.find(({ id }) => id === at.value));
const rest = computed(() => ALL.filter(({ id }) => !open.value.includes(id)));
const close = (id: string) => {
  const openBefore = open.value;
  const left = openBefore.filter((one) => one !== id);
  open.value = left;
  if (id === at.value)
    at.value = left[Math.min(openBefore.indexOf(id), left.length - 1)] ?? '';
};
const show = (id: string) => {
  open.value = open.value.includes(id) ? open.value : [...open.value, id];
  at.value = id;
};
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center">
      <div style="flex: 1; min-inline-size: 0; overflow-x: auto">
        <Tabs
          v-if="here"
          label="Open tasks"
          :items="
            open.map((id) => ({
              value: id,
              label: ALL.find((one) => one.id === id)!.name,
            }))
          "
          v-model="at"
        />
      </div>
      <DropdownMenu
        align="end"
        :items="rest.map(({ id, name }) => ({ value: id, label: name }))"
        @select="show"
      >
        <template #trigger="props">
          <Button size="sm" :disabled="!rest.length" v-bind="props">Open</Button>
        </template>
      </DropdownMenu>
    </Stack>
    <Stack v-if="here" :gap="3">
      <Stack direction="row" :gap="2" align="center">
        <Heading as="h3" :size="4" style="flex: 1">{{ here.name }}</Heading>
        <Button size="sm" variant="ghost" @press="close(at)">Close the tab</Button>
      </Stack>
      <Textarea
        :aria-label="`Text of ${here.name}`"
        :rows="4"
        :model-value="texts[at]!"
        @update:model-value="
          (next) => {
            texts = { ...texts, [at]: next };
          }
        "
      />
    </Stack>
    <Empty v-else style="margin-inline: auto">
      <EmptyTitle>Nothing is open</EmptyTitle>
      <EmptyActions>
        <Button @press="show('glass')">Open Install the glass</Button>
      </EmptyActions>
    </Empty>
  </Stack>
</template>
