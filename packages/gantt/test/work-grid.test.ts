import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createStore } from '@flowact/data';
import { autoSchedule, minuteFromCivil, WorkCalendar, type Assignment, type DayHours, type FixedValue, type Minute, type Predecessor } from '@flowact/scheduling';
import { workGrid, type WorkPeriods, type WorkRow } from '../src/index.ts';

const hours: DayHours = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
/** Monday 2026-11-02 and the days after it, at `hour`. */
const at = (day: number, hour = 8): Minute => minuteFromCivil({ year: 2026, month: 11, day: 2 + day, hour });
const WEEK: WorkPeriods = { unit: 'day', from: at(0, 0), to: at(14, 0) };

interface Task {
  readonly id: string;
  readonly name?: string;
  readonly kind?: 'task' | 'milestone' | 'summary';
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly duration?: number;
  readonly work?: number;
  readonly fixed?: FixedValue;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly mine?: boolean;
}
const fields = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', name: 'name', predecessors: 'preds', assignments: 'team', work: 'work', fixed: 'fixed' } as const;
const people = createStore({ getId: (r: { id: string }) => r.id, records: [{ id: 'ann' }, { id: 'bob' }] });
const resources = { records: people, name: (r: { id: string }) => (r.id === 'ann' ? 'Ann' : 'Bob') };
const id = (task: string, who: string): string => JSON.stringify([task, who]);

function setup(records: readonly Task[], options: { readonly schedule?: boolean; readonly readOnly?: (r: Task) => boolean } = {}) {
  const store = createStore<Task>({ getId: (r) => r.id, records: records.map((r) => (r.start !== undefined && r.duration !== undefined ? { end: calendar.add(r.start, r.duration), ...r } : r)) });
  const scheduler = options.schedule === false ? undefined : autoSchedule(store, fields, { project: { start: at(0) }, calendar, resources });
  const work = workGrid<Task, { id: string }>({ store, fields, calendar, resources, locale: 'en-US', zone: 'UTC', ...(scheduler && { scheduler }), ...(options.readOnly && { readOnly: options.readOnly }) });
  let columns = work.columns(WEEK);
  const col = (c: number | string) => columns.find((x) => x.id === (typeof c === 'number' ? String(at(c, 0)) : c))!;
  const row = (r: string): WorkRow => work.source.get(r)!;
  return {
    store,
    work,
    row,
    col,
    show: (view: WorkPeriods) => void (columns = work.columns(view)),
    columns: () => columns,
    /** The hours of a row over the first days, as the cells hold them. */
    days: (r: string, n = 7) => Array.from({ length: n }, (_, i) => col(i).value!(row(r))),
    total: (r: string) => col('total').value!(row(r)),
    can: (r: string, c: number | string) => work.source.editable!(r) && col(c).editable!(row(r)),
    /** As the grid writes: every cell in one call. */
    type: (...cells: readonly (readonly [row: string, col: number | string, text: string])[]) =>
      work.source.transact!((d) => {
        for (const [r, c, text] of cells) d.update(r, (x) => col(c).set!(x, col(c).parse!(text, x) as number | null));
      }),
  };
}
const TEAM: readonly Assignment[] = [{ resource: 'ann' }, { resource: 'bob', units: 0.5 }];
const week = (more: Partial<Task> = {}): Task => ({ id: 'a', name: 'Draft', start: at(0), duration: 5 * 480, team: TEAM, ...more });

describe('the hours shown', () => {
  test('a task and its people, by day, with no number where the task does not work', () => {
    const g = setup([week()]);
    assert.deepEqual(g.work.source.ids(), ['a', id('a', 'ann'), id('a', 'bob')]);
    assert.deepEqual(g.days('a'), [12, 12, 12, 12, 12, null, null]);
    assert.deepEqual(g.days(id('a', 'bob')), [4, 4, 4, 4, 4, null, null]);
    assert.equal(g.total('a'), 60);
    assert.deepEqual(g.columns().slice(0, 4).map((c) => c.header), ['Task', 'Total work', 'Mon, Nov 2', 'Tue, Nov 3']);
  });

  test('by week and by month, and a summary adds up the tasks under it', () => {
    const g = setup([{ id: 's', name: 'Phase', kind: 'summary' }, week({ parent: 's', duration: 6 * 480 }), { id: 'b', name: 'Test', parent: 's', start: at(0), duration: 480, team: [{ resource: 'ann' }] }]);
    g.show({ unit: 'week', from: at(0), to: at(14, 0) });
    assert.deepEqual(g.columns().slice(2).map((c) => [c.header.replace(/\s/g, ' '), c.value!(g.row('s')), c.value!(g.row('a'))]), [['Nov 2 – 8', 68, 60], ['Nov 9 – 15', 12, 12]]);
    g.show({ unit: 'month', from: at(0), to: at(1) });
    assert.deepEqual(g.columns().slice(2).map((c) => [c.header, c.value!(g.row('s'))]), [['Nov 2026', 80]]);
    assert.equal(g.work.source.editable!('s'), false, 'a sum has nothing of its own to write');
  });
});

describe('typed hours', () => {
  test('one day of one person: the rest stays, one undo step', () => {
    const g = setup([week()]);
    g.type([id('a', 'ann'), 1, '4']);
    assert.deepEqual(g.days(id('a', 'ann')), [8, 4, 8, 8, 8, null, null]);
    assert.deepEqual(g.days(id('a', 'bob')), [4, 4, 4, 4, 4, null, null]);
    assert.equal(g.store.get('a')!.end, at(4, 17));
    assert.equal(g.store.get('a')!.work, 56 * 60, 'the work field is the sum of the cells');
    g.store.undo();
    assert.deepEqual(g.store.get('a')!.team, TEAM);
    assert.equal(g.store.canUndo, false);
  });

  test('a day of the whole task is shared as its people share it now', () => {
    const g = setup([week()]);
    g.type(['a', 2, '6']);
    assert.equal(g.days(id('a', 'ann'))[2], 4);
    assert.equal(g.days(id('a', 'bob'))[2], 2);
    g.type(['a', 2, '']);
    assert.equal(g.days('a')[2], 0);
    g.type(['a', 2, '3']);
    assert.deepEqual([g.days(id('a', 'ann'))[2], g.days(id('a', 'bob'))[2]], [2, 1], 'from nothing, by their units');
  });

  test('a total is spread over the days in the proportion they have', () => {
    const g = setup([week()]);
    g.type([id('a', 'ann'), 1, '4'], [id('a', 'ann'), 'total', '18']);
    assert.deepEqual(g.days(id('a', 'ann')), [4, 2, 4, 4, 4, null, null]);
    assert.equal(g.total('a'), 38);
    g.type(['a', 'total', '76']);
    assert.deepEqual([g.total(id('a', 'ann')), g.total(id('a', 'bob'))], [36, 40]);
    assert.equal(g.store.get('a')!.work, 76 * 60);
    assert.equal(g.store.get('a')!.duration, 5 * 480);
  });

  test('a block of days is one step, and the cells of one task build on each other', () => {
    const g = setup([week()]);
    g.type([id('a', 'ann'), 0, '1'], [id('a', 'ann'), 1, '2'], [id('a', 'bob'), 0, '3'], [id('a', 'bob'), 1, '4']);
    assert.deepEqual(g.days('a').slice(0, 3), [4, 6, 12]);
    g.store.undo();
    assert.deepEqual(g.days('a').slice(0, 3), [12, 12, 12]);
  });

  test('a week keeps the shape inside no other week, and a length is read as hours', () => {
    const g = setup([week({ duration: 10 * 480, team: [{ resource: 'ann' }] })]);
    g.show({ unit: 'week', from: at(0), to: at(14, 0) });
    g.type([id('a', 'ann'), 7, '1d 2h']);
    g.show(WEEK);
    assert.deepEqual(g.days(id('a', 'ann'), 12), [8, 8, 8, 8, 8, null, null, 2, 2, 2, 2, 2]);
  });

  test('records saved as JSON and read back hold the same hours', () => {
    const g = setup([week({ fixed: 'units', work: 60 * 60 })]);
    g.type([id('a', 'ann'), 1, '4'], [id('a', 'bob'), 8, '2.5']);
    const again = setup(JSON.parse(JSON.stringify([g.store.get('a')])) as Task[]);
    for (const row of g.work.source.ids() as string[]) assert.deepEqual([again.days(row, 10), again.total(row)], [g.days(row, 10), g.total(row)]);
    assert.deepEqual(again.store.get('a'), g.store.get('a'));
  });

  test('text that is no hours is refused with its reason', () => {
    const g = setup([week()]);
    const parse = (text: string) => g.col(0).parse!(text, g.row('a'));
    assert.equal((parse('abc') as Error).message, 'abc is not hours such as 4 or 4h 30m');
    assert.ok(parse('-4') instanceof Error && parse('1,000') instanceof Error);
    assert.deepEqual([parse('4,5'), parse('4h 30m'), parse('')], [4.5, 4.5, null]);
  });
});

describe('the schedule', () => {
  test('hours after the end make the task longer, give nobody else work, and move the successor', () => {
    const g = setup([week(), { id: 'b', name: 'Test', start: at(7), duration: 480, team: [{ resource: 'ann' }], preds: [{ source: 'a' }] }]);
    assert.equal(g.can(id('a', 'ann'), 5), false, 'a Saturday');
    assert.equal(g.can(id('a', 'ann'), 8), true);
    g.type([id('a', 'ann'), 8, '3']);
    assert.deepEqual(g.days(id('a', 'ann'), 10), [8, 8, 8, 8, 8, null, null, 0, 3, null]);
    assert.deepEqual(g.days(id('a', 'bob'), 10), [4, 4, 4, 4, 4, null, null, 0, 0, null]);
    assert.equal(g.store.get('a')!.end, at(8, 17));
    assert.equal(g.store.get('a')!.duration, 7 * 480);
    assert.equal(g.store.get('b')!.start, at(9), 'the successor follows');
    g.store.undo();
    assert.deepEqual([g.store.get('a')!.end, g.store.get('b')!.start], [at(4, 17), at(7)]);
  });

  test('nothing typed after the end changes nothing', () => {
    const g = setup([week()]);
    g.type([id('a', 'ann'), 8, '0'], [id('a', 'ann'), 9, '']);
    assert.equal(g.store.canUndo, false);
  });

  for (const fixed of ['units', 'work'] as const)
    test(`fixed ${fixed}: the typed hours and the sum win, and the end goes to where the work ends`, () => {
      const g = setup([week({ fixed, work: 60 * 60 })]);
      g.type([id('a', 'ann'), 1, '4']);
      assert.deepEqual(g.days(id('a', 'ann')), [8, 4, 8, 8, 8, null, null]);
      assert.deepEqual([g.store.get('a')!.work, g.store.get('a')!.duration], [56 * 60, 5 * 480]);
      g.type(['a', 4, '0']);
      assert.deepEqual([g.store.get('a')!.work, g.store.get('a')!.duration, g.store.get('a')!.end], [44 * 60, 4 * 480, at(3, 17)]);
      g.type([id('a', 'bob'), 4, '2']);
      assert.deepEqual([g.store.get('a')!.work, g.store.get('a')!.duration], [46 * 60, 5 * 480]);
      assert.deepEqual(g.days('a').slice(3, 5), [12, 2]);
    });

  test('fixed units: units that do not divide a day move the end by no minute', () => {
    const g = setup([week({ fixed: 'units', team: [{ resource: 'ann', units: 0.33 }, { resource: 'bob', units: 1 / 3 }] })]);
    for (const text of ['1', '2', '1.5']) g.type([id('a', 'ann'), 1, text]);
    assert.equal(g.store.get('a')!.duration, 5 * 480);
  });

  test('fixed duration: the end stays, and no cell after it takes hours', () => {
    const g = setup([week({ fixed: 'duration', work: 60 * 60 })]);
    assert.equal(g.can(id('a', 'ann'), 8), false);
    g.type([id('a', 'ann'), 4, '0'], ['a', 'total', '26']);
    assert.deepEqual([g.store.get('a')!.duration, g.store.get('a')!.work, g.total('a')], [5 * 480, 26 * 60, 26]);
  });

  test('without a schedule the end and the length are written here', () => {
    const g = setup([week()], { schedule: false });
    g.type([id('a', 'ann'), 7, '8']);
    assert.deepEqual([g.store.get('a')!.end, g.store.get('a')!.duration], [at(7, 17), 6 * 480]);
  });

  test('a locked task takes no hours, and an edit that would push one is refused whole', () => {
    const g = setup([week(), { id: 'b', name: 'Test', start: at(7), duration: 480, mine: false, team: [{ resource: 'ann' }], preds: [{ source: 'a' }] }], { readOnly: (r) => r.mine === false });
    assert.equal(g.work.source.editable!(id('b', 'ann')), false);
    assert.throws(() => g.type([id('a', 'ann'), 8, '3']), /Test is read only/);
    assert.equal(g.store.canUndo, false);
  });
});
