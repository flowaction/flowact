/** Press a bar, or choose it from the list, and read the orders it is made of. */
import { bar, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Badge, Column, Columns, Heading, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, ToggleGroup } from '@flowact/ui-react';
import { useCallback, useMemo, useState } from 'react';
import { euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'] as const;
interface Part { readonly state: string; readonly sum: number }
const PARTS: readonly Part[] = STATES.map((state) => ({ state, sum: ORDERS.filter((one) => one.state === state).reduce((all, one) => all + one.sum, 0) }));
const series = [bar<Part>({ value: 'sum', label: 'Sum', radius: 4 })];
const X = [{ field: 'state' as const }];
const Y = [{ size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const tooltip = plotTooltip();

export default function ChartRecords() {
  const [status, setStatus] = useState('Late');
  const press = useCallback(({ index }: { index: number }) => setStatus(PARTS[index]!.state), []);
  const rows = useMemo(() => ORDERS.filter((one) => one.state === status), [status]);
  return (
    <Columns columns={{ base: 1, md: 2 }} gap={5}>
      <Column><Stack gap={3}><ToggleGroup label="State" size="sm" items={STATES.map((value) => ({ value, label: value }))} value={[status]} onChange={([next]) => next && setStatus(next)} variant="segmented" emptiable={false} /><Plot<Part> dataset={PARTS} label="Orders by state" x={X} y={Y} series={series} legend={false} tooltip={tooltip} onPress={press} /></Stack></Column>
      <Column>
        <Stack gap={3}>
          <Stack direction="row" gap={2} align="center"><Heading as="h3" size={4}>{status}</Heading><Badge size="sm" tone={TONE[status as keyof typeof TONE]}>{rows.length}</Badge><Text tone="muted" size="sm" style={{ marginInlineStart: 'auto' }} role="status">{euros(rows.reduce((all, one) => all + one.sum, 0))}</Text></Stack>
          <TableScroll label={`Orders, ${status}`}><Table size="sm" style={{ whiteSpace: 'nowrap' }}><TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader><TableBody>{rows.slice(0, 7).map((one) => <TableRow key={one.id}><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>)}</TableBody></Table></TableScroll>
        </Stack>
      </Column>
    </Columns>
  );
}
