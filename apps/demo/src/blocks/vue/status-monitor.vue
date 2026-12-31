<!-- Is it up? Each service with its last sixty days, and what happened on a bad one. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Text,
} from '@flowact/ui-vue';

const DAY = 86_400_000;
const LAST = Date.UTC(2027, 0, 19);
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const SERVICES: readonly {
  name: string;
  bad: Readonly<Record<number, readonly [number, string]>>;
}[] = [
  { name: 'Website', bad: { 41: [12, 'Pages were slow'] } },
  {
    name: 'Sign in',
    bad: { 18: [95, 'Nobody could sign in'], 41: [20, 'Some codes came late'] },
  },
  { name: 'Files', bad: { 59: [35, 'Uploads stop now and then'] } },
];
const DAYS = Array.from({ length: 60 }, (_, i) => i);
const when = (i: number) => text.format(LAST - (59 - i) * DAY);

const open = ref<{ name: string; day: number }>();
const now = SERVICES.filter(({ bad }) => bad[59]);
const rows = computed(() =>
  SERVICES.map(({ name, bad }) => {
    const lost = Object.values(bad).reduce((sum, [minutes]) => sum + minutes, 0);
    const shown = open.value?.name === name ? open.value.day : undefined;
    return {
      name,
      bad,
      lost,
      shown,
      note: shown === undefined ? undefined : bad[shown],
    };
  })
);
</script>

<template>
  <Card style="max-inline-size: 720px; margin-inline: auto">
    <CardHeader>
      <Stack direction="row" :gap="2" align="center" justify="between" wrap>
        <CardTitle as="h3">Services</CardTitle>
        <Badge :tone="now.length ? 'warning' : 'success'">
          {{
            now.length
              ? `${now.map(({ name }) => name).join(', ')} has trouble`
              : 'All of them work'
          }}
        </Badge>
      </Stack>
    </CardHeader>
    <CardContent>
      <Stack :gap="5">
        <Stack v-for="{ name, bad, lost, shown, note } in rows" :key="name" :gap="2">
          <Stack direction="row" justify="between" :gap="2">
            <Text weight="medium">{{ name }}</Text>
            <Text size="sm" tone="muted">
              {{ (100 - (lost / (60 * 1440)) * 100).toFixed(2) }}% of 60 days
            </Text>
          </Stack>
          <div
            role="group"
            :aria-label="`${name}, by day`"
            style="display: flex; gap: 2px; block-size: 30px"
          >
            <template v-for="i in DAYS" :key="i">
              <button
                v-if="bad[i]"
                type="button"
                :aria-pressed="shown === i"
                :aria-label="`${when(i)}, ${bad[i][0]} minutes of trouble`"
                @click="open = shown === i ? undefined : { name, day: i }"
                :style="{
                  flex: '2 1 0',
                  minInlineSize: '0',
                  padding: '0',
                  border: '0',
                  borderRadius: '2px',
                  cursor: 'pointer',
                  background: bad[i][0] > 60 ? 'var(--fs-danger)' : 'var(--fs-warning)',
                }"
              />
              <span
                v-else
                aria-hidden="true"
                style="
                  flex: 1 1 0;
                  min-inline-size: 0;
                  border-radius: 2px;
                  background: var(--fs-success);
                  opacity: 0.65;
                "
              />
            </template>
          </div>
          <Text size="sm" tone="muted" role="status">
            {{
              note
                ? `${when(shown!)}: ${note[1]}, for ${note[0]} minutes.`
                : `${Object.keys(bad).length === 1 ? 'One day' : `${Object.keys(bad).length} days`} with trouble. Press it to read more.`
            }}
          </Text>
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
