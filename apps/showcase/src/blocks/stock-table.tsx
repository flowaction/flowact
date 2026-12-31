/** What is on the shelf, what runs out first, and an order for all that is low. */
import { Badge, Button, Progress, Stack, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [
  { name: 'Glass, 120 x 80', have: 4, low: 6, full: 24, week: 3 }, { name: 'Oak frame', have: 31, low: 10, full: 40, week: 5 }, { name: 'Seal, 10 m', have: 9, low: 8, full: 30, week: 4 },
  { name: 'Hinge', have: 0, low: 20, full: 120, week: 18 }, { name: 'Valve', have: 14, low: 4, full: 16, week: 1 },
];
type Part = (typeof FIRST)[number];
const stateOf = ({ have, low }: Part) => (have === 0 ? ['Gone', 'danger'] as const : have <= low ? ['Low', 'warning'] as const : ['Enough', 'success'] as const);

export default function StockTable() {
  const [parts, setParts] = useState<readonly Part[]>(FIRST);
  const [ordered, setOrdered] = useState<readonly string[]>([]);
  const [only, setOnly] = useState(false);
  const low = parts.filter((one) => one.have <= one.low);
  const open = low.filter(({ name }) => !ordered.includes(name));
  const arrive = () => (setParts(parts.map((one) => (ordered.includes(one.name) ? { ...one, have: one.full } : one))), setOrdered([]));
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap>
        <Switch label="Only what is low" checked={only} onChange={setOnly} />
        <Stack direction="row" gap={2}>{ordered.length > 0 && <Button onPress={arrive}>It has arrived</Button>}<Button variant="primary" disabled={!open.length} onPress={() => (setOrdered([...ordered, ...open.map(({ name }) => name)]), toast.success(`${open.length} parts ordered`))}>Order what is low</Button></Stack>
      </Stack>
      <TableScroll label="Stock"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Part</TableHead><TableHead>State</TableHead><TableHead>On the shelf</TableHead><TableHead align="end">Lasts</TableHead><TableHead align="end">To order</TableHead></TableRow></TableHeader>
        <TableBody>{[...(only ? low : parts)].sort((a, b) => a.have / a.week - b.have / b.week).map((one) => {
          const [state, tone] = stateOf(one);
          return <TableRow key={one.name}><TableCell>{one.name}</TableCell><TableCell><Badge size="sm" tone={ordered.includes(one.name) ? 'info' : tone}>{ordered.includes(one.name) ? 'Ordered' : state}</Badge></TableCell><TableCell><Stack direction="row" gap={2} align="center"><div style={{ inlineSize: 110 }}><Progress label={`${one.name} on the shelf`} hideLabel size="sm" tone={tone} value={one.have} max={one.full} /></div>{one.have} of {one.full}</Stack></TableCell><TableCell align="end">{one.have ? `${Math.round(one.have / one.week)} ${Math.round(one.have / one.week) === 1 ? 'week' : 'weeks'}` : 'None left'}</TableCell><TableCell align="end">{one.have <= one.low ? one.full - one.have : ''}</TableCell></TableRow>;
        })}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
