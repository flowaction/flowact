/** Look for a word in all cells and step from one to the next. */
import { Button, SearchInput, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useRef, useState } from 'react';
import { euros, ORDERS, type Order } from './orders.ts';

const ROWS = ORDERS.slice(0, 9);
const cells = (one: Order) => [one.id, one.customer, one.region, one.state, euros(one.sum)];

export default function FindInTable() {
  const [word, setWord] = useState('no');
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const look = word.trim().toLowerCase();
  const found = look ? ROWS.flatMap((one) => cells(one).flatMap((text, i) => (text.toLowerCase().includes(look) ? [`${one.id} ${i}`] : []))) : [];
  const here = found[at];
  const go = (step: number) => {
    const next = (at + step + found.length) % found.length;
    setAt(next);
    box.current?.querySelector(`[data-cell="${found[next]}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const mark = (text: string, isHere: boolean) => {
    const from = look ? text.toLowerCase().indexOf(look) : -1;
    return from < 0 ? text : <>{text.slice(0, from)}<mark style={{ borderRadius: 2, color: 'inherit', background: `color-mix(in oklab, var(--fs-primary) ${isHere ? 45 : 18}%, transparent)` }}>{text.slice(from, from + look.length)}</mark>{text.slice(from + look.length)}</>;
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center" wrap>
        <div style={{ inlineSize: 240 }}><SearchInput aria-label="Find in the table" value={word} onChange={(next) => (setWord(next), setAt(0))} /></div>
        <Text size="sm" tone="muted" role="status">{look ? (found.length ? `${at + 1} of ${found.length}` : 'Not found') : ''}</Text>
        <Button size="sm" disabled={!found.length} onPress={() => go(-1)}>Back</Button><Button size="sm" disabled={!found.length} onPress={() => go(1)}>Next</Button>
      </Stack>
      <div ref={box}><TableScroll label="Orders" style={{ maxBlockSize: 260 }}><Table sticky style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow>{['Order', 'Customer', 'Region', 'State'].map((head) => <TableHead key={head}>{head}</TableHead>)}<TableHead align="end">Sum</TableHead></TableRow></TableHeader>
        <TableBody>{ROWS.map((one) => <TableRow key={one.id}>{cells(one).map((text, i) => <TableCell key={i} data-cell={`${one.id} ${i}`} align={i === 4 ? 'end' : 'start'}>{mark(text, here === `${one.id} ${i}`)}</TableCell>)}</TableRow>)}</TableBody>
      </Table></TableScroll></div>
    </Stack>
  );
}
