/** Costs of a trip: a row for each, the sum by kind, and a limit that warns. */
import { Alert, AlertDescription, AlertTitle, Button, Combobox, DatePicker, Field, Heading, Input, NumberInput, Progress, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { euro } from './goods.tsx';

const KINDS = ['Train', 'Hotel', 'Food', 'Tools'].map((kind) => ({ value: kind, label: kind }));
const FIRST = [{ id: 1, day: '2027-01-12', what: 'Train to Porto', kind: 'Train', sum: 64 }, { id: 2, day: '2027-01-12', what: 'Two nights', kind: 'Hotel', sum: 238 }, { id: 3, day: '2027-01-13', what: 'Dinner with the supplier', kind: 'Food', sum: 86 }, { id: 4, day: '2027-01-14', what: 'Glass cutter', kind: 'Tools', sum: 42 }];
const LIMIT = 600;

export function Expenses() {
  const [rows, setRows] = useState(FIRST);
  const [what, setWhat] = useState('');
  const [kind, setKind] = useState<string | null>('Food');
  const [day, setDay] = useState<string | null>('2027-01-14');
  const [sum, setSum] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const all = rows.reduce((total, row) => total + row.sum, 0);
  const add = () => {
    if (!what.trim() || !sum) return setAsked(true);
    setRows([...rows, { id: Math.max(0, ...rows.map((row) => row.id)) + 1, day: day ?? '2027-01-14', what: what.trim(), kind: kind ?? 'Food', sum }]);
    setWhat('');
    setSum(null);
    setAsked(false);
  };
  const drop = (row: (typeof FIRST)[number]) => {
    setRows(rows.filter((one) => one !== row));
    toast(`Took out ${row.what}`, { action: { label: 'Undo', onPress: () => setRows(rows) } });
  };
  return (
    <div className="room expenses">
      <header><Stack gap={1}><Heading as="h1" size={1}>Trip to Porto</Heading><Text tone="muted">January 12 to 14, 2027</Text></Stack><Button variant="primary" onPress={() => void toast.success(`${euro(all)} sent to the office`)}>Send {euro(all)}</Button></header>
      <section aria-label="Costs">
        <div className="expenses-new">
          <Field label="What" error={asked && !what.trim() ? 'Say what it was.' : undefined}><Input value={what} onChange={setWhat} autoComplete="off" placeholder="Taxi to the station" /></Field>
          <Field label="Kind"><Combobox items={KINDS} value={kind} onChange={setKind} aria={{}} /></Field>
          <Field label="Day"><DatePicker value={day} onChange={setDay} /></Field>
          <Field label="Cost" error={asked && !sum ? 'Write the sum.' : undefined}><NumberInput value={sum} onChange={setSum} min={0} suffix=" €" /></Field>
          <Button onPress={add}>Add</Button>
        </div>
        <TableScroll label="Costs"><Table>
          <TableHeader><TableRow><TableHead>Day</TableHead><TableHead>What</TableHead><TableHead>Kind</TableHead><TableHead align="end">Cost</TableHead><TableHead><span className="unseen">Take out</span></TableHead></TableRow></TableHeader>
          <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell>{`Jan ${Number(row.day.slice(8))}`}</TableCell><TableCell>{row.what}</TableCell><TableCell>{row.kind}</TableCell><TableCell align="end">{euro(row.sum)}</TableCell><TableCell align="end"><Button size="sm" variant="ghost" aria-label={`Take out ${row.what}`} onPress={() => drop(row)}>Take out</Button></TableCell></TableRow>)}</TableBody>
        </Table></TableScroll>
      </section>
      <aside aria-label="Sums">
        <Heading as="h2" size={3}>{euro(all)} of {euro(LIMIT)}</Heading>
        <Progress label="Used of the limit" hideLabel value={Math.min(100, (all / LIMIT) * 100)} tone={all > LIMIT ? 'danger' : 'primary'} />
        {all > LIMIT && <Alert tone="warning"><AlertTitle>Over the limit</AlertTitle><AlertDescription>Add a line for the office that says why.</AlertDescription></Alert>}
        {KINDS.map(({ value }) => { const part = rows.filter((row) => row.kind === value).reduce((total, row) => total + row.sum, 0); return <Progress key={value} label={value} value={all ? (part / all) * 100 : 0} showValue formatValue={() => euro(part)} size="sm" />; })}
      </aside>
    </div>
  );
}
