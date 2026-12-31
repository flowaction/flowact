<!-- What you hear about, and where. A switch takes effect at once, and all of a kind can be silenced. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Heading,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
} from '@flowact/ui-vue';

const WHAT = [
  ['given', 'A task is given to me'],
  ['late', 'A task of mine is late'],
  ['comment', 'Someone answers me'],
  ['report', 'The report of the week'],
] as const;
const WHERE = ['Email', 'App'] as const;
const OFTEN = [
  { value: 'now', label: 'At once' },
  { value: 'hour', label: 'Every hour' },
  { value: 'day', label: 'Once a day' },
];

const on = shallowRef<readonly string[]>([
  'given Email',
  'given App',
  'late Email',
  'late App',
  'comment App',
  'report Email',
]);
const quiet = ref(false);
const flip = (key: string) => {
  on.value = on.value.includes(key)
    ? on.value.filter((one) => one !== key)
    : [...on.value, key];
  toast('Saved', { id: 'news' });
};
</script>

<template>
  <Stack :gap="5" style="max-inline-size: 640px; margin-inline: auto">
    <Stack direction="row" justify="between" align="center" :gap="3" wrap>
      <Stack :gap="1">
        <Heading as="h3" :size="3">Notifications</Heading>
        <Text tone="muted" size="sm">
          {{
            quiet
              ? 'You hear nothing until you turn this off.'
              : 'Changes are saved as you make them.'
          }}
        </Text>
      </Stack>
      <Switch label="Quiet" v-model="quiet" />
    </Stack>
    <TableScroll label="Notifications">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>What</TableHead>
            <TableHead v-for="where in WHERE" :key="where">{{ where }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="[key, text] in WHAT" :key="key">
            <TableCell>{{ text }}</TableCell>
            <TableCell v-for="where in WHERE" :key="where">
              <Switch
                :aria-label="`${text}, ${where}`"
                :disabled="quiet"
                :model-value="!quiet && on.includes(`${key} ${where}`)"
                @update:model-value="flip(`${key} ${where}`)"
              />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack direction="row" justify="between" align="center" :gap="3" wrap>
      <Text>Send emails</Text>
      <Select
        aria-label="Send emails"
        :items="OFTEN"
        default-value="hour"
        :disabled="quiet"
      />
    </Stack>
  </Stack>
</template>
