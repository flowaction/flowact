<!-- A few fields in a window, and the new record at the top of the list. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  DatePicker,
  Dialog,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Heading,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  toast,
} from '@flowact/ui-vue';

const WEIGHT = [
  { value: 'High', label: 'High' },
  { value: 'Normal', label: 'Normal' },
  { value: 'Low', label: 'Low' },
];
const FIRST = [
  { name: 'Order the glass', due: '2027-01-15', weight: 'High' },
  { name: 'Remove old frames', due: '2027-01-20', weight: 'Normal' },
];
const dayText = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const tasks = shallowRef(FIRST);
const open = ref(false);
const add = ({ name, due, weight }: FormValues) => {
  tasks.value = [
    { name: String(name), due: String(due), weight: String(weight) },
    ...tasks.value,
  ];
  open.value = false;
  toast.success(`${String(name)} added`);
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" justify="between" align="center">
      <Heading as="h3" :size="3">Tasks</Heading>
      <Dialog title="New task" size="sm" v-model:open="open">
        <template #trigger="props">
          <Button variant="primary" v-bind="props">New task</Button>
        </template>
        <template #default>
          <Form @submit="add">
            <FieldGroup>
              <Field label="Name" name="name" required>
                <Input autocomplete="off" />
              </Field>
              <Field label="Due" name="due" required>
                <DatePicker default-value="2027-01-22" />
              </Field>
              <Field label="Weight" name="weight">
                <Select :items="WEIGHT" default-value="Normal" />
              </Field>
              <Stack direction="row" :gap="2" justify="end">
                <Button variant="ghost" @press="open = false">Cancel</Button>
                <Button type="submit" variant="primary">Add</Button>
              </Stack>
            </FieldGroup>
          </Form>
        </template>
      </Dialog>
    </Stack>
    <ItemList divided>
      <li v-for="(one, i) in tasks" :key="tasks.length - i">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ one.name }}</ItemTitle>
            <ItemDescription>Due {{ dayText(one.due) }}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge
              size="sm"
              :tone="one.weight === 'High' ? ('warning' as const) : undefined"
            >
              {{ one.weight }}
            </Badge>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
