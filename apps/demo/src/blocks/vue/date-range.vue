<!-- The days people ask for most, one press away, and a calendar for the rest. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { DatePicker, type DateRange, Field, Stack, Text } from '@flowact/ui-vue';

const TODAY = Date.UTC(2027, 0, 20);
const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const back = (days: number): DateRange => ({
  start: iso(TODAY - (days - 1) * DAY),
  end: iso(TODAY),
});
const PRESETS = [
  { label: 'Today', value: back(1) },
  { label: 'Last 7 days', value: back(7) },
  { label: 'Last 30 days', value: back(30) },
  { label: 'This month', value: { start: '2027-01-01', end: '2027-01-31' } },
  { label: 'Last year', value: { start: '2026-01-01', end: '2026-12-31' } },
];

const range = shallowRef<DateRange | null>(back(7));
const days = computed(() =>
  range.value?.start && range.value.end
    ? (Date.parse(range.value.end) - Date.parse(range.value.start)) / DAY + 1
    : 0
);
</script>

<template>
  <Stack :gap="2" style="max-inline-size: 420px; margin-inline: auto">
    <Field label="Days of the report">
      <DatePicker range :presets="PRESETS" v-model="range" />
    </Field>
    <Text tone="muted" size="sm" role="status">
      {{
        days
          ? `${days} ${days === 1 ? 'day' : 'days'}`
          : 'Choose the first and the last day'
      }}
    </Text>
  </Stack>
</template>
