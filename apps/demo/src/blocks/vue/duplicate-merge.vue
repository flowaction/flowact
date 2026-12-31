<!-- Two records that may be one person: choose which value stays in each line, then join them. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Heading,
  RadioGroup,
  Stack,
  Text,
} from '@flowact/ui-vue';

const LINES = [
  { id: 'name', label: 'Name', a: 'Clara Mendes', b: 'C. Mendes' },
  { id: 'mail', label: 'Email', a: 'clara@example.com', b: 'c.mendes@example.com' },
  { id: 'phone', label: 'Phone', a: 'None', b: '555 0142' },
  { id: 'city', label: 'City', a: 'Lisbon', b: 'Lisbon' },
];
const FIRST: Readonly<Record<string, string>> = { name: 'a', mail: 'a', phone: 'b' };

const keep = shallowRef(FIRST);
const done = ref(false);
const kept = computed(() =>
  LINES.map((one) => ({ ...one, value: one[(keep.value[one.id] ?? 'a') as 'a' | 'b'] }))
);
</script>

<template>
  <Alert v-if="done" tone="success" style="max-inline-size: 560px; margin-inline: auto">
    <AlertTitle>One record is left</AlertTitle>
    <AlertDescription>
      <Stack :gap="2">
        <span>
          {{ kept.map(({ value }) => value).join(', ') }}. It has the 7 orders of both.
        </span>
        <Stack direction="row">
          <Button size="sm" @press="done = false">Undo</Button>
        </Stack>
      </Stack>
    </AlertDescription>
  </Alert>
  <Stack v-else :gap="4" style="max-inline-size: 560px; margin-inline: auto">
    <Stack direction="row" :gap="2" align="center" justify="between" wrap>
      <Heading as="h3" :size="3">Is this one person?</Heading>
      <Badge tone="warning">2 of 4 are the same or close</Badge>
    </Stack>
    <template v-for="{ id, label, a, b } in LINES" :key="id">
      <Stack v-if="a === b" :gap="1">
        <Text weight="medium">{{ label }}</Text>
        <Text tone="muted">{{ a }}, the same in both</Text>
      </Stack>
      <RadioGroup
        v-else
        :label="label"
        orientation="horizontal"
        :items="[
          { value: 'a', label: a },
          { value: 'b', label: b },
        ]"
        :model-value="keep[id]!"
        @update:model-value="
          (next) => {
            keep = { ...keep, [id]: next };
          }
        "
      />
    </template>
    <Stack direction="row" :gap="2" justify="end">
      <Button variant="ghost" @press="keep = FIRST">Reset</Button>
      <Button variant="primary" @press="done = true">Join them</Button>
    </Stack>
  </Stack>
</template>
