/** Tick rows, and they are the bars above the table. */
import { bar } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Checkbox, Empty, EmptyTitle, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { euros, ORDERS, type Order } from './orders.ts';

const X = [{ field: 'id' as const }];
const Y = [{ min: 0, size: 60, format: (sum: unknown) => euros(Number(sum)) }];
const SERIES = [bar<Order>({ value: 'sum', label: 'Sum', radius: 3, labels: (sum) => euros(sum) })];
const ROWS = ORDERS.slice(0, 7);

export default function TableChart() {
  const [ids, setIds] = useState<readonly string[]>(['A-2041', 'A-2043', 'A-2044', 'A-2046']);
  const shown = useMemo(() => ROWS.filter(({ id }) => ids.includes(id)), [ids]);
  return (
    <Stack gap={4}>
      {shown.length ? <Plot<Order> dataset={shown} label="Sum of the chosen orders" x={X} y={Y} series={SERIES} legend={false} /> : <Empty><EmptyTitle>Tick a row to see it here</EmptyTitle></Empty>}
      <TableScroll label="Orders"><Table size="sm" style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead><Checkbox aria-label="All orders" checked={shown.length === ROWS.length} indeterminate={shown.length > 0 && shown.length < ROWS.length} onChange={(on) => setIds(on ? ROWS.map(({ id }) => id) : [])} /></TableHead><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Region</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
        <TableBody>{ROWS.map((one) => <TableRow key={one.id} data-selected={ids.includes(one.id) || undefined}><TableCell><Checkbox aria-label={`Order ${one.id}`} checked={ids.includes(one.id)} onChange={(on) => setIds(on ? [...ids, one.id] : ids.filter((id) => id !== one.id))} /></TableCell><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell>{one.region}</TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>)}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
