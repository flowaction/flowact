<!-- Filters that say how many records stand behind each choice, and what is on right now. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  Button,
  CheckboxGroup,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Popover,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-vue';
import { dayText, euros, type Order, ORDERS, TONE } from './orders.ts';

const FACETS = [
  { key: 'state', label: 'State', values: ['Open', 'Packed', 'Sent', 'Late'] },
  { key: 'region', label: 'Region', values: ['North', 'South', 'East'] },
] as const;
type Key = (typeof FACETS)[number]['key'];

const on = shallowRef<Readonly<Record<Key, readonly string[]>>>({
  state: ['Open', 'Late'],
  region: [],
});
const passes = (one: Order, but?: Key) =>
  FACETS.every(
    ({ key }) =>
      key === but || !on.value[key].length || on.value[key].includes(one[key])
  );
const found = computed(() => ORDERS.filter((one) => passes(one)));
const chosen = computed(() =>
  FACETS.flatMap(({ key }) => on.value[key].map((value) => ({ key, value })))
);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Popover v-for="{ key, label, values } in FACETS" :key="key" :title="label">
        <template #trigger="props">
          <Button v-bind="props">
            {{ label }}
            <Badge v-if="on[key].length > 0" size="sm">{{ on[key].length }}</Badge>
          </Button>
        </template>
        <template #default>
          <CheckboxGroup
            :label="label"
            :items="
              values.map((value) => ({
                value,
                label: value,
                description: `${ORDERS.filter((one) => one[key] === value && passes(one, key)).length} orders`,
              }))
            "
            :model-value="on[key]"
            @update:model-value="
              (next) => {
                on = { ...on, [key]: next };
              }
            "
          />
        </template>
      </Popover>
      <Tag
        v-for="{ key, value } in chosen"
        :key="value"
        :label="value"
        removable
        @remove="on = { ...on, [key]: on[key].filter((one) => one !== value) }"
      />
      <Button
        v-if="chosen.length > 0"
        variant="ghost"
        @press="on = { state: [], region: [] }"
      >
        Clear all
      </Button>
    </Stack>
    <Text tone="muted" size="sm" role="status">
      {{ found.length }} of {{ ORDERS.length }} orders
    </Text>
    <ItemList divided>
      <li v-for="one in found.slice(0, 5)" :key="one.id">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ one.customer }}</ItemTitle>
            <ItemDescription>
              {{ one.id }}, {{ one.region }}, {{ dayText(one.day) }}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            <Text>{{ euros(one.sum) }}</Text>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
