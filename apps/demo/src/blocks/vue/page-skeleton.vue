<!-- The shape of a page while its data is on the way, in the places the data will take. -->
<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import {
  Avatar,
  Button,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Skeleton,
  Stack,
  Stat,
  StatLabel,
  StatValue,
} from '@flowact/ui-vue';

const NUMBERS = [
  ['Tasks', '42'],
  ['Late', '3'],
  ['People', '5'],
];
const TASKS = [
  ['Install the glass', 'Kenji Arai', 'Jan 28'],
  ['Connect the heating', 'Ruth Okafor', 'Jan 26'],
  ['Hang the lights', 'Ines Moreau', 'Feb 2'],
] as const;

const here = ref(false);
watchEffect(
  (onCleanup) => {
    if (here.value) return;
    const timer = setTimeout(() => {
      here.value = true;
    }, 2500);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="5" role="region" aria-label="Project" :aria-busy="!here">
    <Columns :columns="3" :gap="4">
      <Stat v-for="[label, value] in NUMBERS" :key="label">
        <StatLabel>{{ label }}</StatLabel>
        <StatValue>
          <template v-if="here">{{ value }}</template>
          <Skeleton v-else style="inline-size: 56px" />
        </StatValue>
      </Stat>
    </Columns>
    <ItemList divided>
      <li v-for="[name, who, end] in TASKS" :key="name">
        <Item size="sm">
          <ItemMedia>
            <Avatar v-if="here" :name="who" size="md" decorative />
            <Skeleton v-else shape="circle" />
          </ItemMedia>
          <ItemContent>
            <template v-if="here">
              <ItemTitle>{{ name }}</ItemTitle>
              <ItemDescription>{{ who }}</ItemDescription>
            </template>
            <Stack v-else :gap="2">
              <Skeleton style="inline-size: 55%" />
              <Skeleton style="inline-size: 30%" />
            </Stack>
          </ItemContent>
          <ItemActions>
            <template v-if="here">{{ end }}</template>
            <Skeleton v-else style="inline-size: 44px" />
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Stack direction="row">
      <Button :disabled="!here" @press="here = false">Load it again</Button>
    </Stack>
  </Stack>
</template>
