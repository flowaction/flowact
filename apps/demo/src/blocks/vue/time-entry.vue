<!-- The hours of a week for each task, with the sum of each day and each row. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  Button,
  NumberInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
} from '@flowact/ui-vue';

const DAYS = ['Mon 18', 'Tue 19', 'Wed 20', 'Thu 21', 'Fri 22'];
const FIRST: Readonly<Record<string, readonly (number | null)[]>> = {
  'Install the glass': [4, 6, 8, null, null],
  'Repair at Pier 3': [3, 2, null, null, null],
  Meetings: [1, null, 1, null, null],
};
const sum = (hours: readonly (number | null)[]) =>
  hours.reduce<number>((all, one) => all + (one ?? 0), 0);

const week = shallowRef(FIRST);
const names = computed(() => Object.keys(week.value));
const day = (i: number) => sum(names.value.map((name) => week.value[name]![i]!));
const total = computed(() => sum(DAYS.map((_, i) => day(i))));
</script>

<template>
  <Stack :gap="3">
    <TableScroll label="Hours of the week">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Task</TableHead>
            <TableHead v-for="name in DAYS" :key="name">{{ name }}</TableHead>
            <TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="name in names" :key="name">
            <TableCell>{{ name }}</TableCell>
            <TableCell v-for="(on, i) in DAYS" :key="on">
              <div style="inline-size: 78px">
                <NumberInput
                  :aria-label="`${name}, ${on}`"
                  size="sm"
                  :min="0"
                  :max="24"
                  :step="0.5"
                  :model-value="week[name]![i] ?? null"
                  @update:model-value="
                    (hours) => {
                      week = {
                        ...week,
                        [name]: week[name]!.map((was, at) => (at === i ? hours : was)),
                      };
                    }
                  "
                />
              </div>
            </TableCell>
            <TableCell align="end">{{ sum(week[name]!) }}</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All</TableCell>
            <TableCell v-for="(on, i) in DAYS" :key="on">
              {{ day(i) }}
              <template v-if="day(i) > 8">
                {{ ' ' }}
                <Badge size="sm" tone="warning">Over 8</Badge>
              </template>
            </TableCell>
            <TableCell align="end">{{ total }}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </TableScroll>
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text tone="muted" size="sm" role="status">
        {{
          total >= 40 ? 'The week is full.' : `${40 - total} of 40 hours are missing.`
        }}
      </Text>
      <Stack direction="row" :gap="2">
        <Button
          @press="
            week = Object.fromEntries(
              names.map((name) => [
                name,
                DAYS.map((_, i) => week[name]![i] ?? (i ? week[name]![i - 1]! : null)),
              ])
            )
          "
        >
          Copy the day before
        </Button>
        <Button variant="primary" @press="toast.success(`${total} hours sent`)">
          Send
        </Button>
      </Stack>
    </Stack>
  </Stack>
</template>
