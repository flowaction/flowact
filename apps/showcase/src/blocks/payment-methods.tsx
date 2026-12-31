/** The cards a plan is paid with: which one is used, which one runs out, and a new one. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, Field, Form, Input, RadioGroup, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

interface Pay { readonly id: number; readonly name: string; readonly until: string; readonly old?: boolean }
const FIRST: readonly Pay[] = [{ id: 1, name: 'Card ending in 4242', until: '08/28' }, { id: 2, name: 'Card ending in 1881', until: '01/27', old: true }];

export default function PaymentMethods() {
  const [cards, setCards] = useState(FIRST);
  const [main, setMain] = useState('1');
  const [adding, setAdding] = useState(false);
  const add = (number: string, until: string) => {
    const id = Math.max(...cards.map((one) => one.id)) + 1;
    setCards([...cards, { id, name: `Card ending in ${number.replace(/\D/g, '').slice(-4)}`, until }]);
    setAdding(false);
  };
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">How you pay</CardTitle><CardDescription role="status">{cards.find(({ id }) => String(id) === main)!.name} pays on February 1</CardDescription></CardHeader>
      <CardContent><Stack gap={4}>
        <RadioGroup label="Pay with" variant="card" items={cards.map(({ id, name, until, old }) => ({ value: String(id), label: name, description: old ? `Runs out this month, ${until}` : `Good until ${until}` }))} value={main} onChange={setMain} />
        <Stack direction="row" gap={2} justify="end" wrap><Button disabled={cards.length < 2} onPress={() => { const left = cards.filter(({ id }) => String(id) !== main); setCards(left); setMain(String(left[0]!.id)); }}>Take this one out</Button>
          <Dialog title="A new card" size="sm" open={adding} onOpenChange={setAdding} trigger={<Button variant="primary">Add a card</Button>}><Form onSubmit={({ number, until }) => { if (!/^[\d ]{16,19}$/.test(String(number))) return { number: 'Write all 16 digits' }; if (!/^(0[1-9]|1[0-2])\/\d\d$/.test(String(until))) return { until: 'Like 08/28' }; add(String(number), String(until)); }}><Stack gap={4}><Text size="sm" tone="muted">In your app, put the field of your payment service here. Card numbers should not pass through your server.</Text><Field label="Number" name="number" required><Input inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000" /></Field><Field label="Good until" name="until" required><Input autoComplete="off" placeholder="MM/YY" /></Field><Button type="submit" variant="primary">Add it</Button></Stack></Form></Dialog></Stack>
      </Stack></CardContent>
    </Card>
  );
}
