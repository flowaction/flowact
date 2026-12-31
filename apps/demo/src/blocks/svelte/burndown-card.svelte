<!-- Work that is left, day by day, against the line that would finish it in time. -->
<script lang="ts">
  import { bar, line } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Badge,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Stack,
    Stat,
    StatLabel,
    StatValue,
  } from '@flowact/ui-svelte';

  interface Day {
    readonly day: string;
    readonly ideal: number;
    readonly left?: number;
  }
  const LEFT = [48, 46, 41, 41, 35, 33, 27];
  const DAYS = 10;
  const X = [{ field: 'day' as const }];
  const Y = [{ min: 0, label: 'Hours', size: 44 }];
  const SERIES = [
    bar<Day>({ value: 'left', label: 'Left', radius: 3 }),
    line<Day>({
      value: 'ideal',
      label: 'To be in time',
      marks: false,
      color: 'var(--fs-chart-2)',
    }),
  ];

  let done = $state(0);
  const days = $derived(
    Array.from({ length: DAYS + 1 }, (_, i): Day => ({
      day: i ? `Day ${i}` : 'Start',
      ideal: 48 - (48 / DAYS) * i,
      ...(i < LEFT.length && { left: LEFT[i]! - (i === LEFT.length - 1 ? done : 0) }),
    }))
  );
  const left = $derived(LEFT.at(-1)! - done);
  const need = $derived(Math.ceil((left / (DAYS - LEFT.length + 1)) * 10) / 10);
  const late = $derived(left - days[LEFT.length - 1]!.ideal);
</script>

<Card>
  <CardHeader><CardTitle as="h3">Hours left</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      <Stack direction="row" gap={5} align="center" wrap>
        <Stat>
          <StatLabel>Left today</StatLabel>
          <StatValue>{left}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>Needed each day</StatLabel>
          <StatValue>{need}</StatValue>
        </Stat>
        <Badge role="status" tone={late > 0 ? 'warning' : 'success'}>
          {late > 0 ? `${Math.round(late)} hours behind` : 'In time'}
        </Badge>
        <Stack direction="row" gap={2} style="margin-inline-start: auto">
          <Button
            size="sm"
            disabled={!done}
            onPress={() => {
              done = done - 3;
            }}
          >
            Undo
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={left < 3}
            onPress={() => {
              done = done + 3;
            }}
          >
            3 hours done
          </Button>
        </Stack>
      </Stack>
      <Plot dataset={days} label="Hours left by day" x={X} y={Y} series={SERIES} />
    </Stack>
  </CardContent>
</Card>
