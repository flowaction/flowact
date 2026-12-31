<script setup lang="ts">
import { computed } from 'vue';
import {
  Avatar,
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  HoverCard,
  Link,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const PEOPLE = {
  hana: {
    name: 'Hana Seo',
    role: 'Site lead',
    place: 'Lisbon',
    time: '10:40',
    state: 'Here',
  },
  kenji: {
    name: 'Kenji Arai',
    role: 'Glazier',
    place: 'Osaka',
    time: '19:40',
    state: 'Away until Monday',
  },
} as const;

const { id } = defineProps<{ id: keyof typeof PEOPLE }>();
const name = computed(() => PEOPLE[id].name);
const role = computed(() => PEOPLE[id].role);
const place = computed(() => PEOPLE[id].place);
const time = computed(() => PEOPLE[id].time);
const state = computed(() => PEOPLE[id].state);
</script>

<template>
  <HoverCard>
    <template #trigger="props">
      <Link :href="`#${id}`" @click="(event) => event.preventDefault()" v-bind="props">
        {{ name }}
      </Link>
    </template>
    <template #default>
      <Stack :gap="3" style="min-inline-size: 240px">
        <Stack direction="row" :gap="3" align="center">
          <Avatar :name="name" decorative />
          <Stack :gap="0">
            <Text weight="medium">{{ name }}</Text>
            <Text size="sm" tone="muted">{{ role }}</Text>
          </Stack>
        </Stack>
        <DataList size="sm">
          <DataListItem>
            <DataListLabel>In {{ place }}</DataListLabel>
            <DataListValue>{{ time }}</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>State</DataListLabel>
            <DataListValue>{{ state }}</DataListValue>
          </DataListItem>
        </DataList>
        <Button size="sm" @press="toast(`A message to ${name}`)">
          Write to {{ name.split(' ')[0] }}
        </Button>
      </Stack>
    </template>
  </HoverCard>
</template>
