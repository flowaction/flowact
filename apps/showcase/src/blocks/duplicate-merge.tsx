/** Two records that may be one person: choose which value stays in each line, then join them. */
import { Alert, AlertDescription, AlertTitle, Badge, Button, Heading, RadioGroup, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const LINES = [{ id: 'name', label: 'Name', a: 'Clara Mendes', b: 'C. Mendes' }, { id: 'mail', label: 'Email', a: 'clara@example.com', b: 'c.mendes@example.com' }, { id: 'phone', label: 'Phone', a: 'None', b: '555 0142' }, { id: 'city', label: 'City', a: 'Lisbon', b: 'Lisbon' }];
const FIRST: Readonly<Record<string, string>> = { name: 'a', mail: 'a', phone: 'b' };

export default function DuplicateMerge() {
  const [keep, setKeep] = useState(FIRST);
  const [done, setDone] = useState(false);
  const kept = LINES.map((one) => ({ ...one, value: one[(keep[one.id] ?? 'a') as 'a' | 'b'] }));
  if (done) return (
    <Alert tone="success" style={{ maxInlineSize: 560, marginInline: 'auto' }}><AlertTitle>One record is left</AlertTitle><AlertDescription><Stack gap={2}><span>{kept.map(({ value }) => value).join(', ')}. It has the 7 orders of both.</span><Stack direction="row"><Button size="sm" onPress={() => setDone(false)}>Undo</Button></Stack></Stack></AlertDescription></Alert>
  );
  return (
    <Stack gap={4} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} align="center" justify="between" wrap><Heading as="h3" size={3}>Is this one person?</Heading><Badge tone="warning">2 of 4 are the same or close</Badge></Stack>
      {LINES.map(({ id, label, a, b }) => (a === b
        ? <Stack key={id} gap={1}><Text weight="medium">{label}</Text><Text tone="muted">{a}, the same in both</Text></Stack>
        : <RadioGroup key={id} label={label} orientation="horizontal" items={[{ value: 'a', label: a }, { value: 'b', label: b }]} value={keep[id]!} onChange={(next) => setKeep({ ...keep, [id]: next })} />))}
      <Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setKeep(FIRST)}>Reset</Button><Button variant="primary" onPress={() => setDone(true)}>Join them</Button></Stack>
    </Stack>
  );
}
