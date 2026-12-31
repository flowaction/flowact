<!-- Work that takes minutes: how far, how long still, what it does now, and a way to leave it. -->
<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Progress,
  ProgressCircle,
  Stack,
  Text,
  Trace,
  TraceStep,
} from '@flowact/ui-vue';

const STEPS = [
  'Read the file',
  'Check 2,400 rows',
  'Look for doubles',
  'Write the customers',
];

const done = ref(8);
const status = ref<'runs' | 'stopped' | 'away'>('runs');
const over = computed(() => done.value >= 100);
// Stands in for the news from your server.
watchEffect(
  (onCleanup) => {
    void [done.value];
    if (status.value === 'stopped' || over.value) return;
    const timer = setTimeout(() => {
      done.value = Math.min(100, done.value + 4);
    }, 500);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
const at = computed(() => Math.min(STEPS.length - 1, Math.floor(done.value / 25)));
const left = computed(() => Math.ceil((100 - done.value) / 8));
const again = () => {
  done.value = 0;
  status.value = 'runs';
};
</script>

<template>
  <Stack
    v-if="status === 'away' && !over"
    direction="row"
    :gap="3"
    align="center"
    style="
      max-inline-size: 520px;
      margin-inline: auto;
      padding: 12px;
      border: 1px solid var(--fs-border);
      border-radius: 8px;
    "
  >
    <ProgressCircle label="Import of the customers" size="sm" :value="done" />
    <Text style="flex: 1">Importing, {{ done }}%</Text>
    <Button size="sm" @press="status = 'runs'">Show it</Button>
  </Stack>
  <Card v-else style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Import of the customers</CardTitle>
      <CardDescription role="status">
        {{
          over
            ? '2,388 are in, 12 were there already'
            : status === 'stopped'
              ? 'Stopped. Nothing was changed.'
              : `About ${left} ${left === 1 ? 'second' : 'seconds'} left`
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Progress
          label="How far it is"
          :value="done"
          show-value
          :tone="over ? 'success' : status === 'stopped' ? 'danger' : 'primary'"
        />
        <Trace>
          <TraceStep
            v-for="(label, i) in STEPS"
            :key="label"
            :label="label"
            :state="
              over || i < at
                ? 'done'
                : i > at || status === 'stopped'
                  ? 'pending'
                  : 'running'
            "
          />
        </Trace>
      </Stack>
    </CardContent>
    <CardFooter style="gap: 8px; justify-content: flex-end">
      <Button v-if="over || status === 'stopped'" @press="again">Run it again</Button>
      <template v-else>
        <Button variant="ghost" @press="status = 'stopped'">Stop</Button>
        <Button @press="status = 'away'">Go on in the background</Button>
      </template>
    </CardFooter>
  </Card>
</template>
