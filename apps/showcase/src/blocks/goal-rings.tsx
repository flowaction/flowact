/** Goals of a month as rings, and what is still missing. */
import { Button, Card, CardContent, Column, Columns, ProgressCircle, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const GOALS = [{ name: 'New customers', now: 34, goal: 40 }, { name: 'Visits', now: 118, goal: 110 }, { name: 'Offers sent', now: 21, goal: 50 }];

export default function GoalRings() {
  const [goals, setGoals] = useState(GOALS);
  return (
    <Columns columns={{ base: 1, sm: 3 }} gap={3}>{goals.map(({ name, now, goal }) => {
      const share = Math.round((now / goal) * 100);
      return (
        <Column key={name}><Card><CardContent><Stack gap={3} align="center">
          <Text weight="medium">{name}</Text>
          <ProgressCircle label={name} size="lg" value={Math.min(now, goal)} max={goal} showValue formatValue={() => `${share}%`} tone={share >= 100 ? 'success' : share < 50 ? 'danger' : 'primary'} />
          <Text size="sm" tone="muted">{now >= goal ? `${now} of ${goal}, done` : `${goal - now} to go`}</Text>
          <Stack direction="row" gap={2}><Button size="sm" aria-label={`Lower the goal of ${name}`} disabled={goal <= 10} onPress={() => setGoals(goals.map((one) => (one.name === name ? { ...one, goal: goal - 10 } : one)))}>Lower</Button><Button size="sm" aria-label={`Raise the goal of ${name}`} onPress={() => setGoals(goals.map((one) => (one.name === name ? { ...one, goal: goal + 10 } : one)))}>Raise</Button></Stack>
        </Stack></CardContent></Card></Column>
      );
    })}</Columns>
  );
}
