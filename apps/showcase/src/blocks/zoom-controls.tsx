/** Closer, further, or everything at once: the controls that stand under a plan. */
import { Gantt } from '@flowact/react';
import type { Gantt as Engine } from '@flowact/gantt';
import type { Minute } from '@flowact/scheduling';
import { Button, Slider, Stack, Text } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { at, calendar, columns, fields, makePlan, type Task } from './plan.ts';

const LEVELS = [{ value: 'day', label: 'Days' }, { value: 'week', label: 'Weeks' }, { value: 'all', label: 'Everything' }] as const;
/** How wide a day is on each level. Make the last one fit your plan. */
const ZOOMS = [{ name: 'day', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 72 }, { name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 40 }, { name: 'all', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 21 }] as const;

export default function ZoomControls() {
  const [{ store, scheduler }] = useState(makePlan);
  const [level, setLevel] = useState(1);
  const gantt = useRef<Engine>(null);
  const { value, label } = LEVELS[level]!;
  useEffect(() => gantt.current?.scrollToTime(at(1, 11, 0) as Minute), [level]);
  return (
    <Stack gap={3}>
      <div style={{ height: 360 }}><Gantt<Task> ref={gantt} store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} zoomLevels={ZOOMS} zoom={value} hideNonWorking zone="UTC" locale="en-US" label="Greenhouse retrofit" /></div>
      <Stack direction="row" gap={3} align="center" justify="end" wrap>
        <Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>You see {label.toLowerCase()}</Text>
        <Button size="sm" variant="ghost" disabled={level === 2} onPress={() => setLevel(2)}>All of it</Button>
        <Button size="sm" disabled={level === 2} onPress={() => setLevel(level + 1)}>Further</Button>
        <div style={{ inlineSize: 110 }}><Slider aria-label="How close" min={0} max={2} value={2 - level} format={(at) => LEVELS[2 - at]?.label ?? ''} onChange={(at) => setLevel(2 - at)} /></div>
        <Button size="sm" disabled={level === 0} onPress={() => setLevel(level - 1)}>Closer</Button>
      </Stack>
    </Stack>
  );
}
