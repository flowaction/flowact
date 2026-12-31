/** What a press on a meeting shows: when, where, who comes, and your answer. */
import { Avatar, Badge, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DataList, DataListItem, DataListLabel, DataListValue, Field, NativeSelect, Stack, Text, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const GUESTS = [{ name: 'Hana Seo', says: 'yes' }, { name: 'Kenji Arai', says: 'yes' }, { name: 'Clara Mendes', says: 'maybe' }];
const SAYS = [{ value: 'yes', label: 'Yes' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'No' }];
const TONE = { yes: 'success', maybe: 'warning', no: 'danger' } as const;

export default function EventCard() {
  const [mine, setMine] = useState<string>();
  const [soon, setSoon] = useState('10');
  const guests = [...GUESTS, ...(mine ? [{ name: 'You', says: mine }] : [])];
  return (
    <Card style={{ maxInlineSize: 440, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Look at the west bay</CardTitle><CardDescription>Tuesday, January 19, 10:00 to 11:00</CardDescription></CardHeader>
      <CardContent><Stack gap={4}>
        <DataList size="sm"><DataListItem><DataListLabel>Where</DataListLabel><DataListValue>Greenhouse, west door</DataListValue></DataListItem><DataListItem><DataListLabel>From</DataListLabel><DataListValue>Hana Seo</DataListValue></DataListItem></DataList>
        <Stack gap={2}><Text size="sm" tone="muted" role="status">{guests.filter(({ says }) => says === 'yes').length} of {GUESTS.length + 1} come</Text>{guests.map(({ name, says }) => <Stack key={name} direction="row" gap={2} align="center"><Avatar name={name} size="xs" decorative /><Text style={{ flex: 1 }}>{name}</Text><Badge size="sm" tone={TONE[says as 'yes']}>{SAYS.find(({ value }) => value === says)!.label}</Badge></Stack>)}</Stack>
        <Field label="Tell me before"><NativeSelect items={[{ value: '0', label: 'Not at all' }, { value: '10', label: '10 minutes' }, { value: '60', label: 'An hour' }]} value={soon} onChange={setSoon} /></Field>
      </Stack></CardContent>
      <CardFooter style={{ gap: 12, alignItems: 'center' }}><Text weight="medium">Do you come?</Text><ToggleGroup label="Do you come?" size="sm" items={SAYS} value={mine ? [mine] : []} onChange={([next]) => setMine(next)} variant="segmented" /></CardFooter>
    </Card>
  );
}
