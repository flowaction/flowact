/** A page of rows at a time, as many as you like, in the order you choose. */
import { Button, NativeSelect, Pagination, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useState } from 'react';
import { dayText, euros, ORDERS } from './orders.ts';

const SIZES = ['5', '8', '12'].map((value) => ({ value, label: `${value} rows` }));
const HEADS = [{ id: 'id', label: 'Order' }, { id: 'customer', label: 'Customer' }, { id: 'day', label: 'Day' }, { id: 'sum', label: 'Sum' }] as const;

export default function PagerTable() {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState('5');
  const [sort, setSort] = useState<{ by: (typeof HEADS)[number]['id']; down: boolean }>({ by: 'id', down: false });
  const rows = [...ORDERS].sort((a, b) => (a[sort.by] < b[sort.by] ? -1 : 1) * (sort.down ? -1 : 1));
  const from = (page - 1) * Number(size);
  return (
    <Stack gap={3}>
      <TableScroll label="Orders"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow>{HEADS.map(({ id, label }) => <TableHead key={id} align={id === 'sum' ? 'end' : 'start'} sort={sort.by === id ? (sort.down ? 'descending' : 'ascending') : 'none'}><Button size="sm" variant="ghost" onPress={() => (setSort({ by: id, down: sort.by === id && !sort.down }), setPage(1))}>{label}</Button></TableHead>)}</TableRow></TableHeader>
        <TableBody>{rows.slice(from, from + Number(size)).map((one) => <TableRow key={one.id}><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell>{dayText(one.day)}</TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>)}</TableBody>
      </Table></TableScroll>
      <Stack direction="row" gap={3} align="center" justify="between" wrap>
        <Stack direction="row" gap={2} align="center"><div style={{ inlineSize: 110 }}><NativeSelect aria-label="Rows on a page" size="sm" items={SIZES} value={size} onChange={(next) => (setSize(next), setPage(Math.floor(from / Number(next)) + 1))} /></div><Text size="sm" tone="muted" role="status">{from + 1} to {Math.min(from + Number(size), rows.length)} of {rows.length}</Text></Stack>
        <Pagination page={page} onPageChange={setPage} total={rows.length} pageSize={Number(size)} size="sm" />
      </Stack>
    </Stack>
  );
}
