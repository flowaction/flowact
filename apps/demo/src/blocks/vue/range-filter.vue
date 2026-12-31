<!-- From and to, by hand or with the slider, over the picture of how many there are at each price. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Button, Field, NumberInput, Slider, Stack, Text } from '@flowact/ui-vue';

const STEP = 50,
  MAX = 1000;
const PRICES = Array.from({ length: 180 }, (_, i) =>
  Math.round(80 + 860 * (((i * 61) % 180) / 180) ** 1.7)
);
const BINS = Array.from(
  { length: MAX / STEP },
  (_, i) => PRICES.filter((price) => price >= i * STEP && price < (i + 1) * STEP).length
);
const TALLEST = Math.max(...BINS);
const euros = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const range = shallowRef<readonly number[]>([100, 450]);
const from = computed(() => range.value[0]!);
const to = computed(() => range.value[1]!);
const found = computed(
  () => PRICES.filter((price) => price >= from.value && price <= to.value).length
);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 420px; margin-inline: auto">
    <Stack :gap="1">
      <div
        aria-hidden="true"
        style="display: flex; align-items: end; gap: 2px; block-size: 90px"
      >
        <span
          v-for="(count, i) in BINS"
          :key="i"
          :style="{
            flex: '1',
            blockSize: `${(count / TALLEST) * 100}%`,
            minBlockSize: '2px',
            borderRadius: '2px 2px 0 0',
            background: 'var(--fs-primary)',
            opacity: i * STEP >= from && (i + 1) * STEP <= to ? 1 : 0.25,
          }"
        />
      </div>
      <Slider
        aria-label="Price"
        :thumb-labels="['From', 'To']"
        :min="0"
        :max="MAX"
        :step="STEP"
        :format="(value) => euros.format(value)"
        v-model="range"
      />
    </Stack>
    <Stack direction="row" :gap="3" align="end">
      <Field label="From">
        <NumberInput
          :min="0"
          :max="to"
          :step="STEP"
          suffix="EUR"
          :model-value="from"
          @update:model-value="
            (next) => {
              range = [Math.min(next ?? 0, to), to];
            }
          "
        />
      </Field>
      <Field label="To">
        <NumberInput
          :min="from"
          :max="MAX"
          :step="STEP"
          suffix="EUR"
          :model-value="to"
          @update:model-value="
            (next) => {
              range = [from, Math.max(next ?? MAX, from)];
            }
          "
        />
      </Field>
    </Stack>
    <Stack direction="row" :gap="3" align="center" justify="between">
      <Text role="status">{{ found }} of {{ PRICES.length }} rooms</Text>
      <Button
        variant="ghost"
        size="sm"
        :disabled="from === 0 && to === MAX"
        @press="range = [0, MAX]"
      >
        Any price
      </Button>
    </Stack>
  </Stack>
</template>
