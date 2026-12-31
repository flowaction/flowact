/** The app is closed for a while: until when, what still works, and word when it is over. */
import { Badge, Button, Field, Form, Heading, Input, Item, ItemActions, ItemContent, ItemList, ItemTitle, Progress, Stack, Text } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const PARTS = [{ name: 'Plans', state: 'Read only' }, { name: 'Orders', state: 'Closed' }, { name: 'Files', state: 'Works' }];
const TONE = { Works: 'success', 'Read only': 'warning', Closed: 'danger' } as Readonly<Record<string, 'success' | 'warning' | 'danger'>>;

export default function MaintenancePage() {
  const [left, setLeft] = useState(42);
  const [told, setTold] = useState<string>();
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => setLeft(left - 1), 60_000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <Stack gap={5} style={{ maxInlineSize: 520, marginInline: 'auto', paddingBlock: 16 }}>
      <Stack gap={2} align="center"><Heading as="h3" size={2} style={{ textAlign: 'center' }}>{left ? `Back in ${left} minutes` : 'We are back'}</Heading><Text tone="muted" style={{ textAlign: 'center' }}>We move to a faster server. Nothing of yours is lost.</Text></Stack>
      <Progress label="How far the move is" value={60 - left} max={60} />
      <ItemList divided aria-label="What works">{PARTS.map(({ name, state }) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle></ItemContent><ItemActions><Badge size="sm" tone={left ? TONE[state]! : 'success'}>{left ? state : 'Works'}</Badge></ItemActions></Item></li>)}</ItemList>
      {told ? <Text role="status">We write to {told} when it is over.</Text> : <Form onSubmit={({ email }) => setTold(String(email))}><Stack direction="row" gap={2} align="end"><div style={{ flex: 1 }}><Field label="Tell me when it is over" name="email" required><Input type="email" autoComplete="email" /></Field></div><Button type="submit">Tell me</Button></Stack></Form>}
      <Stack direction="row" justify="center"><Button variant="ghost" onPress={() => setLeft(left ? 0 : 42)}>{left ? 'Skip the wait' : 'Start again'}</Button></Stack>
    </Stack>
  );
}
