/** Every bill so far: by year, what is open, and all of them in one file. */
import { Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, NativeSelect, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { dayText, euros } from './orders.ts';

const BILLS = [{ id: '2027-01', day: '2027-01-01', sum: 72, state: 'Open' }, { id: '2026-12', day: '2026-12-01', sum: 72, state: 'Paid' }, { id: '2026-11', day: '2026-11-01', sum: 72, state: 'Paid' }, { id: '2026-10', day: '2026-10-01', sum: 54, state: 'Paid back' }, { id: '2026-09', day: '2026-09-01', sum: 54, state: 'Paid' }];
const TONE = { Open: 'warning', Paid: 'success', 'Paid back': 'info' } as Readonly<Record<string, 'warning' | 'success' | 'info'>>;
const YEARS = [{ value: 'all', label: 'All years' }, { value: '2027', label: '2027' }, { value: '2026', label: '2026' }];

export default function BillingHistory() {
  const [bills, setBills] = useState(BILLS);
  const [year, setYear] = useState('all');
  const shown = bills.filter(({ day }) => year === 'all' || day.startsWith(year));
  const open = bills.filter(({ state }) => state === 'Open');
  return (
    <Stack gap={3} style={{ maxInlineSize: 720, marginInline: 'auto' }}>
      {open.length > 0 && <Alert tone="warning"><AlertTitle>{euros(open[0]!.sum)} are open</AlertTitle><AlertDescription>The bill of January 1 is due on the 31st.</AlertDescription><AlertActions><Button size="sm" onPress={() => setBills(bills.map((one) => (one.state === 'Open' ? { ...one, state: 'Paid' } : one)))}>Pay it now</Button></AlertActions></Alert>}
      <Stack direction="row" gap={2} align="center" wrap><div style={{ inlineSize: 130 }}><NativeSelect size="sm" aria-label="Year" items={YEARS} value={year} onChange={setYear} /></div><Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{shown.length} bills, {euros(shown.reduce((sum, one) => sum + (one.state === 'Paid back' ? 0 : one.sum), 0))}</Text><Button size="sm" onPress={() => void toast.success(`${shown.length} bills in one file`)}>Download all</Button></Stack>
      <TableScroll label="Bills"><Table style={{ whiteSpace: 'nowrap' }}><TableHeader><TableRow><TableHead>Bill</TableHead><TableHead>Day</TableHead><TableHead>State</TableHead><TableHead align="end">Sum</TableHead><TableHead align="end">File</TableHead></TableRow></TableHeader><TableBody>{shown.map(({ id, day, sum, state }) => <TableRow key={id}><TableCell>{id}</TableCell><TableCell>{dayText(day)}, {day.slice(0, 4)}</TableCell><TableCell><Badge size="sm" tone={TONE[state]!}>{state}</Badge></TableCell><TableCell align="end">{euros(sum)}</TableCell><TableCell align="end"><Button size="sm" variant="ghost" aria-label={`PDF of ${id}`} onPress={() => void toast(`${id}.pdf`)}>PDF</Button></TableCell></TableRow>)}</TableBody></Table></TableScroll>
    </Stack>
  );
}
