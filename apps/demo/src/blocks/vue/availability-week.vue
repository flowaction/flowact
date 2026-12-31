<!-- The hours you can be booked. Press the cells, or a whole day. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import {
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  VisuallyHidden,
} from '@flowact/ui-vue';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = [8, 9, 10, 11, 13, 14, 15, 16];
const START = DAYS.flatMap((day) =>
  day === 'Wed'
    ? []
    : HOURS.filter((hour) => hour > 8 && hour < 15).map((hour) => `${day} ${hour}`)
);

const free = shallowRef<ReadonlySet<string>>(new Set(START));
const put = (keys: readonly string[], on: boolean) => {
  free.value = new Set(
    on ? [...free.value, ...keys] : [...free.value].filter((key) => !keys.includes(key))
  );
};
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 640px; margin-inline: auto">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text role="status" weight="medium">{{ free.size }} hours a week</Text>
      <Stack direction="row" :gap="2">
        <Button size="sm" variant="ghost" @press="free = new Set()">Clear</Button>
        <Button size="sm" @press="free = new Set(START)">Usual hours</Button>
      </Stack>
    </Stack>
    <TableScroll label="Hours you can be booked">
      <Table size="sm">
        <TableHeader>
          <TableRow>
            <TableHead><VisuallyHidden>Hour</VisuallyHidden></TableHead>
            <TableHead v-for="day in DAYS" :key="day" align="center">
              <Button
                size="sm"
                variant="ghost"
                :aria-pressed="
                  HOURS.map((hour) => `${day} ${hour}`).every((key) => free.has(key))
                "
                :aria-label="`${day}, the whole day`"
                @press="
                  put(
                    HOURS.map((hour) => `${day} ${hour}`),
                    !HOURS.map((hour) => `${day} ${hour}`).every((key) => free.has(key))
                  )
                "
              >
                {{ day }}
              </Button>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="hour in HOURS" :key="hour">
            <TableHead scope="row">{{ hour }}:00</TableHead>
            <TableCell v-for="day in DAYS" :key="day" style="padding: 2px">
              <button
                type="button"
                :aria-pressed="free.has(`${day} ${hour}`)"
                :aria-label="`${day}, ${hour}:00`"
                @click="put([`${day} ${hour}`], !free.has(`${day} ${hour}`))"
                :style="{
                  display: 'block',
                  inlineSize: '100%',
                  minInlineSize: '48px',
                  blockSize: '28px',
                  border: '1px solid var(--fs-border)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  background: free.has(`${day} ${hour}`)
                    ? 'var(--fs-primary)'
                    : 'transparent',
                }"
              />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
