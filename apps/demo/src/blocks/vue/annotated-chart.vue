<!-- A line with the days that explain it. Add a note of your own. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { line, plotTooltip, referenceLine } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import { Button, Field, Form, Input, NativeSelect, Stack, Tag } from '@flowact/ui-vue';

interface Day {
  readonly day: string;
  readonly people: number;
}
const DAYS: readonly Day[] = [
  310, 324, 318, 340, 335, 520, 610, 480, 402, 390, 260, 255, 388, 396,
].map((people, i) => ({ day: `Jan ${i + 5}`, people }));
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, max: 800, size: 44 }];
const SERIES = [
  line<Day>({ value: 'people', label: 'Visitors', marks: false, area: true }),
];
/** Notes of days close together stand at different heights. */
const PLACES = ['start', 'end', 'middle'] as const;
const tooltip = plotTooltip({ trigger: 'axis' });

const notes = shallowRef([
  { day: 'Jan 10', text: 'In the news' },
  { day: 'Jan 15', text: 'Server down' },
]);
const day = ref('Jan 17');
const references = computed(() =>
  notes.value.map((one, i) =>
    referenceLine({
      x: one.day,
      label: one.text,
      labelAt: PLACES[i % 3]!,
      dash: [4, 3],
    })
  )
);
</script>

<template>
  <Stack :gap="4">
    <Plot
      :dataset="DAYS"
      label="Visitors by day"
      :x="X"
      :y="Y"
      :series="SERIES"
      :references="references"
      :legend="false"
      :tooltip="tooltip"
    />
    <Stack direction="row" :gap="2" wrap>
      <Tag
        v-for="one in notes"
        :key="one.day"
        :label="`${one.day}: ${one.text}`"
        removable
        @remove="notes = notes.filter((each) => each !== one)"
      />
    </Stack>
    <Form
      @submit="
        ({ text }) => {
          notes = [
            ...notes.filter((one) => one.day !== day),
            { day, text: String(text) },
          ];
        }
      "
    >
      <Stack direction="row" :gap="2" align="end" wrap>
        <div style="inline-size: 120px">
          <Field label="Day">
            <NativeSelect
              :items="DAYS.map((one) => ({ value: one.day, label: one.day }))"
              v-model="day"
            />
          </Field>
        </div>
        <div style="flex: 1 1 160px">
          <Field label="What happened" name="text" required>
            <Input :maxlength="24" />
          </Field>
        </div>
        <Button type="submit">Add the note</Button>
      </Stack>
    </Form>
  </Stack>
</template>
