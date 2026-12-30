/** The day of one person: habits to tick, a ring for each goal, the hours of the day, and half a year of runs. */
import { bar, plotAnimation, plotTooltip, radialBar } from '@flowact/chart';
import { Chart, Plot, Scheduler } from '@flowact/react';
import { createStore } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { isoDate, keyField } from '@flowact/time';
import { Button, Checkbox, Heading, Rating, Stack, Text, toast } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { eventFields, eventWriter, type Booked } from '../../../demo/src/screens/events.ts';

const HABITS = [
  { id: 'walk', text: 'Walk for half an hour', goal: 'Move', worth: 35 }, { id: 'stairs', text: 'Take the stairs', goal: 'Move', worth: 15 }, { id: 'run', text: 'Run around the lake', goal: 'Move', worth: 50 },
  { id: 'water', text: 'Drink eight glasses', goal: 'Care', worth: 40 }, { id: 'greens', text: 'Eat something green', goal: 'Care', worth: 30 }, { id: 'early', text: 'Be in bed by eleven', goal: 'Care', worth: 30 },
  { id: 'read', text: 'Read twenty pages', goal: 'Mind', worth: 60 }, { id: 'call', text: 'Call somebody you miss', goal: 'Mind', worth: 40 },
] as const;
const GOALS = ['Move', 'Care', 'Mind'] as const;
const RINGS = [radialBar<{ goal: string; done: number }>({ value: 'done', label: 'Done', color: 'var(--fs-primary)', cornerRadius: 8, format: (share) => `${share}%` })];
const ROTATION = [{ scale: 'linear' as const, min: 0, max: 100, tickInterval: 100, position: 'none' as const }];
const RADIUS = [{ field: 'goal' as const, scale: 'band' as const, inner: 0.34, reverse: true }];
const SLEEP = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({ day, hours: [7.2, 6.4, 7.8, 6.9, 7.4, 8.6, 8.1][i]! }));
const NIGHTS = [bar<(typeof SLEEP)[number]>({ value: 'hours', label: 'Hours', color: 'var(--fs-primary)', radius: 6, labels: 'value' })];
const DAY_X = [{ field: 'day' as const }];
const NIGHT_Y = [{ position: 'none' as const, max: 10 }];
const PLAY = { animation: plotAnimation(), tooltip: plotTooltip() };
const RUNS = Array.from({ length: 182 }, (_, i) => ({ on: new Date(Date.UTC(2026, 7, 14 + i)).toISOString().slice(0, 10), km: (i * 37) % 11 < 4 ? 0 : Math.round(3 + (i / 182) * 9 + ((i * 53) % 7)) })).filter((run) => run.km);
const HALF = { kind: 'records', records: RUNS, time: keyField<(typeof RUNS)[number]>('on', isoDate), shape: 'calendar', amount: (run: (typeof RUNS)[number]) => run.km } as const;
const at = (hour: number) => Date.UTC(2027, 1, 11, 0, hour * 60) as WallTime;
const day = createStore<Booked>({ getId: (one) => one.id, records: ([['Breakfast with Mina', 8, 9], ['Write the talk', 9.5, 12], ['Lunch in the park', 12.5, 13.5], ['Dentist', 15, 15.75], ['Run around the lake', 17.5, 18.5], ['Cook for four', 19, 20.5]] as const).map(([title, from, to]) => ({ id: title, title, start: at(from), end: at(to) })) });
const WRITER = eventWriter<Booked>();
const now = () => at(14.2);

export function Today() {
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(['walk', 'stairs', 'water', 'read']));
  const [mood, setMood] = useState<number | null>(4);
  const rings = useMemo(() => GOALS.map((goal) => ({ goal, done: HABITS.filter((one) => one.goal === goal && done.has(one.id)).reduce((sum, one) => sum + one.worth, 0) })), [done]);
  const tick = (id: string, on: boolean) => {
    const next = new Set(done);
    if (on) next.add(id);
    else next.delete(id);
    setDone(next);
    if (next.size === HABITS.length) toast.success('Everything is done. Rest well.');
  };
  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack gap={1}><Heading as="h1" size={1}>Thursday</Heading><Text tone="muted">{`${done.size} of ${HABITS.length} done, and the sun sets at 17:52`}</Text></Stack>
        <Stack direction="row" gap={3} align="center"><Text>How is it going?</Text><Rating aria-label="Mood" value={mood} onChange={setMood} /></Stack>
      </Stack>
      <div className="today">
        <section className="today-rings"><Plot dataset={rings} label="Three goals of the day" rotation={ROTATION} radius={RADIUS} series={RINGS} legend={false} {...PLAY} /></section>
        <section className="today-list">
          {GOALS.map((goal) => (
            <Stack key={goal} gap={2}>
              <Heading as="h2" size={4}>{goal}</Heading>
              {HABITS.filter((one) => one.goal === goal).map((one) => <Checkbox key={one.id} label={one.text} checked={done.has(one.id)} onChange={(on) => tick(one.id, on === true)} />)}
            </Stack>
          ))}
          <Button onPress={() => setDone(new Set())}>Start over</Button>
        </section>
        <section className="today-day"><Scheduler<Booked> store={day} fields={eventFields} writer={WRITER} title={(one) => one.title} view="day" date={at(0)} now={now} hours={{ from: 7, to: 21 }} toolbar={false} zone="UTC" locale="en-US" hourCycle="h23" label="The hours of the day" /></section>
        <section className="today-sleep"><Heading as="h2" size={4}>Hours of sleep</Heading><Plot dataset={SLEEP} label="Hours of sleep by night" x={DAY_X} y={NIGHT_Y} series={NIGHTS} legend={false} {...PLAY} /></section>
        <section className="today-runs"><Heading as="h2" size={4}>Runs in half a year</Heading><Chart label="Kilometers run on each day" data={HALF} zone="UTC" locale="en-US" weekStart={1} /></section>
      </div>
    </>
  );
}
