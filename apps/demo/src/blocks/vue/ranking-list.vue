<!-- Who or what is ahead, with a bar for each and how the place changed. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Tabs,
  Text,
} from '@flowact/ui-vue';

const LISTS = {
  Pages: [
    { name: '/plans', now: 4210, before: 2 },
    { name: '/', now: 3980, before: 1 },
    { name: '/docs/start', now: 2140, before: 3 },
    { name: '/contact', now: 960, before: 5 },
    { name: '/news', now: 610, before: 4 },
  ],
  Countries: [
    { name: 'Portugal', now: 5120, before: 1 },
    { name: 'Germany', now: 2890, before: 3 },
    { name: 'France', now: 2410, before: 2 },
    { name: 'Japan', now: 1130, before: 4 },
    { name: 'Norway', now: 350, before: 5 },
  ],
} as const;
const number = new Intl.NumberFormat('en-US');

const name = ref<keyof typeof LISTS>('Pages');
const list = computed(() => LISTS[name.value]);
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Visits this week</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Tabs
          label="By"
          :items="Object.keys(LISTS).map((value) => ({ value, label: value }))"
          :model-value="name"
          @update:model-value="
            (next) => {
              name = next as keyof typeof LISTS;
            }
          "
        />
        <ol style="display: grid; gap: 6px; margin: 0; padding: 0; list-style: none">
          <li
            v-for="(one, i) in list"
            :key="one.name"
            style="
              position: relative;
              display: flex;
              gap: 10px;
              align-items: center;
              padding: 8px 10px;
            "
          >
            <div
              :style="{
                position: 'absolute',
                insetBlock: '0',
                insetInlineStart: '0',
                inlineSize: `${(one.now / list[0].now) * 100}%`,
                borderRadius: '4px',
                background: 'color-mix(in oklab, var(--fs-primary) 14%, transparent)',
              }"
            />
            <Text style="position: relative; flex: 1">{{ one.name }}</Text>
            <Badge
              v-if="one.before - i - 1 !== 0"
              size="sm"
              :tone="one.before - i - 1 > 0 ? 'success' : 'danger'"
              style="position: relative"
            >
              {{
                one.before - i - 1 > 0
                  ? `Up ${one.before - i - 1}`
                  : `Down ${-(one.before - i - 1)}`
              }}
            </Badge>
            <Text weight="medium" style="position: relative">
              {{ number.format(one.now) }}
            </Text>
          </li>
        </ol>
      </Stack>
    </CardContent>
  </Card>
</template>
