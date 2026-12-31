<!-- What should be done by now and what is done, added up week by week. -->
<script lang="ts">
  import { line, plotTooltip, referenceLine } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Slider,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
    Text,
  } from '@flowact/ui-svelte';

  interface Week {
    readonly week: string;
    readonly plan: number;
    readonly done?: number;
  }
  const WEEKS: readonly Week[] = [4, 11, 22, 38, 55, 71, 84, 93, 98, 100].map(
    (plan, i) => ({
      week: `Week ${i + 1}`,
      plan,
      ...(i < 6 && { done: [3, 9, 17, 30, 44, 62][i]! }),
    })
  );
  const X = [{ field: 'week' as const }];
  const Y = [{ min: 0, max: 100, format: (is: unknown) => `${Number(is)}%`, size: 44 }];
  const SERIES = [
    line<Week>({
      value: 'plan',
      label: 'Planned',
      marks: false,
      color: 'var(--fs-chart-2)',
    }),
    line<Week>({
      value: 'done',
      label: 'Done',
      area: true,
      color: 'var(--fs-chart-1)',
    }),
  ];
  const REFERENCES = [referenceLine({ x: 'Week 6', label: 'Today', dash: [4, 3] })];
  const tooltip = plotTooltip({ trigger: 'axis' });

  let speed = $state(9);
  const behind = 71 - 62;
  const left = $derived(Math.ceil((100 - 62) / speed));
</script>

<Card>
  <CardHeader><CardTitle as="h3">Progress</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      <Stack direction="row" gap={6} wrap>
        <Stat>
          <StatLabel>Done</StatLabel>
          <StatValue>62%</StatValue>
          <StatDescription>{behind} points behind the plan</StatDescription>
        </Stat>
        <Stat>
          <StatLabel>At this speed</StatLabel>
          <StatValue>Week {6 + left}</StatValue>
          <StatDescription>The plan says week 10</StatDescription>
        </Stat>
      </Stack>
      <Plot
        dataset={WEEKS}
        label="Planned and done, in percent"
        x={X}
        y={Y}
        series={SERIES}
        references={REFERENCES}
        {tooltip}
      />
      <Stack gap={1}>
        <Text size="sm">Points a week from now on: {speed}</Text>
        <Slider
          aria-label="Points a week"
          min={4}
          max={19}
          value={speed}
          onChange={(next: number) => {
            speed = next;
          }}
        />
      </Stack>
    </Stack>
  </CardContent>
</Card>
