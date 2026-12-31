/** A long form in parts, with what each part is for beside it. */
import { Button, Column, Columns, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Separator, Stack, Text, Textarea, toast } from '@flowact/ui-react';

const ZONES = [{ value: 'lisbon', label: 'Lisbon' }, { value: 'seoul', label: 'Seoul' }, { value: 'quito', label: 'Quito' }];
const WHO = [{ value: 'team', label: 'The team', description: 'Everyone in the company' }, { value: 'people', label: 'People I choose', description: 'You invite each of them' }];
const Part = ({ title, text, children }: { title: string; text: string; children: React.ReactNode }) => (
  <Columns columns={{ base: 1, md: 3 }} gap={4}><Column><Heading as="h3" size={4}>{title}</Heading><Text tone="muted" size="sm">{text}</Text></Column><Column span={{ base: 1, md: 2 }}><FieldGroup>{children}</FieldGroup></Column></Columns>
);

export default function FormSections() {
  return (
    <Form onSubmit={({ name }) => void toast.success(`${String(name)} saved`)}>
      <Stack gap={6}>
        <Part title="Project" text="What people see in the list and on every report.">
          <Field label="Name" name="name" required><Input defaultValue="Greenhouse retrofit" /></Field>
          <Field label="About" name="about" count><Textarea rows={3} maxLength={160} /></Field>
        </Part>
        <Separator />
        <Part title="Place" text="The days of the plan follow the clock of this place.">
          <Field label="City" name="city"><Select items={ZONES} defaultValue="lisbon" /></Field>
          <Field label="Address" name="address"><Input placeholder="4 Garden Road" /></Field>
        </Part>
        <Separator />
        <Part title="Who can see it" text="You can change this later."><RadioGroup label="Who can see it" name="who" items={WHO} defaultValue="team" variant="card" /></Part>
        <Stack direction="row" gap={2} justify="end"><Button type="reset" variant="ghost">Reset</Button><Button type="submit" variant="primary">Save</Button></Stack>
      </Stack>
    </Form>
  );
}
