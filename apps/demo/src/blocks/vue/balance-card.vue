<!-- What is in the account, what comes in and goes out, and what is left at the end. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Alert,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  Text,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

const ITEMS = [
  { id: 1, what: 'Clara Mendes, invoice 014', sum: 12_600, day: 'January 21' },
  { id: 2, what: 'Porto Glass', sum: -8200, day: 'January 22' },
  { id: 3, what: 'Wages', sum: -9400, day: 'January 29' },
  { id: 4, what: 'Oscar Lind, invoice 011', sum: 3100, day: 'January 30' },
];
const NOW = 7850;

const off = shallowRef<readonly number[]>([]);
const after = (i: number) =>
  ITEMS.slice(0, i + 1).reduce(
    (all, one) => all + (off.value.includes(one.id) ? 0 : one.sum),
    NOW
  );
const rows = computed(() =>
  ITEMS.map((one, i) => ({ ...one, on: !off.value.includes(one.id), left: after(i) }))
);
const least = computed(() => Math.min(...rows.value.map((one) => one.left)));
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">The account until February</CardTitle>
      <CardDescription>Take a line out to see what happens without it.</CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack direction="row" :gap="6" wrap>
          <Stat>
            <StatLabel>Today</StatLabel>
            <StatValue>{{ euros(NOW) }}</StatValue>
          </Stat>
          <Stat>
            <StatLabel>On January 31</StatLabel>
            <StatValue>{{ euros(after(ITEMS.length)) }}</StatValue>
          </Stat>
        </Stack>
        <Stack
          v-for="{ id, what, sum, day, on, left } in rows"
          :key="id"
          direction="row"
          :gap="3"
          align="center"
        >
          <Checkbox
            :aria-label="`Count ${what}`"
            :model-value="on"
            @update:model-value="
              (next) => {
                off = next ? off.filter((one) => one !== id) : [...off, id];
              }
            "
          />
          <Stack :gap="0" style="flex: 1; min-inline-size: 0">
            <Text>{{ what }}</Text>
            <Text size="sm" tone="muted">{{ day }}</Text>
          </Stack>
          <Stack :gap="0" align="end">
            <Text weight="medium">{{ sum > 0 ? '+' : '' }}{{ euros(sum) }}</Text>
            <Text size="sm" :tone="left < 0 ? 'danger' : 'muted'">
              {{ euros(left) }} left
            </Text>
          </Stack>
        </Stack>
        <Alert :tone="least < 0 ? 'danger' : 'success'" live="polite">
          <AlertTitle>
            {{
              least < 0
                ? `At one point ${euros(-least)} are missing`
                : 'There is always enough'
            }}
          </AlertTitle>
        </Alert>
      </Stack>
    </CardContent>
  </Card>
</template>
