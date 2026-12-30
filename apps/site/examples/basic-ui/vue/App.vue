<script setup lang="ts">
import { ref } from 'vue';
import { Button, DatePicker, Dialog, Field, FieldGroup, Form, Input, type FormValues } from 'flowact/vue';

const open = ref(false);
const tasks = ref<string[]>([]);
const add = ({ name, due }: FormValues) => {
  tasks.value.push(`${name}, due ${due}`);
  open.value = false;
};
</script>

<template>
  <Dialog v-model:open="open" title="New task">
    <template #trigger="props">
      <Button v-bind="props" variant="primary">New task</Button>
    </template>
    <Form @submit="add">
      <FieldGroup>
        <Field label="Name" name="name" required><Input /></Field>
        <Field label="Due" name="due" required><DatePicker /></Field>
        <Button type="submit" variant="primary">Add</Button>
      </FieldGroup>
    </Form>
  </Dialog>
  <ul>
    <li v-for="task in tasks" :key="task">{{ task }}</li>
  </ul>
</template>
