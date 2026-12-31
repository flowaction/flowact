/** Rows that were changed and not saved: which, what was there before, and a bar to end it. */
import { Button, NumberInput, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useState } from 'react';
import { euros, ORDERS } from './orders.ts';

const FIRST: Readonly<Record<string, number>> = Object.fromEntries(ORDERS.slice(0, 5).map(({ id, sum }) => [id, sum]));

export default function UnsavedRows() {
  const [saved, setSaved] = useState(FIRST);
  const [sums, setSums] = useState(FIRST);
  const changed = Object.keys(saved).filter((id) => sums[id] !== saved[id]);
  return (
    <Stack gap={3} style={{ maxInlineSize: 720, marginInline: 'auto' }}>
      <TableScroll label="Orders"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Sum in euros</TableHead><TableHead>Before</TableHead></TableRow></TableHeader>
        <TableBody>{ORDERS.slice(0, 5).map(({ id, customer }) => {
          const on = changed.includes(id);
          return <TableRow key={id} data-selected={on || undefined}><TableCell>{id}</TableCell><TableCell>{customer}</TableCell><TableCell><div style={{ inlineSize: 110 }}><NumberInput size="sm" aria-label={`Sum of ${id}`} min={0} value={sums[id]!} onChange={(next) => setSums({ ...sums, [id]: next ?? 0 })} /></div></TableCell><TableCell>{on && <Stack direction="row" gap={2} align="center"><Text as="s" tone="muted">{euros(saved[id]!)}</Text><Button size="sm" variant="ghost" aria-label={`Undo ${id}`} onPress={() => setSums({ ...sums, [id]: saved[id]! })}>Undo</Button></Stack>}</TableCell></TableRow>;
        })}</TableBody>
      </Table></TableScroll>
      <Stack direction="row" gap={2} align="center" wrap role="region" aria-label="Changes" style={{ padding: 10, borderRadius: 8, background: 'var(--fs-item-active-bg)' }}><Text role="status" style={{ marginInlineEnd: 'auto' }}>{changed.length ? `${changed.length} ${changed.length === 1 ? 'row' : 'rows'} not saved` : 'All saved'}</Text><Button size="sm" variant="ghost" disabled={!changed.length} onPress={() => setSums(saved)}>Undo all</Button><Button size="sm" variant="primary" disabled={!changed.length} onPress={() => setSaved(sums)}>Save</Button></Stack>
    </Stack>
  );
}
