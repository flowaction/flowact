/** Change cells in place. A bar counts what is not saved yet, and saves or drops all of it. */
import { createStore } from '@flowact/data';
import { Grid, type GridColumn } from '@flowact/react';
import { Badge, Button, Stack, Text, toast } from '@flowact/ui-react';
import { useState, useSyncExternalStore } from 'react';
import { euros, ORDERS, type Order } from './orders.ts';

const columns: GridColumn<Order>[] = [
  { id: 'id', header: 'Order', width: 100, value: (one) => one.id },
  { id: 'customer', header: 'Customer', width: 220, value: (one) => one.customer, set: (one, name) => ({ ...one, customer: String(name) }) },
  { id: 'region', header: 'Region', width: 140, value: (one) => one.region },
  { id: 'sum', header: 'Sum', width: 140, align: 'end', type: 'number', value: (one) => one.sum, set: (one, sum) => ({ ...one, sum: Number(sum) }), format: (sum) => euros(Number(sum)) },
];

export default function InlineEdit() {
  const [saved, setSaved] = useState<readonly Order[]>(ORDERS);
  const [store] = useState(() => createStore<Order>({ getId: (one) => one.id, records: ORDERS, historyLimit: 100 }));
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const changed = saved.filter((one) => {
    const now = store.get(one.id)!;
    return now.customer !== one.customer || now.sum !== one.sum;
  });
  const save = () => (setSaved(store.ids().map((id) => store.get(id)!)), toast.success(`${changed.length} ${changed.length === 1 ? 'order' : 'orders'} saved`));
  const drop = () => store.transact((draft) => changed.forEach(({ id, customer, sum }) => draft.update(id, { customer, sum })));
  return (
    <Stack gap={3} style={{ maxInlineSize: 610, marginInline: 'auto' }}>
      <div style={{ height: 320 }}><Grid<Order> source={store} columns={columns} rowHeight={38} label="Orders" /></div>
      <Stack direction="row" gap={2} align="center" justify="between" wrap style={{ minBlockSize: 40 }}>
        <Text role="status">{changed.length ? <><Badge tone="warning">{changed.length}</Badge> not saved: {changed.slice(0, 3).map(({ id }) => id).join(', ')}{changed.length > 3 && ' and more'}</> : 'Double-click a customer or a sum to change it.'}</Text>
        <Stack direction="row" gap={2}><Button disabled={!changed.length} onPress={drop}>Drop</Button><Button variant="primary" disabled={!changed.length} onPress={save}>Save</Button></Stack>
      </Stack>
    </Stack>
  );
}
