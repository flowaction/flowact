/** The facts of a record at its side. Press one and change it where it stands. */
import { Card, CardContent, Column, Columns, Combobox, DatePicker, Field, Heading, NumberInput, Select, Stack, TagsInput, Text } from '@flowact/ui-react';
import { useState } from 'react';

const STATES = ['Planned', 'At work', 'Done'].map((value) => ({ value, label: value }));
const PEOPLE = ['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((value) => ({ value, label: value }));
export default function PropertiesPanel() {
  const [status, setStatus] = useState<string | null>('At work');
  const [who, setWho] = useState<string | null>('Kenji Arai');
  const [due, setDue] = useState<string | null>('2027-01-28');
  const [hours, setHours] = useState<number | null>(48);
  const [labels, setLabels] = useState<readonly string[]>(['glass', 'roof']);
  return (
    <Columns columns={{ base: 1, md: 5 }} gap={5}>
      <Column span={{ base: 1, md: 3 }}><Stack gap={3}><Heading as="h3" size={3}>Install the glass</Heading><Text>Twenty-four panes, from the west side to the east. Each bay is checked before the next one starts.</Text><Text role="status" tone="muted" size="sm">{status}, {who ?? 'nobody'}, {hours ?? 0} hours{due ? `, due on ${due}` : ', no day yet'}</Text></Stack></Column>
      <Column span={{ base: 1, md: 2 }}><Card><CardContent><Stack gap={3}>
        <Field label="State" orientation="horizontal"><Select size="sm" items={STATES} value={status} onChange={setStatus} /></Field>
        <Field label="Person" orientation="horizontal"><Combobox size="sm" items={PEOPLE} placeholder="Nobody" clearable value={who} onChange={setWho} /></Field>
        <Field label="Due" orientation="horizontal"><DatePicker size="sm" value={due} onChange={setDue} /></Field>
        <Field label="Hours" orientation="horizontal"><NumberInput size="sm" min={0} value={hours} onChange={setHours} /></Field>
        <Field label="Labels" orientation="horizontal"><TagsInput size="sm" value={labels} onChange={setLabels} /></Field>
      </Stack></CardContent></Card></Column>
    </Columns>
  );
}
