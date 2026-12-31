<!-- Nobody has done anything for a while. A last minute to stay, then the way back in. -->
<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import {
  Button,
  Dialog,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Progress,
  Stack,
  Text,
} from '@flowact/ui-vue';

const LAST = 30;

const left = ref<number>();
const open = computed(() => left.value !== undefined && left.value > 0);
watchEffect(
  (onCleanup) => {
    void [left.value];
    if (!open.value) return;
    const timer = setTimeout(() => {
      left.value = left.value! - 1;
    }, 1000);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Empty v-if="left === 0" style="margin-inline: auto">
    <EmptyTitle>You are signed out</EmptyTitle>
    <EmptyDescription>What you wrote is still here.</EmptyDescription>
    <EmptyActions>
      <Button variant="primary" @press="left = undefined">Sign in again</Button>
    </EmptyActions>
  </Empty>
  <Stack v-else :gap="3" align="center">
    <Text tone="muted">After 20 minutes without a key or a click, this comes up.</Text>
    <Dialog
      title="Are you still there?"
      size="sm"
      :close-on-outside-press="false"
      :open="open"
      @update:open="
        (next) => {
          left = next ? LAST : undefined;
        }
      "
    >
      <template #trigger="props">
        <Button v-bind="props">Skip the 20 minutes</Button>
      </template>
      <template #default>
        <Stack :gap="4">
          <Text>
            You are signed out in {{ left }} {{ left === 1 ? 'second' : 'seconds' }}, so
            that nobody else uses your account.
          </Text>
          <Progress
            label="Time left"
            hide-label
            size="sm"
            :value="left ?? 0"
            :max="LAST"
            :tone="(left ?? 0) > 10 ? 'primary' : 'danger'"
          />
          <Stack direction="row" :gap="2" justify="end">
            <Button variant="ghost" @press="left = 0">Sign out now</Button>
            <Button variant="primary" @press="left = undefined">Stay signed in</Button>
          </Stack>
        </Stack>
      </template>
    </Dialog>
  </Stack>
</template>
