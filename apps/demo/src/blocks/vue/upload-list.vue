<!-- Each file with how far it is, and a second try for the one that failed. -->
<script setup lang="ts">
import { computed, shallowRef, watchEffect } from 'vue';
import { Button, type FileStatus, FileUpload, Stack, Text } from '@flowact/ui-vue';

const SAMPLE = [
  ['offer.pdf', 240_000],
  ['west-side.jpg', 1_900_000],
  ['dates.csv', 12_000],
] as const;

const files = shallowRef<readonly File[]>([]);
const sent = shallowRef<Readonly<Record<string, number>>>({});
const failed = shallowRef<readonly string[]>(['west-side.jpg']);
const waiting = computed(() =>
  files.value.some(
    (file) => !failed.value.includes(file.name) && (sent.value[file.name] ?? 0) < 100
  )
);
// Stands in for the requests of your app: each file moves on a little.
watchEffect(
  (onCleanup) => {
    void [files.value, failed.value];
    if (!waiting.value) return;
    const timer = setInterval(() => {
      sent.value = Object.fromEntries(
        files.value.map(({ name }) => [
          name,
          failed.value.includes(name) ? 0 : Math.min(100, (sent.value[name] ?? 0) + 14),
        ])
      );
    }, 250);
    onCleanup(() => clearInterval(timer));
  },
  { flush: 'post' }
);
const fileStatus = computed(() => {
  const lost = new Set(failed.value);
  const parts = new Map(Object.entries(sent.value));
  return ({ name }: File): FileStatus =>
    lost.has(name)
      ? { state: 'error', detail: 'The connection was lost' }
      : (parts.get(name) ?? 0) < 100
        ? { progress: parts.get(name) ?? 0 }
        : { state: 'done' };
});
const broken = computed(() =>
  files.value.filter(({ name }) => failed.value.includes(name))
);
const onPress = () => {
  files.value = SAMPLE.map(([name, size]) => new File([new Uint8Array(size)], name));
};
</script>

<template>
  <Stack :gap="3">
    <FileUpload
      aria-label="Papers"
      multiple
      :max-size="5_000_000"
      description="Up to 5 MB each"
      v-model="files"
      :file-status="fileStatus"
    />
    <Stack direction="row" :gap="2" align="center" wrap>
      <Text v-if="files.length" tone="muted" size="sm" role="status">
        {{ files.filter(({ name }) => sent[name] === 100).length }} of
        {{ files.length }} sent
      </Text>
      <Button v-else @press="onPress">Try it with three files</Button>
      <Button v-if="broken.length > 0" size="sm" @press="failed = []">
        Try {{ broken.length }} again
      </Button>
    </Stack>
  </Stack>
</template>
