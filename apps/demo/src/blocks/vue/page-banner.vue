<!-- News for everyone over a page, one at a time, that stays away once it is closed. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const NEWS = [
  {
    id: 'stop',
    tone: 'warning',
    title: 'Closed for an hour on Sunday',
    text: 'From 06:00 to 07:00 nobody can sign in.',
    act: 'Remind me',
  },
  {
    id: 'new',
    tone: 'info',
    title: 'Plans can be printed',
    text: 'Open a plan, then Export.',
    act: 'Try it',
  },
  {
    id: 'end',
    tone: 'danger',
    title: 'Your trial ends in three days',
    text: 'After that you can read, but not change.',
    act: 'Choose a plan',
  },
] as const;

const left = shallowRef<readonly string[]>(NEWS.map(({ id }) => id));
const at = ref(0);
const shown = computed(() => NEWS.filter(({ id }) => left.value.includes(id)));
const one = computed(() => shown.value[Math.min(at.value, shown.value.length - 1)]);
const close = () => {
  left.value = left.value.filter((id) => id !== one.value!.id);
  at.value = 0;
};
</script>

<template>
  <Stack
    :gap="0"
    style="border: 1px solid var(--fs-border); border-radius: 10px; overflow: hidden"
  >
    <Alert v-if="one" :tone="one.tone" style="border-radius: 0">
      <AlertTitle>{{ one.title }}</AlertTitle>
      <AlertDescription>{{ one.text }}</AlertDescription>
      <AlertActions>
        <Button
          v-if="shown.length > 1"
          size="sm"
          variant="ghost"
          @press="at = (at + 1) % shown.length"
        >
          {{ Math.min(at, shown.length - 1) + 1 }} of {{ shown.length }}, next
        </Button>
        <Button size="sm" @press="toast(one.title)">{{ one.act }}</Button>
        <Button size="sm" variant="ghost" @press="close">Close</Button>
      </AlertActions>
    </Alert>
    <Stack :gap="3" align="center" style="padding: 48px 20px">
      <Text tone="muted">Your page goes on here.</Text>
      <Button v-if="!shown.length" size="sm" @press="left = NEWS.map(({ id }) => id)">
        Show the news again
      </Button>
    </Stack>
  </Stack>
</template>
