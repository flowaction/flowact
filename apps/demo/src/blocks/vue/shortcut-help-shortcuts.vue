<script setup lang="ts">
import { computed, ref } from 'vue';
import { Heading, Kbd, KbdGroup, SearchInput, Stack, Text } from '@flowact/ui-vue';

const GROUPS = [
  {
    name: 'Everywhere',
    keys: [
      ['Search', ['Ctrl', 'K']],
      ['This list', ['?']],
      ['Undo', ['Ctrl', 'Z']],
    ],
  },
  {
    name: 'In the plan',
    keys: [
      ['Add a task', ['N']],
      ['Come back to today', ['T']],
      ['Move a day later', ['Alt', 'Right']],
      ['Make it a day longer', ['Alt', 'Shift', 'Right']],
    ],
  },
  {
    name: 'In a table',
    keys: [
      ['Change the cell', ['Enter']],
      ['Choose the row', ['Space']],
      ['Copy', ['Ctrl', 'C']],
    ],
  },
] as const;

const word = ref('');
const found = computed(() =>
  GROUPS.map(({ name, keys }) => ({
    name,
    keys: keys.filter(([what, press]) =>
      [what, ...press].join(' ').toLowerCase().includes(word.value.trim().toLowerCase())
    ),
  })).filter(({ keys }) => keys.length)
);
</script>

<template>
  <Stack :gap="5">
    <SearchInput
      aria-label="Search shortcuts"
      placeholder="Undo, or Ctrl"
      v-model="word"
    />
    <Stack v-for="{ name, keys } in found" :key="name" :gap="2">
      <Heading as="h3" :size="4">{{ name }}</Heading>
      <Stack as="ul" :gap="2" style="margin: 0; padding: 0; list-style: none">
        <Stack
          v-for="[what, press] in keys"
          :key="what"
          as="li"
          direction="row"
          :gap="3"
          align="center"
          justify="between"
        >
          <Text>{{ what }}</Text>
          <KbdGroup>
            <Kbd v-for="key in press" :key="key">{{ key }}</Kbd>
          </KbdGroup>
        </Stack>
      </Stack>
    </Stack>
    <Text v-if="!found.length" tone="muted" role="status">
      No shortcut for that yet.
    </Text>
  </Stack>
</template>
