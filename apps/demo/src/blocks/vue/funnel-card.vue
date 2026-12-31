<!-- Where people stop on the way: how many are left at each step, and the step that loses the most. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { funnel, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  ToggleGroup,
} from '@flowact/ui-vue';

interface Step {
  readonly step: string;
  readonly people: number;
}
const STEPS = ['Opened the page', 'Chose a day', 'Gave an address', 'Booked'];
const COUNTS: Readonly<Record<string, readonly number[]>> = {
  computer: [4200, 2810, 2320, 1980],
  phone: [6900, 3650, 1240, 890],
};
const DEVICES = [
  { value: 'computer', label: 'Computer' },
  { value: 'phone', label: 'Phone' },
];
const series = [
  funnel<Step>({
    category: 'step',
    value: 'people',
    label: 'People',
    gap: 4,
    cornerRadius: 4,
    orientation: 'horizontal',
  }),
];
const tooltip = plotTooltip();

const on = ref('phone');
const steps = computed(() =>
  STEPS.map((step, i): Step => ({ step, people: COUNTS[on.value]![i]! }))
);
const kept = computed(() =>
  steps.value.map(({ people }, i) => (i ? people / steps.value[i - 1]!.people : 1))
);
const worst = computed(() => kept.value.indexOf(Math.min(...kept.value)));
</script>

<template>
  <Card>
    <CardHeader>
      <Stack direction="row" :gap="3" align="center" justify="between" wrap>
        <CardTitle as="h3">Bookings</CardTitle>
        <ToggleGroup
          label="Device"
          size="sm"
          :items="DEVICES"
          :model-value="[on]"
          @update:model-value="
            ([next]) => {
              if (next) on = next;
            }
          "
          variant="segmented"
          :emptiable="false"
        />
      </Stack>
    </CardHeader>
    <CardContent>
      <Columns :columns="{ base: 1, md: 5 }" :gap="5" style="align-items: center">
        <Column :span="{ base: 1, md: 3 }">
          <Plot
            :dataset="steps"
            label="People left at each step"
            :series="series"
            :legend="false"
            :tooltip="tooltip"
          />
        </Column>
        <Column :span="{ base: 1, md: 2 }">
          <ItemList divided>
            <li v-for="({ step, people }, i) in steps" :key="step">
              <Item size="sm">
                <ItemContent>
                  <ItemTitle>{{ step }}</ItemTitle>
                  <ItemDescription>
                    {{ people.toLocaleString('en-US') }} people
                  </ItemDescription>
                </ItemContent>
                <ItemActions v-if="i > 0">
                  <Badge size="sm" :tone="i === worst ? 'danger' : 'success'">
                    {{ Math.round(kept[i]! * 100) }}% stay
                  </Badge>
                </ItemActions>
              </Item>
            </li>
          </ItemList>
        </Column>
      </Columns>
    </CardContent>
  </Card>
</template>
