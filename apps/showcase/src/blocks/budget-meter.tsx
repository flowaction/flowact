/** What is spent, what is promised, and what is left of a budget, for each part of it. */
import { Badge, Card, CardContent, CardHeader, CardTitle, Progress, Stack, Stat, StatDescription, StatLabel, StatValue, Text, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';
import { euros } from './orders.ts';

const PARTS = [{ name: 'Glass', plan: 12_600, spent: 12_600, promised: 0 }, { name: 'Work', plan: 9400, spent: 4200, promised: 3100 }, { name: 'Heating', plan: 7400, spent: 5100, promised: 3000 }, { name: 'Lights', plan: 2600, spent: 0, promised: 1900 }];
const COUNTS = [{ value: 'spent', label: 'Spent' }, { value: 'both', label: 'With promised' }];

export default function BudgetMeter() {
  const [count, setCount] = useState('both');
  const used = ({ spent, promised }: { spent: number; promised: number }) => spent + (count === 'both' ? promised : 0);
  const plan = PARTS.reduce((sum, one) => sum + one.plan, 0);
  const all = PARTS.reduce((sum, one) => sum + used(one), 0);
  return (
    <Card style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Budget</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={5}>
          <Stack direction="row" gap={3} align="start" justify="between" wrap><Stat size="lg"><StatLabel>Left</StatLabel><StatValue>{euros(plan - all)}</StatValue><StatDescription>of {euros(plan)}</StatDescription></Stat><ToggleGroup label="Count" size="sm" items={COUNTS} value={[count]} onChange={([next]) => next && setCount(next)} variant="segmented" emptiable={false} /></Stack>
          {PARTS.map((part) => {
            const over = used(part) - part.plan;
            return (
              <Stack key={part.name} gap={2}>
                <Stack direction="row" gap={2} align="center"><Text weight="medium" style={{ flex: 1 }}>{part.name}</Text>{over > 0 && <Badge size="sm" tone="danger">{euros(over)} over</Badge>}<Text size="sm" tone="muted">{euros(used(part))} of {euros(part.plan)}</Text></Stack>
                <Progress label={`${part.name}, used`} hideLabel size="sm" tone={over > 0 ? 'danger' : used(part) > part.plan * 0.9 ? 'warning' : 'primary'} value={Math.min(used(part), part.plan)} max={part.plan} />
              </Stack>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
}
