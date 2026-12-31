import { useState, useSyncExternalStore } from 'react';
import { Button, ColorModeSwitch, DatePicker, Dialog, Field, FieldGroup, Form, Gantt, Grid, Input, Select, type FormValues } from 'flowact/react';
import { addTask, calendar, fields, ganttColumns, gridColumns, store, TEAMS } from './plan';

const teams = TEAMS.map((team) => ({ value: team, label: team }));

export function App() {
  const [adding, setAdding] = useState(false);
  // Draws again after every edit, so the undo buttons know whether there is a step to take.
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const add = ({ name, team, date }: FormValues) => {
    addTask(String(name), String(team), String(date));
    setAdding(false);
  };
  return (
    <main>
      <header>
        <h1>Shop refit</h1>
        <Button disabled={!store.canUndo} onPress={() => store.undo()}>Undo</Button>
        <Button disabled={!store.canRedo} onPress={() => store.redo()}>Redo</Button>
        <Dialog title="New task" open={adding} onOpenChange={setAdding} trigger={<Button variant="primary">New task</Button>}>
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
      <div className="view"><Gantt store={store} fields={fields} calendar={calendar} columns={ganttColumns} gridWidth={200} label="Plan" /></div>
      <div className="view"><Grid source={store} columns={gridColumns} label="Tasks" /></div>
    </main>
  );
}
