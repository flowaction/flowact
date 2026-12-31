<!-- Parts of a whole: a ring, its total in the middle, and a list that takes parts out of the count. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { pie, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Column,
  Columns,
  Stack,
  Text,
} from '@flowact/ui-vue';

const PARTS = ['Install', 'Repair', 'Travel', 'Meetings', 'Office'].map((kind, i) => ({
  kind,
  hours: [148, 86, 41, 32, 23][i]!,
  color: `var(--fs-chart-${i + 1})`,
}));
type Part = (typeof PARTS)[number];
const tooltip = plotTooltip();
const series = [
  pie<Part>({
    category: 'kind',
    value: 'hours',
    innerRadius: '68%',
    padAngle: 2,
    cornerRadius: 3,
    label: 'Hours',
  }),
];

const off = shallowRef<readonly string[]>([]);
const shown = computed(() =>
  PARTS.map((one) => (off.value.includes(one.kind) ? { ...one, hours: 0 } : one))
);
const total = computed(() => shown.value.reduce((sum, one) => sum + one.hours, 0));
</script>

<template>
  <Card style="max-inline-size: 640px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Where the hours go</CardTitle></CardHeader>
    <CardContent>
      <Columns :columns="{ base: 1, sm: 2 }" :gap="5" style="align-items: center">
        <Column style="position: relative; --fs-chart-height: 220px">
          <Plot
            :dataset="shown"
            label="Hours by kind of work"
            :series="series"
            :legend="false"
            :tooltip="tooltip"
          />
          <Stack
            align="center"
            justify="center"
            :gap="0"
            style="position: absolute; inset: 0; pointer-events: none"
          >
            <Text as="strong" size="lg" weight="bold">{{ total }}</Text>
            <Text size="sm" tone="muted">hours</Text>
          </Stack>
        </Column>
        <Column>
          <Stack :gap="3">
            <Stack
              v-for="{ kind, hours, color } in PARTS"
              :key="kind"
              direction="row"
              :gap="2"
              align="center"
            >
              <span
                aria-hidden="true"
                :style="{
                  inlineSize: '10px',
                  blockSize: '10px',
                  borderRadius: '3px',
                  background: color,
                }"
              />
              <div style="flex: 1">
                <Checkbox
                  :label="kind"
                  :model-value="!off.includes(kind)"
                  :disabled="off.length === PARTS.length - 1 && !off.includes(kind)"
                  @update:model-value="
                    (on) => {
                      off = on ? off.filter((one) => one !== kind) : [...off, kind];
                    }
                  "
                />
              </div>
              <Text>{{ hours }}</Text>
              <Text tone="muted" size="sm" style="inline-size: 40px; text-align: end">
                {{ off.includes(kind) ? '' : `${Math.round((hours / total) * 100)}%` }}
              </Text>
            </Stack>
          </Stack>
        </Column>
      </Columns>
    </CardContent>
  </Card>
</template>
