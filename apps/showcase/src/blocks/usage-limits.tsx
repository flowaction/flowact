/** What of the plan is used up, when it starts over, and what more would cost. */
import { Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Progress, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const USE = [{ id: 'people', name: 'People', used: 18, of: 20, unit: '', price: 8, step: 5 }, { id: 'space', name: 'Files', used: 96, of: 100, unit: ' GB', price: 5, step: 50 }, { id: 'calls', name: 'Calls from your apps', used: 31_200, of: 100_000, unit: '', price: 10, step: 50_000 }];
const number = new Intl.NumberFormat('en-US');

export default function UsageLimits() {
  const [more, setMore] = useState<Readonly<Record<string, number>>>({});
  const cost = USE.reduce((sum, { id, price }) => sum + (more[id] ?? 0) * price, 0);
  return (
    <Card style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Your plan this month</CardTitle><CardDescription>It starts over on February 1.</CardDescription></CardHeader>
      <CardContent><Stack gap={5}>{USE.map(({ id, name, used, of, unit, step }) => {
        const all = of + (more[id] ?? 0) * step, share = used / all;
        return (
          <Stack key={id} gap={2}>
            <Stack direction="row" gap={2} align="center" wrap><Text weight="medium" style={{ flex: 1 }}>{name}</Text>{share >= 0.9 && <Badge size="sm" tone="warning">Almost full</Badge>}<Text size="sm" tone="muted">{number.format(used)} of {number.format(all)}{unit}</Text></Stack>
            <Progress label={`${name}, used`} hideLabel size="sm" value={used} max={all} tone={share >= 0.9 ? 'warning' : 'primary'} />
            <Stack direction="row" gap={2} justify="end">{!!more[id] && <Button size="sm" variant="ghost" aria-label={`Less: ${name}`} onPress={() => setMore({ ...more, [id]: more[id]! - 1 })}>Less</Button>}<Button size="sm" aria-label={`Add ${number.format(step)}${unit}: ${name}`} onPress={() => setMore({ ...more, [id]: (more[id] ?? 0) + 1 })}>Add {number.format(step)}{unit}</Button></Stack>
          </Stack>
        );
      })}</Stack></CardContent>
      <CardFooter style={{ gap: 8, justifyContent: 'space-between' }}><Text role="status">{cost ? `€${cost} more a month` : 'Nothing to pay on top'}</Text><Button variant="primary" disabled={!cost} onPress={() => (setMore({}), toast.success('Your plan has grown'))}>Buy it</Button></CardFooter>
    </Card>
  );
}
