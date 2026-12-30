import { useState } from 'react';
import { Button, DatePicker, Dialog, Field, FieldGroup, Form, Input, type FormValues } from 'flowact/react';

export function App() {
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<string[]>([]);
  const add = ({ name, due }: FormValues) => {
    setTasks([...tasks, `${name}, due ${due}`]);
    setOpen(false);
  };
  return (
    <>
      <Dialog title="New task" open={open} onOpenChange={setOpen} trigger={<Button variant="primary">New task</Button>}>
        <Form onSubmit={add}>
          <FieldGroup>
            <Field label="Name" name="name" required><Input /></Field>
            <Field label="Due" name="due" required><DatePicker /></Field>
            <Button type="submit" variant="primary">Add</Button>
          </FieldGroup>
        </Form>
      </Dialog>
      <ul>{tasks.map((task) => <li key={task}>{task}</li>)}</ul>
    </>
  );
}
