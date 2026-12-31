<!-- Press a bar, or choose it from the list, and read the orders it is made of. -->
<script lang="ts">
  import { bar, plotTooltip } from '@flowact/chart';
  import { Plot } from '@flowact/svelte';
  import {
    Badge,
    Column,
    Columns,
    Heading,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { euros, ORDERS, TONE } from './orders.ts';

  const STATES = ['Open', 'Packed', 'Sent', 'Late'] as const;
  interface Part {
    readonly state: string;
    readonly sum: number;
  }
  const PARTS: readonly Part[] = STATES.map((state) => ({
    state,
    sum: ORDERS.filter((one) => one.state === state).reduce(
      (all, one) => all + one.sum,
      0
    ),
  }));
  const series = [bar<Part>({ value: 'sum', label: 'Sum', radius: 4 })];
  const X = [{ field: 'state' as const }];
  const Y = [{ size: 60, format: (sum: unknown) => euros(Number(sum)) }];
  const tooltip = plotTooltip();

  let status = $state('Late');
  const press = ({ index }: { index: number }) => {
    status = PARTS[index]!.state;
  };
  const rows = $derived(ORDERS.filter((one) => one.state === status));
</script>

<Columns columns={{ base: 1, md: 2 }} gap={5}>
  <Column>
    <Stack gap={3}>
      <ToggleGroup
        label="State"
        size="sm"
        items={STATES.map((value) => ({ value, label: value }))}
        value={[status]}
        onChange={([next]) => {
          if (next) status = next;
        }}
        variant="segmented"
        emptiable={false}
      />
      <Plot
        dataset={PARTS}
        label="Orders by state"
        x={X}
        y={Y}
        {series}
        legend={false}
        {tooltip}
        onPress={press}
      />
    </Stack>
  </Column>
  <Column>
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center">
        <Heading as="h3" size={4}>{status}</Heading>
        <Badge size="sm" tone={TONE[status as keyof typeof TONE]}>{rows.length}</Badge>
        <Text tone="muted" size="sm" style="margin-inline-start: auto" role="status">
          {euros(rows.reduce((all, one) => all + one.sum, 0))}
        </Text>
      </Stack>
      <TableScroll label={`Orders, ${status}`}>
        <Table size="sm" style="white-space: nowrap">
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead align="end">Sum</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each rows.slice(0, 7) as one (one.id)}
              <TableRow>
                <TableCell>{one.id}</TableCell>
                <TableCell>{one.customer}</TableCell>
                <TableCell align="end">{euros(one.sum)}</TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </TableScroll>
    </Stack>
  </Column>
</Columns>
