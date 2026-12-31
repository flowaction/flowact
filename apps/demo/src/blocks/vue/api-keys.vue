<!-- Keys for other programs: made with a name, shown once, and taken away with a question first. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  Dialog,
  Field,
  Form,
  Input,
  Select,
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

const RIGHTS = [
  { value: 'Read', label: 'Read' },
  { value: 'Read and write', label: 'Read and write' },
];
const FIRST = [
  { name: 'Nightly export', end: 'k31f', right: 'Read', used: 'Today' },
  { name: 'Shop', end: '9ab2', right: 'Read and write', used: '2 hours ago' },
  { name: 'Old website', end: '77c0', right: 'Read', used: 'In June' },
];

const keys = shallowRef(FIRST);
const open = ref(false);
const made = ref<string>();
const make = ({ name, right }: { name?: unknown; right?: unknown }) => {
  const end = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  keys.value = [
    { name: String(name), end, right: String(right), used: 'Never' },
    ...keys.value,
  ];
  made.value = `example_only_${end}`;
  open.value = false;
};
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text tone="muted">A key acts in your name. Give each program its own.</Text>
      <Dialog title="New key" size="sm" v-model:open="open">
        <template #trigger="props">
          <Button variant="primary" v-bind="props">New key</Button>
        </template>
        <template #default>
          <Form @submit="make">
            <Stack :gap="4">
              <Field label="What is it for?" name="name" required><Input /></Field>
              <Field label="What may it do?" name="right">
                <Select :items="RIGHTS" default-value="Read" />
              </Field>
              <Button type="submit" variant="primary">Make the key</Button>
            </Stack>
          </Form>
        </template>
      </Dialog>
    </Stack>
    <Alert v-if="made" tone="success">
      <AlertTitle>Copy it now. You will not see it again.</AlertTitle>
      <AlertDescription>
        <Stack direction="row" :gap="2" align="center" wrap>
          <code>{{ made }}</code>
          <CopyButton :value="made" size="sm" />
          <Button size="sm" @press="made = undefined">I have it</Button>
        </Stack>
      </AlertDescription>
    </Alert>
    <TableScroll label="Keys">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>For</TableHead>
            <TableHead>Ends with</TableHead>
            <TableHead>May</TableHead>
            <TableHead>Last used</TableHead>
            <TableHead align="end">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="key in keys" :key="key.end">
            <TableCell>{{ key.name }}</TableCell>
            <TableCell>
              <code>{{ key.end }}</code>
            </TableCell>
            <TableCell>{{ key.right }}</TableCell>
            <TableCell>
              <Badge v-if="key.used === 'In June'" size="sm" tone="warning">
                In June
              </Badge>
              <template v-else>{{ key.used }}</template>
            </TableCell>
            <TableCell align="end">
              <AlertDialog
                :title="`Take away the key of ${key.name}?`"
                description="The program stops working at once."
                tone="danger"
                @confirm="keys = keys.filter((one) => one !== key)"
              >
                <template #trigger="props">
                  <Button
                    size="sm"
                    :aria-label="`Take away the key of ${key.name}`"
                    v-bind="props"
                  >
                    Take away
                  </Button>
                </template>
              </AlertDialog>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
