<!-- This month over the month before it, day by day, with the difference in words. -->
<script lang="ts">
  import { line, plotTooltip } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    Switch,
    Text,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  interface Day {
    readonly day: string;
    readonly now: number;
    readonly before: number;
  }
  const DAYS: readonly Day[] = Array.from({ length: 28 }, (_, i) => ({
    day: `Day ${i + 1}`,
    now: 480 + ((i * 83) % 260) + i * 9,
    before: 520 + ((i * 59) % 240) + i * 3,
  }));
  const X = [{ field: 'day' as const }];
  const Y = [{ min: 0, format: (sum: unknown) => euros(Number(sum)), size: 60 }];
  const tooltip = plotTooltip({ trigger: 'axis' });

  let both = $state(true);
  let grow = $state(false);
  const days = $derived.by(() => {
    let now = 0,
      before = 0;
    return grow
      ? DAYS.map((one): Day => ({
          day: one.day,
          now: (now += one.now),
          before: (before += one.before),
        }))
      : DAYS;
  });
  const series = $derived([
    line<Day>({ value: 'now', label: 'January', marks: false }),
    ...(both
      ? [
          line<Day>({
            value: 'before',
            label: 'December',
            marks: false,
            color: 'var(--fs-chart-2)',
          }),
        ]
      : []),
  ]);
  const now = DAYS.reduce((sum, one) => sum + one.now, 0);
  const before = DAYS.reduce((sum, one) => sum + one.before, 0);
</script>

<Card>
  <CardHeader><CardTitle as="h3">Sales</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      <Stack direction="row" gap={5} align="end" justify="between" wrap>
        <Stack direction="row" gap={3} align="end" wrap>
          <Stat>
            <StatLabel>January, 28 days</StatLabel>
            <StatValue>{euros(now)}</StatValue>
          </Stat>
          {#if both}
            <Stack direction="row" gap={2} align="center">
              <Badge tone={now > before ? 'success' : 'danger'}>
                {now > before ? '+' : ''}{Math.round((now / before - 1) * 100)}%
              </Badge>
              <Text size="sm" tone="muted">December had {euros(before)}</Text>
            </Stack>
          {/if}
        </Stack>
        <Stack direction="row" gap={4} wrap>
          <Switch
            label="December too"
            checked={both}
            onChange={(next: boolean) => {
              both = next;
            }}
          />
          <Switch
            label="Add the days up"
            checked={grow}
            onChange={(next: boolean) => {
              grow = next;
            }}
          />
        </Stack>
      </Stack>
      <Plot
        dataset={days}
        label="Sales by day of the month"
        x={X}
        y={Y}
        {series}
        {tooltip}
      />
    </Stack>
  </CardContent>
</Card>
