<!-- Project schedule: numbers that follow the plan, a Gantt that reschedules, and a dialog that adds a task to it. -->
<script setup lang="ts">
import { Button, Dialog, Field, FieldGroup, Form, type FormValues, Heading, Input, NumberInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, toast, ToggleGroup } from '@flowact/ui-vue';
import { Gantt } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import { addTask, calendar, columns, fields, scheduler, store, summary, ZOOMS } from '../screens/project-data.ts';

const zoom = ref(['day']);
const adding = ref(false);
const plan = shallowRef(summary());
onUnmounted(store.subscribe(() => (plan.value = summary())));
const choices = computed(() => plan.value.tasks.map((task) => ({ value: task.id, label: task.name })));

const add = ({ name, days, previous }: FormValues) => {
  addTask(String(name), Number(days), previous ? String(previous) : undefined);
  adding.value = false;
  toast.success(`${String(name)} added`, { action: { label: 'Undo', onPress: () => void store.undo() } });
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Heading as="h1" :size="1">Lakeside house</Heading>
    <Stack direction="row" :gap="2" align="center">
      <ToggleGroup v-model="zoom" label="Zoom" :items="ZOOMS" variant="segmented" :emptiable="false" />
      <Dialog v-model:open="adding" title="Add a task">
        <template #trigger="props">
          <Button v-bind="props" variant="primary">Add task</Button>
        </template>
        <Form @submit="add">
          <FieldGroup>
            <Field label="Name" name="name" required><Input /></Field>
            <Field label="Working days" name="days" required><NumberInput :min="1" :max="60" :default-value="2" /></Field>
            <Field label="Starts after" name="previous"><Select :items="choices" placeholder="Nothing" clearable /></Field>
            <Button type="submit" variant="primary">Add</Button>
          </FieldGroup>
        </Form>
      </Dialog>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="8" wrap>
    <Stat><StatLabel>Ends</StatLabel><StatValue id="project-end">{{ plan.end }}</StatValue></Stat>
    <Stat><StatLabel>Done</StatLabel><StatValue>{{ plan.done }}<StatUnit>%</StatUnit></StatValue></Stat>
    <Stat><StatLabel>Work</StatLabel><StatValue>{{ plan.days }}<StatUnit>days</StatUnit></StatValue></Stat>
  </Stack>
  <div class="screen-fill">
    <Gantt :store="store" :fields="fields" :calendar="calendar" :scheduler="scheduler" :columns="columns" tree-column="name" :grid-width="280" :zoom="zoom[0]!" label="Lakeside house" />
  </div>
</template>
