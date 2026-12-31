<!-- Promised days against the day each task is really done, with what is left between. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Badge, Button, Stack, Text } from '@flowact/ui-vue';

const TASKS = [
  { id: 'glass', name: 'Install the glass', done: 28, due: 30 },
  { id: 'heating', name: 'Connect the heating', done: 26, due: 26 },
  { id: 'lights', name: 'Hang the lights', done: 33, due: 31 },
  { id: 'check', name: 'Final check', done: 36, due: 41 },
];
const FROM = 18,
  TO = 44;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const day = (n: number) => text.format(Date.UTC(2027, 0, n));
const left = (n: number) => `${((n - FROM) / (TO - FROM)) * 100}%`;

const tasks = shallowRef(TASKS);
const late = computed(() => tasks.value.filter(({ done, due }) => done > due).length);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 720px; margin-inline: auto">
    <Text role="status" weight="medium">
      {{
        late
          ? `${late} of ${tasks.length} end after the promised day`
          : 'All end in time'
      }}
    </Text>
    <Stack v-for="{ id, name, done, due } in tasks" :key="id" :gap="2">
      <Stack direction="row" :gap="2" align="center" wrap>
        <Text weight="medium" style="flex: 1 1 140px">{{ name }}</Text>
        <Badge
          size="sm"
          :tone="due - done < 0 ? 'danger' : due - done < 2 ? 'warning' : 'success'"
        >
          {{
            due - done < 0
              ? `${-(due - done)} days late`
              : due - done
                ? `${due - done} days left`
                : 'No day left'
          }}
        </Badge>
        <Button
          size="sm"
          :aria-label="`Promise a day later: ${name}`"
          @press="
            tasks = tasks.map((one) => (one.id === id ? { ...one, due: due + 1 } : one))
          "
        >
          A day later
        </Button>
      </Stack>
      <div
        role="img"
        :aria-label="`Done ${day(done)}, promised for ${day(due)}`"
        style="
          position: relative;
          block-size: 14px;
          border-radius: 4px;
          background: var(--fs-item-active-bg);
        "
      >
        <div
          :style="{
            position: 'absolute',
            insetBlock: '3px',
            insetInlineStart: '0',
            inlineSize: left(done),
            borderRadius: '4px',
            background: due - done < 0 ? 'var(--fs-danger)' : 'var(--fs-primary)',
          }"
        />
        <div
          :style="{
            position: 'absolute',
            insetBlock: '-3px',
            insetInlineStart: left(due),
            borderInlineStart: '3px solid var(--fs-fg)',
          }"
        />
      </div>
      <Text size="sm" tone="muted">
        Done {{ day(done) }}, promised for {{ day(due) }}
      </Text>
    </Stack>
  </Stack>
</template>
