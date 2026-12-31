/** Pick rows, and a bar says how many and what can be done with them. */
import { Badge, Button, Checkbox, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast, Toolbar, ToolbarButton, ToolbarSeparator } from '@flowact/ui-react';
import { useState } from 'react';
import { euros, ORDERS, TONE, type Order } from './orders.ts';

export default function BulkActions() {
  const [orders, setOrders] = useState<readonly Order[]>(ORDERS.slice(0, 6));
  const [picked, setPicked] = useState<readonly string[]>(['A-2042', 'A-2044']);
  const all = orders.length > 0 && picked.length === orders.length;
  const change = (next: readonly Order[], said: string) => {
    setOrders(next);
    setPicked([]);
    toast(said, { action: { label: 'Undo', onPress: () => setOrders(orders) } });
  };
  return (
    <Stack gap={3}>
      <TableScroll label="Orders"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead><Checkbox aria-label="Pick every order" checked={all} indeterminate={!all && picked.length > 0} onChange={() => setPicked(all ? [] : orders.map(({ id }) => id))} /></TableHead><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>State</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
        <TableBody>{orders.map((one) => {
          const on = picked.includes(one.id);
          return <TableRow key={one.id} selected={on}><TableCell><Checkbox aria-label={`Pick ${one.id}`} checked={on} onChange={() => setPicked(on ? picked.filter((id) => id !== one.id) : [...picked, one.id])} /></TableCell><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell><Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge></TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>;
        })}</TableBody>
      </Table></TableScroll>
      <Stack direction="row" justify="center" style={{ minBlockSize: 50 }}>
        {picked.length ? (
          <Toolbar label="Picked orders" style={{ inlineSize: 'fit-content' }}>
            <Text size="sm" weight="medium" role="status" style={{ paddingInline: 8 }}>{picked.length} picked</Text>
            <ToolbarSeparator />
            <ToolbarButton onPress={() => change(orders.map((one) => (picked.includes(one.id) ? { ...one, state: 'Sent' } : one)), `${picked.length} marked as sent`)}>Mark as sent</ToolbarButton>
            <ToolbarButton tone="danger" onPress={() => change(orders.filter((one) => !picked.includes(one.id)), `${picked.length} deleted`)}>Delete</ToolbarButton>
            <ToolbarButton onPress={() => setPicked([])}>Clear</ToolbarButton>
          </Toolbar>
        ) : orders.length ? <Text tone="muted" size="sm">Pick a row to work with it.</Text> : <Button onPress={() => setOrders(ORDERS.slice(0, 6))}>Bring the orders back</Button>}
      </Stack>
    </Stack>
  );
}
