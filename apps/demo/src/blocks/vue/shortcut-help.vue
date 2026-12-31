<!-- Every shortcut of the app, by what it is for, with a search that knows the words and the keys. -->
<script setup lang="ts">
import { Button, Dialog, Stack } from '@flowact/ui-vue';
import Shortcuts from './shortcut-help-shortcuts.vue';
</script>

<template>
  <Stack :gap="5" style="max-inline-size: 460px; margin-inline: auto">
    <Shortcuts />
    <Stack direction="row">
      <Dialog title="Shortcuts" size="sm">
        <template #trigger="props">
          <Button v-bind="props">Open it as a dialog</Button>
        </template>
        <template #default><Shortcuts /></template>
      </Dialog>
    </Stack>
  </Stack>
</template>
