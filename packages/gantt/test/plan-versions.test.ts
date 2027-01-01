import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import { autoSchedule, minuteFromCivil, refuseOverlap, WorkCalendar, type Assignment, type Constraint, type DayHours, type FixedValue, type Minute, type Predecessor } from '@flowact/scheduling';
import type { TimeField } from '@flowact/time';
import { planDiff, planRestore, planSpans, planTable, type GanttFields, type PlanOptions, type PlanRestoreOptions, type PlanRestoreResult } from '../src/index.ts';

const hours: DayHours = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const D = 480;
/** Monday 2026-11-02 and the days after it, at `hour`. */
const at = (day: number, hour = 8): Minute => minuteFromCivil({ year: 2026, month: 11, day: 2 + day, hour });

interface Task {
  readonly id: string;
  readonly name?: string;
  readonly kind?: 'task' | 'milestone' | 'summary';
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly duration?: number;
  readonly progress?: number;
  readonly constraint?: Constraint;
  readonly work?: number;
  readonly fixed?: FixedValue;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly cost?: number;
  readonly notes?: number;
  readonly locked?: boolean;
  readonly began?: Minute;
  readonly left?: number;
}
const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', name: 'name', progress: 'progress', constraint: 'constraint', predecessors: 'preds', assignments: 'team', work: 'work', fixed: 'fixed', actualStart: 'began', remaining: 'left' };
const crew = (ids: readonly string[] = ['ann', 'bob']) => ({ records: createStore({ getId: (r: { id: string }) => r.id, records: ids.map((id) => ({ id })) }), name: (r: { id: string }) => r.id[0]!.toUpperCase() + r.id.slice(1) });
const options: PlanOptions<Task, { id: string }> = { fields, getId: (r) => r.id, calendar, resources: crew(), zone: 'UTC', locale: 'en-US', columns: [{ id: 'cost', header: 'Cost', value: (r) => r.cost ?? null, format: (v) => `$${v}` }] };
const task = (id: string, day: number, days: number, more: Partial<Task> = {}): Task => ({ id, name: id.toUpperCase(), start: at(day), end: calendar.add(at(day), days * D), duration: days * D, ...more });
/** A version as an app reads it back from where it kept it. */
const json = (list: readonly Task[]): Task[] => JSON.parse(JSON.stringify(list)) as Task[];

const PLAN: readonly Task[] = [
  { id: 's', name: 'Build', kind: 'summary', start: at(0), end: at(4, 17) },
  task('a', 0, 2, { parent: 's', team: [{ resource: 'ann' }] }),
  task('b', 2, 2, { parent: 's', preds: [{ source: 'a' }], progress: 0.25 }),
  task('c', 4, 1, { parent: 's', preds: [{ source: 'b' }] }),
];
function open(records: readonly Task[] = PLAN, schedule = true) {
  const store = createStore<Task>({ getId: (r) => r.id, records });
  const auto = schedule ? autoSchedule(store, fields, { project: { start: at(0) }, calendar, resources: options.resources! }) : undefined;
  return { store, auto, list: () => store.ids().map((id) => store.get(id)!), restore: (version: readonly Task[], more: PlanRestoreOptions<Task> = {}, base = options) => planRestore(store, version, { ...base, ...more }) };
}
const ok = (r: PlanRestoreResult) => (assert.ok(r.ok, r.text), r);
const why = (r: PlanRestoreResult) => ok(r).left.map(({ text: _, ...x }) => x);

describe('planDiff', () => {
  const short = (before: readonly Task[], after: readonly Task[]) => planDiff(before, after, options).map((c) => [c.id, c.kind, ...c.fields.map((f) => f.field)]);

  test('a version read back from JSON is the plan it was kept from, and a field nobody mapped says nothing', () => {
    assert.deepEqual(planDiff(json(PLAN), PLAN, options), []);
    assert.deepEqual(short(PLAN, PLAN.map((r) => ({ ...r, notes: 3, constraint: undefined }) as unknown as Task)), []);
    // The values a field leaves out are the ones it says.
    assert.deepEqual(short(PLAN, PLAN.map((r) => ({ ...r, ...(r.preds && { preds: [{ ...r.preds[0]!, type: 'FS' as const, lag: 0 }] }), ...(r.team && { team: [{ resource: 'ann', units: 1 }] }), ...(r.id === 'a' && { constraint: { type: 'ASAP' as const } }) }))), []);
  });

  test('added, removed, moved and changed tasks, the removed one where it was', () => {
    const now = [PLAN[0]!, { ...PLAN[1]!, name: 'Draft' }, { ...PLAN[3]!, start: at(7), end: at(7, 17) }, task('d', 8, 1)];
    const changes = planDiff(PLAN, now, options);
    assert.deepEqual(changes.map((c) => [c.id, c.kind]), [['a', 'changed'], ['b', 'removed'], ['c', 'moved'], ['d', 'added']]);
    assert.deepEqual(changes[0]!.fields, [{ field: 'name', before: 'A', after: 'Draft' }]);
    assert.deepEqual([changes[2]!.from?.start, changes[2]!.to?.start], [at(4), at(7)]);
    assert.equal(changes[1]!.before, PLAN[2]);
    assert.equal(changes[3]!.before, undefined);
  });

  test('each link and each resource is a change of its own, and so is a value of the app', () => {
    const was = [task('a', 0, 2, { preds: [{ source: 'x' }, { source: 'y' }], team: [{ resource: 'ann' }, { resource: 'bob' }] })];
    const now = [task('a', 0, 2, { preds: [{ source: 'y', type: 'SS' }, { source: 'z' }], team: [{ resource: 'ann', units: 0.5 }], cost: 5 })];
    assert.deepEqual(planDiff(was, now, options)[0]!.fields, [
      { field: 'predecessors', before: { source: 'x' } },
      { field: 'predecessors', before: { source: 'y' }, after: { source: 'y', type: 'SS' } },
      { field: 'predecessors', after: { source: 'z' } },
      { field: 'assignments', before: { resource: 'ann' }, after: { resource: 'ann', units: 0.5 } },
      { field: 'assignments', before: { resource: 'bob' } },
      { field: 'cost', after: 5 },
    ]);
  });
});

describe('planTable', () => {
  test('a row for each task over a row for each value, in words', () => {
    const now = PLAN.map((r) => (r.id === 'b' ? { ...r, end: at(4, 17), duration: 3 * D, progress: 0.5, preds: [], constraint: { type: 'SNET', date: at(2) } as const } : r.id === 'a' ? { ...r, team: [{ resource: 'bob', units: 0.5 }] } : r));
    const { rows, source, columns } = planTable(PLAN, now, options);
    const plain = (t: string) => t.replace(/[\u2009\u202f\u00a0]/g, ' ');
    assert.deepEqual(
      rows.map((r) => [r.parent ? '  ' + r.name : r.name, columns[1]!.value!(r), plain(r.before), plain(r.after)]),
      [
        ['A', 'Changed', '', ''],
        ['  Resource', 'Removed', 'Ann', ''],
        ['  Resource', 'Added', '', 'Bob 50%'],
        ['B', 'Moved', 'Nov 4, 8:00 AM – Nov 5, 5:00 PM', 'Nov 4, 8:00 AM – Nov 6, 5:00 PM'],
        ['  Duration', 'Changed', '2d', '3d'],
        ['  Progress', 'Changed', '25%', '50%'],
        ['  Constraint', 'Added', '', 'start no earlier than Nov 4, 8:00 AM'],
        ['  Predecessor', 'Removed', 'A', ''],
      ],
    );
    assert.deepEqual(source.ids().map((id) => source.get(id)), rows);
    assert.equal(source.transact, undefined);
  });

  test('a removed link still names its task, a value of the app takes its own words, and hours that moved are said', () => {
    const now = [task('b', 2, 2, { cost: 7, team: [{ resource: 'ann', phases: [{ duration: D, units: 0.5 }] }] })];
    const { rows } = planTable([task('a', 0, 2, { name: 'Dig' }), task('b', 2, 2, { cost: 5, preds: [{ source: 'a', lag: D }], team: [{ resource: 'ann' }] })], now, options);
    assert.deepEqual(rows.slice(1).map((r) => [r.name, r.before, r.after]), [['B', '', ''], ['Predecessor', 'DigFS+1d', ''], ['Resource', 'Ann, 2d', 'Ann, 1d 4h'], ['Cost', '$5', '$7']]);
  });

  test('dates carry a year where the plan is in more than one, and a plan of days says the last day of a task', () => {
    const plain = (t: string) => t.replace(/[\u2009\u202f\u00a0]/g, ' ');
    const later = (at(0) + 60 * 1440) as Minute;
    const next = [task('a', 0, 1, { start: later, end: calendar.add(later, D) })];
    assert.deepEqual(planTable([task('a', 0, 1)], next, options).rows.map((r) => plain(r.after)), ['Jan 1, 2027, 8:00 AM – 5:00 PM']);
    type Day = { id: string; from: string; to: string };
    const day = (key: 'from' | 'to'): TimeField<Day> => ({ read: (r) => ({ wall: Date.parse(r[key]) as never, dateOnly: true }), write: (r) => r });
    const days = planTable<Day>([{ id: 'a', from: '2026-11-02', to: '2026-11-03' }], [{ id: 'a', from: '2026-11-02', to: '2026-11-06' }], { fields: { start: day('from'), end: day('to') }, getId: (r) => r.id, calendar, zone: 'UTC', locale: 'en-US' });
    assert.deepEqual(days.rows.map((r) => [plain(r.before), plain(r.after)]), [['Nov 2 – 3', 'Nov 2 – 6']]);
  });
});

test('planSpans: the dates the Gantt draws, an end counted from a length where there is none', () => {
  assert.deepEqual(planSpans([{ id: 'a', start: at(4), duration: 2 * D }], options).get('a'), { kind: 'task', start: at(4), end: at(7, 17) });
});

describe('planRestore', () => {
  test('all of a version is the plan it was, through the schedule, in one undo step', () => {
    const { store, list, restore } = open();
    const version = json(PLAN);
    store.transact((d) => d.update('a', { duration: 4 * D }));
    store.transact((d) => d.remove('c'));
    store.transact((d) => d.add(task('d', 9, 1, { parent: 's' })));
    store.transact((d) => d.update('b', { name: 'Other', preds: [] }));
    const before = list();
    const version0 = store.version;
    const r = ok(restore(version));
    assert.deepEqual(json(list()), version);
    assert.deepEqual([r.restored.toSorted(), r.moved, r.left], [['a', 'b', 'c', 'd', 's'], [], []]);
    assert.equal(r.text, 'Put back 5 tasks');
    assert.equal(store.version, version0 + 1);
    store.undo();
    assert.deepEqual(list(), before);
  });

  test('chosen tasks alone: what follows them moves, the rest stays, and one added since goes', () => {
    const { store, restore } = open();
    store.transact((d) => d.update('a', { duration: 4 * D }));
    store.transact((d) => d.update('b', { name: 'Other' }));
    store.transact((d) => d.add(task('d', 1, 1)));
    const r = ok(restore(PLAN, { ids: ['a', 'd'] }));
    assert.equal(store.get('a')!.duration, 2 * D);
    assert.equal(store.get('b')!.name, 'Other');
    assert.equal(store.has('d'), false);
    assert.deepEqual(r.restored.toSorted(), ['a', 'd']);
    assert.deepEqual(r.left, []);
    assert.deepEqual(ok(restore(PLAN, { ids: ['a', 'nobody'] })), { ok: true, restored: [], moved: [], left: [], text: 'Nothing was put back' });
  });

  test('the schedule keeps a task after the one it waits for, and the result says so', () => {
    const { store, restore } = open();
    store.transact((d) => d.update('a', { duration: 4 * D }));
    const r = ok(restore(PLAN, { ids: ['b'] }));
    assert.equal(store.get('b')!.start, at(4));
    assert.deepEqual(r.left, [{ task: 'b', kind: 'schedule', fields: ['dates'], text: 'B: the automatic schedule gave other values: Dates' }]);
  });

  test('what is gone is left out and named: a link, a resource, a summary', () => {
    const { store, restore } = open();
    store.transact((d) => d.update('c', { parent: undefined } as unknown as Partial<Task>));
    for (const id of ['a', 'b', 's']) store.transact((d) => d.remove(id));
    const r = ok(restore([...PLAN.slice(0, 2), { ...PLAN[2]!, team: [{ resource: 'eve' }] }, PLAN[3]!], { ids: ['b'] }));
    assert.deepEqual(r.left.map((l) => l.text), ['B: no link from A, which is gone', 'B: no summary task, because Build is gone', 'B: not assigned to eve, who is gone']);
    assert.deepEqual([store.get('b')!.preds, store.get('b')!.parent, store.get('b')!.team], [[], undefined, []]);
    // Its place among the others is the one it had.
    assert.deepEqual(store.ids(), ['b', 'c']);
  });

  test('a link to a task the app never loaded is kept, and a removed task leaves no link to itself', () => {
    const away = open([task('a', 0, 1)]);
    assert.deepEqual(why(away.restore([task('a', 0, 1, { preds: [{ source: 'elsewhere' }] })])), []);
    assert.deepEqual(away.store.get('a')!.preds, [{ source: 'elsewhere' }]);
    const { store, restore } = open([...PLAN, task('d', 8, 1)]);
    store.transact((d) => d.update('c', { preds: [{ source: 'b' }, { source: 'd' }] }));
    const r = ok(restore(PLAN, { ids: ['d'] }));
    assert.deepEqual(store.get('c')!.preds, [{ source: 'b' }]);
    assert.deepEqual([r.restored, r.moved], [['d'], ['c']]);
  });

  test('a summary with tasks that stay is not removed, and none goes under its own subtask', () => {
    const { store, restore } = open([...PLAN, { id: 'n', name: 'New', kind: 'summary' }, task('e', 8, 1, { parent: 'n' })]);
    assert.deepEqual(why(restore(PLAN, { ids: ['n'] })), [{ task: 'n', kind: 'children' }]);
    assert.deepEqual(why(restore(PLAN, { ids: ['n', 'e'] })), []);
    assert.equal(store.has('n'), false);
    const turned = open([{ id: 'p', name: 'P', kind: 'summary' }, { id: 'q', name: 'Q', kind: 'summary', parent: 'p' }, task('x', 0, 1, { parent: 'q' })]);
    const other: Task[] = [{ id: 'p', name: 'P', kind: 'summary', parent: 'q' }, { id: 'q', name: 'Q', kind: 'summary' }, task('x', 0, 1, { parent: 'p' })];
    assert.deepEqual(why(turned.restore(other, { ids: ['p'] })), [{ task: 'p', kind: 'loop', parent: 'q' }]);
    assert.deepEqual(why(turned.restore(other)), []);
    assert.deepEqual(['p', 'q', 'x'].map((id) => turned.store.get(id)!.parent), ['q', undefined, 'p']);
  });

  test('locked tasks stay, and a restore that would move one is refused whole', () => {
    const { store, list, restore } = open(PLAN.map((r) => (r.id === 'c' ? { ...r, locked: true } : r)));
    store.transact((d) => d.update('a', { duration: 4 * D }));
    const readOnly = (r: Task) => r.locked === true;
    assert.deepEqual(why(restore(PLAN.map((r) => ({ ...r, name: 'N' })), { ids: ['c'], readOnly })), [{ task: 'c', kind: 'locked' }]);
    const before = list();
    const late = [{ ...PLAN[1]!, duration: 6 * D, end: at(7, 17) }];
    const r = restore(late, { ids: ['a'], readOnly });
    assert.deepEqual(r, { ok: false, refusal: { kind: 'locked', task: 'c' }, text: 'C is read only' });
    assert.deepEqual(list(), before);
    assert.ok(restore(late, { ids: ['a'] }).ok, 'the hook is gone with the call');
  });

  test('a refused schedule writes nothing and says why', () => {
    const { store, list, restore } = open([task('a', 0, 1, { preds: [{ source: 'b' }] }), task('b', 0, 1)]);
    store.transact((d) => d.update('a', { start: at(1) }));
    const before = list();
    const r = restore([task('a', 0, 1), task('b', 1, 1, { preds: [{ source: 'a' }] })], { ids: ['b'] });
    assert.equal(r.ok, false);
    assert.match(r.text, /^Not saved: dependency cycle/);
    assert.deepEqual(list(), before);

    const full = open([task('a', 0, 1, { team: [{ resource: 'ann' }] }), task('b', 1, 1, { team: [{ resource: 'ann' }] })], false);
    refuseOverlap(full.store, { resources: options.resources!, span: (r) => ({ start: r.start!, end: r.end! }), assignments: 'team' });
    const over = full.restore([task('b', 0, 1, { team: [{ resource: 'ann' }] })], { ids: ['b'] });
    assert.equal(!over.ok && over.refusal.kind, 'overlap');
  });

  test('a started task keeps the work it has left in step, and the result says where that is another value', () => {
    const { store, restore } = open([task('a', 0, 5, { began: at(0), left: 3 * D })]);
    const version = json([store.get('a')!]);
    store.transact((d) => d.update('a', { duration: 7 * D }));
    assert.equal(store.get('a')!.left, 5 * D);
    assert.deepEqual(why(restore(version)), []);
    assert.deepEqual(json([store.get('a')!]), version);
  });

  test('merge keeps what is no part of the plan', () => {
    const { store, restore } = open([task('a', 0, 1, { notes: 4, name: 'New' })]);
    ok(restore([task('a', 0, 1, { notes: 1 })], { merge: (kept, now) => ({ ...kept, notes: now.notes! }) }));
    assert.deepEqual([store.get('a')!.notes, store.get('a')!.name], [4, 'A']);
  });

  for (const fixed of [undefined, 'duration', 'units', 'work'] as const)
    test(`random edits of a plan with ${fixed ?? 'no'} fixed values: the version comes back as it was, or the result says what did not`, () => {
      let seed = 7;
      const random = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 8) % n;
      let exact = 0;
      for (let round = 0; round < 60; round++) {
        const ids = Array.from({ length: 8 }, (_, i) => `t${i}`);
        const empty = open([]);
        empty.store.transact((d) =>
          ids.forEach((id, i) => {
            const days = 1 + random(4);
            const team = random(2) ? [{ resource: 'ann', units: 1 }] : [];
            d.add(task(id, random(6), days, { team, ...(fixed && { fixed }), work: team.length * days * D, ...(i > 2 && random(2) && { preds: [{ source: `t${random(i)}` }] }) }));
          }),
        );
        const version = json(empty.list());
        for (let k = 0; k < 6; k++) {
          const id = `t${random(8)}`;
          if (!empty.store.has(id)) continue;
          try {
            empty.store.transact((d) => {
              const what = random(5);
              if (what === 0) d.update(id, { duration: (1 + random(6)) * D });
              else if (what === 1) d.update(id, { start: at(random(5)) });
              else if (what === 2) d.update(id, { team: [{ resource: 'bob', units: 0.5 }] });
              else if (what === 3) d.remove(id);
              else d.update(id, { preds: [{ source: `t${random(8)}` }] });
            });
          } catch {
            /* A refused edit is none. */
          }
        }
        const r = ok(empty.restore(version));
        const differ = new Set<Id>(planDiff(version, empty.list(), options).map((c) => c.id));
        assert.deepEqual(new Set(r.left.map((l) => l.task)), differ, JSON.stringify(r.left));
        if (differ.size === 0) exact++;
      }
      assert.equal(exact, 60);
    });
});
