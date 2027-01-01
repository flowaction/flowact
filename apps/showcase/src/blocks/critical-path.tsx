/** The tasks that decide the end of the plan, and how long the others can wait. Move a bar and the list follows. */
import type { Gantt as GanttEngine } from '@flowact/gantt';
import { Gantt } from '@flowact/react';
import { Badge, Column, Columns, Item, ItemActions, ItemContent, ItemList, ItemTitle, Stack, Switch } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { at, calendar, columns, DAY, fields, isTask, makePlan, type Task } from './plan.ts';

const TODAY = at(1, 19, 8);

export default function CriticalPath() {
  const [{ store, scheduler }] = useState(makePlan);
  const [on, setOn] = useState(true);
  const gantt = useRef<GanttEngine>(null);
  const [spare, setSpare] = useState<readonly { name: string; days: number }[]>([]);
  useEffect(() => {
    const read = () => {
      const plan = gantt.current?.getSchedule();
      const tasks = plan?.ok ? plan.tasks : undefined;
      setSpare(store.ids().map((id) => store.get(id)!).filter((one) => isTask(one) && (one.progress ?? 0) < 1).map(({ id, name }) => ({ name, days: Math.round((tasks?.get(id)?.totalSlack ?? 0) / DAY) })).sort((a, b) => a.days - b.days));
    };
    read();
    return store.subscribe(read);
  }, [store]);
  return (
    <Stack gap={4}>
      <Switch label="Show the critical path" checked={on} onChange={setOn} />
      <Columns columns={{ base: 1, md: 3 }} gap={4}>
        <Column span={{ base: 1, md: 2 }}><div style={{ height: 340 }}><Gantt<Task> ref={gantt} store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} zoom="week" now={() => TODAY} critical={on} zone="UTC" locale="en-US" label="Greenhouse retrofit" /></div></Column>
        <Column><ItemList divided>{spare.map(({ name, days }) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle></ItemContent><ItemActions>{days > 0 ? <Badge size="sm" tone="success">Can wait {days} {days === 1 ? 'day' : 'days'}</Badge> : <Badge size="sm" tone="danger">Cannot wait</Badge>}</ItemActions></Item></li>)}</ItemList></Column>
      </Columns>
    </Stack>
  );
}
