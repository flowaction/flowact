/** What is in the order, a code that lowers it, and what is left to pay. */
import { Button, Card, CardContent, CardHeader, CardTitle, DataList, DataListItem, DataListLabel, DataListValue, Field, Form, Input, NumberInput, RadioGroup, Separator, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [{ id: 'lamp', name: 'Desk lamp', price: 48, count: 2 }, { id: 'stool', name: 'Step stool', price: 65, count: 1 }];
const SHIP = [{ value: '0', label: 'In five days', description: 'Free' }, { value: '12', label: 'Tomorrow', description: '12 euros' }];
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

export default function OrderSummary() {
  const [lines, setLines] = useState(FIRST);
  const [ship, setShip] = useState('0');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'none' | 'good' | 'bad'>('none');
  const sum = lines.reduce((all, one) => all + one.price * one.count, 0);
  const off = status === 'good' ? sum * 0.1 : 0;
  const count = (id: string, next: number | null) => setLines(lines.map((one) => (one.id === id ? { ...one, count: next ?? 1 } : one)));
  return (
    <Card style={{ maxInlineSize: 480, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Your order</CardTitle></CardHeader>
      <CardContent><Stack gap={4}>
        {lines.length ? lines.map(({ id, name, price, count: n }) => (
          <Stack key={id} gap={2}>
            <Stack direction="row" gap={3} justify="between"><Text weight="medium">{name}</Text><Text>{money.format(price * n)}</Text></Stack>
            <Stack direction="row" gap={2} align="center" justify="between"><div style={{ inlineSize: 100 }}><NumberInput size="sm" aria-label={`How many: ${name}`} min={1} max={20} value={n} onChange={(next) => count(id, next)} /></div><Button size="sm" variant="ghost" aria-label={`Take out ${name}`} onPress={() => setLines(lines.filter((one) => one.id !== id))}>Take out</Button></Stack>
          </Stack>
        )) : <Stack direction="row" gap={3} align="center"><Text tone="muted" style={{ flex: 1 }}>The order is empty.</Text><Button size="sm" onPress={() => setLines(FIRST)}>Start again</Button></Stack>}
        <Separator />
        <RadioGroup label="When" items={SHIP} value={ship} onChange={setShip} />
        <Form onSubmit={() => setStatus(code.trim().toUpperCase() === 'SPRING' ? 'good' : 'bad')}><Stack direction="row" gap={2} align="end"><div style={{ flex: 1 }}><Field label="Code"><Input value={code} onChange={(next) => (setCode(next), setStatus('none'))} /></Field></div><Button type="submit" disabled={!code}>Use it</Button></Stack><Text size="sm" role="status" tone={status === 'bad' ? 'danger' : 'muted'}>{status === 'bad' ? 'This code is not known.' : 'Here, SPRING takes 10% off.'}</Text></Form>
        <DataList size="sm">{[['Things', money.format(sum)], ...(off ? [['Code', `-${money.format(off)}`]] : []), ['Shipping', Number(ship) ? money.format(Number(ship)) : 'Free']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue style={{ textAlign: 'end' }}>{value}</DataListValue></DataListItem>)}<DataListItem><DataListLabel>To pay</DataListLabel><DataListValue style={{ textAlign: 'end' }}><strong>{money.format(lines.length ? sum - off + Number(ship) : 0)}</strong></DataListValue></DataListItem></DataList>
        <Button variant="primary" disabled={!lines.length} onPress={() => void toast.success('On to the payment')}>Go to the payment</Button>
      </Stack></CardContent>
    </Card>
  );
}
