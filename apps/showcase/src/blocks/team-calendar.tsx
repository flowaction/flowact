/** The week of a team, a row for each person. Drag work to another day or another person. */
import { createStore } from '@flowact/data';
import { TimelineView } from '@flowact/react';
import { useState } from 'react';
import { at, calendar, lanes, times, titleOf, wall, type Person, type Task } from './plan.ts';

/** `[what, first day of January, days, who]` */
const WORK = [['Site walk', 18, 1, 'hana'], ['Frames, west', 18, 2, 'ola'], ['Glass, bay 1', 19, 2, 'kenji'], ['Pipes', 18, 3, 'ruth'], ['Frames, east', 20, 2, 'ola'], ['Cables', 20, 1, 'ines'], ['Glass, bay 2', 21, 2, 'kenji'], ['Pump test', 21, 1, 'ruth'], ['Handover', 22, 1, 'hana'], ['Tidy up', 22, 1]] as const;
const RECORDS = WORK.map(([name, day, days, who], i): Task => ({ id: `s${i}`, name, kind: 'task', start: at(1, day, 0), end: at(1, day + days, 0), who: who ? [{ resource: who }] : [] }));
const NOW = wall(at(1, 19, 10));
const now = () => NOW;
const TEXT = { lane: 'Person', none: 'Nobody yet' };

export default function TeamCalendar() {
  const [store] = useState(() => createStore<Task>({ getId: (one) => one.id, historyLimit: 50, records: RECORDS }));
  return <div style={{ height: 300 }}><TimelineView<Task, Person> store={store} fields={times} title={titleOf} lanes={lanes} calendar={calendar} hideNonWorking undated={false} preset="week" date={NOW} now={now} zone="UTC" locale="en-US" messages={TEXT} label="Work of the team" /></div>;
}
