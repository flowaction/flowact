/** The plan above and the load of each person below, over one store. Move a task and the load follows. */
import { Gantt, TimelineView } from '@flowact/react';
import { Resizable, ResizableHandle, ResizablePanel } from '@flowact/ui-react';
import { useState } from 'react';
import { assigned, calendar, columns, fields, isTask, lanes, makePlan, START, times, titleOf, wall, type Person, type Task } from './plan.ts';

const LOAD = { assignments: assigned };
const TEXT = { lane: 'Person', none: 'Nobody yet' };

export default function PlanLoad() {
  const [{ store, scheduler }] = useState(makePlan);
  return (
    <div style={{ height: 620 }}>
      <Resizable orientation="vertical" defaultSizes={[52, 48]}>
        <ResizablePanel minSize={25}><Gantt<Task> store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} hideNonWorking zone="UTC" locale="en-US" label="Greenhouse retrofit" /></ResizablePanel>
        <ResizableHandle label="Height of the load" grip />
        <ResizablePanel minSize={25}><TimelineView<Task, Person> store={store} fields={times} title={titleOf} filter={isTask} lanes={lanes} load={LOAD} calendar={calendar} hideNonWorking undated={false} toolbar={false} preset="month" date={wall(START)} zone="UTC" locale="en-US" messages={TEXT} label="Load of each person" /></ResizablePanel>
      </Resizable>
    </div>
  );
}
