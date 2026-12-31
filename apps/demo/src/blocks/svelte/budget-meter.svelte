<!-- What is spent, what is promised, and what is left of a budget, for each part of it. -->
<script lang="ts">
  import {
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Progress,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  const PARTS = [
    { name: 'Glass', plan: 12_600, spent: 12_600, promised: 0 },
    { name: 'Work', plan: 9400, spent: 4200, promised: 3100 },
    { name: 'Heating', plan: 7400, spent: 5100, promised: 3000 },
    { name: 'Lights', plan: 2600, spent: 0, promised: 1900 },
  ];
  const COUNTS = [
    { value: 'spent', label: 'Spent' },
    { value: 'both', label: 'With promised' },
  ];

  let count = $state('both');
  const used = ({ spent, promised }: { spent: number; promised: number }) =>
    spent + (count === 'both' ? promised : 0);
  const plan = PARTS.reduce((sum, one) => sum + one.plan, 0);
  const all = $derived(PARTS.reduce((sum, one) => sum + used(one), 0));
</script>

<Card style="max-inline-size: 560px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Budget</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={5}>
      <Stack direction="row" gap={3} align="start" justify="between" wrap>
        <Stat size="lg">
          <StatLabel>Left</StatLabel>
          <StatValue>{euros(plan - all)}</StatValue>
          <StatDescription>of {euros(plan)}</StatDescription>
        </Stat>
        <ToggleGroup
          label="Count"
          size="sm"
          items={COUNTS}
          value={[count]}
          onChange={([next]) => {
            if (next) count = next;
          }}
          variant="segmented"
          emptiable={false}
        />
      </Stack>
      {#each PARTS as part (part.name)}
        {@const over = used(part) - part.plan}
        <Stack gap={2}>
          <Stack direction="row" gap={2} align="center">
            <Text weight="medium" style="flex: 1">{part.name}</Text>
            {#if over > 0}
              <Badge size="sm" tone="danger">{euros(over)} over</Badge>
            {/if}
            <Text size="sm" tone="muted">
              {euros(used(part))} of {euros(part.plan)}
            </Text>
          </Stack>
          <Progress
            label={`${part.name}, used`}
            hideLabel
            size="sm"
            tone={over > 0
              ? 'danger'
              : used(part) > part.plan * 0.9
                ? 'warning'
                : 'primary'}
            value={Math.min(used(part), part.plan)}
            max={part.plan}
          />
        </Stack>
      {/each}
    </Stack>
  </CardContent>
</Card>
