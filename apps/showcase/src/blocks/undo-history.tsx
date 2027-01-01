/** Everything you changed in this plan, newest first. Go back to any of them. */
import { Gantt } from '@flowact/react';
import { Badge, Button, Item, ItemActions, ItemContent, ItemList, ItemTitle, Popover, Stack, Text } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { at as minute, calendar, columns, DAY, fields, makePlan, type Task } from './plan.ts';

const TODAY = minute(1, 19, 8);

export default function UndoHistory() {
  const [{ store, scheduler }] = useState(makePlan);
  const [past, setPast] = useState<{ readonly steps: readonly string[]; readonly at: number }>({ steps: [], at: 0 });
  const { steps, at } = past;
  const moving = useRef(false);
  // The store tells what changed; the list keeps a name for each step.
  useEffect(() => store.subscribe((change) => {
    if (moving.current) return;
    const name = change.changes[0]?.after?.name ?? 'The plan';
    setPast((now) => ({ steps: [...now.steps.slice(0, now.at), `${name} changed`], at: now.at + 1 }));
  }), [store]);
  const go = async (to: number) => {
    moving.current = true;
    for (let i = at; i > to; i--) await store.undo();
    for (let i = at; i < to; i++) await store.redo();
    moving.current = false;
    setPast({ steps, at: to });
  };
  const longer = (id: string) => store.transact((draft) => draft.update(id, { duration: store.get(id)!.duration! + DAY }));
  return (
    <Stack gap={3} style={{ maxInlineSize: 780, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} wrap>
        <Button onPress={() => longer('glass')}>Glass, a day longer</Button><Button onPress={() => longer('heating')}>Heating, a day longer</Button>
        <Popover title="What you changed" align="end" trigger={<Button disabled={!steps.length}>History, {at} of {steps.length}</Button>}>
          <ItemList divided style={{ inlineSize: 'min(300px, 76vw)', maxBlockSize: 280, overflow: 'auto' }}>
            {[...steps.keys()].reverse().map((i) => <li key={i}><Item size="xs"><ItemContent><ItemTitle>{steps[i]}</ItemTitle></ItemContent><ItemActions>{i + 1 === at ? <Badge size="sm">Now</Badge> : <Button size="sm" variant="ghost" onPress={() => void go(i + 1)} aria-label={`Go to step ${i + 1}, ${steps[i]}`}>Go here</Button>}</ItemActions></Item></li>)}
            <li><Item size="xs"><ItemContent><ItemTitle>As you opened it</ItemTitle></ItemContent><ItemActions>{at === 0 ? <Badge size="sm">Now</Badge> : <Button size="sm" variant="ghost" onPress={() => void go(0)}>Go here</Button>}</ItemActions></Item></li>
          </ItemList>
        </Popover>
      </Stack>
      <div style={{ height: 330 }}><Gantt<Task> store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} zoom="week" now={() => TODAY} zone="UTC" locale="en-US" label="Greenhouse retrofit" /></div>
      <Text tone="muted" size="sm">Drag a bar, or press a button, then open the history.</Text>
    </Stack>
  );
}
