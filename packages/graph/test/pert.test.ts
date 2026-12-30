import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id, type RecordField, type Store } from '@flowact/data';
import { layered, PERT_MESSAGES, pert, readGraph, type LayoutGraph, type PertFields, type PertGraph, type Point } from '@flowact/graph';
import { epochMs, keyField } from '@flowact/time';
import { scaleWidth, ticks, xOf, ZOOM_LEVELS } from '@flowact/timeline';
import { autoSchedule, minuteFromCivil, schedule, WorkCalendar, type DayHours, type Minute, type Predecessor, type ScheduledTask, type TaskKind } from '@flowact/scheduling';

interface Task {
  readonly id: string;
  readonly name?: string;
  readonly kind?: TaskKind;
  readonly parent?: string;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly preds?: readonly Predecessor[];
  readonly manual?: boolean;
  readonly active?: boolean;
  readonly unit?: 'work' | 'elapsed';
}

const hours: DayHours = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const MON = minuteFromCivil({ year: 2026, month: 11, day: 2, hour: 8 });
const fields: PertFields<Task> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds', name: 'name' };
const options = { id: (t: Task) => t.id, zone: 'UTC', calendar, locale: 'en-US', hourCycle: 'h23' as const };

/** A project the engine places (p and its four children) and four tasks it leaves out, one per reason to leave a task out. */
const records = (): Task[] => [
  { id: 'p', name: 'Project', kind: 'summary' },
  { id: 'a', name: 'Design', parent: 'p', start: MON, duration: 960 },
  { id: 'b', name: 'Build', parent: 'p', start: MON + 2 * 1440, duration: 480, preds: [{ source: 'a' }] },
  { id: 'c', name: 'Docs', parent: 'p', start: MON + 1440, duration: 240, preds: [{ source: 'a', type: 'SS', lag: 480 }] },
  { id: 'm', name: 'Ship', parent: 'p', kind: 'milestone', start: MON + 3 * 1440, preds: [{ source: 'b' }, { source: 'c' }, { source: 'gone' }] },
  { id: 'due', name: 'Due only', end: MON + 3 * 1440 + 120, duration: 120 },
  { id: 'open', name: 'Open', start: MON + 1440 },
  { id: 'gate', name: 'Gate', kind: 'milestone', end: MON + 1440 + 60 },
  { id: 'idea', name: 'Idea' },
];
const scheduled = (): Store<Task> => {
  const store = createStore<Task>({ getId: (t) => t.id, records: records() });
  autoSchedule(store, fields, { project: { start: MON as Minute }, calendar, zone: 'UTC' });
  return store;
};

const ids = ['p', 'a', 'b', 'c', 'm'];
/** The engine's own pass over the project's stored dates and links, written out by hand. */
const oracleOf = (store: Store<Task>) =>
  schedule<Id, string>({
    tasks: ids.map((id) => {
      const t = store.get(id)!;
      const base = { id, start: t.start as Minute, ...(t.parent && { parent: t.parent }) };
      return t.kind === 'summary' || t.kind === 'milestone' ? { ...base, kind: t.kind } : { ...base, kind: 'task' as const, duration: t.duration! };
    }),
    links: [
      { id: 'b:0', source: 'a', target: 'b', type: 'FS' },
      { id: 'c:0', source: 'a', target: 'c', type: 'SS', lag: 480 },
      { id: 'm:0', source: 'b', target: 'm', type: 'FS' },
      { id: 'm:1', source: 'c', target: 'm', type: 'FS' },
    ],
    project: { start: MON as Minute },
    calendar,
    gaps: 'preserve',
  });

test('PERT node values equal ScheduledTask of a schedule pass over the dates autoSchedule writes', () => {
  const store = scheduled();
  const p = pert(store, fields, options);
  const before = p.values('b')!.start!;
  store.transact((d) => d.update('a', (t) => ({ ...t, duration: 1440 })));
  assert.equal(p.values('b')!.start, before + 1440, 'Build moves a day once autoSchedule moves it');
  const oracle = oracleOf(store);
  if (!oracle.ok) return assert.fail('the oracle found a cycle');
  for (const id of ids) {
    const want: ScheduledTask<string> = oracle.tasks.get(id)!;
    const v = p.values(id)!;
    assert.deepEqual([v.start, v.end, v.scheduled], [want.start, want.end, want], id);
  }
  assert.deepEqual([p.values('a')!.duration, p.values('m')!.duration, p.values('c')!.scheduled!.totalSlack, p.values('b')!.scheduled!.critical], [1440, 0, 1200, true]);
});

test('a manual task keeps its stored start in PERT values, as in the Gantt pass', () => {
  const store = createStore<Task>({
    getId: (t) => t.id,
    records: [
      { id: 'a', start: MON, duration: 960 },
      { id: 'b', start: MON + 1440, duration: 480, preds: [{ source: 'a' }], manual: true },
    ],
  });
  const manual = pert(store, { ...fields, manual: 'manual' }, options);
  assert.deepEqual([manual.values('b')!.start, manual.values('b')!.scheduled!.cause.kind], [MON + 1440, 'fixed']);
  assert.equal(pert(store, fields, options).values('b')!.start, MON + 2 * 1440, 'unmapped, the flag is not read');
});

test('PERT text follows the Gantt rules for summaries, milestones and tasks the schedule leaves out', () => {
  const p = pert(scheduled(), fields, options);
  const line = (id: string) => {
    const t = p.text(id)!;
    return `${t.name}: ${[t.start ?? '-', t.end ?? '-', t.duration ?? '-', t.totalSlack ?? '-', t.freeSlack ?? '-'].join(' | ')}`;
  };
  assert.deepEqual(['p', 'a', 'c', 'm', 'due', 'open', 'gate', 'idea'].map(line), [
    'Project: Nov 2, 2026, 08:00 | Nov 4, 2026, 17:00 | 3d | 0m | 0m',
    'Design: Nov 2, 2026, 08:00 | Nov 3, 2026, 17:00 | 2d | 0m | 0m',
    'Docs: Nov 3, 2026, 08:00 | Nov 3, 2026, 12:00 | 4h | 1d 4h | 1d 4h',
    'Ship: Nov 4, 2026, 17:00 | Nov 4, 2026, 17:00 | 0m | 0m | 0m',
    'Due only: Nov 5, 2026, 08:00 | Nov 5, 2026, 10:00 | 2h | - | -',
    'Open: Nov 3, 2026, 08:00 | - | - | - | -',
    'Gate: - | Nov 3, 2026, 09:00 | - | - | -',
    'Idea: - | - | - | - | -',
  ]);
  assert.deepEqual(
    ['p', 'c', 'm', 'due', 'open', 'gate', 'idea'].map((id) => PERT_MESSAGES.values(p.text(id)!)),
    [
      'summary, start Nov 2, 2026, 08:00, end Nov 4, 2026, 17:00, duration 3d, total slack 0m, free slack 0m, critical',
      'start Nov 3, 2026, 08:00, end Nov 3, 2026, 12:00, duration 4h, total slack 1d 4h, free slack 1d 4h',
      'milestone, Nov 4, 2026, 17:00, total slack 0m, free slack 0m, critical',
      'start Nov 5, 2026, 08:00, end Nov 5, 2026, 10:00, duration 2h, not scheduled',
      'start Nov 3, 2026, 08:00, no end',
      'milestone, end Nov 3, 2026, 09:00, no start',
      'not scheduled',
    ],
  );
});

test('locale, hourCycle and calendarSystem change the text and write nothing', () => {
  const store = scheduled();
  const version = store.version;
  const snapshot = JSON.stringify(store.ids().map((id) => store.get(id)));
  const variants = [options, { ...options, locale: 'fa-IR', calendarSystem: 'persian', hourCycle: 'h12' as const }, { ...options, locale: 'ja-JP', calendarSystem: 'japanese' }];
  const texts = variants.map((o) => pert(store, fields, o).text('a')!.start);
  assert.equal(new Set(texts).size, 3, texts.join(' / '));
  assert.deepEqual([store.version, JSON.stringify(store.ids().map((id) => store.get(id)))], [version, snapshot]);
});

test('predecessors are the edges: Gantt link ids, the link type as kind, an outside source kept for the view to count', () => {
  const store = scheduled();
  const { fields: graph } = pert(store, fields, options).options;
  assert.deepEqual(
    graph.edges!.read().map((e) => `${e.id} ${e.source}>${e.target} ${e.kind}`),
    ['b:0 a>b FS', 'c:0 a>c SS', 'm:0 b>m FS', 'm:1 c>m FS', 'm:2 gone>m FS'],
  );
  const read = readGraph(store, graph);
  assert.deepEqual([read.edges.length, read.outside.map((e) => e.id), read.parent.size], [4, ['m:2'], 0], 'the task hierarchy is not a graph hierarchy');
});

test('a PERT connect writes the Gantt link entry; other entries stay the same objects; a cycle and a function field write nothing', () => {
  const store = scheduled();
  const edges = pert(store, fields, options).options.fields.edges!;
  const kept = store.get('m')!.preds!;
  assert.equal(edges.connect('a', 'm'), null);
  assert.deepEqual(store.get('m')!.preds!.at(-1), { source: 'a', type: 'FS' });
  assert.ok(store.get('m')!.preds!.slice(0, 3).every((p, i) => p === kept[i]), 'untouched entries are the same objects');
  assert.equal(edges.disconnect('m:1'), null);
  assert.deepEqual(store.get('m')!.preds!.map((p) => p.source), ['b', 'gone', 'a']);
  const version = store.version;
  assert.deepEqual(edges.connect('m', 'a'), { kind: 'cycle', path: ['a', 'm'] });
  assert.deepEqual(edges.connect('b', 'm', 'FS'), { kind: 'duplicate' });
  assert.throws(() => edges.setKind('m:0', 'next'), RangeError);
  assert.equal(store.version, version);
  const fixed = pert(store, { ...fields, predecessors: (t: Task) => t.preds }, options).options.fields.edges!;
  assert.deepEqual([fixed.writable, fixed.connect('a', 'open'), store.version], [false, { kind: 'read-only' }, version]);
});

test('a predecessors accessor makes the edges writable: connect and disconnect write the nested field and keep the other keys', () => {
  interface Nested {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly start: number;
    readonly duration: number;
    readonly dep: { readonly blocks?: readonly Predecessor[]; readonly tag: string };
  }
  const blocks: RecordField<Nested, readonly Predecessor[]> = { read: (r) => r.dep.blocks, write: (r, list) => ({ ...r, dep: { ...r.dep, blocks: list } }) };
  const store = createStore<Nested>({
    getId: (r) => r.id,
    historyLimit: 20,
    records: [
      { id: 'a', name: 'Design', note: 'first', start: MON, duration: 480, dep: { tag: 'x' } },
      { id: 'b', name: 'Build', note: 'second', start: MON + 1440, duration: 480, dep: { tag: 'y', blocks: [{ source: 'a' }] } },
      { id: 'c', name: 'Docs', note: 'third', start: MON + 2 * 1440, duration: 480, dep: { tag: 'z' } },
    ],
  });
  const edges = pert(store, { start: 'start', duration: 'duration', predecessors: blocks, name: 'name' }, { ...options, id: (r: Nested) => r.id }).options.fields.edges!;
  assert.equal(edges.writable, true, 'an accessor is writable, unlike a read function');
  assert.deepEqual(edges.read().map((e) => e.id), ['b:0']);
  assert.equal(edges.connect('b', 'c', 'SS'), null);
  assert.deepEqual(store.get('c')!.dep, { tag: 'z', blocks: [{ source: 'b', type: 'SS' }] }, 'the link is written in the nested field, its sibling key kept');
  assert.equal(store.get('c')!.note, 'third', 'the other keys of the record stay as they were');
  assert.equal(edges.disconnect('b:0'), null);
  assert.deepEqual(store.get('b')!.dep, { tag: 'y', blocks: [] }, 'the removal writes the nested field alone');
  store.undo();
  assert.deepEqual(store.get('b')!.dep.blocks, [{ source: 'a' }], 'one undo puts the removed link back');
  store.undo();
  assert.deepEqual(store.get('c')!.dep, { tag: 'z' }, 'one undo takes the added link back');
});

test('the view picks from the four link types, each a kind setKind takes; a retype writes the Gantt column item shape', () => {
  const store = scheduled();
  const { options: view } = pert(store, fields, options);
  assert.deepEqual(view.kinds, ['FS', 'SS', 'FF', 'SF']);
  assert.equal(typeof view.edgeEditor, 'function', 'writable predecessors get the lag editor');
  const edges = view.fields.edges!;
  for (const kind of view.kinds!) assert.equal(edges.setKind('c:0', kind), null, kind);
  assert.deepEqual(store.get('c')!.preds, [{ source: 'a', type: 'SF', lag: 480 }], 'the lag stays with a retyped entry');
  store.transact((d) => d.update('b', { preds: [{ source: 'a', type: 'FS', lag: 0, note: 'kept' } as Predecessor] }));
  assert.equal(edges.setKind('b:0', 'FF'), null);
  assert.deepEqual(store.get('b')!.preds, [{ source: 'a', type: 'FF', note: 'kept' }], 'a lag of 0 is left out, as the Gantt column writes it');
  assert.equal(pert(store, { ...fields, predecessors: (t: Task) => t.preds }, options).options.edgeEditor, undefined, 'no editor without a writable field');
});

test('a given schedule result is shown as is; with no result every task shows its stored dates and no slack', () => {
  const store = scheduled();
  const p = pert(store, fields, { ...options, result: { ok: false, cycles: [] } });
  assert.deepEqual([p.values('a'), p.text('a')!.scheduled, p.values('p')], [{ kind: 'task', start: MON, end: MON + 1440 + 540, duration: 960 }, false, { kind: 'summary' }]);
});

test('critical nodes and edges equal the schedule result, before and after an edit moves the critical path', () => {
  const store = scheduled();
  const p = pert(store, fields, options);
  const { marks, fields: graph } = p.options;
  const check = (label: string): void => {
    const oracle = oracleOf(store);
    if (!oracle.ok) return assert.fail('the oracle found a cycle');
    const nodes = store.ids().filter((id) => marks!.node!(id).includes('critical'));
    const edges = graph.edges!.read().filter((e) => marks!.edge!(e.id).includes('critical')).map((e) => e.id);
    assert.deepEqual(nodes, ids.filter((id) => oracle.tasks.get(id)!.critical), `${label}: critical nodes`);
    assert.deepEqual(edges, [...oracle.criticalLinks].sort(), `${label}: critical edges`);
    for (const id of store.ids()) assert.equal(PERT_MESSAGES.values(p.text(id)!).endsWith(', critical'), nodes.includes(String(id)), `${label}: ${id} values line`);
  };
  check('first');
  assert.deepEqual(graph.edges!.read().filter((e) => marks!.edge!(e.id).length).map((e) => e.id), ['b:0', 'm:0'], 'Design, Build, Ship is the critical path');
  store.transact((d) => d.update('c', (t) => ({ ...t, duration: 1920 })));
  check('after Docs grows');
  assert.deepEqual(graph.edges!.read().filter((e) => marks!.edge!(e.id).length).map((e) => e.id), ['c:0', 'm:1'], 'Docs takes the critical path');
});

test('a partial messages table replaces only its keys; the rest keep the defaults, in text and the default template', () => {
  const store = scheduled();
  /** The default card for `id`, drawn into stand-in elements: its hidden values text, title and badge. */
  const drawn = (p: ReturnType<typeof pert<Task>>, id: string): string[] => {
    type Fake = { textContent: string; className: string; attrs: Map<string, string>; [k: string]: unknown };
    const all: Fake[] = [];
    const doc = { createElement: () => fake(), createElementNS: () => fake(), addEventListener() {}, adoptedStyleSheets: [], defaultView: { CSSStyleSheet: class { replaceSync() {} } } };
    function fake(): Fake {
      const attrs = new Map<string, string>();
      const el: Fake = { textContent: '', className: '', attrs, dataset: {}, style: {}, isConnected: true, ownerDocument: doc, getRootNode: () => doc, append() {}, replaceChildren() {}, setAttribute: (k: string, v: string) => attrs.set(k, v) };
      all.push(el);
      return el;
    }
    const el = fake();
    p.node(el as unknown as HTMLElement).update(store.get(id)!, 0);
    const text = (c: string): string => all.find((x) => x.className === c)!.textContent;
    return [text('fs-graph-pert-values'), text('fs-graph-pert-name'), text('fs-badge is-num')];
  };
  const durations = pert(store, fields, { ...options, messages: { duration: (w) => `${w} min` } });
  assert.deepEqual([durations.text('c')!.duration, durations.text('c')!.totalSlack], ['240 min', '720 min']);
  assert.deepEqual(drawn(durations, 'c'), ['start Nov 3, 2026, 08:00, end Nov 3, 2026, 12:00, duration 240 min, total slack 720 min, free slack 720 min', 'Docs', '240 min'], 'default values over the custom duration');
  const values = pert(store, fields, { ...options, messages: { values: (t) => `slack ${t.totalSlack}` } });
  assert.deepEqual(drawn(values, 'c'), ['slack 1d 4h', 'Docs', '4h'], 'custom values over the default duration');
});

test('workDay and units set the duration and slack text; a messages.duration gets them', () => {
  const store = scheduled();
  const units = { w: 'W', d: 'T', h: 'S', m: 'M' };
  const p = pert(store, fields, { ...options, workDay: { hoursPerDay: 10, daysPerWeek: 5 }, units });
  assert.deepEqual([p.text('a')!.duration, p.text('c')!.totalSlack], ['1T 6S', '1T 2S'], '960 and 720 work minutes on a 10 hour day');
  assert.deepEqual([pert(store, fields, options).text('a')!.duration, pert(store, fields, options).text('c')!.totalSlack], ['2d', '1d 4h'], 'default 8 hour day, English letters');
  const got: unknown[] = [];
  pert(store, fields, { ...options, workDay: { hoursPerDay: 10, daysPerWeek: 5 }, units, messages: { duration: (...a) => (got.push(a), '') } }).text('a');
  assert.deepEqual(got[0], [960, 600, units]);
});

test('a store with parents and no summary kind is refused when pert() is called', () => {
  const store = scheduled();
  const { kind: _, ...noKind } = fields;
  assert.throws(() => pert(store, noKind, options), RangeError);
  const { parent: __, ...flat } = noKind;
  assert.equal(pert(store, flat, options).values('a')!.kind, 'task', 'without parent every record is a task');
});

test("tasks 1 and '1' with a predecessor each draw two edges with the listEdges id rule, which the critical marks use too", () => {
  type T = Omit<Task, 'id'> & { readonly id: Id };
  const store = createStore<T>({
    getId: (t) => t.id,
    records: [
      { id: 's', start: MON, duration: 480 },
      { id: 1, start: MON + 1440, duration: 240, preds: [{ source: 's' }] },
      { id: '1', start: MON + 1440, duration: 960, preds: [{ source: 's' }] },
    ],
  });
  const { options: view } = pert(store, fields as unknown as PertFields<T>, { ...options, id: (t: T) => t.id });
  const edges = view.fields.edges!;
  assert.deepEqual(edges.read().map((e) => e.id), ['1:0', '1:0#1']);
  const read = readGraph(store, view.fields);
  assert.equal(layered({ nodes: read.nodes.map((id) => ({ id, width: 240, height: 72 })), edges: read.edges }).edges.size, 2, 'layered places both');
  assert.deepEqual([view.marks!.edge!('1:0'), view.marks!.edge!('1:0#1')], [[], ['critical']], "the long task '1' is on the critical path, 1 is not");
  assert.equal(edges.disconnect('1:0#1'), null);
  assert.deepEqual([store.get(1)!.preds, store.get('1')!.preds], [[{ source: 's' }], []]);
});

const day = ZOOM_LEVELS.find((z) => z.name === 'day')!;
const pointOfId = (p: PertGraph<Task>, store: Store<Task>, id: string) => (p.options.fields.position as RecordField<Task, Point | undefined>).read(store.get(id)!);

test('time-axis layout puts each node at its start x, one row each in layered reading order', () => {
  const store = scheduled();
  const p = pert(store, fields, { ...options, timeAxis: { zoom: day } });
  const scale = p.scale()!;
  assert.equal(scale.origin, MON - 480 - 2 * 1440, 'two day cells before the earliest start, as the Gantt scale');
  const dated = ['p', 'a', 'b', 'c', 'm', 'due', 'open', 'gate'];
  const at = new Map(dated.map((id) => [id, pointOfId(p, store, id)!]));
  for (const id of dated) assert.equal(at.get(id)!.x, xOf(scale, p.values(id)!.start ?? p.values(id)!.end!), id);
  assert.equal(p.values('gate')!.start, undefined, 'a milestone with an end only sits at its end');
  assert.equal(at.get('a')!.x, ((2 * 1440 + 480) * 40) / 1440, 'Design starts 2 days 8 hours after the scale origin, 40 px a day');
  assert.equal(pointOfId(p, store, 'idea'), undefined, 'an undated node has no position');
  assert.deepEqual(readGraph(p.options.store, p.options.fields).nodes, dated, 'the view store leaves the undated node out');
  assert.deepEqual([...at.values()].map((q) => q.y).sort((x, y) => x - y), dated.map((_, i) => i * (72 + 24)), 'one row per node');
  const y = (id: string) => at.get(id)!.y;
  assert.ok(y('a') < y('b') && y('a') < y('c') && Math.max(y('b'), y('c')) < y('m'), 'rows follow the layers');
  store.transact((d) => d.update('a', (t) => ({ ...t, duration: 1440 })));
  assert.equal(pointOfId(p, store, 'b')!.x, xOf(p.scale()!, p.values('b')!.start!), 'a store change moves the node');
  assert.equal(pert(store, fields, options).options.fields.position, undefined, 'no position without timeAxis');
});

test('nodeText is the task name and its values line; on a time axis undrawn lists the undated tasks', () => {
  const store = scheduled();
  const plain = pert(store, fields, options);
  assert.deepEqual(plain.options.nodeText!('b'), { name: 'Build', values: PERT_MESSAGES.values(plain.text('b')!) });
  assert.equal(plain.options.nodeText!('gone'), undefined, 'an id outside the store has no text');
  assert.equal(plain.options.undrawn, undefined, 'the layered layout draws every node');
  const timed = pert(store, fields, { ...options, timeAxis: { zoom: day } });
  assert.deepEqual(timed.options.undrawn!(), ['idea']);
  assert.equal(timed.options.nodeText!('idea')!.values, 'not scheduled');
  store.transact((d) => d.update('idea', (t) => ({ ...t, start: MON })));
  assert.deepEqual(timed.options.undrawn!(), [], 'a date draws it');
});

test('time-axis layout with hideNonWorking folds the weekend away as the Gantt scale does', () => {
  const store = createStore<Task>({ getId: (t) => t.id, records: [{ id: 'fri', start: MON + 4 * 1440, duration: 480 }, { id: 'mon', start: MON + 7 * 1440, duration: 480 }] });
  const dx = (hideNonWorking: boolean) => {
    const p = pert(store, fields, { ...options, timeAxis: { zoom: day, hideNonWorking } });
    return Math.round(pointOfId(p, store, 'mon')!.x - pointOfId(p, store, 'fri')!.x);
  };
  assert.deepEqual([dx(false), dx(true)], [120, 40], 'Friday to Monday is three day cells, one with Saturday and Sunday hidden');
});

test('time-axis layout on a DST day: 24 hour ticks, a node on the tick of its wall hour, both 01:30s on one x', () => {
  interface At {
    readonly id: string;
    readonly start: number;
    readonly end: number;
  }
  const allDay = new WorkCalendar({ week: [[[0, 1440]], [[0, 1440]], [[0, 1440]], [[0, 1440]], [[0, 1440]], [[0, 1440]], [[0, 1440]]] });
  const hour = Date.UTC(2026, 10, 1, 0) / 60_000;
  const rec = (id: string, utcHour: number): At => ({ id, start: (hour + utcHour * 60) * 60_000, end: (hour + utcHour * 60 + 60) * 60_000 });
  // New York leaves DST at 06:00 UTC on 2026-11-01: 05:30 and 06:30 UTC are both 01:30 on the wall, 08:00 UTC is 03:00.
  // `day` spans the wall day, 25 elapsed hours, so the scale holds all of its cells.
  const store = createStore<At>({ getId: (t) => t.id, records: [rec('first', 5.5), rec('second', 6.5), rec('three', 8), { id: 'day', start: (hour + 240) * 60_000, end: (hour + 1740) * 60_000 }] });
  const atFields: PertFields<At> = { start: keyField('start', epochMs), end: keyField('end', epochMs) };
  const p = pert(store, atFields, { id: (t) => t.id, zone: 'America/New_York', calendar: allDay, timeAxis: { zoom: ZOOM_LEVELS.find((z) => z.name === 'hour')! } });
  const scale = p.scale()!;
  const midnight = minuteFromCivil({ year: 2026, month: 11, day: 1 });
  const cells = ticks(scale, 0, scaleWidth(scale)).at(-1)!.cells.filter((c) => c.start >= midnight && c.start < midnight + 1440);
  assert.equal(cells.length, 24, 'the DST day has 24 hour cells');
  const x = (id: string) => (p.options.fields.position as RecordField<At, Point | undefined>).read(store.get(id)!)!.x;
  assert.equal(x('three'), cells[3]!.x, '03:00 EST is on the 03:00 tick');
  assert.equal(x('first'), x('second'), 'the repeated hour is one cell');
  assert.equal(x('first'), cells[1]!.x + cells[1]!.width / 2);
});

test('an inactive task is left out of the PERT schedule; under an inactive summary container every member is', () => {
  const store = scheduled();
  const flagged = { ...fields, active: 'active' } as const;
  const stored = store.get('b')!.start;
  store.transact((d) => d.update('b', (t) => ({ ...t, active: false })));
  const p = pert(store, flagged, options);
  assert.deepEqual([p.values('b')!.start, p.values('b')!.scheduled, p.text('b')!.scheduled], [stored, undefined, false], 'Build keeps its stored dates and is not scheduled');
  assert.deepEqual([p.values('m')!.scheduled!.cause, p.values('m')!.scheduled!.critical], [{ kind: 'current' }, false], 'the Build link no longer binds Ship, which keeps its place off the critical path');
  assert.equal(pert(store, fields, options).values('b')!.scheduled !== undefined, true, 'unmapped, the flag is not read');
  store.transact((d) => d.update('p', (t) => ({ ...t, active: false })));
  const boxed = pert(store, flagged, { ...options, summaries: 'container' });
  assert.deepEqual(['p', 'a', 'c', 'm'].map((id) => boxed.values(id)!.scheduled), [undefined, undefined, undefined, undefined], 'every member is left out, and so is the summary');
  assert.equal(boxed.options.container!('p'), 'group', 'the summary still boxes its members');
});

test("container mode boxes a summary's descendants in layered and time-axis layouts", () => {
  const store = scheduled();
  const members = ['a', 'b', 'c', 'm'];
  const inside = (o: { x: number; y: number; width: number; height: number }, i: { x: number; y: number; width: number; height: number }) =>
    i.x >= o.x && i.y >= o.y && i.x + i.width <= o.x + o.width && i.y + i.height <= o.y + o.height;
  /** The layout input the view builds: drawn nodes, their parents and edges. */
  const input = (p: PertGraph<Task>): LayoutGraph => {
    const read = readGraph(p.options.store, p.options.fields);
    const { width, height } = p.options.nodeSize!;
    return { nodes: read.nodes.map((id) => ({ id, width, height, ...(read.parent.has(id) && { parent: read.parent.get(id)! }) })), edges: read.edges };
  };
  const plain = pert(store, fields, options);
  assert.deepEqual([plain.options.fields.parent, plain.options.container, plain.options.layout], [undefined, undefined, undefined], "'node', the default, passes no hierarchy");

  const p = pert(store, fields, { ...options, summaries: 'container' });
  assert.deepEqual(readGraph(p.options.store, p.options.fields).parent, new Map(members.map((id) => [id, 'p'])), 'the parent field is the graph hierarchy');
  assert.deepEqual(['p', 'a', 'due'].map((id) => p.options.container!(id)), ['group', undefined, undefined], 'a summary is a group');
  const before = store.get('a')!;
  assert.equal((p.options.fields.parent as RecordField<Task, Id | undefined>).write(before, 'due'), before, 'PERT writes no parent');
  const laid = p.options.layout!(input(p), null);
  for (const id of members) assert.ok(inside(laid.nodes.get('p')!, laid.nodes.get(id)!), `layered: ${id} is in the summary box`);

  const timed = pert(store, fields, { ...options, summaries: 'container', timeAxis: { zoom: day } });
  const scale = timed.scale()!;
  assert.equal(timed.options.fields.position, undefined, 'the time-axis boxes come from the layout option');
  const g = input(timed);
  const boxes = timed.options.layout!(g, null).nodes;
  assert.deepEqual([...boxes.keys()].sort(), g.nodes.map((n) => n.id).sort(), 'a box per drawn node');
  for (const id of ['a', 'b', 'c', 'm', 'due', 'open', 'gate']) assert.equal(boxes.get(id)!.x, xOf(scale, timed.values(id)!.start ?? timed.values(id)!.end!), `${id} at its start x`);
  const box = boxes.get('p')!;
  const kids = members.map((id) => boxes.get(id)!);
  assert.equal(box.x, Math.min(...kids.map((k) => k.x)) - 12, "the box starts 12 px before its children's first x");
  assert.equal(box.x + box.width, Math.max(...kids.map((k) => k.x + k.width)) + 12, "the box ends 12 px past its children's last right edge");
  assert.equal(Math.min(...kids.map((k) => k.y)) - box.y, 32 + 24, 'a 32 px header band, then room for a line and its arrowhead');
  for (const id of members) assert.ok(inside(box, boxes.get(id)!), `time axis: ${id} is in the summary box`);
  for (const id of ['due', 'open', 'gate']) {
    const b = boxes.get(id)!;
    assert.ok(b.y >= box.y + box.height || b.y + b.height <= box.y, `${id}, outside the summary, has a row outside its box`);
  }
  const rows = [...boxes].filter(([id]) => id !== 'p').map(([, b]) => b);
  for (const a of rows) for (const b of rows) if (a !== b) assert.ok(a.y >= b.y + b.height || a.y + a.height <= b.y, 'one row per node');
  const collapsed = { nodes: g.nodes.filter((n) => !members.includes(String(n.id))), edges: [] };
  assert.equal(timed.options.layout!(collapsed, null).nodes.get('p')!.width, timed.options.nodeSize!.width, 'a collapsed summary is one node box');
});

test('container mode: one more nesting level adds 12 px a side; paths are orthogonal and keep off cards and headers', () => {
  const store = createStore<Task>({
    getId: (t) => t.id,
    records: [
      { id: 'p', name: 'Project', kind: 'summary' },
      { id: 'q', name: 'Phase', kind: 'summary', parent: 'p' },
      { id: 'a', name: 'Design', parent: 'q', start: MON, duration: 960 },
      { id: 'b', name: 'Build', parent: 'q', start: MON + 2 * 1440, duration: 480, preds: [{ source: 'a' }] },
      { id: 'c', name: 'Docs', parent: 'p', start: MON + 1440, duration: 240, preds: [{ source: 'a' }] },
      { id: 'm', name: 'Ship', parent: 'p', kind: 'milestone', start: MON + 3 * 1440, preds: [{ source: 'b' }, { source: 'c' }] },
      { id: 'x', name: 'Outside', start: MON, duration: 480 },
      { id: 'y', name: 'After', start: MON + 4 * 1440, duration: 480, preds: [{ source: 'x' }, { source: 'm' }, { source: 'a' }] },
    ],
  });
  autoSchedule(store, fields, { project: { start: MON as Minute }, calendar, zone: 'UTC' });
  for (const timeAxis of [undefined, { zoom: day }]) {
    const p: PertGraph<Task> = pert(store, fields, { ...options, summaries: 'container', ...(timeAxis && { timeAxis }) });
    const read = readGraph(p.options.store, p.options.fields);
    const g: LayoutGraph = { nodes: read.nodes.map((id) => ({ id, ...p.options.nodeSize!, ...(read.parent.has(id) && { parent: read.parent.get(id)! }) })), edges: read.edges };
    const laid = p.options.layout!(g, null);
    const at = (id: Id) => laid.nodes.get(id)!;
    const where = timeAxis ? 'time axis' : 'layered';
    if (timeAxis) {
      const span = (ids: Id[]) => [Math.min(...ids.map((id) => at(id).x)), Math.max(...ids.map((id) => at(id).x + at(id).width))];
      const [lo, hi] = span(['a', 'b', 'c', 'm']);
      assert.deepEqual([at('q').x, at('q').x + at('q').width], [span(['a', 'b'])[0]! - 12, span(['a', 'b'])[1]! + 12], 'the inner box: its children plus 12 px');
      assert.deepEqual([at('p').x, at('p').x + at('p').width], [Math.min(lo!, at('q').x) - 12, Math.max(hi!, at('q').x + at('q').width) + 12], 'the outer box: what it holds plus 12 px, so 24 past a grandchild');
    }
    assert.deepEqual([...laid.edges.keys()].sort(), read.edges.map((e) => e.id).sort(), `${where}: a path per edge`);
    const cards = ['a', 'b', 'c', 'm', 'x', 'y'];
    for (const e of read.edges) {
      const pts = laid.edges.get(e.id)!.points;
      for (let k = 1; k < pts.length; k++) {
        const [u, v] = [pts[k - 1]!, pts[k]!];
        assert.ok(u.x === v.x || u.y === v.y, `${where}: ${e.id} turns at right angles only`);
        const [x0, x1, y0, y1] = [Math.min(u.x, v.x), Math.max(u.x, v.x), Math.min(u.y, v.y), Math.max(u.y, v.y)];
        const through = (b: { x: number; y: number; width: number; height: number }) => x1 > b.x && x0 < b.x + b.width && y1 > b.y && y0 < b.y + b.height;
        for (const id of cards) assert.ok(!through(at(id)), `${where}: ${e.id} keeps off card ${id}`);
        for (const id of ['p', 'q']) {
          const b = at(id);
          assert.ok(!through({ x: b.x, y: b.y, width: b.width, height: 32 }), `${where}: ${e.id} keeps off the header of ${id}`);
        }
      }
    }
  }
});

test('a lag unit rides through the graph: a retype keeps it, and the schedule reads it', () => {
  const store = scheduled();
  const edges = pert(store, fields, options).options.fields.edges!;
  store.transact((d) => d.update('c', (t) => ({ ...t, preds: [{ source: 'a', type: 'SS', lag: 1440, lagUnit: 'elapsed' }] as Predecessor[] })));
  assert.equal(edges.setKind('c:0', 'FF'), null);
  assert.deepEqual(store.get('c')!.preds, [{ source: 'a', type: 'FF', lag: 1440, lagUnit: 'elapsed' }], 'a retype keeps the lag unit');
  // Design, a 2 day task from Monday 08:00, ends Tuesday 17:00; Docs then finishes 24 clock hours later, on Wednesday.
  store.transact((d) => d.update('c', (t) => ({ ...t, preds: [{ source: 'a', type: 'FF', lag: 1440, lagUnit: 'elapsed' }] as Predecessor[] })));
  assert.equal(pert(store, fields, options).values('c')!.end, MON + 2 * 1440 + 540, 'the elapsed lag reaches the next working minute');
  store.transact((d) => d.update('c', (t) => ({ ...t, preds: [{ source: 'a', type: 'FS', lag: 50, lagUnit: 'percent' }] as Predecessor[] })));
  assert.equal(pert(store, fields, options).values('c')!.start, MON + 3 * 1440, 'half of 960 work minutes after Design ends');
});

// PERT runs its own schedule pass, so it has to build the same ScheduleTasks the Gantt builds or it dates a clock-time
// task on the work calendar and disagrees with the bars beside it. 2026-12-04 is a Friday.
test('a clock-time task keeps its real length in PERT, as the engine places it', () => {
  const dec = (day: number, hour: number) => minuteFromCivil({ year: 2026, month: 12, day, hour });
  const tasks: Task[] = [
    { id: 'pour', name: 'Pour', start: dec(4, 8), duration: 480 },
    { id: 'cure', name: 'Cure', start: dec(4, 8), duration: 24 * 60, unit: 'elapsed', preds: [{ source: 'pour' }] },
    { id: 'strip', name: 'Strip', start: dec(4, 8), duration: 240, preds: [{ source: 'cure' }] },
  ];
  const map: PertFields<Task> = { ...fields, durationUnit: 'unit' };
  const store = createStore<Task>({ getId: (t) => t.id, records: tasks });
  autoSchedule(store, map, { project: { start: dec(4, 8) }, calendar, zone: 'UTC' });
  const g = pert(store, map, options);
  // The same input through the engine itself, which is what the bars beside the graph are drawn from.
  const want = schedule({
    project: { start: dec(4, 8) },
    calendar,
    tasks: tasks.map((t) => ({ id: t.id, kind: 'task' as const, duration: t.duration!, ...(t.unit === 'elapsed' && { durationUnit: 'elapsed' as const }), start: store.get(t.id)!.start as Minute })),
    links: tasks.flatMap((t) => (t.preds ?? []).map((p, i) => ({ id: `${t.id}${i}`, source: p.source as string, target: t.id, type: 'FS' as const }))),
    gaps: 'preserve',
  });
  assert.ok(want.ok);
  for (const t of tasks) {
    const node = g.values(t.id)!;
    const w: ScheduledTask<string> = want.tasks.get(t.id)!;
    assert.deepEqual([node.start, node.end], [w.start, w.end], `${t.id} dates`);
    assert.equal(node.scheduled?.totalSlack, w.totalSlack, `${t.id} total slack`);
    assert.equal(node.scheduled?.critical, w.critical, `${t.id} critical`);
    assert.equal(node.duration, t.duration, `${t.id} length`);
  }
  assert.deepEqual([g.values('cure')!.start, g.values('cure')!.end], [dec(4, 17), dec(5, 17)], 'the cure runs through Saturday, not over the weekend');
});
