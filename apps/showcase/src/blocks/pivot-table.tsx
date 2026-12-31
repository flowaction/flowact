/** Choose what stands down the side, what stands on top, and what is added up. */
import { Field, NativeSelect, Stack, Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';
import { euros, ORDERS } from './orders.ts';

const SIDES = [{ value: 'customer', label: 'Customer' }, { value: 'region', label: 'Region' }, { value: 'state', label: 'State' }];
const WHAT = [{ value: 'sum', label: 'Sum' }, { value: 'count', label: 'Orders' }];
type Side = 'customer' | 'region' | 'state';

export default function PivotTable() {
  const [down, setDown] = useState<Side>('region');
  const [over, setOver] = useState<Side>('state');
  const [what, setWhat] = useState('sum');
  const names = (side: Side) => [...new Set(ORDERS.map((one) => one[side]))].sort();
  const value = (row?: string, column?: string) => {
    const list = ORDERS.filter((one) => (!row || one[down] === row) && (!column || one[over] === column));
    return what === 'sum' ? list.reduce((sum, one) => sum + one.sum, 0) : list.length;
  };
  const show = (is: number) => (is ? (what === 'sum' ? euros(is) : is) : '');
  // The two sides change places when one takes what the other has.
  const pick = (which: 'down' | 'over', next: Side) => {
    if (which === 'down') { if (next === over) setOver(down); setDown(next); } else { if (next === down) setDown(over); setOver(next); }
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="end" wrap><div style={{ inlineSize: 130 }}><Field label="Down the side"><NativeSelect items={SIDES} value={down} onChange={(next) => pick('down', next as Side)} /></Field></div><div style={{ inlineSize: 130 }}><Field label="On top"><NativeSelect items={SIDES} value={over} onChange={(next) => pick('over', next as Side)} /></Field></div><ToggleGroup label="Add up" items={WHAT} value={[what]} onChange={([next]) => next && setWhat(next)} variant="segmented" emptiable={false} /></Stack>
      <TableScroll label="Orders added up"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>{SIDES.find((one) => one.value === down)!.label}</TableHead>{names(over).map((name) => <TableHead key={name} align="end">{name}</TableHead>)}<TableHead align="end">All</TableHead></TableRow></TableHeader>
        <TableBody>{names(down).map((row) => <TableRow key={row}><TableHead scope="row">{row}</TableHead>{names(over).map((column) => <TableCell key={column} align="end">{show(value(row, column))}</TableCell>)}<TableCell align="end"><strong>{show(value(row))}</strong></TableCell></TableRow>)}</TableBody>
        <TableFooter><TableRow><TableCell>All</TableCell>{names(over).map((column) => <TableCell key={column} align="end">{show(value(undefined, column))}</TableCell>)}<TableCell align="end">{show(value())}</TableCell></TableRow></TableFooter>
      </Table></TableScroll>
    </Stack>
  );
}
