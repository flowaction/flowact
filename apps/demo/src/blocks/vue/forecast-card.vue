<!-- What was sold, and where it goes if nothing changes, with the best and the worst case. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { line, plotTooltip, referenceLine } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Slider,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

interface Month {
  readonly month: string;
  readonly sold?: number;
  readonly likely?: number;
  readonly low?: number;
  readonly high?: number;
}
const SOLD = [31, 34, 33, 38, 41, 40, 45];
const NAMES = [
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
];
const X = [{ field: 'month' as const }];
const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum) * 1000) }];
const tooltip = plotTooltip({ trigger: 'axis' });
const REFERENCES = [referenceLine({ x: 'Jan', label: 'Today', dash: [4, 3] })];

const grow = ref(4);
const edges = ref(true);
const last = SOLD.at(-1)!;
const months = computed(() =>
  NAMES.map((month, i): Month => {
    const ahead = i - SOLD.length + 1;
    const likely = last * (1 + grow.value / 100) ** ahead;
    return {
      month,
      ...(ahead <= 0 && { sold: SOLD[i]! }),
      ...(ahead >= 0 && {
        likely,
        low: likely * (1 - 0.05 * ahead),
        high: likely * (1 + 0.05 * ahead),
      }),
    };
  })
);
const series = computed(() => [
  line<Month>({ value: 'sold', label: 'Sold' }),
  line<Month>({
    value: 'likely',
    label: 'Likely',
    marks: false,
    color: 'var(--fs-chart-2)',
  }),
  ...(edges.value
    ? [
        line<Month>({
          value: 'high',
          label: 'Best case',
          marks: false,
          color: 'var(--fs-chart-3)',
        }),
        line<Month>({
          value: 'low',
          label: 'Worst case',
          marks: false,
          color: 'var(--fs-chart-4)',
        }),
      ]
    : []),
]);
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle as="h3">Sales until May</CardTitle>
      <CardDescription>
        May is likely to bring {{ euros(Math.round(months.at(-1)!.likely!) * 1000) }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack direction="row" :gap="5" align="center" wrap>
          <Stack :gap="1" style="flex: 1 1 220px">
            <Text size="sm">Growth in a month: {{ grow }}%</Text>
            <Slider aria-label="Growth in a month" :min="-5" :max="10" v-model="grow" />
          </Stack>
          <Switch label="Best and worst case" v-model="edges" />
        </Stack>
        <Plot
          :dataset="months"
          label="Sold and expected by month"
          :x="X"
          :y="Y"
          :series="series"
          :references="REFERENCES"
          :tooltip="tooltip"
        />
      </Stack>
    </CardContent>
  </Card>
</template>
