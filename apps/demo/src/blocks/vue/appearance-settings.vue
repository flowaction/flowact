<!-- Light or dark, the colour, and how tight it stands, tried on a small page at once. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { Column, Columns, RadioGroup, Stack, Text, ToggleGroup } from '@flowact/ui-vue';

const MODES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const COLORS = [
  { value: '#1d4ed8', label: 'Blue' },
  { value: '#15803d', label: 'Green' },
  { value: '#b4235a', label: 'Red' },
];
const SIZES = [
  { value: 'sm', label: 'Tight' },
  { value: 'md', label: 'Usual' },
];

const mode = ref('light');
const color = ref('#1d4ed8');
const size = ref<'sm' | 'md'>('md');
const dark = computed(() => mode.value === 'dark');
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Stack :gap="4">
        <RadioGroup
          label="Colours"
          :items="MODES"
          v-model="mode"
          orientation="horizontal"
        />
        <Stack :gap="2">
          <Text weight="medium">Main colour</Text>
          <Stack direction="row" :gap="3" role="radiogroup" aria-label="Main colour">
            <label
              v-for="{ value, label } in COLORS"
              :key="value"
              style="display: flex; gap: 6px; align-items: center; cursor: pointer"
            >
              <input
                type="radio"
                name="main-colour"
                :value="value"
                :checked="color === value"
                @change="color = value"
                :style="{ accentColor: value, inlineSize: '18px', blockSize: '18px' }"
              />
              {{ label }}
            </label>
          </Stack>
        </Stack>
        <Stack :gap="2" align="start">
          <Text weight="medium">How tight</Text>
          <ToggleGroup
            label="How tight"
            :items="SIZES"
            :model-value="[size]"
            @update:model-value="
              ([next]) => {
                if (next) size = next as 'sm';
              }
            "
            variant="segmented"
            :emptiable="false"
          />
        </Stack>
      </Stack>
    </Column>
    <Column>
      <section
        aria-label="How it looks"
        :data-theme="mode"
        :style="{
          colorScheme: mode,
          padding: `${size === 'sm' ? 12 : 20}px`,
          border: '1px solid var(--fs-border)',
          borderRadius: '10px',
          background: dark ? '#14181d' : '#ffffff',
          color: dark ? '#e8edf2' : '#1c2329',
        }"
      >
        <div :style="{ display: 'grid', gap: `${size === 'sm' ? 8 : 14}px` }">
          <strong>Greenhouse retrofit</strong>
          <div
            v-for="(name, i) in ['Install the glass', 'Connect the heating']"
            :key="name"
            style="display: grid; gap: 5px"
          >
            <span>{{ name }}</span>
            <span
              :style="{
                blockSize: '6px',
                borderRadius: '3px',
                background: dark ? '#2c343d' : '#e3e9ee',
              }"
            >
              <span
                :style="{
                  display: 'block',
                  blockSize: '6px',
                  borderRadius: '3px',
                  inlineSize: i ? '35%' : '70%',
                  background: color,
                }"
              />
            </span>
          </div>
          <span
            :style="{
              justifySelf: 'start',
              padding: size === 'sm' ? '4px 10px' : '8px 14px',
              borderRadius: '6px',
              background: color,
              color: '#fff',
              fontWeight: '600',
            }"
          >
            New task
          </span>
        </div>
      </section>
    </Column>
  </Columns>
</template>
