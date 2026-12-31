<!-- Parts of a whole: a ring, its total in the middle, and a list that takes parts out of the count. -->
<script lang="ts">
  import { pie, plotTooltip } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Checkbox,
    Column,
    Columns,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const PARTS = ['Install', 'Repair', 'Travel', 'Meetings', 'Office'].map(
    (kind, i) => ({
      kind,
      hours: [148, 86, 41, 32, 23][i]!,
      color: `var(--fs-chart-${i + 1})`,
    })
  );
  type Part = (typeof PARTS)[number];
  const tooltip = plotTooltip();
  const series = [
    pie<Part>({
      category: 'kind',
      value: 'hours',
      innerRadius: '68%',
      padAngle: 2,
      cornerRadius: 3,
      label: 'Hours',
    }),
  ];

  let off = $state.raw<readonly string[]>([]);
  const shown = $derived(
    PARTS.map((one) => (off.includes(one.kind) ? { ...one, hours: 0 } : one))
  );
  const total = $derived(shown.reduce((sum, one) => sum + one.hours, 0));
</script>

<Card style="max-inline-size: 640px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Where the hours go</CardTitle></CardHeader>
  <CardContent>
    <Columns columns={{ base: 1, sm: 2 }} gap={5} style="align-items: center">
      <Column style="position: relative; --fs-chart-height: 220px">
        <Plot
          dataset={shown}
          label="Hours by kind of work"
          {series}
          legend={false}
          {tooltip}
        />
        <Stack
          align="center"
          justify="center"
          gap={0}
          style="position: absolute; inset: 0; pointer-events: none"
        >
          <Text as="strong" size="lg" weight="bold">{total}</Text>
          <Text size="sm" tone="muted">hours</Text>
        </Stack>
      </Column>
      <Column>
        <Stack gap={3}>
          {#each PARTS as { kind, hours, color } (kind)}
            <Stack direction="row" gap={2} align="center">
              <span
                aria-hidden="true"
                style="inline-size: 10px; block-size: 10px; border-radius: 3px; background: {color}"
              ></span>
              <div style="flex: 1">
                <Checkbox
                  label={kind}
                  checked={!off.includes(kind)}
                  disabled={off.length === PARTS.length - 1 && !off.includes(kind)}
                  onChange={(on) => {
                    off = on ? off.filter((one) => one !== kind) : [...off, kind];
                  }}
                />
              </div>
              <Text>{hours}</Text>
              <Text tone="muted" size="sm" style="inline-size: 40px; text-align: end">
                {off.includes(kind) ? '' : `${Math.round((hours / total) * 100)}%`}
              </Text>
            </Stack>
          {/each}
        </Stack>
      </Column>
    </Columns>
  </CardContent>
</Card>
