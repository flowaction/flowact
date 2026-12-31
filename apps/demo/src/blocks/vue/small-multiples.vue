<!-- The same line for each team on the same scale, so they can be compared. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { line } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import { Column, Columns, Stack, Switch, Text, ToggleGroup } from '@flowact/ui-vue';

interface Week {
  readonly week: string;
  readonly hours: number;
}
const TEAMS = [
  { name: 'Glass', hours: [32, 36, 41, 38, 44, 40] },
  { name: 'Heating', hours: [18, 22, 20, 28, 26, 30] },
  { name: 'Lights', hours: [12, 10, 16, 14, 9, 11] },
  { name: 'Doors', hours: [28, 24, 25, 19, 16, 12] },
].map(({ name, hours }) => ({
  name,
  weeks: hours.map((each, i): Week => ({ week: `W${i + 1}`, hours: each })),
  last: hours.at(-1)!,
  change: hours.at(-1)! - hours[0]!,
}));
const X = [{ field: 'week' as const }];
const SERIES = [
  line<Week>({ value: 'hours', label: 'Hours', marks: false, area: true }),
];
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'last', label: 'Hours now' },
  { value: 'change', label: 'Change' },
];

const sort = ref('name');
const same = ref(true);
const teams = computed(() =>
  [...TEAMS].sort((a, b) =>
    sort.value === 'name'
      ? a.name.localeCompare(b.name)
      : b[sort.value as 'last'] - a[sort.value as 'last']
  )
);
const y = computed(() => [
  same.value ? { min: 0, max: 50, size: 30 } : { min: 0, size: 30 },
]);
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <ToggleGroup
        label="Sort by"
        size="sm"
        :items="SORTS"
        :model-value="[sort]"
        @update:model-value="
          ([next]) => {
            if (next) sort = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
      <Switch label="One scale for all" v-model="same" />
    </Stack>
    <Columns :columns="{ base: 1, sm: 2 }" :gap="4">
      <Column
        v-for="{ name, weeks, last, change } in teams"
        :key="name"
        style="--fs-chart-height: 140px"
      >
        <Stack :gap="2">
          <Stack direction="row" :gap="2" align="center">
            <Text weight="medium" style="flex: 1">{{ name }}</Text>
            <Text size="sm" tone="muted">
              {{ last }} hours, {{ change > 0 ? `${change} more` : `${-change} fewer` }}
            </Text>
          </Stack>
          <Plot
            :dataset="weeks"
            :label="`Hours of ${name}`"
            :x="X"
            :y="y"
            :series="SERIES"
            :legend="false"
          />
        </Stack>
      </Column>
    </Columns>
  </Stack>
</template>
