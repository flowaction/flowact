/** The same orders as a table where there is room, and as cards where there is none. */
import { Badge, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const WAYS = [{ value: 'auto', label: 'By the room' }, { value: 'cards', label: 'Cards' }, { value: 'table', label: 'Table' }];
const ROWS = ORDERS.slice(0, 5);

export default function PhoneTable() {
  const [way, setWay] = useState('auto');
  const [wide, setWide] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  // The room of the block decides, not the window: it may stand in a narrow column.
  useEffect(() => {
    const look = new ResizeObserver(([entry]) => setWide(entry!.contentRect.width >= 560));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  return (
    <div ref={box}><Stack gap={3}>
      <ToggleGroup label="Show as" size="sm" items={WAYS} value={[way]} onChange={([next]) => next && setWay(next)} variant="segmented" emptiable={false} style={{ alignSelf: 'start' }} />
      {way === 'table' || (way === 'auto' && wide) ? (
        <TableScroll label="Orders"><Table style={{ whiteSpace: 'nowrap' }}>
          <TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Day</TableHead><TableHead>State</TableHead><TableHead align="end">Sum</TableHead></TableRow></TableHeader>
          <TableBody>{ROWS.map((one) => <TableRow key={one.id}><TableCell>{one.id}</TableCell><TableCell>{one.customer}</TableCell><TableCell>{dayText(one.day)}</TableCell><TableCell><Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge></TableCell><TableCell align="end">{euros(one.sum)}</TableCell></TableRow>)}</TableBody>
        </Table></TableScroll>
      ) : <ItemList style={{ display: 'grid', gap: 8 }}>{ROWS.map((one) => <li key={one.id}><Item variant="outline" size="sm"><ItemContent><ItemTitle>{one.customer}</ItemTitle><ItemDescription>{one.id}, {dayText(one.day)}</ItemDescription></ItemContent><ItemActions style={{ flexDirection: 'column', alignItems: 'end', gap: 4 }}><Text weight="medium">{euros(one.sum)}</Text><Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge></ItemActions></Item></li>)}</ItemList>}
    </Stack></div>
  );
}
