<!-- Closer, further, or everything at once: the controls that stand under a plan. -->
<script setup lang="ts">
import { computed, ref, useTemplateRef, watchEffect } from 'vue';
import { Gantt } from '@flowact/vue';
import type { Minute } from '@flowact/scheduling';
import { Button, Slider, Stack, Text } from '@flowact/ui-vue';
import { at, calendar, columns, fields, makePlan } from './plan.ts';

const LEVELS = [
  { value: 'day', label: 'Days' },
  { value: 'week', label: 'Weeks' },
  { value: 'all', label: 'Everything' },
] as const;
/** How wide a day is on each level. Make the last one fit your plan. */
const ZOOMS = [
  { name: 'day', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 72 },
  { name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 40 },
  { name: 'all', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 21 },
] as const;

const { store, scheduler } = makePlan();
const level = ref(1);
const gantt = useTemplateRef<InstanceType<typeof Gantt>>('gantt');
const value = computed(() => LEVELS[level.value]!.value);
const label = computed(() => LEVELS[level.value]!.label);
watchEffect(
  () => {
    void [level.value];
    gantt.value?.engine?.scrollToTime(at(1, 11, 0) as Minute);
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="3">
    <div style="height: 360px">
      <Gantt
        ref="gantt"
        :store="store"
        :fields="fields"
        :scheduler="scheduler"
        :calendar="calendar"
        :columns="columns"
        tree-column="name"
        :grid-width="180"
        :zoom-levels="ZOOMS"
        :zoom="value"
        hide-non-working
        zone="UTC"
        locale="en-US"
        label="Greenhouse retrofit"
      />
    </div>
    <Stack direction="row" :gap="3" align="center" justify="end" wrap>
      <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
        You see {{ label.toLowerCase() }}
      </Text>
      <Button size="sm" variant="ghost" :disabled="level === 2" @press="level = 2">
        All of it
      </Button>
      <Button size="sm" :disabled="level === 2" @press="level = level + 1">
        Further
      </Button>
      <div style="inline-size: 110px">
        <Slider
          aria-label="How close"
          :min="0"
          :max="2"
          :model-value="2 - level"
          :format="(at) => LEVELS[2 - at]?.label ?? ''"
          @update:model-value="
            (at) => {
              level = 2 - at;
            }
          "
        />
      </div>
      <Button size="sm" :disabled="level === 0" @press="level = level - 1">
        Closer
      </Button>
    </Stack>
  </Stack>
</template>
