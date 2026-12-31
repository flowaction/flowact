/** A few fields in a window, and the new record at the top of the list. */
import { Badge, Button, DatePicker, Dialog, Field, FieldGroup, Form, type FormValues, Heading, Input, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Select, Stack, toast } from '@flowact/ui-react';
import { useState } from 'react';

const WEIGHT = [{ value: 'High', label: 'High' }, { value: 'Normal', label: 'Normal' }, { value: 'Low', label: 'Low' }];
const FIRST = [{ name: 'Order the glass', due: '2027-01-15', weight: 'High' }, { name: 'Remove old frames', due: '2027-01-20', weight: 'Normal' }];
const dayText = (day: string) => new Date(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function CreateDialog() {
  const [tasks, setTasks] = useState(FIRST);
  const [open, setOpen] = useState(false);
  const add = ({ name, due, weight }: FormValues) => {
    setTasks([{ name: String(name), due: String(due), weight: String(weight) }, ...tasks]);
    setOpen(false);
    toast.success(`${String(name)} added`);
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" justify="between" align="center">
        <Heading as="h3" size={3}>Tasks</Heading>
        <Dialog title="New task" size="sm" open={open} onOpenChange={setOpen} trigger={<Button variant="primary">New task</Button>}>
          <Form onSubmit={add}>
            <FieldGroup>
              <Field label="Name" name="name" required><Input autoComplete="off" /></Field>
              <Field label="Due" name="due" required><DatePicker defaultValue="2027-01-22" /></Field>
              <Field label="Weight" name="weight"><Select items={WEIGHT} defaultValue="Normal" /></Field>
              <Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary">Add</Button></Stack>
            </FieldGroup>
          </Form>
        </Dialog>
      </Stack>
      <ItemList divided>{tasks.map((one, i) => <li key={tasks.length - i}><Item size="sm"><ItemContent><ItemTitle>{one.name}</ItemTitle><ItemDescription>Due {dayText(one.due)}</ItemDescription></ItemContent><ItemActions><Badge size="sm" {...(one.weight === 'High' && { tone: 'warning' as const })}>{one.weight}</Badge></ItemActions></Item></li>)}</ItemList>
    </Stack>
  );
}
