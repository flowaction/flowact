<!-- Three numbers in one card. Press one and the chart below shows its days. -->
<script lang="ts">
  import { bar, plotTooltip } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import { Badge, Card, CardContent, Stack, Tabs, Text } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  interface Day {
    readonly day: string;
    readonly value: number;
  }
  const days = (from: number, step: number, spread: number) =>
    Array.from({ length: 14 }, (_, i): Day => ({
      day: `Jan ${i + 6}`,
      value: from + ((i * step) % spread),
    }));
  const METRICS = [
    { id: 'sales', name: 'Sales', change: 9, days: days(620, 137, 373), text: euros },
    { id: 'orders', name: 'Orders', change: 4, days: days(18, 7, 17), text: String },
    { id: 'back', name: 'Sent back', change: -12, days: days(1, 5, 7), text: String },
  ];
  const X = [{ field: 'day' as const }];
  const tooltip = plotTooltip({ trigger: 'axis' });

  let id = $state('sales');
  const {
    name,
    days: shown,
    text,
    change,
  } = $derived(METRICS.find((one) => one.id === id)!);
  const total = $derived(shown.reduce((sum, one) => sum + one.value, 0));
  const series = $derived([bar<Day>({ value: 'value', label: name, radius: 3 })]);
  const y = $derived([{ min: 0, size: 60, format: (is: unknown) => text(Number(is)) }]);
</script>

<Card>
  <CardContent>
    <Stack gap={4}>
      <Tabs
        label="Numbers"
        variant="underline"
        items={METRICS.map((one) => ({ value: one.id, label: one.name }))}
        value={id}
        onChange={(next: string) => {
          id = next;
        }}
      />
      <Stack direction="row" gap={2} align="baseline" wrap>
        <Text as="strong" size="lg" weight="bold">{text(total)}</Text>
        <Badge size="sm" tone={change > 0 || id === 'back' ? 'success' : 'danger'}>
          {change > 0 ? '+' : ''}{change}%
        </Badge>
        <Text size="sm" tone="muted">
          in 14 days, {text(Math.round(total / 14))} a day
        </Text>
      </Stack>
      {#key id}
        <Plot
          dataset={shown}
          label={`${name} by day`}
          x={X}
          {y}
          {series}
          legend={false}
          {tooltip}
        />
      {/key}
    </Stack>
  </CardContent>
</Card>
