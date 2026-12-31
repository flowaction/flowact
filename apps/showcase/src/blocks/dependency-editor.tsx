/** What a task waits for, how long after, and the date that follows. The plan moves with it. */
import { Button, Combobox, Heading, IconButton, NumberInput, Select, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, VisuallyHidden } from '@flowact/ui-react';
import type { Predecessor } from '@flowact/scheduling';
import { useState, useSyncExternalStore } from 'react';
import { DAY, dayText, isTask, makePlan } from './plan.ts';

const KINDS = [{ value: 'FS', label: 'starts after it ends' }, { value: 'SS', label: 'starts with it' }, { value: 'FF', label: 'ends with it' }];
const ID = 'lights';

export default function DependencyEditor() {
  const [{ store }] = useState(makePlan);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const task = store.get(ID)!;
  const links = task.preds ?? [];
  const free = store.ids().map((id) => store.get(id)!).filter((one) => isTask(one) && one.id !== ID && one.id !== 'check' && !links.some(({ source }) => source === one.id)).map((one) => ({ value: one.id, label: one.name }));
  const write = (preds: readonly Predecessor[]) => {
    store.transact((draft) => draft.update(ID, { preds }));
  };
  const change = (at: number, next: Partial<Predecessor>) => write(links.map((one, i) => (i === at ? { ...one, ...next } : one)));
  return (
    <Stack gap={4}>
      <Stack gap={1}><Heading as="h3" size={3}>{task.name}</Heading><Text tone="muted" role="status">{dayText(task.start)} to {dayText(task.end)}</Text></Stack>
      {links.length ? (
        <TableScroll label="Waits for"><Table>
          <TableHeader><TableRow><TableHead>Waits for</TableHead><TableHead>How</TableHead><TableHead>Days between</TableHead><TableHead><VisuallyHidden>Remove</VisuallyHidden></TableHead></TableRow></TableHeader>
          <TableBody>{links.map((link, i) => {
            const name = store.get(link.source)!.name;
            return <TableRow key={String(link.source)}><TableCell>{name}</TableCell><TableCell><Select aria-label={`How it waits for ${name}`} size="sm" items={KINDS} value={link.type ?? 'FS'} onChange={(type) => type && change(i, { type: type as NonNullable<Predecessor['type']> })} /></TableCell><TableCell><div style={{ inlineSize: 96 }}><NumberInput aria-label={`Days after ${name}`} size="sm" min={-5} max={20} value={(link.lag ?? 0) / DAY} onChange={(days) => change(i, { lag: (days ?? 0) * DAY })} /></div></TableCell><TableCell align="end"><IconButton size="sm" variant="ghost" label={`Do not wait for ${name}`} onPress={() => write(links.filter((one) => one !== link))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg></IconButton></TableCell></TableRow>;
          })}</TableBody>
        </Table></TableScroll>
      ) : <Text tone="muted">It waits for nothing and can start with the project.</Text>}
      <Stack direction="row" gap={2} wrap><Combobox aria-label="Wait for another task" placeholder="Wait for another task" items={free} value={null} onChange={(source) => source && write([...links, { source }])} /><Button disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</Button></Stack>
    </Stack>
  );
}
