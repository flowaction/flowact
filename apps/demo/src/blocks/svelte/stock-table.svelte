<!-- What is on the shelf, what runs out first, and an order for all that is low. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Progress,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    toast,
  } from '@flowact/ui-svelte';

  const FIRST = [
    { name: 'Glass, 120 x 80', have: 4, low: 6, full: 24, week: 3 },
    { name: 'Oak frame', have: 31, low: 10, full: 40, week: 5 },
    { name: 'Seal, 10 m', have: 9, low: 8, full: 30, week: 4 },
    { name: 'Hinge', have: 0, low: 20, full: 120, week: 18 },
    { name: 'Valve', have: 14, low: 4, full: 16, week: 1 },
  ];
  type Part = (typeof FIRST)[number];
  const stateOf = ({ have, low }: Part) =>
    have === 0
      ? (['Gone', 'danger'] as const)
      : have <= low
        ? (['Low', 'warning'] as const)
        : (['Enough', 'success'] as const);

  let parts = $state.raw<readonly Part[]>(FIRST);
  let ordered = $state.raw<readonly string[]>([]);
  let only = $state(false);
  const low = $derived(parts.filter((one) => one.have <= one.low));
  const open = $derived(low.filter(({ name }) => !ordered.includes(name)));
  const arrive = () => {
    parts = parts.map((one) =>
      ordered.includes(one.name) ? { ...one, have: one.full } : one
    );
    ordered = [];
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Switch
      label="Only what is low"
      checked={only}
      onChange={(next: boolean) => {
        only = next;
      }}
    />
    <Stack direction="row" gap={2}>
      {#if ordered.length > 0}
        <Button onPress={arrive}>It has arrived</Button>
      {/if}
      <Button
        variant="primary"
        disabled={!open.length}
        onPress={() => {
          const openBefore = open;
          ordered = [...ordered, ...openBefore.map(({ name }) => name)];
          toast.success(`${openBefore.length} parts ordered`);
        }}
      >
        Order what is low
      </Button>
    </Stack>
  </Stack>
  <TableScroll label="Stock">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Part</TableHead>
          <TableHead>State</TableHead>
          <TableHead>On the shelf</TableHead>
          <TableHead align="end">Lasts</TableHead>
          <TableHead align="end">To order</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each [...(only ? low : parts)].sort((a, b) => a.have / a.week - b.have / b.week) as one (one.name)}
          {@const [state, tone] = stateOf(one)}
          <TableRow>
            <TableCell>{one.name}</TableCell>
            <TableCell>
              <Badge size="sm" tone={ordered.includes(one.name) ? 'info' : tone}>
                {ordered.includes(one.name) ? 'Ordered' : state}
              </Badge>
            </TableCell>
            <TableCell>
              <Stack direction="row" gap={2} align="center">
                <div style="inline-size: 110px">
                  <Progress
                    label={`${one.name} on the shelf`}
                    hideLabel
                    size="sm"
                    {tone}
                    value={one.have}
                    max={one.full}
                  />
                </div>
                {one.have} of {one.full}
              </Stack>
            </TableCell>
            <TableCell align="end">
              {one.have
                ? `${Math.round(one.have / one.week)} ${Math.round(one.have / one.week) === 1 ? 'week' : 'weeks'}`
                : 'None left'}
            </TableCell>
            <TableCell align="end">
              {one.have <= one.low ? one.full - one.have : ''}
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
