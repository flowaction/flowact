<!-- A number with the line that led to it. -->
<script setup lang="ts">
import { line } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Card,
  CardContent,
  Columns,
  Stat,
  StatChange,
  StatLabel,
  StatValue,
} from '@flowact/ui-vue';

interface Point {
  readonly day: string;
  readonly value: number;
}
const series = [
  line<Point>({
    value: 'value',
    label: 'Value',
    area: true,
    curve: 'monotoneX',
    marks: false,
  }),
];
const X = [{ field: 'day' as const, position: 'none' as const }];
const Y = [{ position: 'none' as const }];
const NUMBERS = [
  {
    label: 'Visits',
    value: '8,420',
    change: '9%',
    up: true,
    line: [40, 44, 41, 52, 58, 55, 63, 70, 68, 76],
  },
  {
    label: 'New customers',
    value: '312',
    change: '4%',
    up: true,
    line: [22, 20, 25, 24, 28, 27, 31, 30, 33, 35],
  },
  {
    label: 'Open questions',
    value: '27',
    change: '11',
    up: false,
    line: [60, 58, 61, 50, 47, 44, 40, 33, 30, 27],
  },
].map((one) => ({
  ...one,
  points: one.line.map((value, i): Point => ({ day: `Jan ${i + 1}`, value })),
}));
</script>

<template>
  <Columns :columns="{ base: 1, md: 3 }" :gap="4">
    <Card
      v-for="{ label, value, change, up, points } in NUMBERS"
      :key="label"
      size="sm"
    >
      <CardContent>
        <Stat>
          <StatLabel>{{ label }}</StatLabel>
          <StatValue>{{ value }}</StatValue>
          <StatChange :direction="up ? 'up' : 'down'" tone="success">
            {{ change }}
          </StatChange>
        </Stat>
        <div style="--fs-chart-height: 64px">
          <Plot
            :dataset="points"
            :label="`${label}, ten days`"
            :x="X"
            :y="Y"
            :series="series"
            :legend="false"
          />
        </div>
      </CardContent>
    </Card>
  </Columns>
</template>
