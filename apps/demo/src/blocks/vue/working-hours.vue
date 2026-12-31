<!-- When a team works: a switch and hours for each day, the hours of the week, and days nobody works. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  DatePicker,
  Heading,
  Stack,
  Switch,
  Tag,
  Text,
  TimePicker,
} from '@flowact/ui-vue';

const FIRST = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
].map((day, i) => ({ day, on: i < 5, from: '08:00', to: i === 4 ? '15:00' : '17:00' }));
const hour = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
const dayText = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

const week = shallowRef(FIRST);
const off = shallowRef<readonly string[]>(['2027-04-02']);
const change = (day: string, next: Partial<(typeof FIRST)[number]>) => {
  week.value = week.value.map((one) => (one.day === day ? { ...one, ...next } : one));
};
const total = computed(() =>
  week.value.reduce(
    (sum, one) => sum + (one.on ? Math.max(0, hour(one.to) - hour(one.from)) : 0),
    0
  )
);
</script>

<template>
  <Stack :gap="5" style="max-inline-size: 620px; margin-inline: auto">
    <Stack direction="row" :gap="2" align="center" justify="between">
      <Heading as="h3" :size="3">Working hours</Heading>
      <Badge role="status">{{ total }} hours a week</Badge>
    </Stack>
    <Stack as="ul" :gap="3" style="margin: 0; padding: 0; list-style: none">
      <Stack
        v-for="{ day, on, from, to } in week"
        :key="day"
        as="li"
        direction="row"
        :gap="3"
        align="center"
        wrap
        style="min-block-size: 36px"
      >
        <div style="inline-size: 130px">
          <Switch
            :label="day"
            :model-value="on"
            @update:model-value="(next) => change(day, { on: next })"
          />
        </div>
        <template v-if="on">
          <Stack direction="row" :gap="2" align="center">
            <TimePicker
              :aria-label="`${day}, from`"
              size="sm"
              :step="30"
              :hour-cycle="24"
              :clearable="false"
              :model-value="from"
              @update:model-value="(next) => next && change(day, { from: next })"
            />
            <Text tone="muted">to</Text>
            <TimePicker
              :aria-label="`${day}, to`"
              size="sm"
              :step="30"
              :hour-cycle="24"
              :clearable="false"
              :model-value="to"
              @update:model-value="(next) => next && change(day, { to: next })"
            />
          </Stack>
          <Badge v-if="to <= from" size="sm" tone="danger">Ends before it starts</Badge>
        </template>
        <Text v-else tone="muted">Nobody works</Text>
      </Stack>
    </Stack>
    <Stack :gap="2">
      <Heading as="h3" :size="4">Days off</Heading>
      <Stack direction="row" :gap="2" align="center" wrap>
        <Tag
          v-for="day in off"
          :key="day"
          :label="dayText(day)"
          removable
          @remove="off = off.filter((one) => one !== day)"
        />
        <DatePicker
          aria-label="Add a day off"
          size="sm"
          :model-value="null"
          @update:model-value="
            (day) => {
              if (day && !off.includes(day)) off = [...off, day].sort();
            }
          "
        />
      </Stack>
    </Stack>
  </Stack>
</template>
