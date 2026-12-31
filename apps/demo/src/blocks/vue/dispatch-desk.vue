<!-- Calls of the day beside the people who can go. Give each one to somebody near. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
} from '@flowact/ui-vue';

const JOBS = [
  { id: 1, name: 'Leak in the cellar', place: 'Alfama', hours: 2, hurry: true },
  { id: 2, name: 'Window does not close', place: 'Belem', hours: 1, hurry: false },
  { id: 3, name: 'No light in the hall', place: 'Alfama', hours: 1, hurry: false },
  { id: 4, name: 'Door is stuck', place: 'Graca', hours: 1, hurry: true },
];
const PEOPLE = [
  { name: 'Ruth Okafor', place: 'Alfama', free: 3 },
  { name: 'Ines Moreau', place: 'Graca', free: 2 },
  { name: 'Kenji Arai', place: 'Belem', free: 1 },
];

const given = shallowRef<Readonly<Record<number, string>>>({});
const at = ref(1);
const job = computed(() => JOBS.find(({ id }) => id === at.value)!);
const left = (who: string) =>
  PEOPLE.find(({ name }) => name === who)!.free -
  JOBS.reduce((sum, one) => sum + (given.value[one.id] === who ? one.hours : 0), 0);
const waiting = computed(() => JOBS.filter(({ id }) => !given.value[id]));
const give = (who: string) => {
  const next = { ...given.value, [at.value]: who };
  given.value = next;
  at.value = JOBS.find(({ id }) => !next[id])?.id ?? at.value;
};
const people = computed(() =>
  [...PEOPLE].sort(
    (a, b) => Number(b.place === job.value.place) - Number(a.place === job.value.place)
  )
);
</script>

<template>
  <Columns :columns="{ base: 1, sm: 2 }" :gap="4">
    <Column>
      <Stack :gap="2">
        <Heading as="h3" :size="4">
          {{
            waiting.length ? `${waiting.length} calls wait` : 'Every call has somebody'
          }}
        </Heading>
        <ItemList>
          <li v-for="{ id, name, place, hours, hurry } in JOBS" :key="id">
            <Item
              as="button"
              type="button"
              size="sm"
              :aria-current="id === at"
              @click="at = id"
              :style="{
                inlineSize: '100%',
                background: id === at ? 'var(--fs-item-active-bg)' : 'transparent',
              }"
            >
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
                <ItemDescription>
                  {{ place }}, {{ hours }} {{ hours === 1 ? 'hour' : 'hours' }}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge v-if="given[id]" size="sm" tone="success">{{ given[id] }}</Badge>
                <Badge v-else-if="hurry" size="sm" tone="danger">Now</Badge>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
      </Stack>
    </Column>
    <Column>
      <Stack :gap="2">
        <Heading as="h3" :size="4">Who can go to {{ job.place }}?</Heading>
        <ItemList>
          <li v-for="{ name, place } in people" :key="name">
            <Item size="sm">
              <ItemMedia><Avatar :name="name" size="sm" decorative /></ItemMedia>
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
                <ItemDescription>
                  {{ place === job.place ? 'There already' : `In ${place}` }},
                  {{ left(name) }} {{ left(name) === 1 ? 'hour' : 'hours' }} free
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  v-if="given[at] === name"
                  size="sm"
                  :aria-label="`Take it back from ${name}`"
                  @press="
                    () => {
                      const { [at]: _, ...rest } = given;
                      given = rest;
                    }
                  "
                >
                  Take it back
                </Button>
                <Button
                  v-else
                  size="sm"
                  :variant="place === job.place ? 'primary' : 'outline'"
                  :disabled="!!given[at] || left(name) < job.hours"
                  :aria-label="`Send ${name}`"
                  @press="give(name)"
                >
                  Send
                </Button>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
      </Stack>
    </Column>
  </Columns>
</template>
