<!-- One day as a list: what comes next, what is over, and the free time between. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Button,
  Empty,
  EmptyActions,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Marker,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';

interface Entry {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly name: string;
  readonly where: string;
}
const DAYS: readonly {
  readonly value: string;
  readonly label: string;
  readonly list: readonly Entry[];
}[] = [
  {
    value: 'mon',
    label: 'Mon 18',
    list: [
      { id: 1, from: 480, to: 540, name: 'Site walk', where: 'Greenhouse' },
      { id: 2, from: 540, to: 720, name: 'Remove old frames', where: 'West side' },
      { id: 3, from: 840, to: 900, name: 'Call with Porto Glass', where: 'Phone' },
    ],
  },
  {
    value: 'tue',
    label: 'Tue 19',
    list: [
      { id: 4, from: 510, to: 570, name: 'Glass arrives', where: 'Gate' },
      { id: 5, from: 600, to: 660, name: 'Look at the pump', where: 'Cellar' },
      { id: 6, from: 660, to: 720, name: 'Plan the lights', where: 'Office' },
      { id: 7, from: 870, to: 960, name: 'Show Clara the door', where: 'Workshop' },
    ],
  },
  { value: 'wed', label: 'Wed 20', list: [] },
];
const NOW = 630;
const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const long = (minutes: number) =>
  minutes < 60
    ? `${minutes} minutes`
    : `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;

const day = ref('tue');
const list = computed(() => DAYS.find((one) => one.value === day.value)!.list);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 560px; margin-inline: auto">
    <ToggleGroup
      label="Day"
      :items="DAYS.map(({ value, label }) => ({ value, label }))"
      :model-value="[day]"
      @update:model-value="
        ([next]) => {
          if (next) day = next;
        }
      "
      variant="segmented"
      :emptiable="false"
      style="align-self: start"
    />
    <ItemList v-if="list.length">
      <template v-for="(one, i) in list" :key="one.id">
        <li v-if="(i ? one.from - list[i - 1]!.to : 0) > 0">
          <Marker>{{ long(i ? one.from - list[i - 1]!.to : 0) }} free</Marker>
        </li>
        <li>
          <Item
            size="sm"
            :variant="
              day === 'tue' && one.from <= NOW && one.to > NOW ? 'outline' : 'plain'
            "
          >
            <Text size="sm" tone="muted" style="inline-size: 90px">
              {{ clock(one.from) }} to {{ clock(one.to) }}
            </Text>
            <ItemContent>
              <ItemTitle
                :style="{
                  textDecoration:
                    day === 'mon' || (day === 'tue' && one.to <= NOW)
                      ? 'line-through'
                      : undefined,
                }"
              >
                {{ one.name }}
              </ItemTitle>
              <ItemDescription>{{ one.where }}</ItemDescription>
            </ItemContent>
            <ItemActions
              v-if="
                (day === 'tue' && one.from <= NOW && one.to > NOW) ||
                day === 'mon' ||
                (day === 'tue' && one.to <= NOW)
              "
            >
              <Badge
                size="sm"
                :tone="
                  day === 'tue' && one.from <= NOW && one.to > NOW
                    ? 'primary'
                    : 'success'
                "
              >
                {{ day === 'tue' && one.from <= NOW && one.to > NOW ? 'Now' : 'Over' }}
              </Badge>
            </ItemActions>
          </Item>
        </li>
      </template>
    </ItemList>
    <Empty v-else>
      <EmptyTitle>Nothing on this day</EmptyTitle>
      <EmptyActions><Button @press="day = 'tue'">Back to today</Button></EmptyActions>
    </Empty>
  </Stack>
</template>
