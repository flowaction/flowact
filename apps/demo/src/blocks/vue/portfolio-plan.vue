<!-- All projects on one page: how each is doing, on one line of time. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const PROJECTS = [
  {
    name: 'Greenhouse retrofit',
    lead: 'Hana Seo',
    from: 0.3,
    to: 1.9,
    done: 55,
    state: 'On time',
  },
  {
    name: 'Pier 3 repair',
    lead: 'Ola Berg',
    from: 0.8,
    to: 2.4,
    done: 20,
    state: 'At risk',
  },
  {
    name: 'West side doors',
    lead: 'Kenji Arai',
    from: 1.5,
    to: 3.8,
    done: 5,
    state: 'On time',
  },
  {
    name: 'Old mill heating',
    lead: 'Ruth Okafor',
    from: 0,
    to: 3.1,
    done: 30,
    state: 'Late',
  },
  {
    name: 'Harbor lights',
    lead: 'Ines Moreau',
    from: 3.2,
    to: 5.6,
    done: 0,
    state: 'On time',
  },
] as const;
const TONE = { 'On time': 'success', 'At risk': 'warning', Late: 'danger' } as const;
const STATES = ['All', 'On time', 'At risk', 'Late'].map((value) => ({
  value,
  label: value,
}));
const TODAY = 0.6;

const status = ref('All');
const shown = computed(() =>
  PROJECTS.filter((one) => status.value === 'All' || one.state === status.value)
);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text size="sm" tone="muted" role="status">
        {{ shown.length }} of {{ PROJECTS.length }} projects
      </Text>
      <ToggleGroup
        label="State"
        size="sm"
        :items="STATES"
        :model-value="[status]"
        @update:model-value="
          ([next]) => {
            if (next) status = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </Stack>
    <TableScroll label="Projects">
      <Table style="min-inline-size: 680px">
        <TableHeader>
          <TableRow>
            <TableHead style="inline-size: 170px">Project</TableHead>
            <TableHead>
              <div
                :style="{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${MONTHS.length}, 1fr)`,
                }"
              >
                <span v-for="month in MONTHS" :key="month">{{ month }}</span>
              </div>
            </TableHead>
            <TableHead style="inline-size: 90px">State</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="{ name, lead, from, to, done, state: how } in shown"
            :key="name"
          >
            <TableCell>
              <Stack :gap="0">
                <Text weight="medium">{{ name }}</Text>
                <Text size="sm" tone="muted">{{ lead }}</Text>
              </Stack>
            </TableCell>
            <TableCell>
              <div style="position: relative; block-size: 22px">
                <div
                  :style="{
                    position: 'absolute',
                    insetBlock: '-8px',
                    insetInlineStart: `${(TODAY / MONTHS.length) * 100}%`,
                    borderInlineStart: '1px solid var(--fs-danger)',
                  }"
                />
                <div
                  role="img"
                  :aria-label="`${done}% done`"
                  :style="{
                    position: 'absolute',
                    insetBlock: '2px',
                    insetInlineStart: `${(from / MONTHS.length) * 100}%`,
                    inlineSize: `${((to - from) / MONTHS.length) * 100}%`,
                    borderRadius: '4px',
                    border: '1px solid var(--fs-primary)',
                    background: `linear-gradient(90deg, color-mix(in oklab, var(--fs-primary) 55%, transparent) ${done}%, transparent ${done}%)`,
                  }"
                />
              </div>
            </TableCell>
            <TableCell>
              <Badge size="sm" :tone="TONE[how]">{{ how }}</Badge>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
