import type { Gantt as Engine } from '@flowact/gantt';
import { Gantt } from '@flowact/react';
import type { Minute } from '@flowact/scheduling';
import { ZOOM_LEVELS } from '@flowact/timeline';
import { calendar, color, fields, scheduler, START, store, TODAY, type Task } from './plan-data.ts';

const columns = [{ id: 'name', header: 'Task', width: 184, value: (task: Task) => task.name }];
const zoom = ZOOM_LEVELS.map((level) => (level.name === 'week' ? { ...level, pxPerDay: 15 } : level));
/** The plan opens on its first day, on a phone too. */
const toPlan = (gantt: Engine | null) => gantt?.scrollToTime((START - 2 * 1440) as Minute);

export default function PlanGantt() {
  return (
    <Gantt<Task>
      ref={toPlan} store={store} fields={fields} calendar={calendar} scheduler={scheduler} summaryDates="rollup" columns={columns} gridWidth={184}
      rowHeight={27} zoom="week" zoomLevels={zoom} hideNonWorking barColor={color} now={() => TODAY} zone="UTC" locale="en-US" label="Plan of three projects"
    />
  );
}
