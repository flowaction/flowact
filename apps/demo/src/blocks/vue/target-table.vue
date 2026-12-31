<!-- What was planned and what came of it, for each team, with a bar that shows the goal. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

const TEAMS = [
  { name: 'North', goal: 42_000, now: 45_300 },
  { name: 'South', goal: 38_000, now: 30_100 },
  { name: 'East', goal: 25_000, now: 24_200 },
  { name: 'West', goal: 18_000, now: 9400 },
];
const MOST = 50_000;
const tone = (share: number) =>
  share >= 1 ? 'success' : share >= 0.75 ? 'warning' : 'danger';

const only = ref(false);
const shown = computed(() =>
  TEAMS.filter(({ goal, now }) => !only.value || now < goal).sort(
    (a, b) => b.now / b.goal - a.now / a.goal
  )
);
</script>

<template>
  <Stack :gap="3">
    <Switch label="Only those below the goal" v-model="only" />
    <TableScroll label="Goals by team">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Team</TableHead>
            <TableHead align="end">Sales</TableHead>
            <TableHead style="inline-size: 40%; min-inline-size: 180px">
              Against the goal
            </TableHead>
            <TableHead align="end">Goal</TableHead>
            <TableHead align="end">Reached</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ name, goal, now } in shown" :key="name">
            <TableCell>{{ name }}</TableCell>
            <TableCell align="end">{{ euros(now) }}</TableCell>
            <TableCell>
              <div
                role="img"
                :aria-label="`${euros(now)} of ${euros(goal)}`"
                style="
                  position: relative;
                  block-size: 16px;
                  border-radius: 3px;
                  background: var(--fs-item-active-bg);
                "
              >
                <div
                  :style="{
                    position: 'absolute',
                    insetBlock: '4px',
                    insetInlineStart: '0',
                    inlineSize: `${(now / MOST) * 100}%`,
                    background: `var(--fs-${now < goal ? 'primary' : 'success'})`,
                  }"
                />
                <div
                  :style="{
                    position: 'absolute',
                    insetBlock: '0',
                    insetInlineStart: `${(goal / MOST) * 100}%`,
                    borderInlineStart: '3px solid var(--fs-fg)',
                  }"
                />
              </div>
            </TableCell>
            <TableCell align="end">{{ euros(goal) }}</TableCell>
            <TableCell align="end">
              <Badge size="sm" :tone="tone(now / goal)">
                {{ Math.round((now / goal) * 100) }}%
              </Badge>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
