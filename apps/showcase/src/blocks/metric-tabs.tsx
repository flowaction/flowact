/** Three numbers in one card. Press one and the chart below shows its days. */
import { bar, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Badge, Card, CardContent, Stack, Tabs, Text } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { euros } from './orders.ts';

interface Day { readonly day: string; readonly value: number }
const days = (from: number, step: number, spread: number) => Array.from({ length: 14 }, (_, i): Day => ({ day: `Jan ${i + 6}`, value: from + ((i * step) % spread) }));
const METRICS = [
  { id: 'sales', name: 'Sales', change: 9, days: days(620, 137, 373), text: euros }, { id: 'orders', name: 'Orders', change: 4, days: days(18, 7, 17), text: String }, { id: 'back', name: 'Sent back', change: -12, days: days(1, 5, 7), text: String },
];
const X = [{ field: 'day' as const }];
const tooltip = plotTooltip({ trigger: 'axis' });

export default function MetricTabs() {
  const [id, setId] = useState('sales');
  const { name, days: shown, text, change } = METRICS.find((one) => one.id === id)!;
  const total = shown.reduce((sum, one) => sum + one.value, 0);
  const series = useMemo(() => [bar<Day>({ value: 'value', label: name, radius: 3 })], [name]);
  const y = useMemo(() => [{ min: 0, size: 60, format: (is: unknown) => text(Number(is)) }], [text]);
  return (
    <Card>
      <CardContent>
        <Stack gap={4}>
          <Tabs label="Numbers" variant="underline" items={METRICS.map((one) => ({ value: one.id, label: one.name }))} value={id} onChange={setId} />
          <Stack direction="row" gap={2} align="baseline" wrap><Text as="strong" size="lg" weight="bold">{text(total)}</Text><Badge size="sm" tone={change > 0 || id === 'back' ? 'success' : 'danger'}>{change > 0 ? '+' : ''}{change}%</Badge><Text size="sm" tone="muted">in 14 days, {text(Math.round(total / 14))} a day</Text></Stack>
          <Plot<Day> key={id} dataset={shown} label={`${name} by day`} x={X} y={y} series={series} legend={false} tooltip={tooltip} />
        </Stack>
      </CardContent>
    </Card>
  );
}
