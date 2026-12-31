<!-- A note that saves itself, says when it did, and keeps the text when it could not. -->
<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import { Badge, Button, Field, Stack, Switch, Text, Textarea } from '@flowact/ui-vue';

const LOOK = {
  saved: ['Saved', 'success'],
  waiting: ['Not saved yet', 'warning'],
  saving: ['Saving', 'info'],
  failed: ['Not saved, no connection', 'danger'],
} as const;

const text = ref(
  'The old frames come out on Thursday. Ola needs a second pair of hands.'
);
const status = ref<keyof typeof LOOK>('saved');
const online = ref(true);
// Stands in for your request: it starts when nobody has typed for a moment.
watchEffect(
  (onCleanup) => {
    void [text.value, online.value];
    if (status.value !== 'waiting' && status.value !== 'saving') return;
    const timer = setTimeout(() => {
      status.value =
        status.value === 'waiting' ? 'saving' : online.value ? 'saved' : 'failed';
    }, 700);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 600px; margin-inline: auto">
    <Field label="Note on the job">
      <Textarea
        :rows="5"
        :model-value="text"
        @update:model-value="
          (next) => {
            text = next;
            status = 'waiting';
          }
        "
      />
    </Field>
    <Stack direction="row" :gap="3" align="center" wrap>
      <Badge role="status" :tone="LOOK[status][1]">{{ LOOK[status][0] }}</Badge>
      <Button v-if="status === 'failed'" size="sm" @press="status = 'saving'">
        Try again
      </Button>
      <Text size="sm" tone="muted" style="margin-inline-end: auto">
        {{ text.trim() ? text.trim().split(/\s+/).length : 0 }} words
      </Text>
      <Switch label="Connected" v-model="online" />
    </Stack>
  </Stack>
</template>
