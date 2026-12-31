<!-- Measured parts between two limits, and those that are out of them. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { line, referenceArea } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Slider,
  Stack,
  Text,
} from '@flowact/ui-vue';

interface Part {
  readonly part: string;
  readonly mm: number;
}
const PARTS: readonly Part[] = [
  8.02, 7.98, 8.05, 8.01, 7.94, 8.03, 8.11, 8.0, 7.97, 8.04, 7.88, 8.02, 8.06, 7.99,
].map((mm, i) => ({ part: String(i + 1), mm }));
const X = [{ field: 'part' as const, label: 'Part' }];
const Y = [
  { min: 7.8, max: 8.2, size: 48, format: (is: unknown) => Number(is).toFixed(2) },
];
const SERIES = [line<Part>({ value: 'mm', label: 'Thickness, mm' })];

const off = ref(0.1);
const references = computed(() => [
  referenceArea({ y: [8 - off.value, 8 + off.value] }),
]);
const bad = computed(() =>
  PARTS.filter(({ mm }) => Math.abs(mm - 8) > off.value + 1e-9)
);
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle as="h3">Thickness of the glass</CardTitle>
      <CardDescription>
        8 mm, and {{ off.toFixed(2) }} mm more or less is good
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Plot
          :dataset="PARTS"
          label="Thickness of each part"
          :x="X"
          :y="Y"
          :series="SERIES"
          :references="references"
          :legend="false"
        />
        <Stack :gap="1">
          <Text size="sm">Allowed difference: {{ off.toFixed(2) }} mm</Text>
          <Slider
            aria-label="Allowed difference"
            :min="0.02"
            :max="0.15"
            :step="0.01"
            v-model="off"
          />
        </Stack>
        <Alert :tone="bad.length ? 'warning' : 'success'" live="polite">
          <AlertTitle>
            {{
              bad.length
                ? `${bad.length} of ${PARTS.length} are out`
                : 'Every part is good'
            }}
          </AlertTitle>
          <AlertDescription v-if="bad.length > 0">
            {{ bad.map(({ part, mm }) => `Part ${part}: ${mm.toFixed(2)}`).join(', ') }}
          </AlertDescription>
        </Alert>
      </Stack>
    </CardContent>
  </Card>
</template>
