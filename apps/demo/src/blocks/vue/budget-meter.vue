<!-- What is spent, what is promised, and what is left of a budget, for each part of it. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

const PARTS = [
  { name: 'Glass', plan: 12_600, spent: 12_600, promised: 0 },
  { name: 'Work', plan: 9400, spent: 4200, promised: 3100 },
  { name: 'Heating', plan: 7400, spent: 5100, promised: 3000 },
  { name: 'Lights', plan: 2600, spent: 0, promised: 1900 },
];
const COUNTS = [
  { value: 'spent', label: 'Spent' },
  { value: 'both', label: 'With promised' },
];

const count = ref('both');
const used = ({ spent, promised }: { spent: number; promised: number }) =>
  spent + (count.value === 'both' ? promised : 0);
const plan = PARTS.reduce((sum, one) => sum + one.plan, 0);
const all = computed(() => PARTS.reduce((sum, one) => sum + used(one), 0));
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Budget</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="5">
        <Stack direction="row" :gap="3" align="start" justify="between" wrap>
          <Stat size="lg">
            <StatLabel>Left</StatLabel>
            <StatValue>{{ euros(plan - all) }}</StatValue>
            <StatDescription>of {{ euros(plan) }}</StatDescription>
          </Stat>
          <ToggleGroup
            label="Count"
            size="sm"
            :items="COUNTS"
            :model-value="[count]"
            @update:model-value="
              ([next]) => {
                if (next) count = next;
              }
            "
            variant="segmented"
            :emptiable="false"
          />
        </Stack>
        <Stack v-for="part in PARTS" :key="part.name" :gap="2">
          <Stack direction="row" :gap="2" align="center">
            <Text weight="medium" style="flex: 1">{{ part.name }}</Text>
            <Badge v-if="used(part) - part.plan > 0" size="sm" tone="danger">
              {{ euros(used(part) - part.plan) }} over
            </Badge>
            <Text size="sm" tone="muted">
              {{ euros(used(part)) }} of {{ euros(part.plan) }}
            </Text>
          </Stack>
          <Progress
            :label="`${part.name}, used`"
            hide-label
            size="sm"
            :tone="
              used(part) - part.plan > 0
                ? 'danger'
                : used(part) > part.plan * 0.9
                  ? 'warning'
                  : 'primary'
            "
            :value="Math.min(used(part), part.plan)"
            :max="part.plan"
          />
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
