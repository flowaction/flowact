/** Project schedule: numbers that follow the plan, a Gantt that reschedules, and a dialog that adds a task to it. */
import { Gantt } from '@flowact/react';
import { Button, Dialog, Field, FieldGroup, Form, type FormValues, Heading, NumberInput, Input, Select, Stack, Stat, StatLabel, StatUnit, StatValue, toast, ToggleGroup } from '@flowact/ui-react';
import { useState, useSyncExternalStore } from 'react';
import { addTask, calendar, columns, fields, scheduler, store, summary, ZOOMS, type Task } from './project-data.ts';

export function Project() {
  const [zoom, setZoom] = useState('day');
  const [adding, setAdding] = useState(false);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const { tasks, end, done, days } = summary();
  const add = ({ name, days, previous }: FormValues) => {
    addTask(String(name), Number(days), previous ? String(previous) : undefined);
    setAdding(false);
    toast.success(`${String(name)} added`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  };
  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Heading as="h1" size={1}>Lakeside house</Heading>
        <Stack direction="row" gap={2} align="center">
          <ToggleGroup label="Zoom" items={ZOOMS} value={[zoom]} onChange={([next]) => next && setZoom(next)} variant="segmented" emptiable={false} />
          <Dialog title="Add a task" open={adding} onOpenChange={setAdding} trigger={<Button variant="primary">Add task</Button>}>
            <Form onSubmit={add}>
              <FieldGroup>
                <Field label="Name" name="name" required><Input /></Field>
                <Field label="Working days" name="days" required><NumberInput min={1} max={60} defaultValue={2} /></Field>
                <Field label="Starts after" name="previous"><Select items={tasks.map((task) => ({ value: task.id, label: task.name }))} placeholder="Nothing" clearable /></Field>
                <Button type="submit" variant="primary">Add</Button>
              </FieldGroup>
            </Form>
          </Dialog>
        </Stack>
      </Stack>
      <Stack direction="row" gap={8} wrap>
        <Stat><StatLabel>Ends</StatLabel><StatValue id="project-end">{end}</StatValue></Stat>
        <Stat><StatLabel>Done</StatLabel><StatValue>{done}<StatUnit>%</StatUnit></StatValue></Stat>
        <Stat><StatLabel>Work</StatLabel><StatValue>{days}<StatUnit>days</StatUnit></StatValue></Stat>
      </Stack>
      <div className="screen-fill">
        <Gantt<Task> store={store} fields={fields} calendar={calendar} scheduler={scheduler} columns={columns} treeColumn="name" gridWidth={280} zoom={zoom} label="Lakeside house" />
      </div>
    </>
  );
}
