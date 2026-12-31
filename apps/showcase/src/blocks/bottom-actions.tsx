/** Actions that wait at the lower edge while the page scrolls, and say what they count. */
import { Button, Checkbox, Heading, Progress, ScrollArea, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ROOMS = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `Room ${i + 1}`, panes: 2 + ((i * 5) % 4) }));

export default function BottomActions() {
  const [done, setDone] = useState<readonly number[]>([1, 2]);
  const panes = ROOMS.filter(({ id }) => done.includes(id)).reduce((sum, one) => sum + one.panes, 0);
  return (
    <div style={{ display: 'grid', gridTemplateRows: 'minmax(0, 1fr) auto', blockSize: 380, maxInlineSize: 520, marginInline: 'auto', border: '1px solid var(--fs-border)', borderRadius: 10, overflow: 'hidden' }}>
      <ScrollArea label="Rooms"><Stack gap={3} style={{ padding: 16 }}><Heading as="h3" size={4}>Which rooms are measured?</Heading>{ROOMS.map(({ id, name, panes: n }) => <Checkbox key={id} label={`${name}, ${n} panes`} checked={done.includes(id)} onChange={(on) => setDone(on ? [...done, id] : done.filter((one) => one !== id))} />)}</Stack></ScrollArea>
      <Stack gap={2} style={{ padding: 12, borderBlockStart: '1px solid var(--fs-border)' }}>
        <Progress label="Rooms measured" hideLabel size="sm" value={done.length} max={ROOMS.length} />
        <Stack direction="row" gap={2} align="center" wrap><Text role="status" size="sm" style={{ marginInlineEnd: 'auto' }}>{done.length} of {ROOMS.length} rooms, {panes} panes</Text><Button size="sm" onPress={() => setDone(done.length === ROOMS.length ? [] : ROOMS.map(({ id }) => id))}>{done.length === ROOMS.length ? 'None' : 'All'}</Button><Button size="sm" variant="primary" disabled={!done.length} onPress={() => void toast.success(`${panes} panes are ordered`)}>Order the glass</Button></Stack>
      </Stack>
    </div>
  );
}
