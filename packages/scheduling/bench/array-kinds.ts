// Checks that edits, and their rollback, leave the engine's placement arrays as small-integer arrays, as a full pass
// makes them. When rollback wrote doubles back, or an edit's kept or fixed start was read from a double array, V8
// turned them into double arrays, the placement code shared with schedule() saw two array kinds, and the full pass ran
// slower in a process that also edits (see full-pass-ab.ts).
//   node --allow-natives-syntax packages/scheduling/bench/array-kinds.ts
import assert from 'node:assert/strict';
import { asMinute, minuteFromCivil, WorkCalendar, type DayHours, type ScheduleTask } from '@flowact/scheduling';
import { Engine } from '../src/schedule.ts';

const nineToFive: DayHours = [[540, 1020]];
const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []] });
const start = minuteFromCivil({ year: 2026, month: 1, day: 5, hour: 9 });
const tasks: ScheduleTask<string>[] = [
  { id: 's', kind: 'summary' as const },
  ...Array.from({ length: 50 }, (_, i) => ({ id: `t${i}`, kind: 'task' as const, duration: 120, parent: 's', ...(i % 5 === 4 && { constraint: { type: 'ALAP' as const } }) })),
];
const links = Array.from({ length: 49 }, (_, i) => ({ id: `l${i}`, source: `t${i}`, target: `t${i + 1}`, type: 'FS' as const }));
const kind = new Function('a', "return %HasSmiElements(a) ? 'small integers' : %HasDoubleElements(a) ? 'doubles' : 'other'") as (a: unknown) => string;
const kinds = (e: Engine<string, string>) => {
  const { first, last } = (e as unknown as { s: { first: Record<string, unknown>; last: Record<string, unknown> } }).s;
  return Object.fromEntries(['q', 'start', 'end', 'srcStart', 'cause', 'limSC', 'limEC'].flatMap((f) => [[`first.${f}`, kind(first[f])], [`last.${f}`, kind(last[f])]]));
};
const engine = new Engine({ project: { start }, calendar, tasks, links }, true);
const fresh = kinds(engine);
for (let k = 0; k < 2000; k++) {
  engine.begin();
  const at = asMinute(start + (k % 7) * 1440);
  engine.update([{ ...tasks[1]!, ...(k % 2 ? { fixedStart: at } : { start: at }) }]);
  engine.rollback();
}
assert.deepEqual(kinds(engine), fresh, 'edits and rollback keep the array kinds of a full pass');
console.log('placement arrays after 2000 rollbacks:', [...new Set(Object.values(fresh))].join(', '));
