/** As many lines as the offer needs: add, copy, or remove one, and the sum follows. */
import { Button, DropdownMenu, Input, NumberInput, Stack, Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll, VisuallyHidden } from '@flowact/ui-react';
import { useRef, useState } from 'react';
import { euros } from './orders.ts';

interface Line { readonly id: number; readonly name: string; readonly count: number; readonly price: number }
const DOES = [{ value: 'copy', label: 'Copy the line' }, { value: 'remove', label: 'Remove the line', tone: 'danger' as const }];

export default function RepeatingRows() {
  const [lines, setLines] = useState<readonly Line[]>([{ id: 1, name: 'Glass, 120 x 80', count: 24, price: 310 }, { id: 2, name: 'Setting it in', count: 6, price: 420 }]);
  const table = useRef<HTMLDivElement>(null);
  const next = Math.max(0, ...lines.map(({ id }) => id)) + 1;
  const change = (id: number, to: Partial<Line>) => setLines(lines.map((one) => (one.id === id ? { ...one, ...to } : one)));
  const add = () => {
    setLines([...lines, { id: next, name: '', count: 1, price: 0 }]);
    // The new line is where the person goes on writing.
    requestAnimationFrame(() => table.current?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus());
  };
  const act = (what: string, line: Line) => setLines(what === 'copy' ? lines.flatMap((one) => (one === line ? [one, { ...one, id: next }] : [one])) : lines.filter((one) => one !== line));
  return (
    <Stack gap={3}>
      <div ref={table}><TableScroll label="Lines of the offer"><Table size="sm" style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>What</TableHead><TableHead>Count</TableHead><TableHead>Price</TableHead><TableHead align="end">Sum</TableHead><TableHead><VisuallyHidden>Actions</VisuallyHidden></TableHead></TableRow></TableHeader>
        <TableBody>{lines.map((line, i) => (
          <TableRow key={line.id}><TableCell style={{ minInlineSize: 170, inlineSize: '50%' }}><Input aria-label={`Line ${i + 1}, what`} size="sm" value={line.name} onChange={(name) => change(line.id, { name })} /></TableCell><TableCell><div style={{ inlineSize: 90 }}><NumberInput aria-label={`Line ${i + 1}, count`} size="sm" min={1} value={line.count} onChange={(count) => change(line.id, { count: count ?? 1 })} /></div></TableCell><TableCell><div style={{ inlineSize: 110 }}><NumberInput aria-label={`Line ${i + 1}, price`} size="sm" min={0} step={10} value={line.price} onChange={(price) => change(line.id, { price: price ?? 0 })} /></div></TableCell><TableCell align="end">{euros(line.count * line.price)}</TableCell><TableCell align="end"><DropdownMenu align="end" items={DOES} onSelect={(what) => act(what, line)} trigger={<Button size="sm" variant="ghost" aria-label={`More for line ${i + 1}`}>More</Button>} /></TableCell></TableRow>
        ))}</TableBody>
        <TableFooter><TableRow><TableCell colSpan={3}>Sum</TableCell><TableCell align="end">{euros(lines.reduce((sum, one) => sum + one.count * one.price, 0))}</TableCell><TableCell /></TableRow></TableFooter>
      </Table></TableScroll></div>
      <Stack direction="row"><Button onPress={add}>Add a line</Button></Stack>
    </Stack>
  );
}
