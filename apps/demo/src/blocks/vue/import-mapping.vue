<!-- Match the columns of a file to your fields, and see the first rows as they will arrive. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
} from '@flowact/ui-vue';

const FILE = [
  { head: 'Client', rows: ['Clara Mendes', 'Tomas Berg', 'Priya Nair'] },
  {
    head: 'E-mail address',
    rows: ['clara@example.com', 'tomas@example.com', 'priya.example.com'],
  },
  { head: 'Since', rows: ['2024-03-01', '2025-11-20', '2026-06-08'] },
  { head: 'Internal no.', rows: ['4410', '4411', '4412'] },
];
const FIELDS = [
  { value: 'name', label: 'Name' },
  { value: 'mail', label: 'Email' },
  { value: 'since', label: 'Customer since' },
];
const NEEDED = ['name', 'mail'];
const SKIP = { value: '', label: 'Leave it out' };
const wrong = (field: string, text: string) => field === 'mail' && !text.includes('@');

const to = shallowRef<Readonly<Record<string, string>>>({
  Client: 'name',
  'E-mail address': '',
  Since: 'since',
});
const missing = computed(() =>
  FIELDS.filter(
    ({ value }) => NEEDED.includes(value) && !Object.values(to.value).includes(value)
  )
);
const used = computed(() => FILE.filter(({ head }) => to.value[head]));
const bad = computed(
  () =>
    FILE.flatMap(({ head, rows }) =>
      rows.filter((text) => wrong(to.value[head] ?? '', text))
    ).length
);
</script>

<template>
  <Stack :gap="4">
    <TableScroll label="Columns of customers.csv">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>In the file</TableHead>
            <TableHead>For example</TableHead>
            <TableHead>Goes to</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ head, rows } in FILE" :key="head">
            <TableCell>
              <strong>{{ head }}</strong>
            </TableCell>
            <TableCell>{{ rows[0] }}</TableCell>
            <TableCell>
              <Select
                :aria-label="`${head} goes to`"
                size="sm"
                :items="[
                  SKIP,
                  ...FIELDS.map((one) => ({
                    ...one,
                    disabled:
                      to[head] !== one.value && Object.values(to).includes(one.value),
                  })),
                ]"
                :model-value="to[head] ?? ''"
                @update:model-value="
                  (next: string | null) => {
                    to = { ...to, [head]: next ?? '' };
                  }
                "
              />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Alert v-if="missing.length > 0" tone="warning">
      <AlertTitle>
        {{ missing.map(({ label }) => label).join(' and ') }} has no column yet
      </AlertTitle>
      <AlertDescription>Choose the column of the file it comes from.</AlertDescription>
    </Alert>
    <Alert v-else-if="bad > 0">
      <AlertTitle>{{ bad }} row stays behind</AlertTitle>
      <AlertDescription>An email without an @ cannot be read.</AlertDescription>
    </Alert>
    <TableScroll v-if="used.length > 0" label="How it will arrive">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead v-for="{ head } in used" :key="head">
              {{ FIELDS.find(({ value }) => value === to[head])!.label }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="(_, i) in FILE[0]!.rows" :key="i">
            <TableCell v-for="{ head, rows } in used" :key="head">
              {{ rows[i] }}
              <Badge v-if="wrong(to[head]!, rows[i]!)" size="sm" tone="danger">
                No @
              </Badge>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack direction="row" justify="end">
      <Button
        variant="primary"
        :disabled="missing.length > 0"
        @press="toast.success(`${FILE[0]!.rows.length - bad} customers added`)"
      >
        Add {{ FILE[0]!.rows.length - bad }} customers
      </Button>
    </Stack>
  </Stack>
</template>
