/** What belongs to a record, by kind, with a way to add a link or cut it. */
import { Button, Card, CardContent, CardHeader, CardTitle, Combobox, Link, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ALL = [{ id: 'A-2044', name: 'Order A-2044', kind: 'Order' }, { id: 'offer', name: 'Offer, glass', kind: 'File' }, { id: 'permit', name: 'Permit 4410', kind: 'File' }, { id: 'heating', name: 'Connect the heating', kind: 'Task' }, { id: 'lights', name: 'Hang the lights', kind: 'Task' }, { id: 'porto', name: 'Porto Glass', kind: 'Company' }];

export default function RelatedRecords() {
  const [linked, setLinked] = useState<readonly string[]>(['A-2044', 'offer', 'lights']);
  const rest = ALL.filter(({ id }) => !linked.includes(id));
  const groups = [...new Set(ALL.map(({ kind }) => kind))].map((kind) => [kind, ALL.filter((one) => one.kind === kind && linked.includes(one.id))] as const).filter(([, list]) => list.length);
  const cut = (id: string, name: string) => (setLinked(linked.filter((one) => one !== id)), toast(`${name} is no longer linked`, { action: { label: 'Undo', onPress: () => setLinked(linked) } }));
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Belongs to Install the glass</CardTitle></CardHeader>
      <CardContent><Stack gap={4}>
        {groups.map(([kind, list]) => <Stack key={kind} gap={1}><Text size="sm" tone="muted">{kind}{list.length > 1 && `, ${list.length}`}</Text>{list.map(({ id, name }) => <Stack key={id} direction="row" gap={2} align="center" justify="between"><Link href={`#${id}`} onClick={(event) => event.preventDefault()}>{name}</Link><Button size="xs" variant="ghost" aria-label={`Cut the link to ${name}`} onPress={() => cut(id, name)}>Cut</Button></Stack>)}</Stack>)}
        {!linked.length && <Text tone="muted">Nothing is linked yet.</Text>}
        <Combobox key={linked.length} aria-label="Link something" placeholder="Link something" items={rest.map(({ id, name, kind }) => ({ value: id, label: name, description: kind }))} value={null} onChange={(id) => id && setLinked([...linked, id])} />
      </Stack></CardContent>
    </Card>
  );
}
