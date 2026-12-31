<!-- What people think: the middle, how the stars are spread, and what they wrote. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Button,
  Column,
  Columns,
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Progress,
  Rating,
  Stack,
  Text,
} from '@flowact/ui-vue';

const SAID = [
  { who: 'Clara Mendes', stars: 5, text: 'Warm in winter for the first time.' },
  { who: 'Tomas Berg', stars: 4, text: 'Good work, two days later than planned.' },
  { who: 'Priya Nair', stars: 5, text: 'They cleaned up every evening.' },
  { who: 'Oscar Lind', stars: 2, text: 'I had to call three times.' },
];
const COUNTS = [
  { stars: 5, count: 62 },
  { stars: 4, count: 24 },
  { stars: 3, count: 7 },
  { stars: 2, count: 5 },
  { stars: 1, count: 2 },
];
const ALL = COUNTS.reduce((sum, one) => sum + one.count, 0);
const MIDDLE = COUNTS.reduce((sum, one) => sum + one.stars * one.count, 0) / ALL;

const only = ref<number>();
const shown = computed(() =>
  SAID.filter(({ stars }) => !only.value || stars === only.value)
);
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Stack :gap="3">
        <Stack direction="row" :gap="3" align="center">
          <Text as="strong" size="lg" weight="bold">{{ MIDDLE.toFixed(1) }}</Text>
          <Stack :gap="0">
            <Rating
              aria-label="Middle of all"
              :model-value="Math.round(MIDDLE * 2) / 2"
              :step="0.5"
              read-only
              size="sm"
            />
            <Text size="sm" tone="muted">{{ ALL }} answers</Text>
          </Stack>
        </Stack>
        <Button
          v-for="{ stars, count } in COUNTS"
          :key="stars"
          :variant="only === stars ? 'secondary' : 'ghost'"
          :aria-pressed="only === stars"
          @press="only = only === stars ? undefined : stars"
          style="
            display: grid;
            grid-template-columns: 60px 1fr 30px;
            gap: 10px;
            align-items: center;
          "
        >
          <span>{{ stars }} {{ stars === 1 ? 'star' : 'stars' }}</span>
          <span aria-hidden="true">
            <Progress
              :label="`${stars} stars`"
              hide-label
              size="sm"
              :value="count"
              :max="ALL"
            />
          </span>
          <span>{{ count }}</span>
        </Button>
      </Stack>
    </Column>
    <Column>
      <Stack :gap="3">
        <template v-if="shown.length">
          <Item v-for="{ who, stars, text } in shown" :key="who" variant="outline">
            <ItemContent>
              <ItemTitle>{{ who }}</ItemTitle>
              <Rating
                :aria-label="`Stars of ${who}`"
                :model-value="stars"
                read-only
                size="sm"
              />
              <ItemDescription>{{ text }}</ItemDescription>
            </ItemContent>
          </Item>
        </template>
        <Text v-else tone="muted">Nobody wrote a word with {{ only }} stars.</Text>
      </Stack>
    </Column>
  </Columns>
</template>
