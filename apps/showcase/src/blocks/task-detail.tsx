/** Opens a task of the plan in a panel, and writes what you change back to the plan. */
import { Gantt } from '@flowact/react';
import type { OpenInfo } from '@flowact/dom';
import { Button, Field, FieldGroup, Form, type FormValues, Input, NumberInput, Select, Sheet, Slider, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { calendar, columns, DAY, dayText, fields, isTask, makePlan, PEOPLE, type Task } from './plan.ts';

const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

export default function TaskDetail() {
  const [{ store, scheduler }] = useState(makePlan);
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState<Task>();
  const show = (next?: Task) => next && isTask(next) && (setTask(next), setOpen(true));
  const save = ({ name, days, who, done }: FormValues) => {
    store.transact((draft) => draft.update(task!.id, { name: String(name), duration: Number(days) * DAY, progress: Number(done) / 100, who: who ? [{ resource: String(who) }] : [] }));
    setOpen(false);
    toast.success(`${String(name)} saved`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text tone="muted" size="sm">Double click a bar, or press the button.</Text><Button onPress={() => show(store.get('glass'))}>Open Install the glass</Button></Stack>
      <div style={{ height: 330 }}><Gantt<Task> store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} onOpen={({ id }: OpenInfo<Task>) => show(store.get(id))} zone="UTC" locale="en-US" label="Greenhouse retrofit" /></div>
      <Sheet title={task?.name ?? 'Task'} description={`${dayText(task?.start)} to ${dayText(task?.end)}`} open={open} onOpenChange={setOpen}>
        {task && (
          <Form key={task.id} onSubmit={save}>
            <FieldGroup>
              <Field label="Name" name="name" required><Input defaultValue={task.name} /></Field>
              <Field label="Working days" name="days" required><NumberInput min={1} max={60} defaultValue={(task.duration ?? DAY) / DAY} /></Field>
              <Field label="Who" name="who"><Select items={WHO} clearable placeholder="Nobody yet" defaultValue={String(task.who?.[0]?.resource ?? '') || null} /></Field>
              <Field label="Done" name="done"><Slider step={10} defaultValue={Math.round((task.progress ?? 0) * 100)} valueLabel="text" format={(value) => `${value}%`} /></Field>
              <Button type="submit" variant="primary">Save</Button>
            </FieldGroup>
          </Form>
        )}
      </Sheet>
    </Stack>
  );
}
