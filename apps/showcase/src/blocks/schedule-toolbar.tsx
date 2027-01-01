/** What people do to a plan most, in one row over it. */
import { Gantt } from '@flowact/react';
import type { Gantt as Engine } from '@flowact/gantt';
import type { Minute } from '@flowact/scheduling';
import { Stack, toast, ToggleGroup, Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from '@flowact/ui-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { at, calendar, columns, DAY, fields, makePlan, START, type Task } from './plan.ts';

const ZOOMS = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }];
const TODAY = at(1, 19, 8) as Minute;

export default function ScheduleToolbar() {
  const [{ store, scheduler }] = useState(makePlan);
  const [zoom, setZoom] = useState('day');
  const gantt = useRef<Engine | null>(null);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const add = () => {
    store.transact((draft) => draft.add({ id: crypto.randomUUID(), name: 'New task', kind: 'task', parent: 'build', start: START, end: START, duration: 2 * DAY, preds: [{ source: 'frames' }] }));
    toast.success('New task added under Build');
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} justify="between" align="center" wrap>
        <Toolbar label="Plan" style={{ inlineSize: 'fit-content' }}>
          <ToolbarGroup label="Change"><ToolbarButton variant="primary" onPress={add}>Add task</ToolbarButton><ToolbarButton disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</ToolbarButton><ToolbarButton disabled={!store.canRedo} onPress={() => void store.redo()}>Redo</ToolbarButton></ToolbarGroup>
          <ToolbarSeparator />
          <ToolbarButton onPress={() => gantt.current?.scrollToTime(TODAY)}>Today</ToolbarButton>
        </Toolbar>
        <ToggleGroup label="Zoom" items={ZOOMS} value={[zoom]} onChange={([next]) => next && setZoom(next)} variant="segmented" emptiable={false} />
      </Stack>
      <div style={{ height: 340 }}><Gantt<Task> ref={gantt} store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} zoom={zoom} now={() => TODAY} zone="UTC" locale="en-US" label="Greenhouse retrofit" /></div>
    </Stack>
  );
}
