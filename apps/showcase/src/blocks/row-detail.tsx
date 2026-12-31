/** A row that opens to what is behind it, without leaving the table. */
import { Badge, Button, DataList, DataListItem, DataListLabel, DataListValue, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, toast, VisuallyHidden } from '@flowact/ui-react';
import { Fragment, useState } from 'react';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const THINGS = ['Desk lamp', 'Step stool', 'Hall bench'];

export default function RowDetail() {
  const [open, setOpen] = useState<readonly string[]>(['A-2042']);
  return (
    <TableScroll label="Orders"><Table style={{ whiteSpace: 'nowrap' }}>
      <TableHeader><TableRow><TableHead><VisuallyHidden>Details</VisuallyHidden></TableHead><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>State</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
      <TableBody>{ORDERS.slice(0, 5).map((one, i) => {
        const on = open.includes(one.id);
        return (
          <Fragment key={one.id}>
            <TableRow>
              <TableCell><IconButton size="sm" variant="ghost" label={`Details of ${one.id}`} aria-expanded={on} onPress={() => setOpen(on ? open.filter((id) => id !== one.id) : [...open, one.id])}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ rotate: on ? '90deg' : '0deg' }}><path d="M9 5l7 7-7 7" /></svg></IconButton></TableCell>
              <TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell><Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge></TableCell><TableCell align="end">{euros(one.sum)}</TableCell>
            </TableRow>
            {on && (
              <TableRow><TableCell /><TableCell colSpan={4}>
                <Stack direction="row" gap={6} justify="between" wrap style={{ paddingBlock: 8 }}>
                  <DataList size="sm">{[['Ordered', dayText(one.day)], ['Region', one.region], ['What', `${1 + (i % 3)} ${THINGS[i % 3]}`]].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>
                  <Stack direction="row" gap={2} align="end"><Button size="sm" onPress={() => void toast(`A note on ${one.id}`)}>Add a note</Button><Button size="sm" onPress={() => void toast(`${one.id} opens`)}>Open the order</Button></Stack>
                </Stack>
              </TableCell></TableRow>
            )}
          </Fragment>
        );
      })}</TableBody>
    </Table></TableScroll>
  );
}
