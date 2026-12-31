/** The facts of a record at its side. Press one and change it where it stands. */
import { Card, CardContent, Column, Columns, Combobox, DatePicker, Field, Heading, NumberInput, Select, Stack, TagsInput, Text } from '@flowact/ui-react';
import { useState } from 'react';

const STATES = ['Planned', 'At work', 'Done'].map((value) => ({ value, label: value }));
const PEOPLE = ['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((value) => ({ value, label: value }));
export default function PropertiesPanel() {
  const [state, setState] = useState<string | null>('At work');
  const [who, setWho] = useState<string | null>('Kenji Arai');
  const [due, setDue] = useState<string | null>('2027-01-28');
  const [hours, setHours] = useState<number | null>(48);
  const [labels, setLabels] = useState<readonly string[]>(['glass', 'roof']);
  const rows = [
    ['State', <Select key="s" size="sm" items={STATES} value={state} onChange={setState} />], ['Person', <Combobox key="p" size="sm" items={PEOPLE} placeholder="Nobody" clearable value={who} onChange={setWho} />],
    ['Due', <DatePicker key="d" size="sm" value={due} onChange={setDue} />], ['Hours', <NumberInput key="h" size="sm" min={0} value={hours} onChange={setHours} />], ['Labels', <TagsInput key="l" size="sm" value={labels} onChange={setLabels} />],
  ] as const;
  return (
    <Columns columns={{ base: 1, md: 5 }} gap={5}>
      <Column span={{ base: 1, md: 3 }}><Stack gap={3}><Heading as="h3" size={3}>Install the glass</Heading><Text>Twenty-four panes, from the west side to the east. Each bay is checked before the next one starts.</Text><Text role="status" tone="muted" size="sm">{state}, {who ?? 'nobody'}, {hours ?? 0} hours{due ? `, due on ${due}` : ', no day yet'}</Text></Stack></Column>
      <Column span={{ base: 1, md: 2 }}><Card><CardContent><Stack gap={3}>{rows.map(([label, field]) => <Field key={label} label={label} orientation="horizontal">{field}</Field>)}</Stack></CardContent></Card></Column>
    </Columns>
  );
}
