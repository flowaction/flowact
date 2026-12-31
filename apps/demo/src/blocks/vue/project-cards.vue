<!-- Projects as cards: how far, who, and until when. Sort them by what needs you first. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  AvatarGroup,
  Badge,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Columns,
  Progress,
  Select,
  Stack,
  Text,
  Toggle,
} from '@flowact/ui-vue';

const PROJECTS = [
  {
    name: 'Greenhouse retrofit',
    place: 'Lisbon',
    done: 46,
    days: 17,
    state: 'Late',
    people: ['Hana Seo', 'Kenji Arai', 'Ruth Okafor', 'Ines Moreau'],
  },
  {
    name: 'Pier 3',
    place: 'Porto',
    done: 82,
    days: 6,
    state: 'On time',
    people: ['Ola Berg', 'Kenji Arai'],
  },
  {
    name: 'Old market',
    place: 'Porto',
    done: 12,
    days: 64,
    state: 'On time',
    people: ['Hana Seo', 'Ines Moreau'],
  },
  {
    name: 'West side',
    place: 'Lisbon',
    done: 0,
    days: 90,
    state: 'Not started',
    people: ['Ola Berg'],
  },
];
const TONE = { Late: 'danger', 'On time': 'success', 'Not started': 'info' } as const;
const SORTS = [
  { value: 'days', label: 'What ends first' },
  { value: 'done', label: 'What is furthest' },
  { value: 'name', label: 'Name' },
];

const sort = ref('days');
const pinned = shallowRef<readonly string[]>(['Greenhouse retrofit']);
const list = computed(() =>
  [...PROJECTS].sort(
    (a, b) =>
      Number(pinned.value.includes(b.name)) - Number(pinned.value.includes(a.name)) ||
      (sort.value === 'days'
        ? a.days - b.days
        : sort.value === 'done'
          ? b.done - a.done
          : a.name.localeCompare(b.name))
  )
);
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center" justify="between" wrap>
      <Text tone="muted" size="sm">{{ PROJECTS.length }} projects</Text>
      <Select
        aria-label="Sort by"
        size="sm"
        :items="SORTS"
        :model-value="sort"
        @update:model-value="
          (next: string | null) => {
            if (next) sort = next;
          }
        "
      />
    </Stack>
    <Columns :columns="{ base: 1, sm: 2 }" :gap="4">
      <Card
        v-for="{ name, place, done, days, state, people } in list"
        :key="name"
        size="sm"
      >
        <CardHeader>
          <CardTitle as="h3">{{ name }}</CardTitle>
          <CardDescription>{{ place }}</CardDescription>
          <CardAction>
            <Toggle
              size="sm"
              :aria-label="`Pin ${name}`"
              :model-value="pinned.includes(name)"
              @update:model-value="
                (on) => {
                  pinned = on
                    ? [...pinned, name]
                    : pinned.filter((one) => one !== name);
                }
              "
            >
              Pin
            </Toggle>
          </CardAction>
        </CardHeader>
        <CardContent>
          <Stack :gap="4">
            <Progress :label="`${name}, done`" hide-label size="sm" :value="done" />
            <Stack direction="row" :gap="2" align="center">
              <Badge size="sm" :tone="TONE[state as keyof typeof TONE]">
                {{ state }}
              </Badge>
              <Text size="sm" tone="muted" style="flex: 1">
                {{ done }}%, {{ days }} days left
              </Text>
              <AvatarGroup
                size="xs"
                :max="3"
                :items="people.map((name) => ({ name }))"
              />
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Columns>
  </Stack>
</template>
