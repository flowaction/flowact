/** Rows in groups, with the sum of each group and of all. */
import { Stack, Switch, Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';
import { euros, ORDERS, type Order } from './orders.ts';

const BY = [{ value: 'region', label: 'Region' }, { value: 'state', label: 'State' }, { value: 'customer', label: 'Customer' }] as const;

export default function TotalsTable() {
  const [by, setBy] = useState<'region' | 'state' | 'customer'>('region');
  const [late, setLate] = useState(false);
  const orders = ORDERS.filter((one) => !late || one.state === 'Late');
  const groups = [...new Set(orders.map((one) => one[by]))].map((name) => [name, orders.filter((one) => one[by] === name)] as const).sort(([, a], [, b]) => total(b) - total(a));
  return (
    <Stack gap={3} style={{ maxInlineSize: 720, marginInline: 'auto' }}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><ToggleGroup label="Group by" size="sm" items={BY} value={[by]} onChange={([next]) => next && setBy(next as typeof by)} variant="segmented" emptiable={false} /><Switch label="Only late ones" checked={late} onChange={setLate} /></Stack>
      <TableScroll label="Orders in groups"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>{BY.find(({ value }) => value === by)!.label}</TableHead><TableHead align="end">Orders</TableHead><TableHead align="end">Middle</TableHead><TableHead align="end">Sum</TableHead><TableHead align="end">Share</TableHead></TableRow></TableHeader>
        <TableBody>{groups.map(([name, list]) => <TableRow key={name}><TableCell>{name}</TableCell><TableCell align="end">{list.length}</TableCell><TableCell align="end">{euros(total(list) / list.length)}</TableCell><TableCell align="end">{euros(total(list))}</TableCell><TableCell align="end">{Math.round((total(list) / total(orders)) * 100)}%</TableCell></TableRow>)}</TableBody>
        <TableFooter><TableRow><TableCell>All</TableCell><TableCell align="end">{orders.length}</TableCell><TableCell align="end">{euros(total(orders) / orders.length)}</TableCell><TableCell align="end">{euros(total(orders))}</TableCell><TableCell align="end">100%</TableCell></TableRow></TableFooter>
      </Table></TableScroll>
    </Stack>
  );
}

const total = (list: readonly Order[]) => list.reduce((sum, one) => sum + one.sum, 0);
