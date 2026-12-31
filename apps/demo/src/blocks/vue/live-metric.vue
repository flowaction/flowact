<!-- A number that moves by itself, with the last minute behind it. Hold it to read it. -->
<script setup lang="ts">
import { computed, ref, shallowRef, watchEffect } from 'vue';
import { line } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
} from '@flowact/ui-vue';

interface Point {
  readonly at: string;
  readonly people: number;
}
const START: readonly Point[] = Array.from({ length: 24 }, (_, i) => ({
  at: String(i),
  people: 210 + ((i * 37) % 60),
}));
const X = [{ field: 'at' as const, position: 'none' as const }];
const Y = [{ min: 0, max: 350, size: 36 }];
const SERIES = [
  line<Point>({ value: 'people', label: 'People', marks: false, area: true }),
];

const points = shallowRef(START);
const on = ref(true);
// Stands in for the news from your server.
watchEffect(
  (onCleanup) => {
    if (!on.value) return;
    const timer = setInterval(() => {
      points.value = ((all) => {
        const last = all.at(-1)!;
        const next = Math.max(
          120,
          Math.min(330, last.people + ((Number(last.at) * 53) % 41) - 20)
        );
        return [...all.slice(1), { at: String(Number(last.at) + 1), people: next }];
      })(points.value);
    }, 1500);
    onCleanup(() => clearInterval(timer));
  },
  { flush: 'post' }
);
const now = computed(() => points.value.at(-1)!.people);
const before = computed(() => points.value.at(-2)!.people);
const most = computed(() => Math.max(...points.value.map(({ people }) => people)));
</script>

<template>
  <Card style="max-inline-size: 600px; margin-inline: auto">
    <CardContent>
      <Stack :gap="4">
        <Stack direction="row" :gap="3" align="start" justify="between" wrap>
          <Stat size="lg">
            <StatLabel>On the site now</StatLabel>
            <StatValue>{{ now }}</StatValue>
            <StatDescription>
              {{
                now === before
                  ? 'As a moment ago'
                  : `${Math.abs(now - before)} ${now > before ? 'more' : 'fewer'} than a moment ago`
              }}, at most {{ most }}
            </StatDescription>
          </Stat>
          <Stack direction="row" :gap="2" align="center">
            <Badge role="status" :tone="on ? 'success' : 'warning'">
              {{ on ? 'Live' : 'Held' }}
            </Badge>
            <Button size="sm" @press="on = !on">{{ on ? 'Hold' : 'Go on' }}</Button>
          </Stack>
        </Stack>
        <div style="--fs-chart-height: 140px">
          <Plot
            :dataset="points"
            label="People on the site"
            :x="X"
            :y="Y"
            :series="SERIES"
            :legend="false"
          />
        </div>
      </Stack>
    </CardContent>
  </Card>
</template>
