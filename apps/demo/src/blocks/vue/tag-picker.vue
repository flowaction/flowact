<!-- Choose the labels of a task, or write a new one and it is made. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Button,
  Combobox,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-vue';

const TONES = ['success', 'warning', 'info', 'danger'] as const;
const TASKS = ['Install the glass', 'Connect the heating', 'Hang the lights'];

const tags = shallowRef<readonly string[]>([
  'Outside',
  'Needs a crane',
  'Paid',
  'Waits for parts',
]);
const on = shallowRef<Readonly<Record<string, readonly string[]>>>({
  [TASKS[0]!]: ['Outside', 'Needs a crane'],
  [TASKS[1]!]: ['Waits for parts'],
  [TASKS[2]!]: [],
});
const task = shallowRef(TASKS[0]!);
const toneOf = (tag: string) => TONES[tags.value.indexOf(tag) % TONES.length]!;
const put = (next: readonly string[]) => {
  on.value = { ...on.value, [task.value]: next };
};
const mine = computed(() => on.value[task.value]!);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 620px; margin-inline: auto">
    <Item
      v-for="name in TASKS"
      :key="name"
      variant="outline"
      size="sm"
      style="flex-wrap: wrap"
    >
      <ItemContent style="flex: 1 1 170px">
        <ItemTitle>{{ name }}</ItemTitle>
        <ItemDescription as="div">
          <Stack direction="row" :gap="1" wrap>
            <template v-if="on[name]!.length">
              <template v-for="tag in on[name]!" :key="tag">
                <Tag
                  v-if="name === task"
                  :label="tag"
                  size="sm"
                  :tone="toneOf(tag)"
                  removable
                  @remove="put(mine.filter((one) => one !== tag))"
                />
                <Tag v-else :label="tag" size="sm" :tone="toneOf(tag)" />
              </template>
            </template>
            <template v-else>No label yet</template>
          </Stack>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <div v-if="name === task" style="inline-size: 200px">
          <Combobox
            :aria-label="`Labels of ${name}`"
            size="sm"
            placeholder="Find or make a label"
            :items="
              tags
                .filter((tag) => !mine.includes(tag))
                .map((tag) => ({ value: tag, label: tag }))
            "
            :model-value="null"
            @update:model-value="(tag: string | null) => tag && put([...mine, tag])"
            @create="
              (tag: string) => {
                const mineBefore = mine;
                tags = [...tags, tag];
                put([...mineBefore, tag]);
              }
            "
          />
        </div>
        <Button
          v-else
          size="sm"
          variant="ghost"
          @press="task = name"
          :aria-label="`Change the labels of ${name}`"
        >
          Change
        </Button>
      </ItemActions>
    </Item>
    <Text tone="muted" size="sm">{{ tags.length }} labels in this project.</Text>
  </Stack>
</template>
