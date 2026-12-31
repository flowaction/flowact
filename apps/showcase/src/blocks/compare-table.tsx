/** Pick two or three offers and read them side by side. What is best in a row is marked. */
import { Badge, Button, CheckboxGroup, Stack, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { euros } from './orders.ts';

const OFFERS = [
  { id: 'porto', name: 'Porto Glass', price: 12_600, days: 9, years: 10, sets: 'Yes' }, { id: 'nord', name: 'Nord Fenster', price: 13_900, days: 5, years: 15, sets: 'Yes' }, { id: 'alba', name: 'Alba Vetro', price: 11_200, days: 21, years: 5, sets: 'No' },
];
type Offer = (typeof OFFERS)[number];
const ROWS: readonly { name: string; text: (offer: Offer) => string; rank?: (offer: Offer) => number }[] = [
  { name: 'Price', text: (one) => euros(one.price), rank: (one) => -one.price }, { name: 'Delivery', text: (one) => `${one.days} days`, rank: (one) => -one.days }, { name: 'Guarantee', text: (one) => `${one.years} years`, rank: (one) => one.years }, { name: 'They set it in', text: (one) => one.sets },
];

export default function CompareTable() {
  const [picked, setPicked] = useState<readonly string[]>(['porto', 'nord']);
  const [only, setOnly] = useState(false);
  const shown = OFFERS.filter(({ id }) => picked.includes(id));
  const rows = ROWS.filter(({ text }) => !only || new Set(shown.map(text)).size > 1);
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={5} align="center" wrap><CheckboxGroup label="Offers" items={OFFERS.map(({ id, name }) => ({ value: id, label: name }))} value={picked} onChange={setPicked} /><Switch label="Only what differs" checked={only} onChange={setOnly} /></Stack>
      {shown.length > 1 ? (
        <TableScroll label="Offers side by side"><Table style={{ whiteSpace: 'nowrap' }}>
          <TableHeader><TableRow><TableHead>Offer</TableHead>{shown.map(({ id, name }) => <TableHead key={id}>{name}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map(({ name, text, rank }) => {
              const best = rank && Math.max(...shown.map(rank));
              return <TableRow key={name}><TableCell>{name}</TableCell>{shown.map((one) => <TableCell key={one.id}>{text(one)} {rank && rank(one) === best && <Badge size="sm" tone="success">Best</Badge>}</TableCell>)}</TableRow>;
            })}
            <TableRow><TableCell />{shown.map(({ id, name }) => <TableCell key={id}><Button size="sm" onPress={() => void toast.success(`${name} gets the order`)} aria-label={`Take it: ${name}`}>Take it</Button></TableCell>)}</TableRow>
          </TableBody>
        </Table></TableScroll>
      ) : <Text tone="muted">Pick two offers to compare them.</Text>}
    </Stack>
  );
}
