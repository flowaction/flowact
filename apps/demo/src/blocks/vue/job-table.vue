<!-- Long work on a server: how far each job is, what went wrong, and a second try. -->
<script setup lang="ts">
import { computed, shallowRef, watchEffect } from 'vue';
import {
  Badge,
  Button,
  Progress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-vue';

interface Job {
  readonly name: string;
  readonly state: 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
  readonly done: number;
  readonly note?: string;
}
const FIRST: readonly Job[] = [
  { name: 'Export of 2026', state: 'running', done: 35 },
  {
    name: 'Import customers',
    state: 'failed',
    done: 62,
    note: 'Line 214 has no email',
  },
  { name: 'Send the invoices', state: 'waiting', done: 0 },
  { name: 'Nightly copy', state: 'done', done: 100 },
];
const LOOK = {
  running: ['Running', 'info'],
  waiting: ['Waiting', 'warning'],
  done: ['Done', 'success'],
  failed: ['Failed', 'danger'],
  stopped: ['Stopped', 'warning'],
} as const;

const jobs = shallowRef(FIRST);
const busy = computed(() =>
  jobs.value.some(({ state }) => state === 'running' || state === 'waiting')
);
// Stands in for the news from your server: the running job moves on, and the next one starts after it.
watchEffect(
  (onCleanup) => {
    if (!busy.value) return;
    const timer = setInterval(() => {
      jobs.value = ((all) => {
        const at = all.findIndex(({ state }) => state === 'running');
        const next = at < 0 ? all.findIndex(({ state }) => state === 'waiting') : at;
        return all.map((job, i) =>
          i !== next
            ? job
            : job.done >= 95
              ? { ...job, state: 'done', done: 100 }
              : { ...job, state: 'running', done: job.done + 5 }
        );
      })(jobs.value);
    }, 900);
    onCleanup(() => clearInterval(timer));
  },
  { flush: 'post' }
);
const put = (name: string, next: Partial<Job>) => {
  jobs.value = jobs.value.map((job) =>
    job.name === name
      ? { name: job.name, state: job.state, done: job.done, ...next }
      : job
  );
};
</script>

<template>
  <TableScroll label="Jobs">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Job</TableHead>
          <TableHead>State</TableHead>
          <TableHead>How far</TableHead>
          <TableHead align="end">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="{ name, state, done, note } in jobs" :key="name">
          <TableCell>
            <Stack :gap="0">
              {{ name }}
              <Text v-if="note" size="sm" tone="muted">{{ note }}</Text>
            </Stack>
          </TableCell>
          <TableCell>
            <Badge size="sm" :tone="LOOK[state][1]">{{ LOOK[state][0] }}</Badge>
          </TableCell>
          <TableCell>
            <div style="inline-size: 150px">
              <Progress
                :label="`How far ${name} is`"
                hide-label
                size="sm"
                :value="done"
                :tone="
                  state === 'failed'
                    ? 'danger'
                    : state === 'done'
                      ? 'success'
                      : 'primary'
                "
              />
            </div>
          </TableCell>
          <TableCell align="end">
            <Button
              v-if="state === 'running' || state === 'waiting'"
              size="sm"
              variant="ghost"
              @press="put(name, { state: 'stopped' })"
              :aria-label="`Stop ${name}`"
            >
              Stop
            </Button>
            <Button
              v-else
              size="sm"
              @press="put(name, { state: 'waiting', done: 0 })"
              :aria-label="`Run again: ${name}`"
            >
              Run again
            </Button>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </TableScroll>
</template>
