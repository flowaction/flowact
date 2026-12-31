<!-- Hours of each person in each week. A cell that is too full opens to what fills it. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Badge,
  Button,
  Popover,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-vue';

const WEEKS = ['Jan 18', 'Jan 25', 'Feb 1', 'Feb 8', 'Feb 15'];
interface Work {
  readonly what: string;
  readonly hours: number;
}
const PEOPLE: readonly {
  readonly name: string;
  readonly weeks: readonly (readonly Work[])[];
}[] = [
  {
    name: 'Hana Seo',
    weeks: [
      [
        { what: 'Site walk', hours: 8 },
        { what: 'Permits', hours: 12 },
      ],
      [{ what: 'Permits', hours: 16 }],
      [{ what: 'Final check', hours: 24 }],
      [],
      [{ what: 'Hand over', hours: 10 }],
    ],
  },
  {
    name: 'Ola Berg',
    weeks: [
      [{ what: 'Old frames', hours: 40 }],
      [
        { what: 'New frames', hours: 32 },
        { what: 'Repair at Pier 3', hours: 16 },
      ],
      [{ what: 'Doors', hours: 30 }],
      [{ what: 'Doors', hours: 20 }],
      [],
    ],
  },
  {
    name: 'Kenji Arai',
    weeks: [
      [{ what: 'Order the glass', hours: 12 }],
      [
        { what: 'Install the glass', hours: 40 },
        { what: 'Repair at Pier 3', hours: 12 },
      ],
      [{ what: 'Install the glass', hours: 36 }],
      [{ what: 'West side', hours: 28 }],
      [{ what: 'West side', hours: 40 }],
    ],
  },
  {
    name: 'Ruth Okafor',
    weeks: [
      [],
      [{ what: 'Heating', hours: 32 }],
      [{ what: 'Heating', hours: 18 }],
      [{ what: 'Pump', hours: 24 }],
      [],
    ],
  },
];
const FULL = 40;

const free = ref(false);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text size="sm" tone="muted">
        Hours, of {{ FULL }} in a week. Press one to see the work.
      </Text>
      <Switch label="Show what is free" v-model="free" />
    </Stack>
    <TableScroll label="Load by week">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Person</TableHead>
            <TableHead v-for="week in WEEKS" :key="week" align="center">
              {{ week }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ name, weeks } in PEOPLE" :key="name">
            <TableCell>{{ name }}</TableCell>
            <TableCell
              v-for="(work, i) in weeks"
              :key="i"
              align="center"
              :style="{
                background:
                  work.reduce((all, one) => all + one.hours, 0) > FULL
                    ? 'color-mix(in oklab, var(--fs-danger) 18%, transparent)'
                    : `color-mix(in oklab, var(--fs-primary) ${Math.round(work.reduce((all, one) => all + one.hours, 0) * 0.7)}%, transparent)`,
              }"
            >
              <Popover :title="`${name}, week of ${WEEKS[i]}`">
                <template #trigger="props">
                  <Button
                    size="sm"
                    variant="ghost"
                    :aria-label="`${free ? FULL - work.reduce((all, one) => all + one.hours, 0) : work.reduce((all, one) => all + one.hours, 0)}, ${name}, week of ${WEEKS[i]}`"
                    v-bind="props"
                  >
                    {{
                      free
                        ? FULL - work.reduce((all, one) => all + one.hours, 0)
                        : work.reduce((all, one) => all + one.hours, 0)
                    }}
                  </Button>
                </template>
                <template #default>
                  <Stack :gap="2" style="inline-size: 240px">
                    <template v-if="work.length">
                      <Stack
                        v-for="{ what, hours: each } in work"
                        :key="what"
                        direction="row"
                        justify="between"
                        :gap="3"
                      >
                        <Text>{{ what }}</Text>
                        <Text tone="muted">{{ each }} hours</Text>
                      </Stack>
                    </template>
                    <Text v-else tone="muted">Nothing yet.</Text>
                    <Badge
                      v-if="work.reduce((all, one) => all + one.hours, 0) > FULL"
                      tone="danger"
                    >
                      {{ work.reduce((all, one) => all + one.hours, 0) - FULL }} hours
                      too many
                    </Badge>
                  </Stack>
                </template>
              </Popover>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
