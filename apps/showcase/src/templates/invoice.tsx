/** An invoice as a sheet of paper: rows that add themselves up, ready for the printer. */
import { Badge, Button, DataList, DataListItem, DataListLabel, DataListValue, Heading, IconButton, Input, NumberInput, Stack, Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { euro } from './goods.tsx';

const FIRST = [{ id: 1, what: 'Remove old frames', hours: 24, rate: 48 }, { id: 2, what: 'Install the glass', hours: 40, rate: 52 }, { id: 3, what: 'Connect the heating', hours: 32, rate: 61 }];
const TAX = 0.2;

export function Invoice() {
  const [rows, setRows] = useState(FIRST);
  const [paid, setPaid] = useState(false);
  const set = (id: number, change: Partial<(typeof FIRST)[number]>) => setRows(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  const sum = rows.reduce((all, row) => all + row.hours * row.rate, 0);
  return (
    <div className="room desk">
      <Stack direction="row" gap={2} justify="end" className="sheet-tools">
        <Button onPress={() => setRows([...rows, { id: Math.max(0, ...rows.map((row) => row.id)) + 1, what: 'New work', hours: 1, rate: 50 }])}>Add a row</Button>
        <Button onPress={() => print()}>Print</Button>
        <Button variant="primary" disabled={paid} onPress={() => (setPaid(true), toast.success('Marked as paid', { action: { label: 'Undo', onPress: () => setPaid(false) } }))}>Mark as paid</Button>
      </Stack>
      <article className="sheet">
        <Stack direction="row" justify="between" align="start" gap={4} wrap>
          <Stack gap={1}><Heading as="h1" size={1}>Invoice 2027-014</Heading><Text tone="muted">Berg and Arai, builders in Lisbon</Text></Stack>
          <Badge tone={paid ? 'success' : 'warning'}>{paid ? 'Paid' : 'Due Feb 12'}</Badge>
        </Stack>
        <DataList>{[['For', 'Greenhouse Society, 4 Garden Road'], ['Work', 'Greenhouse retrofit, January'], ['Sent', 'Jan 29, 2027']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>
        <TableScroll label="Work">
          <Table>
            <TableHeader><TableRow><TableHead>Work</TableHead><TableHead>Hours</TableHead><TableHead>For an hour</TableHead><TableHead align="end">Sum</TableHead><TableHead><span className="unseen">Remove</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell><Input aria-label="Work" size="sm" value={row.what} onChange={(what) => set(row.id, { what })} /></TableCell>
                  <TableCell><NumberInput aria-label={`Hours, ${row.what}`} size="sm" min={0} value={row.hours} onChange={(hours) => set(row.id, { hours: hours ?? 0 })} /></TableCell>
                  <TableCell><NumberInput aria-label={`Price of an hour, ${row.what}`} size="sm" min={0} value={row.rate} onChange={(rate) => set(row.id, { rate: rate ?? 0 })} /></TableCell>
                  <TableCell align="end">{euro(row.hours * row.rate)}</TableCell>
                  <TableCell align="end"><IconButton label={`Remove ${row.what}`} size="sm" variant="ghost" onPress={() => setRows(rows.filter((one) => one.id !== row.id))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></IconButton></TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              {([['Work', sum], ['Tax, 20%', sum * TAX], ['To pay', sum * (1 + TAX)]] as const).map(([label, value]) => <TableRow key={label}><TableCell>{label}</TableCell><TableCell /><TableCell /><TableCell align="end">{euro(value)}</TableCell><TableCell /></TableRow>)}
            </TableFooter>
          </Table>
        </TableScroll>
        <Text tone="muted" size="sm">Please pay within fourteen days, and name the number of the invoice.</Text>
      </article>
    </div>
  );
}
