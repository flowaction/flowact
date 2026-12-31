<!-- A right click on a task, or the same menu from a button: change its state, its person, or its place. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import {
  Badge,
  ContextMenu,
  DropdownMenu,
  IconButton,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  type MenuEntry,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const FIRST = [
  { id: 1, name: 'Install the glass', who: 'Kenji Arai', state: 'At work' },
  { id: 2, name: 'Connect the heating', who: 'Ruth Okafor', state: 'Planned' },
  { id: 3, name: 'Hang the lights', who: 'Ines Moreau', state: 'Planned' },
];
const STATES = ['Planned', 'At work', 'Done'],
  PEOPLE = ['Kenji Arai', 'Ruth Okafor', 'Ines Moreau', 'Ola Berg'];
const TONE = { Planned: 'info', 'At work': 'warning', Done: 'success' } as Readonly<
  Record<string, 'info' | 'warning' | 'success'>
>;

const tasks = shallowRef(FIRST);
const put = (id: number, next: Partial<(typeof FIRST)[number]>) => {
  tasks.value = tasks.value.map((one) => (one.id === id ? { ...one, ...next } : one));
};
const menu = ({ id, who, state }: (typeof FIRST)[number]): readonly MenuEntry[] => [
  {
    type: 'group',
    label: 'State',
    items: [
      {
        type: 'radio',
        value: state,
        onChange: (next) => put(id, { state: next }),
        options: STATES.map((value) => ({ value, label: value })),
      },
    ],
  },
  { type: 'separator' },
  {
    type: 'submenu',
    label: 'Give it to',
    items: PEOPLE.filter((one) => one !== who).map((label) => ({
      label,
      onSelect: () => put(id, { who: label }),
    })),
  },
  {
    label: 'Make a copy',
    onSelect: () => {
      tasks.value = [
        ...tasks.value,
        {
          ...tasks.value.find((one) => one.id === id)!,
          id: Math.max(...tasks.value.map((one) => one.id)) + 1,
          state: 'Planned',
        },
      ];
    },
  },
  { type: 'separator' },
  {
    label: 'Delete',
    tone: 'danger',
    onSelect: () => {
      const tasksBefore = tasks.value;
      tasks.value = tasksBefore.filter((one) => one.id !== id);
      toast('Deleted', {
        action: {
          label: 'Undo',
          onPress: () => {
            tasks.value = tasksBefore;
          },
        },
      });
    },
  },
];
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 600px; margin-inline: auto">
    <Text size="sm" tone="muted">Right click a task, or press its button.</Text>
    <Stack :gap="2">
      <ContextMenu v-for="task in tasks" :key="task.id" :items="menu(task)">
        <template #trigger="props">
          <Item variant="outline" size="sm" v-bind="props">
            <ItemContent>
              <ItemTitle>{{ task.name }}</ItemTitle>
              <ItemDescription>{{ task.who }}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Badge size="sm" :tone="TONE[task.state]!">{{ task.state }}</Badge>
              <DropdownMenu align="end" :items="menu(task)">
                <template #trigger="props">
                  <IconButton
                    size="sm"
                    variant="ghost"
                    :label="`More for ${task.name}`"
                    v-bind="props"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="5" cy="12" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="19" cy="12" r="2" />
                    </svg>
                  </IconButton>
                </template>
              </DropdownMenu>
            </ItemActions>
          </Item>
        </template>
      </ContextMenu>
    </Stack>
  </Stack>
</template>
