<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { Button, Input, Stack, Text } from '@flowact/ui-vue';

const { label, text } = defineProps<{ label: string; text: string }>();
const emit = defineEmits<{ keep: [next: string] }>();
const draft = ref<string>();
const box = useTemplateRef<HTMLDivElement>('box');
const end = (keep: boolean) => {
  if (keep && draft.value !== undefined) emit('keep', draft.value.trim());
  draft.value = undefined;
  requestAnimationFrame(() => box.value?.querySelector('button')?.focus());
};
</script>

<template>
  <div ref="box">
    <Button
      v-if="draft === undefined"
      variant="ghost"
      size="sm"
      :aria-label="`${text || 'Add'}, change ${label.toLowerCase()}`"
      @press="draft = text"
      style="justify-content: start; font-weight: 400"
    >
      <template v-if="text">{{ text }}</template>
      <Text v-else as="span" tone="muted">Add</Text>
    </Button>
    <Stack
      v-else
      direction="row"
      :gap="2"
      @keydown="
        (event) => {
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault();
            end(event.key === 'Enter');
          }
        }
      "
    >
      <div style="flex: 1">
        <Input autofocus size="sm" :aria-label="label" v-model="draft" />
      </div>
      <Button size="sm" variant="primary" @press="end(true)">Keep</Button>
      <Button size="sm" variant="ghost" @press="end(false)">Cancel</Button>
    </Stack>
  </div>
</template>
