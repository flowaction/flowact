/** One table in its four states: loading, failed, empty, and full. */
import { Alert, AlertActions, AlertDescription, AlertTitle, Button, Empty, EmptyDescription, EmptyTitle, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useState } from 'react';
import { dayText, euros, ORDERS } from './orders.ts';

const STATES = ['Loading', 'Failed', 'Empty', 'Rows'].map((value) => ({ value, label: value }));

export default function TableStates() {
  const [status, setStatus] = useState('Failed');
  // Stands in for your request: it takes a second, then the rows are there.
  useEffect(() => {
    if (status !== 'Loading') return;
    const timer = setTimeout(() => setStatus('Rows'), 2500);
    return () => clearTimeout(timer);
  }, [status]);
  return (
    <Stack gap={3}>
      <ToggleGroup label="State" size="sm" items={STATES} value={[status]} onChange={([next]) => next && setStatus(next)} variant="segmented" emptiable={false} style={{ alignSelf: 'start' }} />
      <TableScroll label="Orders"><Table aria-busy={status === 'Loading'} style={{ whiteSpace: 'nowrap', tableLayout: 'fixed', minInlineSize: status === 'Rows' ? 420 : 0 }}>
        <TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Day</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
        <TableBody>
          {status === 'Rows' && ORDERS.slice(0, 5).map((one) => <TableRow key={one.id}><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell>{dayText(one.day)}</TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>)}
          {status === 'Loading' && [70, 90, 60, 80, 65].map((width) => <TableRow key={width}>{[1, 2, 3, 4].map((n) => <TableCell key={n}><Skeleton style={{ inlineSize: `${width}%` }} /></TableCell>)}</TableRow>)}
          {status === 'Empty' && <TableRow><TableCell colSpan={4}><Empty style={{ marginInline: 'auto' }}><EmptyTitle>No orders yet</EmptyTitle><EmptyDescription>The first one shows up here by itself.</EmptyDescription></Empty></TableCell></TableRow>}
          {status === 'Failed' && <TableRow><TableCell colSpan={4} style={{ whiteSpace: 'normal' }}><Alert tone="danger" live="assertive"><AlertTitle>The orders did not load</AlertTitle><AlertDescription>The server did not answer in ten seconds.</AlertDescription><AlertActions><Button size="sm" onPress={() => setStatus('Loading')}>Try again</Button></AlertActions></Alert></TableCell></TableRow>}
        </TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
