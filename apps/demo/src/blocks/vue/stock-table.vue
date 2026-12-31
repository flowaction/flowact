<!-- What is on the shelf, what runs out first, and an order for all that is low. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Progress,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
} from '@flowact/ui-vue';

const FIRST = [
  { name: 'Glass, 120 x 80', have: 4, low: 6, full: 24, week: 3 },
  { name: 'Oak frame', have: 31, low: 10, full: 40, week: 5 },
  { name: 'Seal, 10 m', have: 9, low: 8, full: 30, week: 4 },
  { name: 'Hinge', have: 0, low: 20, full: 120, week: 18 },
  { name: 'Valve', have: 14, low: 4, full: 16, week: 1 },
];
type Part = (typeof FIRST)[number];
const stateOf = ({ have, low }: Part) =>
  have === 0
    ? (['Gone', 'danger'] as const)
    : have <= low
      ? (['Low', 'warning'] as const)
      : (['Enough', 'success'] as const);

const parts = shallowRef<readonly Part[]>(FIRST);
const ordered = shallowRef<readonly string[]>([]);
const only = ref(false);
const low = computed(() => parts.value.filter((one) => one.have <= one.low));
const open = computed(() =>
  low.value.filter(({ name }) => !ordered.value.includes(name))
);
const arrive = () => {
  parts.value = parts.value.map((one) =>
    ordered.value.includes(one.name) ? { ...one, have: one.full } : one
  );
  ordered.value = [];
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Switch label="Only what is low" v-model="only" />
      <Stack direction="row" :gap="2">
        <Button v-if="ordered.length > 0" @press="arrive">It has arrived</Button>
        <Button
          variant="primary"
          :disabled="!open.length"
          @press="
            () => {
              const openBefore = open;
              ordered = [...ordered, ...openBefore.map(({ name }) => name)];
              toast.success(`${openBefore.length} parts ordered`);
            }
          "
        >
          Order what is low
        </Button>
      </Stack>
    </Stack>
    <TableScroll label="Stock">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Part</TableHead>
            <TableHead>State</TableHead>
            <TableHead>On the shelf</TableHead>
            <TableHead align="end">Lasts</TableHead>
            <TableHead align="end">To order</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="one in [...(only ? low : parts)].sort(
              (a, b) => a.have / a.week - b.have / b.week
            )"
            :key="one.name"
          >
            <TableCell>{{ one.name }}</TableCell>
            <TableCell>
              <Badge
                size="sm"
                :tone="ordered.includes(one.name) ? 'info' : stateOf(one)[1]"
              >
                {{ ordered.includes(one.name) ? 'Ordered' : stateOf(one)[0] }}
              </Badge>
            </TableCell>
            <TableCell>
              <Stack direction="row" :gap="2" align="center">
                <div style="inline-size: 110px">
                  <Progress
                    :label="`${one.name} on the shelf`"
                    hide-label
                    size="sm"
                    :tone="stateOf(one)[1]"
                    :value="one.have"
                    :max="one.full"
                  />
                </div>
                {{ one.have }} of {{ one.full }}
              </Stack>
            </TableCell>
            <TableCell align="end">
              {{
                one.have
                  ? `${Math.round(one.have / one.week)} ${Math.round(one.have / one.week) === 1 ? 'week' : 'weeks'}`
                  : 'None left'
              }}
            </TableCell>
            <TableCell align="end">
              {{ one.have <= one.low ? one.full - one.have : '' }}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
