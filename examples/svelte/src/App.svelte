<script lang="ts">
  import { Button, ColorModeSwitch, DatePicker, Dialog, Field, FieldGroup, Form, Gantt, Grid, Input, Select, type FormValues } from 'flowact/svelte';
  import { addTask, calendar, fields, ganttColumns, gridColumns, store, TEAMS } from './plan';

  const teams = TEAMS.map((team) => ({ value: team, label: team }));
  let adding = $state(false);
  let canUndo = $state(false);
  let canRedo = $state(false);
  $effect(() => store.subscribe(() => {
    canUndo = store.canUndo;
    canRedo = store.canRedo;
  }));
  const add = ({ name, team, date }: FormValues) => {
    addTask(String(name), String(team), String(date));
    adding = false;
  };
</script>

<main>
  <header>
    <h1>Shop refit</h1>
    <Button disabled={!canUndo} onPress={() => store.undo()}>Undo</Button>
    <Button disabled={!canRedo} onPress={() => store.redo()}>Redo</Button>
    <Dialog title="New task" bind:open={adding}>
      {#snippet trigger(props)}<Button {...props} variant="primary">New task</Button>{/snippet}
      <Form onSubmit={add}>
        <FieldGroup>
          <Field label="Name" name="name" required><Input /></Field>
          <Field label="Team" name="team" required><Select items={teams} defaultValue="Design" /></Field>
          <Field label="Date" name="date" required><DatePicker /></Field>
          <Button type="submit" variant="primary">Add</Button>
        </FieldGroup>
      </Form>
    </Dialog>
    <ColorModeSwitch aria-label="Color mode" />
  </header>
  <div class="view"><Gantt {store} {fields} {calendar} columns={ganttColumns} gridWidth={200} label="Plan" /></div>
  <div class="view"><Grid source={store} columns={gridColumns} label="Tasks" /></div>
</main>
