// The table a server writes for a Gantt: the task tree with each task's dates, up to the limit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { isoDate, keyField } from '@flowact/time';
import { WorkCalendar, minuteFromCivil, type DayHours, type Minute } from '@flowact/scheduling';
import { ganttFirstView, type GanttOptions } from '../src/index.ts';

interface Task {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly team?: string;
  readonly kind?: 'summary';
}
const at = (day: number): Minute => minuteFromCivil({ year: 2026, month: 3, day, hour: 9 });
const store = createStore<Task>({
  getId: (t) => t.id,
  records: [
    { id: 'p', name: 'Phase', kind: 'summary' },
    { id: 'a', name: 'Dig', parent: 'p', start: at(2), end: at(3), team: 'A' },
    { id: 'b', name: 'Pour <b>', parent: 'p', start: at(4), end: at(6), team: 'B' },
  ],
});
const all: DayHours = [[0, 1440]];
const options: GanttOptions<Task> = {
  store,
  fields: { kind: 'kind', parent: 'parent', start: 'start', end: 'end' } as GanttOptions<Task>['fields'],
  calendar: new WorkCalendar({ week: Array<DayHours>(7).fill(all) }),
  columns: [{ id: 'name', header: 'Task', value: (t) => t.name }],
};
const cells = (html: string): string[][] => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => c[1]!.replace(/<[^>]*>/g, '')));

test('each task has its dates, a summary those of its tasks', () => {
  assert.deepEqual(cells(ganttFirstView(options)), [
    ['Task', 'Timeline'],
    ['Phase', '2026-03-02 09:00 to 2026-03-06 09:00'],
    ['Dig', '2026-03-02 09:00 to 2026-03-03 09:00'],
    ['Pour &lt;b&gt;', '2026-03-04 09:00 to 2026-03-06 09:00'],
  ]);
});

test('collapsed tasks, groups, and the limit are those of the Gantt', () => {
  assert.deepEqual(cells(ganttFirstView({ ...options, collapsed: { ids: ['p'] } })).map((r) => r[0]), ['Task', 'Phase']);
  assert.deepEqual(cells(ganttFirstView(options, { rows: 1 })).at(-1), ['+2']);
  const groups = cells(ganttFirstView({ ...options, fields: { start: 'start', end: 'end' } as GanttOptions<Task>['fields'], groupBy: [{ value: (t) => t.team ?? null }] }));
  assert.ok(groups.some((r) => r.length === 1 && r[0]!.startsWith('A') && r[0]!.endsWith('2026-03-02 09:00 to 2026-03-03 09:00')), JSON.stringify(groups));
});

test('no cell covers another, as in the task list', () => {
  const columns = options.columns.map((c, d) => (d ? c : { ...c, colSpan: () => 2 }));
  assert.equal(ganttFirstView({ ...options, columns }), ganttFirstView(options));
});

test('dates without a time name the last day, as the bars of the Gantt do', () => {
  const day = (id: string, start?: string, end?: string) => ({ id, name: id, parent: id === 'p' ? undefined : 'p', kind: id === 'p' ? 'summary' : id === 'm' ? 'milestone' : 'task', start, end });
  const dated = createStore({ getId: (t: ReturnType<typeof day>) => t.id, records: [day('p'), day('a', '2027-01-04', '2027-01-05'), day('m', '2027-01-06'), day('e', undefined, '2027-01-04')] });
  const html = (groupBy: boolean) =>
    cells(
      ganttFirstView({
        store: dated,
        fields: { kind: 'kind', ...(!groupBy && { parent: 'parent' }), start: keyField('start', isoDate), end: keyField('end', isoDate) } as unknown as GanttOptions<ReturnType<typeof day>>['fields'],
        calendar: options.calendar,
        columns: [{ id: 'name', header: 'Task', value: (t) => t.name }],
        ...(groupBy && { groupBy: [{ value: () => 'All' }] }),
      }),
    );
  assert.deepEqual(html(false).slice(2), [
    ['a', '2027-01-04 to 2027-01-05'],
    ['m', '2027-01-06'],
    ['e', '2027-01-04'],
  ]);
  assert.match(html(false)[1]![1]!, /^2027-01-04 to 2027-01-0\d$/);
  assert.match(html(true)[1]![0]!, /2027-01-04 to 2027-01-06$/, 'a group too, its last day the one of the milestone');
});
