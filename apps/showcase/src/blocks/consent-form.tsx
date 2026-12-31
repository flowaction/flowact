/** What somebody agrees to, one by one: what has to be, and what is up to them. */
import { Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Collapsible, Stack, Switch, Text } from '@flowact/ui-react';
import { useState } from 'react';

const ASKS = [{ id: 'run', name: 'To do the work', text: 'Your name, address, and the plan of the house.', must: true }, { id: 'photo', name: 'To show photos', text: 'Pictures of the work on our site, without your name.', must: false }, { id: 'news', name: 'To write to you', text: 'Four letters a year. You can stop them in each one.', must: false }];

export default function ConsentForm() {
  const [yes, setYes] = useState<readonly string[]>(['run']);
  const [read, setRead] = useState(false);
  const [done, setDone] = useState(false);
  const all = yes.length === ASKS.length;
  return (
    <Card style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">What we may do with your data</CardTitle><CardDescription role="status">{done ? `Kept: ${yes.length} of ${ASKS.length}` : 'You can change this at any time.'}</CardDescription></CardHeader>
      <CardContent><Stack gap={4}>
        {ASKS.map(({ id, name, text, must }) => <Stack key={id} direction="row" gap={3} align="center"><Stack gap={0} style={{ flex: 1 }}><Text weight="medium">{name}</Text><Text size="sm" tone="muted">{text}</Text></Stack>{must ? <Badge size="sm">Has to be</Badge> : <Switch aria-label={name} checked={yes.includes(id)} disabled={done} onChange={(on) => setYes(on ? [...yes, id] : yes.filter((one) => one !== id))} />}</Stack>)}
        <Collapsible label="The whole text">We keep your data for ten years, as the law asks for bills. After that it is deleted. You can ask for a copy, and for a change, by letter or by mail.</Collapsible>
        <Checkbox label="I have read the text" checked={read} disabled={done} onChange={setRead} />
      </Stack></CardContent>
      <CardFooter style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{done ? <Button onPress={() => setDone(false)}>Change it</Button> : <><Button disabled={!read || all} onPress={() => (setYes(ASKS.map(({ id }) => id)), setDone(true))}>Yes to all</Button><Button variant="primary" disabled={!read} onPress={() => setDone(true)}>Keep my choice</Button></>}</CardFooter>
    </Card>
  );
}
