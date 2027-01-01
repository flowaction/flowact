/** Shows, hides, and orders the columns of a grid. */
import { createStore } from '@flowact/data';
import { Grid, type GridColumn } from '@flowact/react';
import { Button, Checkbox, IconButton, Popover, Stack } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { dayText, euros, ORDERS, type Order } from './orders.ts';

const store = createStore<Order>({ getId: (one) => one.id, records: ORDERS });
const ALL: readonly GridColumn<Order>[] = [
  { id: 'id', header: 'Order', width: 170, value: (one) => one.id }, { id: 'customer', header: 'Customer', width: 280, value: (one) => one.customer }, { id: 'day', header: 'Day', width: 170, value: (one) => one.day, format: (day) => dayText(String(day)) },
  { id: 'state', header: 'State', width: 170, value: (one) => one.state }, { id: 'region', header: 'Region', width: 170, value: (one) => one.region }, { id: 'sum', header: 'Sum', width: 170, align: 'end', value: (one) => one.sum, format: (sum) => euros(Number(sum)) },
];
const FIRST = ALL.map(({ id, header }) => ({ id, header: String(header), on: id !== 'region' }));

export default function ColumnChooser() {
  const [list, setList] = useState(FIRST);
  const columns = useMemo(() => list.filter(({ on }) => on).map(({ id }) => ALL.find((one) => one.id === id)!), [list]);
  const move = (i: number, by: number) => setList(list.map((one, at) => (at === i ? list[i + by]! : at === i + by ? list[i]! : one)));
  return (
    <Stack gap={3}>
      <Stack direction="row" justify="end">
        <Popover title="Columns" align="end" trigger={<Button>Columns, {columns.length} of {ALL.length}</Button>}>
          <Stack gap={1}>
            {list.map(({ id, header, on }, i) => (
              <Stack key={id} direction="row" align="center" gap={1}>
                <div style={{ flex: 1, minInlineSize: 150 }}><Checkbox label={header} checked={on} disabled={on && columns.length === 1} onChange={(next) => setList(list.map((one) => (one.id === id ? { ...one, on: next } : one)))} /></div>
                <IconButton size="sm" variant="ghost" label={`${header} earlier`} disabled={i === 0} onPress={() => move(i, -1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 15l6-6 6 6" /></svg></IconButton>
                <IconButton size="sm" variant="ghost" label={`${header} later`} disabled={i === list.length - 1} onPress={() => move(i, 1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg></IconButton>
              </Stack>
            ))}
            <Button variant="ghost" onPress={() => setList(FIRST)}>Back to the first order</Button>
          </Stack>
        </Popover>
      </Stack>
      <div style={{ height: 300 }}><Grid<Order> source={store} columns={columns} rowHeight={36} locale="en-US" label="Orders" /></div>
    </Stack>
  );
}
