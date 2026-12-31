<!-- One row of filters that every card of the page follows. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { bar, pie, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Columns,
  Select,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  ToggleGroup,
} from '@flowact/ui-vue';

const TEAMS = ['Design', 'Field', 'Office'];
const KINDS = ['Planned', 'Repair', 'Meeting'];
const WEEKS = ['Jan 4', 'Jan 11', 'Jan 18', 'Jan 25'];
const WORK = WEEKS.flatMap((week, w) =>
  TEAMS.flatMap((team, t) =>
    KINDS.map((kind, k) => ({
      week,
      team,
      kind,
      hours: 12 + ((w * 11 + t * 17 + k * 23) % 40),
    }))
  )
);
const asItems = (list: readonly string[]) =>
  list.map((value) => ({ value, label: value }));
const weekSeries = [
  bar<{ week: string; hours: number }>({ value: 'hours', label: 'Hours', radius: 3 }),
];
const kindSeries = [
  pie<{ kind: string; hours: number }>({
    category: 'kind',
    value: 'hours',
    innerRadius: '60%',
    label: 'Hours',
  }),
];
const X = [{ field: 'week' as const }];
const tooltip = plotTooltip();

const team = ref<string | null>(null);
const kinds = shallowRef<readonly string[]>(KINDS);
const work = computed(() =>
  WORK.filter(
    (one) => (!team.value || one.team === team.value) && kinds.value.includes(one.kind)
  )
);
const weeks = computed(() =>
  WEEKS.map((week) => ({
    week,
    hours: work.value
      .filter((one) => one.week === week)
      .reduce((sum, one) => sum + one.hours, 0),
  }))
);
const parts = computed(() =>
  kinds.value.map((kind) => ({
    kind,
    hours: work.value
      .filter((one) => one.kind === kind)
      .reduce((sum, one) => sum + one.hours, 0),
  }))
);
const total = computed(() => weeks.value.reduce((sum, one) => sum + one.hours, 0));
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Select
        aria-label="Team"
        :items="asItems(TEAMS)"
        placeholder="Every team"
        clearable
        v-model="team"
      />
      <ToggleGroup
        label="Kind of work"
        :items="asItems(KINDS)"
        v-model="kinds"
        multiple
        :emptiable="false"
        variant="outline"
      />
      <Button
        variant="ghost"
        :disabled="!team && kinds.length === KINDS.length"
        @press="
          team = null;
          kinds = KINDS;
        "
      >
        Reset
      </Button>
    </Stack>
    <Columns :columns="{ base: 1, md: 3 }" :gap="4">
      <Card size="sm">
        <CardContent>
          <Stat size="lg">
            <StatLabel>Hours</StatLabel>
            <StatValue>{{ total }}</StatValue>
          </Stat>
          <Stat>
            <StatLabel>A week</StatLabel>
            <StatValue>{{ Math.round(total / WEEKS.length) }}</StatValue>
          </Stat>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader><CardTitle as="h3">By week</CardTitle></CardHeader>
        <CardContent style="--fs-chart-height: 180px">
          <Plot
            :dataset="weeks"
            label="Hours by week"
            :x="X"
            :series="weekSeries"
            :legend="false"
            :tooltip="tooltip"
          />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader><CardTitle as="h3">By kind</CardTitle></CardHeader>
        <CardContent style="--fs-chart-height: 180px">
          <Plot
            :dataset="parts"
            label="Hours by kind"
            :series="kindSeries"
            :tooltip="tooltip"
          />
        </CardContent>
      </Card>
    </Columns>
  </Stack>
</template>
