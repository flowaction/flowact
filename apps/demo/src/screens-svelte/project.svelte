<!-- Project schedule: numbers that follow the plan, a Gantt that reschedules, and a dialog that adds a task to it. -->
<script lang="ts">
  import { Gantt } from '@flowact/svelte';
  import { Button, Dialog, Field, FieldGroup, Form, type FormValues, Heading, Input, NumberInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, toast, ToggleGroup } from '@flowact/ui-svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import { addTask, calendar, columns, fields, scheduler, store, summary, ZOOMS } from '../screens/project-data.ts';

  let zoom = $state('day');
  let adding = $state(false);
  const followStore = createSubscriber((changed) => store.subscribe(changed));
  const plan = $derived.by(() => {
    followStore();
    return summary();
  });
  const add = ({ name, days, previous }: FormValues) => {
    addTask(String(name), Number(days), previous ? String(previous) : undefined);
    adding = false;
    toast.success(`${String(name)} added`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  };
</script>

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Heading as="h1" size={1}>Lakeside house</Heading>
  <Stack direction="row" gap={2} align="center">
    <ToggleGroup label="Zoom" items={ZOOMS} bind:value={() => [zoom], ([next]) => next && (zoom = next)} variant="segmented" emptiable={false} />
    <Dialog title="Add a task" bind:open={adding}>
      {#snippet trigger(props)}<Button {...props} variant="primary">Add task</Button>{/snippet}
      <Form onSubmit={add}>
        <FieldGroup>
          <Field label="Name" name="name" required><Input /></Field>
          <Field label="Working days" name="days" required><NumberInput min={1} max={60} defaultValue={2} /></Field>
          <Field label="Starts after" name="previous"><Select items={plan.tasks.map((task) => ({ value: task.id, label: task.name }))} placeholder="Nothing" clearable /></Field>
          <Button type="submit" variant="primary">Add</Button>
        </FieldGroup>
      </Form>
    </Dialog>
  </Stack>
</Stack>
<Stack direction="row" gap={8} wrap>
  <Stat><StatLabel>Ends</StatLabel><StatValue id="project-end">{plan.end}</StatValue></Stat>
  <Stat><StatLabel>Done</StatLabel><StatValue>{plan.done}<StatUnit>%</StatUnit></StatValue></Stat>
  <Stat><StatLabel>Work</StatLabel><StatValue>{plan.days}<StatUnit>days</StatUnit></StatValue></Stat>
</Stack>
<div class="screen-fill">
  <Gantt {store} {fields} {calendar} {scheduler} {columns} treeColumn="name" gridWidth={280} {zoom} label="Lakeside house" />
</div>
