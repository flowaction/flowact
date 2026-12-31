/** Match the columns of a file to your fields, and see the first rows as they will arrive. */
import { Alert, AlertDescription, AlertTitle, Badge, Button, Select, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FILE = [
  { head: 'Client', rows: ['Clara Mendes', 'Tomas Berg', 'Priya Nair'] }, { head: 'E-mail address', rows: ['clara@example.com', 'tomas@example.com', 'priya.example.com'] },
  { head: 'Since', rows: ['2024-03-01', '2025-11-20', '2026-06-08'] }, { head: 'Internal no.', rows: ['4410', '4411', '4412'] },
];
const FIELDS = [{ value: 'name', label: 'Name' }, { value: 'mail', label: 'Email' }, { value: 'since', label: 'Customer since' }];
const NEEDED = ['name', 'mail'];
const SKIP = { value: '', label: 'Leave it out' };
const wrong = (field: string, text: string) => field === 'mail' && !text.includes('@');

export default function ImportMapping() {
  const [to, setTo] = useState<Readonly<Record<string, string>>>({ Client: 'name', 'E-mail address': '', Since: 'since' });
  const missing = FIELDS.filter(({ value }) => NEEDED.includes(value) && !Object.values(to).includes(value));
  const used = FILE.filter(({ head }) => to[head]);
  const bad = FILE.flatMap(({ head, rows }) => rows.filter((text) => wrong(to[head] ?? '', text))).length;
  return (
    <Stack gap={4}>
      <TableScroll label="Columns of customers.csv"><Table size="sm" style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>In the file</TableHead><TableHead>For example</TableHead><TableHead>Goes to</TableHead></TableRow></TableHeader>
        <TableBody>{FILE.map(({ head, rows }) => <TableRow key={head}><TableCell><strong>{head}</strong></TableCell><TableCell>{rows[0]}</TableCell><TableCell><Select aria-label={`${head} goes to`} size="sm" items={[SKIP, ...FIELDS.map((one) => ({ ...one, disabled: to[head] !== one.value && Object.values(to).includes(one.value) }))]} value={to[head] ?? ''} onChange={(next) => setTo({ ...to, [head]: next ?? '' })} /></TableCell></TableRow>)}</TableBody>
      </Table></TableScroll>
      {missing.length > 0 ? <Alert tone="warning"><AlertTitle>{missing.map(({ label }) => label).join(' and ')} has no column yet</AlertTitle><AlertDescription>Choose the column of the file it comes from.</AlertDescription></Alert> : bad > 0 && <Alert><AlertTitle>{bad} row stays behind</AlertTitle><AlertDescription>An email without an @ cannot be read.</AlertDescription></Alert>}
      {used.length > 0 && <TableScroll label="How it will arrive"><Table size="sm" style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow>{used.map(({ head }) => <TableHead key={head}>{FIELDS.find(({ value }) => value === to[head])!.label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{FILE[0]!.rows.map((_, i) => <TableRow key={i}>{used.map(({ head, rows }) => <TableCell key={head}>{rows[i]} {wrong(to[head]!, rows[i]!) && <Badge size="sm" tone="danger">No @</Badge>}</TableCell>)}</TableRow>)}</TableBody>
      </Table></TableScroll>}
      <Stack direction="row" justify="end"><Button variant="primary" disabled={missing.length > 0} onPress={() => void toast.success(`${FILE[0]!.rows.length - bad} customers added`)}>Add {FILE[0]!.rows.length - bad} customers</Button></Stack>
    </Stack>
  );
}
