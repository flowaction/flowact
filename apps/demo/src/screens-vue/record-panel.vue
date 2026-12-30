<!-- The open record of a screen: beside the views while there is room, so they are seen to follow an edit, else over them. -->
<script setup lang="ts">
import { Button, Heading, Sheet, Stack, Text } from '@flowact/ui-vue';
import { onUnmounted, ref } from 'vue';
import { returnFocus } from '../screens/return-focus.ts';

/** No `title` when no record is open. */
defineProps<{ title?: string; note: string }>();
const emit = defineEmits<{ close: [] }>();

const media = matchMedia('(min-width: 1100px)');
const wide = ref(media.matches);
const changed = () => (wide.value = media.matches);
media.addEventListener('change', changed);
onUnmounted(() => media.removeEventListener('change', changed));
const close = () => {
  returnFocus();
  emit('close');
};
</script>

<template>
  <Sheet v-if="!wide" :title="title ?? ''" :description="note" :open="title !== undefined" @update:open="(open) => open || emit('close')"><slot /></Sheet>
  <aside v-else-if="title !== undefined" class="work-side" aria-label="Open record">
    <Stack direction="row" justify="between" align="start" :gap="2">
      <Stack :gap="1">
        <Heading as="h2" :size="4">{{ title }}</Heading>
        <Text size="sm" tone="muted">{{ note }}</Text>
      </Stack>
      <Button size="sm" variant="ghost" @press="close">Close</Button>
    </Stack>
    <slot />
  </aside>
</template>
