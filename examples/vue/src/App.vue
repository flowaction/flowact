<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import { Button, ColorModeSwitch, DatePicker, Dialog, Field, FieldGroup, Form, Gantt, Grid, Input, Select, type FormValues } from 'flowact/vue';
import { addTask, calendar, fields, ganttColumns, gridColumns, store, TEAMS } from './plan';

const teams = TEAMS.map((team) => ({ value: team, label: team }));
const adding = ref(false);
const canUndo = ref(false);
const canRedo = ref(false);
onUnmounted(store.subscribe(() => {
  canUndo.value = store.canUndo;
  canRedo.value = store.canRedo;
}));
const add = ({ name, team, date }: FormValues) => {
  addTask(String(name), String(team), String(date));
  adding.value = false;
};
</script>

<template>
  <main>
    <header>
      <h1>Shop refit</h1>
      <Button :disabled="!canUndo" @press="store.undo()">Undo</Button>
      <Button :disabled="!canRedo" @press="store.redo()">Redo</Button>
      <Dialog v-model:open="adding" title="New task">
        <template #trigger="props"><Button v-bind="props" variant="primary">New task</Button></template>
        <Form @submit="add">
          <FieldGroup>
            <Field label="Name" name="name" required><Input /></Field>
            <Field label="Team" name="team" required><Select :items="teams" default-value="Design" /></Field>
            <Field label="Date" name="date" required><DatePicker /></Field>
            <Button type="submit" variant="primary">Add</Button>
          </FieldGroup>
        </Form>
      </Dialog>
      <ColorModeSwitch aria-label="Color mode" />
    </header>
    <div class="view"><Gantt :store="store" :fields="fields" :calendar="calendar" :columns="ganttColumns" :grid-width="200" label="Plan" /></div>
    <div class="view"><Grid :source="store" :columns="gridColumns" label="Tasks" /></div>
  </main>
</template>
