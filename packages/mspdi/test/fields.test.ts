// The field accessors over the contract fixtures (fixtures/contracts/mspdi).
// The expected table is written by hand from the fixture XML and the contract's fixture table, not read back through
// the adapter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mspdiFields, mspdiText, readMspdi, type MspdiFields, type MspdiTask } from '@flowact/mspdi';
import { asMinute, type Constraint, type Predecessor, type TaskFieldMap } from '@flowact/scheduling';
import { AmbiguousTimeError, type TimeValue, type WallTime } from '@flowact/time';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const read = (file: string) => readMspdi(readFileSync(new URL(file, dir), 'utf8'));

const iso = (v: TimeValue | null | undefined) => (v ? new Date(v.wall).toISOString().slice(0, 16) : v);
const at = (text: string): TimeValue => ({ wall: Date.parse(`${text}Z`) as WallTime, dateOnly: false });
const constraintText = (c: Constraint | undefined) => c && ('date' in c ? `${c.type} ${new Date(c.date * 60_000).toISOString().slice(0, 16)}` : c.type);

type Row = {
  name?: string;
  start: string | null;
  end: string | null;
  duration: number | null | undefined;
  /** Set where the task's DurationFormat is an elapsed one, so its duration counts clock minutes. */
  unit?: 'elapsed';
  kind?: 'summary' | 'milestone';
  parent?: string;
  constraint?: string;
  calendar?: string;
  predecessors?: Predecessor[];
  assignments?: { resource: string; units?: number }[];
  segments?: [string, string][];
  progress?: number;
};

const H = 60;
const FIXTURES: Record<string, Record<string, Row>> = {
  'empty.xml': {},
  'hierarchy.xml': {
    0: { name: 'Hierarchy contract', start: '2026-11-02T08:00', end: '2026-11-11T17:00', duration: 64 * H, kind: 'summary' },
    1: { name: 'Design', start: '2026-11-02T08:00', end: '2026-11-05T17:00', duration: 32 * H, kind: 'summary', parent: '0' },
    2: { name: 'Draft spec', start: '2026-11-02T08:00', end: '2026-11-03T17:00', duration: 16 * H, parent: '1' },
    5: { name: 'Review spec', start: '2026-11-04T08:00', end: '2026-11-04T17:00', duration: 8 * H, parent: '1', predecessors: [{ source: '2', type: 'FS' }] },
    3: { name: 'Sign-off & freeze', start: '2026-11-05T17:00', end: '2026-11-05T17:00', duration: 0, kind: 'milestone', parent: '1', predecessors: [{ source: '5', type: 'FF', lag: 8 * H }] },
    4: { name: 'Build', start: '2026-11-03T08:00', end: '2026-11-11T17:00', duration: 56 * H, kind: 'summary', parent: '0' },
    6: { name: 'Prepare environment', start: '2026-11-03T08:00', end: '2026-11-04T17:00', duration: 16 * H, parent: '4', predecessors: [{ source: '2', type: 'SS', lag: 8 * H }] },
    7: { name: 'Implement', start: '2026-11-04T13:00', end: '2026-11-11T17:00', duration: 44 * H, kind: 'summary', parent: '4' },
    8: { name: 'Code', start: '2026-11-04T13:00', end: '2026-11-10T12:00', duration: 32 * H, parent: '7', predecessors: [{ source: '6', type: 'FS', lag: -4 * H }] },
    // DurationFormat 5 (work hours) counts work minutes too; the elapsed-day lag (LagFormat 8) is one clock day.
    9: { name: 'Test', start: '2026-11-11T13:00', end: '2026-11-11T17:00', duration: 4 * H, parent: '7', predecessors: [{ source: '8', type: 'FS', lag: 24 * 60, lagUnit: 'elapsed' }] },
    // The cross-project link to UID 42 is no predecessor.
    10: { name: 'Handover notes', start: '2026-11-05T08:00', end: '2026-11-05T17:00', duration: 8 * H, parent: '4', predecessors: [{ source: '3', type: 'SF' }] },
  },
  'constraints.xml': {
    1: { name: 'As soon as possible', start: '2026-11-02T08:00', end: '2026-11-02T17:00', duration: 8 * H, constraint: 'ASAP' },
    2: { name: 'As late as possible', start: '2026-11-05T08:00', end: '2026-11-05T17:00', duration: 8 * H, constraint: 'ALAP' },
    3: { name: 'Must start on', start: '2026-11-03T08:00', end: '2026-11-03T17:00', duration: 8 * H, constraint: 'MSO 2026-11-03T08:00' },
    4: { name: 'Must finish on', start: '2026-11-04T08:00', end: '2026-11-04T17:00', duration: 8 * H, constraint: 'MFO 2026-11-04T17:00' },
    5: { name: 'Start no earlier than', start: '2026-11-03T13:00', end: '2026-11-04T12:00', duration: 8 * H, constraint: 'SNET 2026-11-03T13:00' },
    6: { name: 'Start no later than', start: '2026-11-02T08:00', end: '2026-11-02T17:00', duration: 8 * H, constraint: 'SNLT 2026-11-05T08:00' },
    7: { name: 'Finish no earlier than', start: '2026-11-05T08:00', end: '2026-11-05T17:00', duration: 8 * H, constraint: 'FNET 2026-11-05T17:00' },
    8: { name: 'Finish no later than', start: '2026-11-02T08:00', end: '2026-11-02T17:00', duration: 8 * H, constraint: 'FNLT 2026-11-06T17:00' },
  },
  'calendar.xml': {
    1: { name: 'Across the holiday', start: '2026-11-25T08:00', end: '2026-11-30T17:00', duration: 16 * H },
    2: { name: 'Through the half day and Saturday', start: '2026-11-06T08:00', end: '2026-11-09T12:00', duration: 12 * H },
    3: { name: 'On the task calendar', start: '2026-11-03T08:00', end: '2026-11-05T17:00', duration: 16 * H, calendar: '2' },
  },
  // Elapsed durations (DurationFormat 6) are clock minutes, not work minutes: each is the wall clock from start to
  // finish, which a zone with a DST change makes an hour longer or shorter in real time. Floating, the gap and
  // repeated hours read as written.
  'dst.xml': {
    1: { name: 'Berlin spring overnight', start: '2026-03-28T20:00', end: '2026-03-29T20:00', duration: 24 * H, unit: 'elapsed' },
    2: { name: 'Berlin gap start', start: '2026-03-29T02:30', end: '2026-03-29T04:30', duration: 2 * H, unit: 'elapsed' },
    3: { name: 'Berlin autumn overnight', start: '2026-10-24T20:00', end: '2026-10-25T20:00', duration: 24 * H, unit: 'elapsed' },
    4: { name: 'Berlin repeated hour', start: '2026-10-25T02:30', end: '2026-10-25T03:30', duration: 1 * H, unit: 'elapsed' },
    5: { name: 'New York spring early', start: '2026-03-08T01:00', end: '2026-03-08T04:00', duration: 3 * H, unit: 'elapsed' },
  },
  // The material assignment (resource 3, 12 units) is no work assignment.
  'assignments.xml': {
    1: { name: 'Pour foundation', start: '2026-11-02T08:00', end: '2026-11-03T17:00', duration: 16 * H, assignments: [{ resource: '1', units: 1 }, { resource: '2', units: 0.5 }] },
    2: { name: 'Inspect', start: '2026-11-04T08:00', end: '2026-11-04T17:00', duration: 8 * H, predecessors: [{ source: '1', type: 'FS' }], assignments: [{ resource: '1', units: 1 }] },
  },
  'undated.xml': {
    1: { name: 'Dated', start: '2026-11-02T08:00', end: '2026-11-02T17:00', duration: 8 * H },
    2: { name: 'No dates', start: null, end: null, duration: null },
    // DurationFormat 39 is estimated work days.
    3: { name: 'Duration only', start: null, end: null, duration: 16 * H },
  },
  // TimephasedData gaps (task 2) are no segments.
  'split.xml': {
    1: {
      name: 'Paint, resumed after a stop',
      start: '2026-11-02T08:00',
      end: '2026-11-06T17:00',
      duration: 24 * H,
      assignments: [{ resource: '1', units: 1 }],
      segments: [['2026-11-02T08:00', '2026-11-02T17:00'], ['2026-11-05T08:00', '2026-11-06T17:00']],
      progress: 0.33,
    },
    2: { name: 'Varnish, split before start', start: '2026-11-09T08:00', end: '2026-11-13T17:00', duration: 16 * H, assignments: [{ resource: '1', units: 1 }], progress: 0 },
  },
  'workweeks.xml': {
    1: { name: 'Through both work weeks', start: '2026-11-09T08:00', end: '2026-11-16T17:00', duration: 30 * H },
  },
  // What each task did is read by `mspdiFields(file, { actuals: true })`, which the actual test below reads them with.
  'actuals.xml': {
    1: { name: 'Survey, finished over a weekend', start: '2026-11-02T08:00', end: '2026-11-07T15:00', duration: 40 * H, progress: 1 },
    2: { name: 'Dig, under way with a day left', start: '2026-11-04T08:00', end: '2026-11-06T17:00', duration: 24 * H, predecessors: [{ source: '1', type: 'FS' }], progress: 0.67 },
    3: { name: 'Pour, not started', start: '2026-11-09T08:00', end: '2026-11-10T17:00', duration: 16 * H, predecessors: [{ source: '2', type: 'FS' }], progress: 0 },
  },
  // What each task keeps when its work is edited is read by `mspdiFields(file, { effort: true })`, below.
  'effort.xml': {
    1: { name: 'Fixed work, one resource', start: '2026-11-02T08:00', end: '2026-11-03T17:00', duration: 16 * H, assignments: [{ resource: '1', units: 1 }], progress: 0 },
    2: { name: 'Fixed units, effort driven', start: '2026-11-04T08:00', end: '2026-11-04T17:00', duration: 8 * H, assignments: [{ resource: '1', units: 1 }] },
    3: { name: 'Fixed duration, not effort driven', start: '2026-11-05T08:00', end: '2026-11-05T17:00', duration: 8 * H, assignments: [{ resource: '2', units: 1 }] },
    4: { name: 'Fixed units, not effort driven', start: '2026-11-06T08:00', end: '2026-11-06T17:00', duration: 8 * H, assignments: [{ resource: '1', units: 1 }] },
    5: { name: 'Fixed duration, effort driven', start: '2026-11-10T08:00', end: '2026-11-10T17:00', duration: 8 * H, assignments: [{ resource: '2', units: 1 }] },
    6: { name: 'Fixed work, under way', start: '2026-11-11T08:00', end: '2026-11-12T17:00', duration: 16 * H, assignments: [{ resource: '1', units: 1 }], progress: 0.5 },
  },
  // The saved plans of each task are read by `baselines`, below.
  'baselines.xml': {
    1: { name: 'Two saved plans', start: '2026-11-04T08:00', end: '2026-11-06T17:00', duration: 24 * H },
    2: { name: 'One date only', start: '2026-11-09T08:00', end: '2026-11-10T17:00', duration: 16 * H },
    3: { name: 'Interim plan', start: '2026-11-11T08:00', end: '2026-11-12T17:00', duration: 16 * H },
    4: { name: 'No saved plan', start: '2026-11-13T08:00', end: '2026-11-13T17:00', duration: 8 * H },
  },
};

/** A wall-clock text as the Minute the baseline field reads it as. */
const minute = (text: string) => asMinute(Math.floor(Date.parse(`${text}Z`) / 60_000));

test('accessors read every fixture task as the fixture table', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8')) as { files: string[] };
  assert.deepEqual(manifest.files.toSorted(), Object.keys(FIXTURES).toSorted());
  for (const [name, rows] of Object.entries(FIXTURES)) {
    const file = read(name);
    const fields = mspdiFields(file);
    const map: TaskFieldMap<MspdiTask> = fields;
    assert.ok(map, 'a TaskFieldMap as is');
    assert.deepEqual(file.tasks.map((t) => t.id).toSorted(), Object.keys(rows).toSorted(), name);
    for (const zone of ['UTC', 'Asia/Seoul']) {
      for (const t of file.tasks) {
        const segments = fields.segments.elements(t);
        const actual = {
          ...(fields.name.read(t) !== undefined && { name: fields.name.read(t) }),
          start: iso(fields.start.read(t, zone)),
          end: iso(fields.end.read(t, zone)),
          duration: fields.duration.read(t),
          ...(t[fields.durationUnit] !== undefined && { unit: t[fields.durationUnit] }),
          ...(fields.kind.read(t) !== 'task' && { kind: fields.kind.read(t) }),
          ...(t[fields.parent] !== undefined && { parent: t[fields.parent] }),
          ...(fields.constraint.read(t) && { constraint: constraintText(fields.constraint.read(t)) }),
          ...(fields.calendar.read(t) !== undefined && { calendar: fields.calendar.read(t) }),
          ...(t[fields.predecessors].length > 0 && { predecessors: [...t[fields.predecessors]] }),
          ...(fields.assignments.read(t).length > 0 && { assignments: fields.assignments.read(t).map((a) => ({ ...a, resource: String(a.resource) })) }),
          ...(segments && { segments: segments.map((e) => fields.segments.read(e, zone)).map((s) => [iso(s!.start)!, iso(s!.end)!] as [string, string]) }),
          ...(fields.progress.read(t) !== undefined && { progress: fields.progress.read(t) }),
        };
        assert.deepEqual(actual, rows[t.id], `${name} task ${t.id} in ${zone}`);
        assert.equal(fields.start.floating!(t), true);
      }
    }
  }
});

test('each write changes only the elements of its field', () => {
  const h = read('hierarchy.xml');
  const f = mspdiFields(h);
  const draft = h.tasks.find((t) => t.id === '2')!;
  const texts = (t: MspdiTask) => Object.fromEntries(t.children.filter((c) => !c.children).map((c) => [c.name, c.text]));
  const diff = (before: MspdiTask, after: MspdiTask) =>
    Object.fromEntries([...new Set([...Object.keys(texts(before)), ...Object.keys(texts(after))])].filter((k) => texts(before)[k] !== texts(after)[k]).map((k) => [k, texts(after)[k] ?? null]));

  const moved = f.start.write(draft, at('2026-11-03T08:00'), 'Asia/Seoul');
  assert.deepEqual(diff(draft, moved), { Start: '2026-11-03T08:00:00' });
  assert.equal(moved.children.find((c) => c.name === 'Finish'), draft.children.find((c) => c.name === 'Finish'), 'untouched elements are the same objects');
  assert.equal(moved.children.find((c) => c.name === 'Start')!.raw, draft.children.find((c) => c.name === 'Start')!.raw, 'the source slices stay for the writer');
  assert.equal(f.start.write(draft, at('2026-11-02T08:00'), 'UTC'), draft, 'the same text returns the record');
  assert.deepEqual(diff(draft, f.end.write(draft, null, 'UTC')), { Finish: null });
  assert.throws(() => f.start.write(draft, { wall: Date.UTC(10_000, 0, 1) as WallTime, dateOnly: false }, 'UTC'), RangeError);
  assert.equal(f.start.read({ ...draft, children: [{ name: 'Start', text: '10000-01-01T00:00:00' }] }, 'UTC'), undefined, 'past year 9999 is unreadable');

  assert.deepEqual(diff(draft, f.duration.write(draft, 1470)), { Duration: 'PT24H30M0S' });
  assert.throws(() => f.duration.write(draft, 1.5), RangeError);
  const dst = read('dst.xml').tasks[0]!;
  assert.equal(mspdiFields(read('dst.xml')).duration.write(dst, 60), dst, 'an elapsed duration is left to the writer');

  assert.deepEqual(diff(draft, f.kind.write(draft, 'milestone')), { Milestone: '1' });
  assert.deepEqual(diff(draft, f.kind.write(draft, 'summary')), { Summary: '1' });
  const sign = h.tasks.find((t) => t.id === '3')!;
  assert.deepEqual(diff(sign, f.kind.write(sign, 'task')), { Milestone: '0' });
  assert.deepEqual(diff(sign, f.kind.write(sign, 'summary')), { Summary: '1' });

  assert.deepEqual(diff(draft, f.constraint.write(draft, { type: 'SNET', date: Date.UTC(2026, 10, 3, 13) / 60_000 } as Constraint)), {
    ConstraintType: '4',
    ConstraintDate: '2026-11-03T13:00:00',
  });
  const c = read('constraints.xml');
  const mso = c.tasks[2]!;
  assert.deepEqual(diff(mso, mspdiFields(c).constraint.write(mso, { type: 'ALAP' })), { ConstraintType: '1', ConstraintDate: null });
  assert.deepEqual(diff(draft, f.calendar.write(draft, '2')), { CalendarUID: '2' });
  assert.deepEqual(diff(draft, f.name.write(draft, 'Draft & spec')), { Name: 'Draft & spec' });
  // A percent carries what the task did: the actual start it had not got, and the two lengths it works out.
  assert.deepEqual(diff(draft, f.progress.write(draft, 0.333)), {
    PercentComplete: '33',
    ActualStart: '2026-11-02T08:00:00',
    ActualDuration: 'PT5H20M0S',
    RemainingDuration: 'PT10H40M0S',
  });
});

test('assignment writes pair work assignments by resource and keep material ones', () => {
  const a = read('assignments.xml');
  const f = mspdiFields(a);
  const pour = a.tasks[0]!;
  const out = f.assignments.write(pour, [{ resource: '2', units: 0.25 }, { resource: '9' }]);
  const shape = (t: MspdiTask) => t.assignments.map((x) => [x.id, mspdiText(x, 'TaskUID'), mspdiText(x, 'ResourceUID'), mspdiText(x, 'Units') ?? null, mspdiText(x, 'Start') ?? null]);
  assert.deepEqual(shape(out), [
    ['2', '1', '2', '0.25', '2026-11-02T08:00:00'],
    ['3', '1', '3', '12', '2026-11-02T08:00:00'],
    ['', '1', '9', null, '2026-11-02T08:00:00'],
  ]);
  assert.deepEqual(f.assignments.read(out), [{ resource: '2', units: 0.25 }, { resource: '9' }]);
  const same = f.assignments.write(pour, f.assignments.read(pour));
  assert.equal(same.assignments[0], pour.assignments[0], 'an unchanged assignment is the same object');
});

test('segment writes use Stop and Resume for two segments and refuse a third', () => {
  const s = read('split.xml');
  const f = mspdiFields(s);
  const paint = s.tasks[0]!;
  const list = f.segments.elements(paint)!;
  const texts = (t: MspdiTask) => ['Start', 'Stop', 'Resume', 'Finish'].map((n) => mspdiText(t, n) ?? null);
  const later = f.segments.write(list[1], { start: at('2026-11-06T08:00'), end: at('2026-11-09T17:00') }, 'UTC');
  assert.deepEqual(texts(f.segments.set(paint, [list[0], later])), ['2026-11-02T08:00:00', '2026-11-02T17:00:00', '2026-11-06T08:00:00', '2026-11-09T17:00:00']);
  const joined = f.segments.write(list[0], {}, 'UTC', list[1]);
  const one = f.segments.set(paint, [joined]);
  assert.deepEqual(texts(one), ['2026-11-02T08:00:00', null, null, '2026-11-06T17:00:00']);
  assert.equal(f.segments.elements(one), undefined, 'one segment reads as a plain bar');
  assert.throws(() => f.segments.set(paint, [list[0], list[1], later]), RangeError);
  assert.equal(f.segments.elements(s.tasks[1]!), undefined);
});

test('a DST day task keeps its wall times in the project zone', () => {
  const file = read('dst.xml');
  const task = (id: string) => file.tasks.find((t) => t.id === id)!;
  const span = (f: MspdiFields, id: string, zone: string) => [iso(f.start.read(task(id), zone)), iso(f.end.read(task(id), zone))];

  // New York springs forward at 02:00 on 03-08: 01:00 to 04:00 written is two hours, 15:00 to 17:00 in Seoul.
  const ny = mspdiFields(file, { zone: 'America/New_York' });
  assert.deepEqual(span(ny, '5', 'America/New_York'), ['2026-03-08T01:00', '2026-03-08T04:00'], 'the project zone shows the written wall times');
  assert.deepEqual(span(ny, '5', 'Asia/Seoul'), ['2026-03-08T15:00', '2026-03-08T17:00']);
  assert.deepEqual(span(mspdiFields(file), '5', 'Asia/Seoul'), ['2026-03-08T01:00', '2026-03-08T04:00'], 'floating without the option');
  assert.deepEqual([ny.start.zone!(task('5')), ny.start.floating!(task('5')), mspdiFields(file).start.zone], ['America/New_York', false, undefined]);
  assert.equal(ny.start.write(task('5'), ny.start.read(task('5'), 'Asia/Seoul')!, 'Asia/Seoul'), task('5'), 'writing the read value back changes no text');
  assert.equal(mspdiText(ny.start.write(task('5'), at('2026-03-08T16:00'), 'Asia/Seoul'), 'Start'), '2026-03-08T03:00:00', '16:00 KST is 03:00 EDT');

  // Asia/Seoul has no DST: every written wall time is nine hours ahead of UTC.
  const seoul = mspdiFields(file, { zone: 'Asia/Seoul' });
  assert.deepEqual(span(seoul, '5', 'UTC'), ['2026-03-07T16:00', '2026-03-07T19:00']);
  assert.deepEqual(span(seoul, '5', 'Asia/Seoul'), ['2026-03-08T01:00', '2026-03-08T04:00']);

  // Berlin: 02:30 on 03-29 does not exist and reads an hour later; 02:30 on 10-25 occurs twice and reads as the first.
  const berlin = mspdiFields(file, { zone: 'Europe/Berlin' });
  assert.deepEqual(span(berlin, '2', 'Europe/Berlin'), ['2026-03-29T03:30', '2026-03-29T04:30']);
  assert.deepEqual(span(berlin, '2', 'UTC'), ['2026-03-29T01:30', '2026-03-29T02:30']);
  assert.deepEqual(span(berlin, '4', 'UTC'), ['2026-10-25T00:30', '2026-10-25T02:30']);
  assert.deepEqual(span(berlin, '1', 'UTC'), ['2026-03-28T19:00', '2026-03-29T18:00'], '24 elapsed hours written are 23 real ones');
  const gapEnd = berlin.end.write(task('2'), at('2026-03-29T05:00'), 'Europe/Berlin');
  assert.deepEqual([mspdiText(gapEnd, 'Start'), mspdiText(gapEnd, 'Finish')], ['2026-03-29T02:30:00', '2026-03-29T05:00:00'], 'an unwritten element keeps its text');
  assert.equal(berlin.start.write(task('4'), berlin.start.read(task('4'), 'UTC')!, 'UTC'), task('4'));
  assert.throws(() => berlin.start.write(task('4'), at('2026-10-25T01:30'), 'UTC'), AmbiguousTimeError, 'the second 02:30 cannot be written');

  assert.throws(() => mspdiFields(file, { zone: 'Mars/Olympus' }), RangeError);
});

test('Type and EffortDriven say what an edit keeps, and Work reads whatever the duration format is', () => {
  const file = read('effort.xml');
  const f = mspdiFields(file, { effort: true });
  const task = (id: string) => file.tasks.find((t) => t.id === id)!;
  assert.deepEqual(
    file.tasks.map((t) => f.fixed(t)),
    ['work', 'units', 'duration', undefined, undefined, 'work'],
    'Type 2 is work whatever EffortDriven says; Type 0 with 1 is units, Type 1 with 0 is duration, the rest say nothing',
  );
  // Without the element Project reads its own default, which the file does not carry, so nothing is fixed.
  assert.equal(f.fixed({ ...task('2'), children: task('2').children.filter((c) => c.name !== 'EffortDriven') }), undefined);
  assert.deepEqual(file.tasks.map((t) => f.work.read(t)), [16 * H, 8 * H, 8 * H, 8 * H, 8 * H, 16 * H]);
  assert.equal(f.work.read(read('hierarchy.xml').tasks[0]!), null, 'a task with no Work element holds none');
  // DurationFormat 6 is elapsed hours, so Duration reads clock minutes; Work is work time whatever the format says.
  const elapsed = { ...task('1'), children: task('1').children.map((c) => (c.name === 'DurationFormat' ? { ...c, text: '6' } : c)) };
  assert.deepEqual([f.duration.read(elapsed), f.work.read(elapsed)], [16 * H, 16 * H]);
  assert.equal(mspdiText(f.work.write(elapsed, 4 * H), 'Work'), 'PT4H0M0S');

  assert.equal(f.work.write(task('2'), 8 * H), task('2'), 'writing the read value back changes no text');
  assert.throws(() => f.work.write(task('2'), 1.5), RangeError);
  const cleared = f.work.write(task('2'), null);
  assert.deepEqual([mspdiText(cleared, 'Work'), cleared.assignments.map((a) => mspdiText(a, 'Work'))], [undefined, ['PT8H0M0S']], 'clearing the work shares nothing out');
  // The work left is the new work less what the task has done: task 1 has done none of it, task 6 half of it.
  assert.deepEqual([1, 6].map((i) => mspdiText(f.work.write(task(String(i)), 10 * H), 'RemainingWork')), ['PT10H0M0S', 'PT2H0M0S']);
  assert.equal(mspdiText(f.work.write(task('2'), 10 * H), 'RemainingWork'), undefined, 'a task that holds no work left is given none');
});

test('the work of a task is shared out over its work assignments by units', () => {
  const file = read('effort.xml');
  const f = mspdiFields(file, { effort: true });
  const one = file.tasks.find((t) => t.id === '1')!;
  const works = (t: MspdiTask) => t.assignments.map((a) => mspdiText(a, 'Work'));
  const two = f.assignments.write(one, [...f.assignments.read(one), { resource: '2', units: 1 }]);
  assert.deepEqual(works(two), ['PT8H0M0S', 'PT8H0M0S'], 'the same units halve each share');
  // Two thirds of 16 hours is not a whole minute: the shares are rounded so that they still add up to the task work.
  assert.deepEqual(works(f.assignments.write(one, [{ resource: '1', units: 1 }, { resource: '2', units: 0.5 }])), ['PT10H40M0S', 'PT5H20M0S']);
  assert.deepEqual(works(f.assignments.write(one, [{ resource: '1', units: 0 }, { resource: '2', units: 0 }])), ['PT16H0M0S', undefined], 'nothing to share by leaves the assignments');
  assert.deepEqual(works(mspdiFields(file).assignments.write(one, [...f.assignments.read(one), { resource: '2', units: 1 }])), ['PT16H0M0S', undefined], 'without the option the work stays where it was');
  assert.deepEqual(
    f.assignments.write(one, [...f.assignments.read(one), { resource: '2', units: 1 }]).assignments.map((a) => mspdiText(a, 'RemainingWork')),
    ['PT8H0M0S', 'PT8H0M0S'],
    'each share is work left, since the task holds its work left too',
  );
  // A task under way keeps what each assignment has done and shares only what is left.
  const begun = file.tasks.find((t) => t.id === '6')!;
  const started = f.assignments.write(begun, [...f.assignments.read(begun), { resource: '2', units: 1 }]);
  assert.deepEqual(
    started.assignments.map((a) => ['Work', 'ActualWork', 'RemainingWork'].map((n) => mspdiText(a, n))),
    [['PT12H0M0S', 'PT8H0M0S', 'PT4H0M0S'], ['PT4H0M0S', undefined, 'PT4H0M0S']],
    'the 8 hours done stay with the one who did them and the 8 left are halved',
  );
  assert.deepEqual([mspdiText(started, 'Work'), mspdiText(started, 'RemainingWork')], ['PT16H0M0S', 'PT8H0M0S'], 'the task work and the work left are untouched');
  const more = f.work.write(begun, 24 * H);
  assert.deepEqual(
    [mspdiText(more, 'RemainingWork'), ...more.assignments.map((a) => ['Work', 'ActualWork', 'RemainingWork'].map((n) => mspdiText(a, n)))],
    ['PT16H0M0S', ['PT24H0M0S', 'PT8H0M0S', 'PT16H0M0S']],
    'more work is work left, at the task and at the one assignment',
  );
  // A task that says nothing about which value an edit keeps is left as the edit writes it.
  const loose = file.tasks.find((t) => t.id === '4')!;
  assert.deepEqual(
    f.assignments.write(loose, [...f.assignments.read(loose), { resource: '2', units: 1 }]).assignments.map((a) => mspdiText(a, 'Work')),
    ['PT8H0M0S', undefined],
    'no fixed value, no sharing',
  );

  // MSPDI holds no start offset and no changing units inside one assignment, so a write drops `delay` and `phases`.
  const odd = f.assignments.write(one, [{ resource: '1', units: 1, delay: 8 * H, phases: [{ duration: 4 * H, units: 0.5 }] }]);
  assert.deepEqual(f.assignments.read(odd), [{ resource: '1', units: 1 }]);
  assert.equal(odd.assignments[0], one.assignments[0], 'and writes no element for either');
});

test('baselines reads every Baseline that holds both dates, Interim ones among them', () => {
  const file = read('baselines.xml');
  const f = mspdiFields(file);
  assert.deepEqual(
    file.tasks.map((t) => f.baselines.read(t)),
    [
      [
        { key: '0', start: minute('2026-11-02T08:00'), end: minute('2026-11-04T17:00') },
        { key: '1', start: minute('2026-11-03T08:00'), end: minute('2026-11-06T17:00') },
      ],
      // One date is no plan, and an Interim one is not told apart from the rest.
      [],
      [{ key: '2', start: minute('2026-11-10T08:00'), end: minute('2026-11-11T17:00') }],
      [],
    ],
  );
  // The dates are wall clocks, as `constraint` reads its own: the project zone does not move them.
  assert.deepEqual(mspdiFields(file, { zone: 'Asia/Seoul' }).baselines.read(file.tasks[0]!), f.baselines.read(file.tasks[0]!));
});

test('writing baselines changes only the dates that moved, drops the keys left out and adds the new ones', () => {
  const file = read('baselines.xml');
  const f = mspdiFields(file);
  const task = (id: string) => file.tasks.find((t) => t.id === id)!;
  const plans = (t: MspdiTask) => t.children.filter((c) => c.name === 'Baseline').map((c) => (c.children ?? []).map((k) => `${k.name}=${k.text}`).join(' '));

  const one = task('1');
  assert.equal(f.baselines.write(one, f.baselines.read(one)!), one, 'writing what was read back changes no element');

  const moved = f.baselines.write(one, [{ key: '0', start: minute('2026-11-05T08:00'), end: minute('2026-11-09T17:00') }, f.baselines.read(one)![1]!]);
  assert.deepEqual(plans(moved), [
    // Only Start and Finish are new; the length, the work and the cost of the saved plan are left as written.
    'Number=0 Start=2026-11-05T08:00:00 Finish=2026-11-09T17:00:00 Duration=PT24H0M0S DurationFormat=7 Work=PT24H0M0S Cost=0',
    'Number=1 Start=2026-11-03T08:00:00 Finish=2026-11-06T17:00:00',
  ]);
  assert.equal(moved.children[moved.children.length - 1], one.children[one.children.length - 1], 'the baseline it did not touch is the same object');

  assert.deepEqual(plans(f.baselines.write(one, [f.baselines.read(one)![1]!])), ['Number=1 Start=2026-11-03T08:00:00 Finish=2026-11-06T17:00:00'], 'a key left out loses its element');
  assert.deepEqual(plans(f.baselines.write(one, [])), [], 'and an empty list every one of them');

  const added = f.baselines.write(task('4'), [{ key: '3', start: minute('2026-11-16T08:00'), end: minute('2026-11-17T17:00') }]);
  assert.deepEqual(plans(added), ['Number=3 Start=2026-11-16T08:00:00 Finish=2026-11-17T17:00:00'], 'a new key writes those three elements alone');
  assert.equal(added.children.at(-1)!.name, 'Baseline', 'at its schema place, after DurationFormat');

  // The one Baseline of task 3 carries Interim, which the field does not read; writing its dates keeps the element.
  const interim = f.baselines.write(task('3'), [{ key: '2', start: minute('2026-11-09T08:00'), end: minute('2026-11-10T17:00') }]);
  assert.deepEqual(plans(interim), ['Number=2 Interim=1 Start=2026-11-09T08:00:00 Finish=2026-11-10T17:00:00']);

  // A key that is not a whole number from 0 names no Baseline element, so it is refused rather than written.
  for (const key of ['-1', '1.5', 'a', '']) assert.throws(() => f.baselines.write(one, [{ key, start: minute('2026-11-02T08:00'), end: minute('2026-11-03T17:00') }]), RangeError, key);
  // The 0 to 10 limit is not in the public pages, so a higher number is written as given.
  assert.deepEqual(plans(f.baselines.write(task('4'), [{ key: '11', start: minute('2026-11-16T08:00'), end: minute('2026-11-16T17:00') }])), ['Number=11 Start=2026-11-16T08:00:00 Finish=2026-11-16T17:00:00']);
  // Of two entries with the same key the first wins, as the Gantt reads them.
  assert.deepEqual(plans(f.baselines.write(task('4'), [
    { key: '0', start: minute('2026-11-16T08:00'), end: minute('2026-11-16T17:00') },
    { key: '0', start: minute('2026-11-17T08:00'), end: minute('2026-11-17T17:00') },
  ])), ['Number=0 Start=2026-11-16T08:00:00 Finish=2026-11-16T17:00:00']);

  // Task 2's one Baseline has no Finish; writing both dates fills it in rather than making a second element.
  const filled = f.baselines.write(task('2'), [{ key: '0', start: minute('2026-11-09T08:00'), end: minute('2026-11-10T17:00') }]);
  assert.deepEqual(plans(filled), ['Number=0 Start=2026-11-09T08:00:00 Finish=2026-11-10T17:00:00']);
});

test('writing baselines keeps what the reading left out, and the text of dates that did not move', () => {
  const [START, FINISH] = ['<Start>2026-11-02T08:00:30</Start>', '<Finish>2026-11-03T17:00:00</Finish>'];
  const taskOf = (body: string) => {
    const file = readMspdi(`<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><UID>1</UID><ID>1</ID>${body}</Task></Tasks></Project>`);
    return { task: file.tasks[0]!, f: mspdiFields(file).baselines };
  };
  const plans = (task: MspdiTask) => task.children.filter((c) => c.name === 'Baseline').map((c) => c.children!.map((x) => `${x.name}=${x.text}`).join(' '));
  const full = `<Baseline><Number>0</Number>${START}${FINISH}<Cost>5</Cost></Baseline>`;
  for (const partial of [`${START}<Work>PT8H0M0S</Work>`, '<Work>PT8H0M0S</Work><Cost>1200</Cost>', `${START}${FINISH}<Cost>7</Cost>`]) {
    // The last case is a second element with the Number of the first.
    const number = partial.includes('<Finish>') ? 0 : 1;
    const { task, f } = taskOf(`${full}<Baseline><Number>${number}</Number>${partial}</Baseline>`);
    const list = f.read(task)!;
    assert.equal(f.write(task, list), task, 'writing what was read back is the same record');
    const [first, second] = plans(task);
    const moved = f.write(task, [{ ...list[0]!, end: minute('2026-11-04T17:00') }]);
    assert.deepEqual(plans(moved), [first!.replace('11-03', '11-04'), second], 'only the date that moved changes');
  }
  const { task, f } = taskOf(`${full}<Baseline><Number>1</Number>${START}<Cost>9</Cost></Baseline>`);
  assert.deepEqual(plans(f.write(task, [])), ['Number=1 Start=2026-11-02T08:00:30 Cost=9'], 'an empty list drops only the plans that were read');
  const filled = f.write(task, [...f.read(task)!, { key: '1', start: minute('2026-11-02T08:00'), end: minute('2026-11-05T17:00') }]);
  assert.equal(plans(filled)[1], 'Number=1 Start=2026-11-02T08:00:30 Finish=2026-11-05T17:00:00 Cost=9', 'a plan given its missing date keeps its cost');
});
