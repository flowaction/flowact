/** Three plans for a team: by month or by year, for as many people as you are. */
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Columns, NumberInput, Stack, Text, toast, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const PLANS = [{ name: 'Small', price: 0, max: 3, has: ['One project', 'Files up to 1 GB'] }, { name: 'Team', price: 9, max: 50, has: ['Every project', 'Files up to 100 GB', 'Load of each person'] }, { name: 'Company', price: 16, max: Infinity, has: ['Everything in Team', 'Roles and rights', 'Sign in with your own accounts'] }];
const PAY = [{ value: 'month', label: 'By month' }, { value: 'year', label: 'By year' }];

export default function PlanChoice() {
  const [pay, setPay] = useState('year');
  const [people, setPeople] = useState(8);
  const [mine, setMine] = useState('Team');
  const sum = (price: number) => Math.round(price * people * (pay === 'year' ? 0.8 : 1));
  return (
    <Stack gap={5}>
      <Stack direction="row" gap={3} align="center" wrap><ToggleGroup label="How you pay" items={PAY} value={[pay]} onChange={([next]) => next && setPay(next)} variant="segmented" emptiable={false} /><div style={{ inlineSize: 150 }}><NumberInput aria-label="People" min={1} max={500} suffix="people" value={people} onChange={(next) => setPeople(next ?? 1)} /></div>{pay === 'year' && <Badge tone="success">A fifth less by year</Badge>}</Stack>
      <Columns columns={{ base: 1, md: 3 }} gap={4}>
        {PLANS.map(({ name, price, max, has }) => (
          <Card key={name} style={name === mine ? { outline: '2px solid var(--fs-primary)' } : undefined}>
            <CardHeader><CardTitle as="h3">{name}</CardTitle><CardDescription>{max === Infinity ? 'As many people as you like' : `Up to ${max} people`}</CardDescription></CardHeader>
            <CardContent><Stack gap={4}>
              <Stack direction="row" gap={2} align="baseline"><Text as="strong" size="lg" weight="bold">€{sum(price)}</Text><Text tone="muted" size="sm">a month</Text></Stack>
              <ul style={{ margin: 0, paddingInlineStart: 18, minBlockSize: 78 }}>{has.map((one) => <li key={one}>{one}</li>)}</ul>
              <Button variant={name === mine ? 'secondary' : 'primary'} disabled={name === mine || people > max} onPress={() => (setMine(name), toast.success(`You are on ${name} now`))}>{name === mine ? 'Your plan' : people > max ? 'Too small for you' : `Change to ${name}`}</Button>
            </Stack></CardContent>
          </Card>
        ))}
      </Columns>
    </Stack>
  );
}
