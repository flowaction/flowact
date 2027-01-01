import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createStore, deriveRows, type Id, type RecordField } from '@flowact/data';
import { autoSchedule, epochDayOf, minuteFromCivil, schedule, WorkCalendar, type DayHours, type LinkType, type Minute, type Predecessor, type ScheduleLink, type ScheduleResult, type ScheduleTask, type Segment, type Constraint, type TaskKind, readField, writeField } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { constraintSide, datesToFix, formatWorkDuration, formatMinute, projectOf, readGroupSpans, readLinks, readRollups, readSpans, scaleLabel, summaryProgress, scheduleStore, shiftMember, statusRuns, taskChildren, taskReader, unloadedPredecessors, type GanttFields, type TaskReader } from '../src/tasks.ts';

interface Rec {
  id: string;
  parent?: string;
  kind?: TaskKind;
  start?: number;
  end?: number;
  duration?: number;
  preds?: readonly Predecessor[];
  manual?: boolean;
  active?: boolean;
  constraint?: Constraint;
  project?: string;
  begun?: number;
}

const hours: DayHours = [[480, 720], [780, 1020]];
const t0 = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 8 });
const office = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []], exceptions: [[epochDayOf(t0) + 9, []]] });
const fields: GanttFields<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds' };
const reader = taskReader(fields, office);

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

/** A random tree of summaries and leaves whose links run forward in leaf order, scheduled by the engine and written back. */
function project(random: () => number): { records: Rec[]; result: ScheduleResult<string, string> } {
  const records: Rec[] = [];
  const leaves: string[] = [];
  let n = 0;
  const grow = (parent: string | undefined, depth: number): void => {
    const kids = 1 + Math.floor(random() * 3);
    for (let k = 0; k < kids; k++) {
      const id = `t${n++}`;
      if (depth < 2 && random() < 0.4) {
        records.push({ id, kind: 'summary', ...(parent && { parent }) });
        grow(id, depth + 1);
      } else {
        const milestone = random() < 0.15;
        records.push({ id, kind: milestone ? 'milestone' : 'task', ...(milestone ? {} : { duration: 60 * (1 + Math.floor(random() * 24)) }), ...(parent && { parent }) });
        leaves.push(id);
      }
    }
  };
  grow(undefined, 0);
  const byId = new Map(records.map((r) => [r.id, r]));
  for (let i = 1; i < leaves.length; i++) {
    const preds: Predecessor[] = [];
    for (let k = 0; k < 2; k++) {
      if (random() < 0.5) continue;
      const source = leaves[Math.floor(random() * i)]!;
      const type = TYPES[Math.floor(random() * 4)]!;
      preds.push({ source, type, ...(random() < 0.3 && { lag: 60 * Math.floor(random() * 10) }) });
    }
    if (random() < 0.1) preds.push({ source: 'gone' });
    if (preds.length) byId.get(leaves[i]!)!.preds = preds;
  }
  const tasks: ScheduleTask<string>[] = records.map((r) => ({ id: r.id, ...(r.parent && { parent: r.parent }), ...(r.kind === 'task' ? { kind: 'task', duration: r.duration! } : { kind: r.kind! }) }));
  const links: ScheduleLink<string, string>[] = records.flatMap((r) => (r.preds ?? []).flatMap((p, i) => (byId.has(String(p.source)) ? [{ id: `${r.id}:${i}`, source: String(p.source), target: r.id, type: p.type ?? 'FS', ...(p.lag && { lag: p.lag }) }] : [])));
  const result = schedule({ tasks, links, project: { start: t0 }, calendar: office });
  assert.ok(result.ok);
  for (const r of records) {
    const s = result.tasks.get(r.id);
    assert.ok(s);
    r.start = s.start;
    r.end = s.end;
  }
  return { records, result };
}

test('spans match the engine schedule for leaves and summaries, and summaries roll up without their own dates', () => {
  const random = rng(7);
  for (let k = 0; k < 200; k++) {
    const { records, result } = project(random);
    assert.ok(result.ok);
    const store = createStore<Rec>({ getId: (r) => r.id, records });
    const spans = readSpans(store, reader, 'rollup');
    for (const [id, s] of result.tasks) {
      const span = spans.get(id);
      assert.deepEqual(span && [span.start, span.end], [s.start, s.end], `task ${id}`);
    }
    const undated = createStore<Rec>({ getId: (r) => r.id, records: records.map((r) => (r.kind === 'summary' ? { id: r.id, kind: r.kind, ...(r.parent && { parent: r.parent }) } : r)) });
    const rolled = readSpans(undated, reader, 'rollup');
    for (const r of records.filter((x) => x.kind === 'summary')) {
      const s: { start: number; end: number } = result.tasks.get(r.id)!;
      assert.deepEqual([rolled.get(r.id)?.start, rolled.get(r.id)?.end], [s.start, s.end], `summary ${r.id}`);
    }
  }
});

test('an end-less field map takes the end from start plus duration in work time', () => {
  const store = createStore<Rec>({ getId: (r) => r.id, records: [{ id: 'a', start: t0 + 600, duration: 480 }] });
  const span = readSpans(store, taskReader({ start: 'start', duration: 'duration' }, office), 'rollup').get('a')!;
  assert.equal(span.end, office.add(asMinute(t0 + 600), 480));
});

const asMinute = (n: number) => n as Minute;

test('links carry autoSchedule ids and skip sources not in the store', () => {
  const random = rng(11);
  const { records } = project(random);
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const links = readLinks(store, reader);
  const expected = records.flatMap((r) => (r.preds ?? []).flatMap((p, i) => (p.source === 'gone' ? [] : [`${r.id}:${i}`])));
  assert.deepEqual(links.map((l) => l.id), expected);
  for (const l of links) assert.ok(store.has(l.source) && store.has(l.target));
});

test('scheduling a scheduled store keeps every date and reports the same critical tasks and links', () => {
  const random = rng(3);
  for (let k = 0; k < 100; k++) {
    const { records, result } = project(random);
    assert.ok(result.ok);
    const store = createStore<Rec>({ getId: (r) => r.id, records });
    const again = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
    assert.ok(again?.ok);
    assert.deepEqual(again.changed, []);
    const crit = (m: ReadonlyMap<Id, { readonly critical: boolean }>) => [...m].filter(([, t]) => t.critical).map(([id]) => id as Id);
    assert.deepEqual(crit(again.tasks), crit(result.tasks));
    assert.deepEqual([...again.criticalLinks].sort(), [...result.criticalLinks].sort());
  }
});

test('locale-neutral texts', () => {
  assert.equal(formatMinute(minuteFromCivil({ year: 2026, month: 3, day: 4, hour: 5, minute: 6 })), '2026-03-04 05:06');
  assert.deepEqual([0, 30, 60, 480, 510, 1000, -90].map((m) => formatWorkDuration(m)), ['0m', '30m', '1h', '1d', '1d 30m', '2d 40m', '-1h 30m']);
  const t = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 9, minute: 15 });
  assert.deepEqual((['year', 'quarter', 'month', 'week', 'day', 'hour', 'minute'] as const).map((u) => scaleLabel(u, t)), ['2026', '2026 Q4', '2026-11', '11-02', '02', '09', '09:15']);
});

test('iso date-only fields give spans with an inclusive end, and the store schedule keeps them', () => {
  type Iso = { id: string; s: string; e: string; preds?: Predecessor[] };
  const isoFields: GanttFields<Iso> = { start: keyField('s', isoDate), end: keyField('e', isoDate), predecessors: (r) => r.preds };
  const isoReader = taskReader(isoFields, office, undefined, 'UTC');
  const store = createStore<Iso>({ getId: (r) => r.id, records: [{ id: 'a', s: '2026-11-16', e: '2026-11-27' }, { id: 'b', s: '2026-11-30', e: '2026-12-04', preds: [{ source: 'a' }] }] });
  const day = (d: number, m = 11) => minuteFromCivil({ year: 2026, month: m, day: d });
  assert.deepEqual(readSpans(store, isoReader, 'rollup').get('a'), { kind: 'task', start: day(16), end: day(28) });
  const links = readLinks(store, isoReader);
  assert.deepEqual(links.map((l) => l.id), ['b:0']);
  const result = scheduleStore(store, isoReader, links, { calendar: office });
  if (!result?.ok) return assert.fail('no schedule');
  for (const id of ['a', 'b']) {
    const t: { start: Minute; end: Minute } = result.tasks.get(id)!;
    const r = store.get(id)!;
    assert.equal(isoReader.times.write(r, { start: t.start, end: t.end }), r, `${id} keeps its dates`);
  }
});

test('a summary drag shifts a date-only member by whole working days, start and end alike', () => {
  type Iso = { id: string; s: string; e: string };
  const isoReader = taskReader<Iso>({ start: keyField('s', isoDate), end: keyField('e', isoDate) }, office, undefined, 'UTC');
  const r: Iso = { id: 'm', s: '2026-11-03', e: '2026-11-04' };
  assert.deepEqual(shiftMember(isoReader, r, 480), { id: 'm', s: '2026-11-04', e: '2026-11-05' });
  assert.deepEqual(shiftMember(isoReader, r, -480), { id: 'm', s: '2026-11-02', e: '2026-11-03' });
  assert.equal(shiftMember(isoReader, r, 0), r);
  const k = { id: 'k', start: t0, end: t0 + 540 };
  assert.deepEqual(shiftMember(reader, k, 480), { id: 'k', start: t0 + 1440, end: t0 + 1440 + 540 }, 'Minute fields as before');
});

test('a summary drag keeps a milestone at an off-calendar minute whole: start and end move alike', () => {
  const fri17 = t0 + 4 * 1440 + 540;
  const mon17 = t0 + 7 * 1440 + 540;
  assert.equal(office.isWorking(fri17 as Minute), false, 'Friday 17:00 is after hours');
  const m: Rec = { id: 'm', kind: 'milestone', start: fri17, end: fri17 };
  assert.deepEqual(shiftMember(reader, m, 480), { ...m, start: mon17, end: mon17 }, 'Minute key');
  type Iso = { id: string; kind: TaskKind; s: string; e: string };
  const isoReader = taskReader<Iso>({ start: keyField('s', isoDateTime), end: keyField('e', isoDateTime), kind: 'kind' }, office, undefined, 'UTC');
  const at = (t: number) => `${formatMinute(t as Minute).replace(' ', 'T')}:00Z`;
  const iso: Iso = { id: 'm', kind: 'milestone', s: at(fri17), e: at(fri17) };
  const got = shiftMember(isoReader, iso, 480);
  assert.equal(isoReader.times.start(got), mon17, 'ISO date-time start');
  assert.equal(isoReader.times.end(got), mon17, 'ISO date-time end');
});
test('kind, parent and name read through accessors give the spans and store schedule of plain keys', () => {
  type Nested = Omit<Rec, 'parent' | 'kind'> & { fields: { parent?: { id: string } | undefined; issuetype?: { kind: TaskKind }; summary: string } };
  const nestedFields: GanttFields<Nested> = {
    start: 'start',
    end: 'end',
    duration: 'duration',
    predecessors: 'preds',
    kind: { read: (r) => r.fields.issuetype?.kind, write: (r, kind) => ({ ...r, fields: { ...r.fields, issuetype: { kind } } }) },
    parent: { read: (r) => r.fields.parent?.id, write: (r, p) => ({ ...r, fields: { ...r.fields, parent: p === undefined ? undefined : { id: String(p) } } }) },
    name: { read: (r) => r.fields.summary, write: (r, summary) => ({ ...r, fields: { ...r.fields, summary } }) },
  };
  const nestedReader = taskReader(nestedFields, office);
  const random = rng(11);
  for (let k = 0; k < 50; k++) {
    const { records } = project(random);
    const nested = records.map(({ parent, kind, ...rest }): Nested => ({ ...rest, fields: { ...(parent && { parent: { id: parent } }), ...(kind && { issuetype: { kind } }), summary: `T ${rest.id}` } }));
    const flat = createStore<Rec>({ getId: (r) => r.id, records });
    const deep = createStore<Nested>({ getId: (r) => r.id, records: nested });
    assert.deepEqual(readSpans(deep, nestedReader, 'rollup'), readSpans(flat, reader, 'rollup'));
    const a = scheduleStore(deep, nestedReader, readLinks(deep, nestedReader), { calendar: office });
    const b = scheduleStore(flat, reader, readLinks(flat, reader), { calendar: office });
    assert.ok(a?.ok && b?.ok);
    assert.deepEqual(a.tasks, b.tasks);
    assert.equal(nestedReader.read<string>(nested[0]!, nestedFields.name), `T ${nested[0]!.id}`);
  }
});

test('writeField writes a key as before and an accessor only at its path', () => {
  type Issue = { id: string; parent?: string; fields: { parent?: { key: string } | undefined; summary: string }; changelog: { n: number } };
  const r: Issue = { id: 'a', parent: 'p', fields: { parent: { key: 'p' }, summary: 'A' }, changelog: { n: 1 } };
  assert.deepEqual(writeField(r, 'parent', 'q'), { ...r, parent: 'q' });
  assert.deepEqual(writeField(r, 'parent', undefined), { id: 'a', fields: r.fields, changelog: r.changelog }, 'a key is removed for none');
  const parent: RecordField<Issue, Id | undefined> = { read: (x) => x.fields.parent?.key, write: (x, p) => ({ ...x, fields: { ...x.fields, parent: p === undefined ? undefined : { key: String(p) } } }) };
  const moved = writeField(r, parent, 'q');
  assert.equal(readField(moved, parent), 'q');
  assert.equal(moved.changelog, r.changelog, 'untouched objects are shared, so the saved diff is only fields.parent');
  assert.equal(moved.parent, 'p');
  assert.equal(moved.fields.summary, 'A');
  assert.equal(readField(writeField(r, parent, undefined), parent), undefined);
});

test('a leaf with only an end or only a start spans that date alone, marked single', () => {
  type Iso = { id: string; kind?: TaskKind; parent?: string; s?: string; e?: string };
  const isoReader = taskReader<Iso>({ start: keyField('s', isoDate), end: keyField('e', isoDate), kind: 'kind', parent: 'parent' }, office, undefined, 'UTC');
  const store = createStore<Iso>({
    getId: (r) => r.id,
    records: [
      { id: 'due', e: '2026-10-30' },
      { id: 'ms', kind: 'milestone', e: '2026-11-13' },
      { id: 'begin', s: '2026-11-16' },
      { id: 'none' },
      { id: 'sum', kind: 'summary', e: '2026-12-31' },
      { id: 'kid', parent: 'sum', e: '2026-12-02' },
    ],
  });
  const day = (d: number, m: number) => minuteFromCivil({ year: 2026, month: m, day: d });
  const spans = readSpans(store, isoReader, 'rollup');
  assert.deepEqual(spans.get('due'), { kind: 'task', start: day(31, 10), end: day(31, 10), single: 'end' }, 'a date-only due date ends with its day');
  assert.deepEqual(spans.get('ms'), { kind: 'milestone', start: day(14, 11), end: day(14, 11), single: 'end' });
  assert.deepEqual(spans.get('begin'), { kind: 'task', start: day(16, 11), end: day(16, 11), single: 'start' }, 'a start-only task spans its start');
  assert.equal(spans.has('none'), false);
  assert.deepEqual(spans.get('sum'), { kind: 'summary', start: day(3, 12), end: day(3, 12) }, 'a summary spans its descendants, not its own end');
});

test('a task with an end and a duration but no start spans that duration of work back from its end', () => {
  const tue = t0 + 1440 + 540;
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'due', end: tue, duration: 960 },
      { id: 'ms', kind: 'milestone', end: tue, duration: 960 },
      { id: 'sum', kind: 'summary' },
      { id: 'kid', parent: 'sum', end: tue, duration: 480 },
    ],
  });
  const spans = readSpans(store, reader, 'rollup');
  assert.deepEqual(spans.get('due'), { kind: 'task', start: t0, end: tue }, 'two work days back from Tuesday 17:00, over the lunch breaks');
  assert.deepEqual(spans.get('ms'), { kind: 'milestone', start: tue, end: tue, single: 'end' }, 'a milestone has no length to draw back');
  assert.deepEqual(spans.get('sum'), { kind: 'summary', start: t0 + 1440, end: tue }, 'a summary spans the bar');
  assert.equal(store.get('due')!.start, undefined);
});

test('an end on the first working day of year 1 spans its work back into year 0, nothing written', () => {
  const end = minuteFromCivil({ year: 1, month: 1, day: 1, hour: 17 });
  const store = createStore<Rec>({ getId: (r) => r.id, records: [{ id: 'first', end, duration: 960 }] });
  assert.deepEqual(readSpans(store, reader, 'rollup').get('first'), { kind: 'task', start: minuteFromCivil({ year: 0, month: 12, day: 29, hour: 8 }), end }, 'Monday 0001-01-01 and Friday 0000-12-29');
  assert.deepEqual(store.get('first'), { id: 'first', end, duration: 960 });
});

test('a start-only task needs no end and no duration: either one makes it a span', () => {
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'begin', start: t0 },
      { id: 'long', start: t0, duration: 480 },
      { id: 'ended', start: t0, end: t0 + 540 },
      { id: 'ms', kind: 'milestone', start: t0 },
    ],
  });
  const spans = readSpans(store, reader, 'rollup');
  assert.deepEqual(spans.get('begin'), { kind: 'task', start: t0, end: t0, single: 'start' });
  assert.deepEqual(spans.get('long'), { kind: 'task', start: t0, end: t0 + 540 });
  assert.deepEqual(spans.get('ended'), { kind: 'task', start: t0, end: t0 + 540 });
  assert.deepEqual(spans.get('ms'), { kind: 'milestone', start: t0, end: t0 }, 'a milestone at its start is whole');
});

for (const [label, lone] of [
  ['only an end', { id: 'lone', end: t0 + 1440 + 540 }],
  ['only a start', { id: 'lone', start: t0 + 2 * 1440 + 480 }],
] as const) {
  test(`the store schedule leaves a leaf with ${label} out: links to and from it move nothing`, () => {
    const store = createStore<Rec>({
      getId: (r) => r.id,
      records: [
        { id: 'a', start: t0, end: t0 + 2 * 1440 + 540, duration: 3 * 480 },
        { ...lone, preds: [{ source: 'a' }] },
        { id: 'b', start: t0, end: t0 + 540, duration: 480, preds: [{ source: 'lone' }] },
      ],
    });
    const result = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
    if (!result?.ok) return assert.fail('no schedule');
    assert.equal(result.tasks.has('lone'), false, 'not scheduled');
    assert.equal(result.tasks.get('b')!.start, t0, 'its successor keeps its start');
  });
}

test('a summary drag moves a member with only an end by its end alone', () => {
  type Iso = { id: string; s?: string; e?: string };
  const isoReader = taskReader<Iso>({ start: keyField('s', isoDate), end: keyField('e', isoDate) }, office, undefined, 'UTC');
  const r: Iso = { id: 'due', e: '2026-11-04' };
  assert.deepEqual(shiftMember(isoReader, r, 480), { id: 'due', e: '2026-11-05' });
  assert.deepEqual(shiftMember(isoReader, r, -480), { id: 'due', e: '2026-11-03' });
  const none: Iso = { id: 'none' };
  assert.equal(shiftMember(isoReader, none, 480), none);
});

test('an undated task has no span and is left out of the store schedule, and so is a summary of undated tasks', () => {
  const D = 480;
  const at = (day: number, hour = 8) => minuteFromCivil({ year: 2026, month: 11, day, hour });
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'A', start: at(2), duration: 2 * D },
      { id: 'U', duration: 3 * D, preds: [{ source: 'A' }] },
      { id: 'B', start: at(4), duration: D, preds: [{ source: 'U' }] },
      { id: 'C', start: at(4), duration: D, preds: [{ source: 'A' }] },
      { id: 'S', kind: 'summary' },
      { id: 'V', parent: 'S', duration: D },
      { id: 'E', start: at(2), duration: D, preds: [{ source: 'S' }] },
    ],
  });
  const spans = readSpans(store, reader, 'rollup');
  assert.deepEqual([spans.has('U'), spans.has('S'), spans.has('V')], [false, false, false], 'no bar for an undated task or its summary');
  const result = scheduleStore(store, reader, readLinks(store, reader), { calendar: office });
  assert.ok(result?.ok);
  assert.deepEqual([...result.tasks.keys()], ['A', 'B', 'C', 'E'], 'only dated tasks are scheduled');
  assert.deepEqual(['A', 'B', 'C'].map((id) => result.tasks.get(id)!.critical), [true, false, true]);
  assert.equal(result.tasks.get('B')!.totalSlack, 2 * D, 'B is not bound to A through U');
  assert.deepEqual(datesToFix(store, reader, result), new Map(), 'nothing moves on account of an undated task');
});

test('scheduleStore with a project field marks each project critical path, and without it the store is one project', () => {
  const D = 480;
  const records: Rec[] = [
    { id: 'A1', start: t0, duration: D, project: 'a' },
    { id: 'A2', start: t0 + 1440, duration: D, preds: [{ source: 'A1' }], project: 'a' },
    { id: 'B1', start: t0, duration: 3 * D, project: 'b' },
    { id: 'B2', start: t0 + 3 * 1440, duration: 2 * D, preds: [{ source: 'B1' }], project: 'b' },
  ];
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const critical = (r: TaskReader<Rec>) => {
    const result = scheduleStore(store, r, readLinks(store, r), { calendar: office, project: { start: t0 } });
    assert.ok(result?.ok);
    return [...result.tasks].filter(([, t]) => t.critical).map(([id]) => id);
  };
  assert.deepEqual(critical(reader), ['B1', 'B2'], 'one project: only the chain that ends last');
  assert.deepEqual(critical(taskReader({ ...fields, projectKey: 'project' }, office)), ['A1', 'A2', 'B1', 'B2']);
});

test('scheduleStore leaves an inactive task out: not scheduled, no conflict, its successor free of its link', () => {
  const D = 480;
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'A', start: t0, duration: 2 * D },
      { id: 'B', start: t0 + 1440, duration: 3 * D, preds: [{ source: 'A' }], active: false, constraint: { type: 'MSO', date: (t0 + 4 * 1440) as Minute } },
      { id: 'C', start: t0 + 2 * 1440, duration: D, preds: [{ source: 'B' }] },
    ],
  });
  const flagged = taskReader({ ...fields, constraint: 'constraint', active: 'active' }, office);
  const result = scheduleStore(store, flagged, readLinks(store, flagged), { calendar: office, project: { start: t0 } });
  assert.ok(result?.ok);
  assert.equal(result.tasks.has('B'), false, 'B is not scheduled');
  assert.deepEqual(result.conflicts, [], 'its link bound and its constraint break nothing');
  assert.deepEqual([result.tasks.get('C')!.start, result.tasks.get('C')!.cause.kind], [t0 + 2 * 1440, 'current'], 'C stays where it is, as with no link from B');
  assert.deepEqual([...datesToFix(store, flagged, result).keys()], [], 'a recalculation writes nothing: B keeps its dates, and C is no longer bound by it');
});

test('scheduleStore keeps a manual task at its start and reports the link it breaks', () => {
  const D = 480;
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'A', start: t0, duration: 2 * D },
      { id: 'B', start: t0 + 1440, duration: D, preds: [{ source: 'A' }], manual: true },
      { id: 'C', start: t0 + 1440, duration: D, preds: [{ source: 'B' }] },
    ],
  });
  const manual = taskReader({ ...fields, manual: 'manual' }, office);
  const result = scheduleStore(store, manual, readLinks(store, manual), { calendar: office, project: { start: t0 } });
  assert.ok(result?.ok);
  assert.deepEqual([result.tasks.get('B')!.start, result.tasks.get('B')!.cause.kind], [t0 + 1440, 'fixed'], 'B stays inside A');
  assert.deepEqual(result.conflicts, [{ task: 'B', violated: { kind: 'link', link: 'B:0' }, by: { kind: 'fixed' } }]);
  assert.deepEqual([...datesToFix(store, manual, result).keys()], ['C'], 'a recalculation writes only its successor, which follows it');
  const plain = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
  assert.ok(plain?.ok);
  assert.equal(plain.tasks.get('B')!.start, t0 + 2 * 1440, 'unmapped, the flag is not read');
});

test('scheduleStore reports a task its link pushes past its FNLT as a conflict; constraintSide reads where each date holds', () => {
  const D = 480;
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: [
      { id: 'A', start: t0, duration: 2 * D },
      { id: 'B', start: t0 + 2 * 1440, duration: D, preds: [{ source: 'A' }], constraint: { type: 'FNLT', date: (t0 + 1440 + 540) as Minute } },
      { id: 'C', start: t0, duration: D, constraint: { type: 'SNET', date: t0 as Minute } },
    ],
  });
  const withConstraint = taskReader({ ...fields, constraint: 'constraint' }, office);
  const result = scheduleStore(store, withConstraint, readLinks(store, withConstraint), { calendar: office, project: { start: t0 } });
  assert.ok(result?.ok);
  assert.deepEqual(result.conflicts, [{ task: 'B', violated: { kind: 'constraint' }, by: { kind: 'link', link: 'B:0' } }], 'the link wins and the FNLT is broken');
  assert.deepEqual(
    (['SNET', 'FNET', 'SNLT', 'FNLT', 'MSO', 'MFO'] as const).map((type) => constraintSide({ type, date: t0 as Minute })),
    ['after', 'after', 'before', 'before', 'fixed', 'fixed'],
  );
  assert.deepEqual([constraintSide({ type: 'ASAP' }), constraintSide({ type: 'ALAP' }), constraintSide(undefined)], [undefined, undefined, undefined], 'no date, no mark');
});

test('the full pass that moves a summary writes its duration where it holds one, and one undo restores every record', () => {
  const D = 480;
  const tueEnd = t0 + 1440 + 540;
  const records: Rec[] = [
    { id: 'S', kind: 'summary', start: t0, end: t0 + 540, duration: D },
    { id: 'A', parent: 'S', start: t0, duration: D },
    { id: 'B', parent: 'S', start: t0, duration: D, preds: [{ source: 'A' }] },
    { id: 'T', kind: 'summary', start: t0, end: t0 + 540 },
    { id: 'C', parent: 'T', start: t0, duration: D },
    { id: 'E', parent: 'T', start: t0, duration: D, preds: [{ source: 'C' }] },
  ];
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const result = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
  assert.ok(result?.ok);
  const fix = datesToFix(store, reader, result);
  store.transact((d) => fix.forEach((at, id) => d.update(id, (r) => reader.times.write(r, at))));
  assert.deepEqual(store.get('S'), { ...records[0], end: tueEnd, duration: 2 * D }, 'the summary duration follows its moved dates');
  assert.deepEqual(store.get('T'), { ...records[3], end: tueEnd }, 'a summary with no duration gets none');
  store.undo();
  assert.deepEqual(store.ids().map((id) => store.get(id)), records, 'one undo restores every record');
});

test('a summary with no start gets the span of its dated children from the full pass, as autoSchedule writes it', () => {
  const D = 480;
  const records: Rec[] = [
    { id: 'S', kind: 'summary', duration: 5 * D },
    { id: 'T', kind: 'summary', parent: 'S' },
    { id: 'A', parent: 'T', start: t0, duration: D },
    { id: 'B', parent: 'T', start: t0, duration: D, preds: [{ source: 'A' }] },
    { id: 'U', kind: 'summary', duration: D },
    { id: 'V', parent: 'U', duration: D },
  ];
  const fixed = (list: readonly Rec[]) => {
    const store = createStore<Rec>({ getId: (r) => r.id, records: list });
    const result = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
    assert.ok(result?.ok);
    const fix = datesToFix(store, reader, result);
    store.transact((d) => fix.forEach((at, id) => d.update(id, (r) => reader.times.write(r, at))));
    return store.ids().map((id) => store.get(id));
  };
  const tueEnd = t0 + 1440 + 540;
  const after = fixed(records);
  assert.deepEqual(after[0], { ...records[0], start: t0, end: tueEnd, duration: 2 * D }, 'start, end and the work between them');
  assert.deepEqual(after[1], { ...records[1], start: t0, end: tueEnd }, 'a summary with no duration gets none');
  assert.deepEqual(after.slice(4), records.slice(4), 'a summary of undated tasks stays undated');
  const auto = createStore<Rec>({ getId: (r) => r.id, records: [] });
  autoSchedule(auto, fields, { project: { start: t0 }, calendar: office });
  auto.transact((d) => records.forEach((r) => d.add(r)));
  assert.deepEqual(auto.ids().map((id) => auto.get(id)), after, 'autoSchedule writes the same records');
  const childless: Rec = { id: 'E', kind: 'summary', duration: D };
  assert.deepEqual(fixed([childless]), [childless], 'a childless summary with no dates gets none made up');
});

test('the full pass keeps the stored span of a childless summary and pushes its successors from it, as autoSchedule does', () => {
  const D = 480;
  const day = (n: number, hour: number) => t0 + n * 1440 + (hour - 8) * 60;
  const records: Rec[] = [
    { id: 'A', start: t0, end: day(0, 17), duration: D },
    { id: 'E', kind: 'summary', start: day(1, 8), end: day(3, 17), duration: 3 * D, preds: [{ source: 'A' }] },
    { id: 'X', start: day(2, 8), end: day(2, 17), duration: D, preds: [{ source: 'E' }] },
  ];
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const result = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, project: { start: t0 } });
  assert.ok(result?.ok);
  const fix = datesToFix(store, reader, result);
  assert.deepEqual([...fix], [['X', { start: day(4, 8), end: day(4, 17) }]], 'E keeps Tue 8:00 to Thu 17:00 and 3 days; X goes to Friday');
  const auto = createStore<Rec>({ getId: (r) => r.id, records: [] });
  autoSchedule(auto, fields, { project: { start: t0 }, calendar: office });
  auto.transact((d) => records.forEach((r) => d.add(r)));
  store.transact((d) => fix.forEach((at, id) => d.update(id, (r) => reader.times.write(r, at))));
  assert.deepEqual(auto.ids().map((id) => auto.get(id)), store.ids().map((id) => store.get(id)), 'autoSchedule writes the same records');
});

for (const mode of ['stored', 'rollup'] as const) {
  test(`${mode}: a summary whose leaves are all undated has no span, its stored dates aside; a childless summary keeps its own or has none`, () => {
    const store = createStore<Rec>({
      getId: (r) => r.id,
      records: [
        { id: 'S', kind: 'summary', start: t0, end: t0 + 540 },
        { id: 'V', parent: 'S', duration: 480 },
        { id: 'P', kind: 'summary', start: t0, end: t0 + 540 },
        { id: 'Q', kind: 'summary', parent: 'P' },
        { id: 'W', parent: 'Q' },
        { id: 'L', kind: 'summary', start: t0, end: t0 + 540 },
        { id: 'D', kind: 'summary' },
      ],
    });
    const spans = readSpans(store, reader, mode);
    assert.deepEqual(['S', 'V', 'P', 'Q', 'W', 'D'].filter((id) => spans.has(id)), [], 'no bar for a summary of undated leaves, nested or not');
    assert.deepEqual(spans.get('L'), { kind: 'summary', start: t0, end: t0 + 540 }, 'a summary with no children keeps its own dates');
  });
}

describe('split task', () => {
  type Split = Rec & { segments?: readonly Segment[] };
  const splitReader = taskReader<Split>({ ...fields, segments: 'segments' }, office);
  const day = (d: number): Segment => ({ start: (t0 + d * 1440) as Minute, end: (t0 + d * 1440 + 540) as Minute });
  // a works Monday and Tuesday. s works Monday and Wednesday, but follows a, so it belongs on Wednesday and Friday.
  const a: Split = { id: 'a', start: t0, end: day(1).end, duration: 960 };
  const s: Split = { id: 's', start: t0, duration: 960, segments: [day(0), day(2)], preds: [{ source: 'a' }] };

  test('a split task spans its segments and keeps them on its span; one segment is a plain span', () => {
    const one: Split = { id: 'one', start: t0, end: t0, segments: [day(3)] };
    const spans = readSpans(createStore<Split>({ getId: (r) => r.id, records: [a, s, one] }), splitReader, 'rollup');
    assert.deepEqual(spans.get('s'), { kind: 'task', start: day(0).start, end: day(2).end, segments: [day(0), day(2)] });
    assert.deepEqual(spans.get('one'), { kind: 'task', start: day(3).start, end: day(3).end });
  });

  test('the store schedule places a split task by its segments, and datesToFix writes only its segments and valued fields', () => {
    const store = createStore<Split>({ getId: (r) => r.id, records: [a, s] });
    const result = scheduleStore(store, splitReader, readLinks(store, splitReader), { calendar: office, project: { start: t0 } });
    assert.ok(result?.ok);
    assert.deepEqual(result.tasks.get('s')!.segments, [day(2), day(4)], 'both segments move past a');
    const fix = datesToFix(store, splitReader, result);
    assert.deepEqual([...fix.keys()], ['s']);
    const after = splitReader.times.write(s, fix.get('s')!);
    const keys = (Object.keys(after) as (keyof Split)[]).filter((k) => after[k] !== s[k]);
    assert.deepEqual(keys.sort(), ['segments', 'start'], 'no end field is made, and the duration (the segment work) stays');
    assert.deepEqual([after.segments, after.start], [[day(2), day(4)], day(2).start]);
    const fixed = createStore<Split>({ getId: (r) => r.id, records: [a, after] });
    const again = scheduleStore(fixed, splitReader, readLinks(fixed, splitReader), { calendar: office, project: { start: t0 } });
    assert.ok(again?.ok);
    assert.equal(datesToFix(fixed, splitReader, again).size, 0, 'a store at its schedule needs no fix');
  });

  test('shiftMember moves a split task as one block, writing its segments and only its valued fields', () => {
    const after = shiftMember(splitReader, s, 480);
    assert.deepEqual(after.segments, [day(1), day(3)], 'both segments one working day later, the gap kept');
    const keys = (Object.keys(after) as (keyof Split)[]).filter((k) => after[k] !== s[k]);
    assert.deepEqual(keys.sort(), ['segments', 'start'], 'no end field is made, and the duration stays');
    assert.deepEqual(shiftMember(splitReader, after, -480), s, 'and back');
  });
});

test('readRollups: flagged dated tasks and milestones under every summary ancestor', () => {
  type Roll = Rec & { roll?: boolean };
  const day = 1440;
  const records: Roll[] = [
    { id: 'P1', kind: 'summary' },
    { id: 'A', parent: 'P1', start: t0, duration: 960 },
    { id: 'M1', parent: 'P1', kind: 'milestone', start: t0 + 2 * day, roll: true },
    { id: 'B', parent: 'P1', start: t0 + 3 * day, duration: 960, roll: true },
    { id: 'U', parent: 'P1', roll: true },
    { id: 'P2', parent: 'P1', kind: 'summary' },
    { id: 'M3', parent: 'P2', kind: 'milestone', start: t0 + 10 * day, roll: true },
    { id: 'D', parent: 'P2', start: t0 + 9 * day, duration: 960 },
    { id: 'R', kind: 'milestone', start: t0 + 11 * day, roll: true },
  ];
  const store = createStore<Roll>({ getId: (r) => r.id, records });
  const rolled = taskReader<Roll>({ ...(fields as GanttFields<Roll>), rollup: 'roll' }, office);
  const spans = readSpans(store, rolled, 'rollup');
  assert.deepEqual([...readRollups(store, rolled, spans)], [['P1', ['M1', 'B', 'M3']], ['P2', ['M3']]]);
  assert.equal(readRollups(store, taskReader<Roll>(fields as GanttFields<Roll>, office), spans).size, 0, 'no rollup field, no markers');
});

test('summary progress is the work-weighted mean of its leaves', () => {
  type Done = Rec & { done?: number };
  const day = 1440;
  const records: Done[] = [
    { id: 'P', kind: 'summary' },
    { id: 'A', parent: 'P', start: t0, duration: 960, done: 0.5 },
    { id: 'B', parent: 'P', start: t0 + day, duration: 480, done: 1 },
    { id: 'C', parent: 'P', start: t0 + day, duration: 480 },
    { id: 'M', parent: 'P', kind: 'milestone', start: t0 + 2 * day, done: 0 },
    { id: 'U', parent: 'P', done: 0 },
    { id: 'Q', parent: 'P', kind: 'summary', done: 1 },
    { id: 'D', parent: 'Q', start: t0 + 3 * day, duration: 960, done: 0.25 },
    { id: 'E', kind: 'summary', done: 1 },
    { id: 'F', parent: 'E', kind: 'milestone', start: t0, done: 1 },
  ];
  const store = createStore<Done>({ getId: (r) => r.id, records });
  const done = taskReader<Done>({ ...(fields as GanttFields<Done>), progress: 'done' }, office);
  const spans = readSpans(store, done, 'rollup');
  // (960 x 0.5 + 480 x 1 + 480 x 0 + 960 x 0.25) / 2880: the milestone and the undated task count for nothing, a summary's own value is not read.
  assert.deepEqual([...summaryProgress(store, done, spans)], [['P', 1200 / 2880], ['Q', 0.25]]);
  assert.equal(summaryProgress(store, taskReader<Done>(fields as GanttFields<Done>, office), spans).size, 0, 'no progress field, no fill');
  // One summary counted on its own reads the tasks under it alone and lands on the same value.
  const children = taskChildren(store, done);
  assert.deepEqual([...children.get('P')!], ['A', 'B', 'C', 'M', 'U', 'Q']);
  for (const id of ['P', 'Q', 'E'])
    assert.deepEqual(
      [...summaryProgress(store, done, spans, undefined, { wanted: new Set([id]), children })],
      [...summaryProgress(store, done, spans)].filter(([k]) => k === id),
      id,
    );
  // The map holds what it was asked for, in the order the walk met them.
  assert.deepEqual([...summaryProgress(store, done, spans, undefined, { wanted: new Set(['P', 'Q']), children })].sort(), [['P', 1200 / 2880], ['Q', 0.25]]);
  const { parent: _parent, ...flat } = fields as GanttFields<Done>;
  assert.equal(taskChildren(store, taskReader<Done>(flat, office)).size, 0, 'no parent field, no children');
});

test('a summary counted on its own matches the whole pass, inactive branches and a cycle included', () => {
  type Live = Rec & { done?: number; on?: boolean };
  const day = 1440;
  const records: Live[] = [
    { id: 'P', kind: 'summary', on: true },
    { id: 'S', parent: 'P', kind: 'summary', on: false },
    { id: 'a', parent: 'S', start: t0, duration: 960, done: 0.5, on: false },
    { id: 'b', parent: 'S', start: t0 + day, duration: 480, done: 1, on: true },
    { id: 'T', parent: 'P', kind: 'summary', on: true },
    { id: 'c', parent: 'T', start: t0, duration: 480, done: 0.25, on: true },
    { id: 'd', parent: 'T', start: t0 + day, duration: 1440, done: 0, on: false },
    // A parent loop: neither record is reached from a root, and neither walk may hang on it.
    { id: 'x', parent: 'y', start: t0, duration: 480, done: 1, on: true },
    { id: 'y', parent: 'x', kind: 'summary', on: true },
  ];
  const store = createStore<Live>({ getId: (r) => r.id, records });
  const live = taskReader<Live>({ ...(fields as GanttFields<Live>), progress: 'done', active: 'on' }, office);
  const spans = readSpans(store, live, 'rollup');
  const whole = summaryProgress(store, live, spans);
  const children = taskChildren(store, live);
  assert.ok(whole.size > 0, 'the whole pass has values to match');
  for (const id of ['P', 'S', 'T', 'y'])
    assert.deepEqual([...summaryProgress(store, live, spans, undefined, { wanted: new Set([id]), children })], [...whole].filter(([k]) => k === id), id);
  // Every summary at once is the whole pass again.
  assert.deepEqual([...summaryProgress(store, live, spans, undefined, { wanted: new Set(['P', 'S', 'T', 'y']), children })].sort(), [...whole].sort());
});

test('readGroupSpans: each group row spans its dated members, grouped by the root value', () => {
  type Own = Rec & { owner?: string };
  const day = 1440;
  const records: Own[] = [
    { id: 'P', kind: 'summary' },
    { id: 'A', parent: 'P', start: t0, duration: 960, owner: 'Ann' },
    { id: 'B', parent: 'P', start: t0 + 2 * day, duration: 480, owner: 'Bo' },
    { id: 'C', start: t0 + day, duration: 480, owner: 'Ann' },
    { id: 'D', start: t0 + 6 * day, duration: 960, owner: 'Ann' },
    { id: 'U', owner: 'Bo' },
    { id: 'Y', start: t0, kind: 'milestone', owner: 'Zed' },
  ];
  const store = createStore<Own>({ getId: (r) => r.id, records });
  const r = taskReader<Own>(fields, office);
  const groupBy = [{ value: (o: Own) => o.owner ?? null, order: ['Ann', 'Bo', 'Cy'] }];
  const rows = deriveRows(store, { parent: (o) => o.parent, groupBy });
  const groups = rows.rows.flatMap((x) => (x.kind === 'group' ? [[x.value, x.count]] : []));
  assert.deepEqual(groups, [['Ann', 2], ['Bo', 1], ['Cy', 0], ['Zed', 1], [null, 3]], 'order first, then unlisted values sorted; P keeps A and B');
  const spans = readGroupSpans(store, r, readSpans(store, r, 'rollup'), groupBy);
  const end = (id: string) => readSpans(store, r, 'rollup').get(id)!.end;
  assert.deepEqual(spans.get('["Ann"]'), { start: t0 + day, end: end('D') });
  assert.equal(spans.get('["Bo"]'), undefined, 'no dated member, no span');
  assert.equal(spans.get('["Cy"]'), undefined);
  assert.deepEqual(spans.get('[null]'), { start: t0, end: end('B') }, 'A and B follow root P');
  assert.deepEqual(spans.get('["Zed"]'), { start: t0, end: t0 });
  assert.deepEqual(store.get('A'), records[1], 'records untouched');
});

describe('a predecessor whose task is not in the store', () => {
  const D = 480;
  const at = (day: number, hour = 8) => minuteFromCivil({ year: 2026, month: 11, day, hour });
  // `ext` is not a record. B waits for it; C waits for a loaded A, so the two paths can be told apart.
  const build = () =>
    createStore<Rec>({
      getId: (r) => r.id,
      records: [
        { id: 'A', start: at(2), end: at(2, 17), duration: D },
        // B waits for a loaded task first, so the unloaded one is the second item and its link must be numbered 1.
        { id: 'B', start: at(3), end: at(3, 17), duration: D, preds: [{ source: 'A' }, { source: 'ext' }] },
        { id: 'C', start: at(3), end: at(3, 17), duration: D, preds: [{ source: 'A' }] },
      ],
    });

  test('is read out of the record and is not a link', () => {
    const store = build();
    assert.deepEqual(
      [...unloadedPredecessors(store, reader)].map(([id, list]) => [id, list.map((u) => [u.at, u.predecessor.source])]),
      [['B', [[1, 'ext']]]],
      'only B waits for a task the store does not hold, and it is its second predecessor',
    );
    assert.deepEqual(readLinks(store, reader).map((l) => l.id), ['B:0', 'C:0'], 'a link needs both ends in the store');
  });

  test('holds the schedule only when the app gives dates and turns the limit on', () => {
    const store = build();
    const dates = { name: 'Deck', start: at(4), end: at(4, 17) };
    const free = scheduleStore(store, reader, readLinks(store, reader), { calendar: office });
    assert.ok(free?.ok);
    assert.equal(free.tasks.get('B')!.start, at(3), 'with no limit the schedule does not know the task');

    const named = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, unloaded: () => dates });
    assert.ok(named?.ok);
    assert.equal(named.tasks.get('B')!.start, at(3), 'a name and dates alone draw; they do not schedule');

    const held = scheduleStore(store, reader, readLinks(store, reader), { calendar: office, unloaded: () => ({ ...dates, limit: true }) });
    assert.ok(held?.ok);
    assert.equal(held.tasks.get('B')!.start, at(5), 'B waits for the working day after the unloaded task ends');
    assert.deepEqual(held.tasks.get('B')!.cause, { kind: 'link', link: 'B:1' }, 'the link is numbered by its place in the whole list, so it cannot clash with B:0');
    assert.equal(held.tasks.get('C')!.start, at(3), 'a task waiting for nothing unloaded does not move');
    assert.equal(held.tasks.has('ext'), false, 'the result holds no id the store does not, so an app can walk it');
    assert.deepEqual(held.conflicts.filter((c) => c.task === 'ext'), [], 'and names it in no conflict');
    assert.deepEqual([...datesToFix(store, reader, held).keys()], ['B'], 'only the store moves; nothing is written for a task it does not hold');
  });

  test('is pinned where the app put it, whatever the rest of the plan does', () => {
    const store = build();
    const held = scheduleStore(store, reader, readLinks(store, reader), {
      calendar: office,
      project: { start: at(2) },
      unloaded: (id) => (id === 'ext' ? { start: at(2), end: at(2, 17), limit: true } : undefined),
    });
    assert.ok(held?.ok);
    assert.equal(held.tasks.get('B')!.start, at(3), 'B already starts after it, so it does not move');
    assert.equal(held.start, at(2), 'the unloaded dates count in the project span');
  });
});

test('each project is held to its own status date, and nothing is without one per project', () => {
  const stated = taskReader<Rec>({ ...fields, projectKey: 'project', actualStart: 'begun' }, office);
  const store = createStore<Rec>({
    getId: (r) => r.id,
    records: ['p', 'q'].flatMap((p): Rec[] => [
      { id: p, kind: 'summary', project: p },
      { id: `${p}1`, parent: p, start: t0, end: t0 + 540, duration: 480 },
      { id: `${p}2`, parent: p, start: t0 + 1440, end: t0 + 1980, duration: 480, preds: [{ source: `${p}1`, type: 'FS' }] },
    ]),
  });
  const run = (o: { statusDate?: Minute; statusDates?: ReadonlyMap<string, Minute> }) => {
    const result = scheduleStore(store, stated, readLinks(store, stated), { calendar: office, ...o });
    if (!result?.ok) return assert.fail('no schedule');
    return [...result.tasks].filter(([id]) => id.toString().length === 2).map(([, t]) => (t.start - t0) / 1440);
  };
  assert.deepEqual(run({}), [0, 1, 0, 1]);
  assert.deepEqual(run({ statusDate: (t0 + 2880) as Minute }), [0, 1, 0, 1], 'one date for all only draws');
  assert.deepEqual(run({ statusDates: new Map([['q', (t0 + 2880) as Minute]]) }), [0, 1, 2, 3]);
  assert.equal(projectOf(store, stated, 'q2'), 'q', 'a task takes the project of its parent');
  const at = (n: number | null, project?: string) => ({ at: n as Minute | null, ...(project && { project }) });
  const rows = [at(1, 'p'), at(1, 'p'), at(1, 'q'), at(null), at(5), at(5)];
  assert.deepEqual(statusRuns(0, 6, (i) => rows[i]!), [{ from: 0, to: 2, at: 1, project: 'p' }, { from: 2, to: 3, at: 1, project: 'q' }, { from: 4, to: 6, at: 5 }]);
});
