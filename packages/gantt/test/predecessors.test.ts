// Predecessor text and the predecessor column's writes on the specs' vectors, without a DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type RecordField, type Store } from '@flowact/data';
import type { Predecessor } from '@flowact/scheduling';
import { predecessorColumn, type PredecessorRefs } from '../src/index.ts';
import { EditRefused, formatPredecessors, parsePredecessors } from '../src/predecessors.ts';

interface T {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  readonly preds?: readonly Predecessor[];
}

const fields = { predecessors: 'preds', parent: 'parent' } as const;
const day = { hoursPerDay: 8, daysPerWeek: 5 };
const ids = (list: readonly string[]): PredecessorRefs => ({ of: (id) => String(id), id: (ref) => (list.includes(ref) ? ref : undefined) });
const refs = ids(['1', '2', '3', '4']);
const parse = (text: string, r = refs) => parsePredecessors(text, r, day);
const make = (records: T[]): Store<T> => createStore<T>({ getId: (r) => r.id, records });
const tasks = (t3?: readonly Predecessor[]): T[] => [
  { id: '1', name: 'T1' },
  { id: '2', name: 'T2', preds: [{ source: '1' }] },
  { id: '3', name: 'T3', ...(t3 && { preds: t3 }) },
  { id: '4', name: 'T4' },
];

/** Commits `text` in the column as the grid does: parse, then set inside one transaction. */
function commit(s: Store<T>, id: string, text: string): { readonly error?: string; readonly changed: readonly string[] } {
  const col = predecessorColumn(s, fields);
  const before = s.get(id)!;
  const value = col.parse!(text, before);
  if (value instanceof Error) return { error: value.message, changed: [] };
  try {
    const tx = s.transact((d) => d.update(id, (r) => col.set!(r, value)));
    const after = s.get(id)!;
    return { changed: tx ? Object.keys({ ...before, ...after }).filter((k) => before[k as keyof T] !== after[k as keyof T]) : [] };
  } catch (err) {
    assert.ok(err instanceof EditRefused, String(err));
    return { error: err.refusal.kind, changed: [] };
  }
}

test('lists split on comma or semicolon, types in any case, spaces anywhere', () => {
  assert.deepEqual(parse('1, 2SS+1d'), [{ source: '1', type: 'FS', lag: 0 }, { source: '2', type: 'SS', lag: 480 }]);
  assert.deepEqual(parse('1FS-4h;2FF'), [{ source: '1', type: 'FS', lag: -240 }, { source: '2', type: 'FF', lag: 0 }]);
  assert.deepEqual(['1fs', '1SS', '1FF', '1SF'].map((t) => (parse(t) as Predecessor[])[0]!.type), ['FS', 'SS', 'FF', 'SF']);
  assert.deepEqual(parse('1 SS+2h'), [{ source: '1', type: 'SS', lag: 120 }]);
  assert.deepEqual(parse(' 1 , ; 2 ss + 1d 4h '), [{ source: '1', type: 'FS', lag: 0 }, { source: '2', type: 'SS', lag: 720 }]);
  assert.deepEqual(parse(''), []);
});

test('an item that does not read names its place and why', () => {
  assert.deepEqual(parse('1SX'), { item: 1, text: '1SX', problem: 'type' });
  assert.deepEqual(parse('1, 99'), { item: 2, text: '99', problem: 'task' });
  assert.deepEqual(parse('abc'), { item: 1, text: 'abc', problem: 'task' });
  assert.deepEqual(parse('1FS+1x'), { item: 1, text: '1FS+1x', problem: 'lag' });
  assert.deepEqual(parse('2, 1FS+'), { item: 2, text: '1FS+', problem: 'lag' });
});

test('the name is the longest start that names a task and leaves a type and lag', () => {
  const keys = ids(['ORB-5', 'ORB-50']);
  assert.deepEqual(parse('ORB-5SS+1d, ORB-50', keys), [{ source: 'ORB-5', type: 'SS', lag: 480 }, { source: 'ORB-50', type: 'FS', lag: 0 }]);
  assert.deepEqual(parse('ORB-5-4h', keys), [{ source: 'ORB-5', type: 'FS', lag: -240 }]);
});

test('lag reads as the work duration editor reads it: decimals, the column work day, half a minute away from zero', () => {
  assert.deepEqual(parse('1SS+1.5d'), [{ source: '1', type: 'SS', lag: 720 }]);
  assert.deepEqual(parsePredecessors('1+1d', refs, { hoursPerDay: 6, daysPerWeek: 5 }), [{ source: '1', type: 'FS', lag: 360 }]);
  assert.deepEqual(parse('1-0.5m'), [{ source: '1', type: 'FS', lag: -1 }]);
});

test('written text reads back as the same list, lag 61 too', () => {
  const list: Predecessor[] = [
    { source: '1', type: 'FS', lag: 0 },
    { source: '1', type: 'FS', lag: 480 },
    { source: '1', type: 'SS', lag: -240 },
    { source: '1', type: 'FF', lag: 720 },
    { source: '1', type: 'SF', lag: 30 },
    { source: '1', type: 'FS', lag: 61 },
  ];
  const texts = list.map((p) => formatPredecessors([p], refs));
  assert.deepEqual(texts, ['1', '1FS+1d', '1SS-4h', '1FF+1d 4h', '1SF+30m', '1FS+1h 1m']);
  assert.deepEqual(parse(formatPredecessors(list, refs)), list);
  assert.equal(formatPredecessors([{ source: '1' }, { source: '2', type: 'SS' }], refs), '1, 2SS');
});

test('lags show in the letters of messages.units and read in them and in the English letters', () => {
  const s = make(tasks([{ source: '1', type: 'SS', lag: 720 }, { source: '2', type: 'FF', lag: -90 }]));
  const col = predecessorColumn(s, fields, { messages: { units: { w: 'wk', d: 'day', h: 'hr', m: 'min' } } });
  const t3 = s.get('3')!;
  assert.equal(col.value!(t3), '1SS+1day 4hr, 2FF-1hr 30min');
  const same = col.parse!('1ss+1.5day; 2FF-1h 30m', t3);
  assert.equal(same, '1SS+1day 4hr, 2FF-1hr 30min', 'the same list, so the shown text');
  assert.equal(col.set!(t3, same as string), t3, 'the same list writes nothing');
  const typed = col.parse!('4SF+2hr', t3);
  assert.equal(typed, '4SF+2hr');
  assert.deepEqual(col.set!(t3, typed as string).preds, [{ source: '4', type: 'SF', lag: 120 }], 'the lag is kept in minutes');
});

test('a link to itself, a cycle and a duplicate are refused and nothing is written', () => {
  const s = make(tasks());
  const v = s.version;
  assert.deepEqual(commit(s, '3', '3'), { error: 'self', changed: [] });
  assert.deepEqual(commit(s, '1', '2'), { error: 'cycle', changed: [] });
  assert.deepEqual(commit(s, '3', '1, 1'), { error: 'duplicate', changed: [] });
  assert.equal(s.version, v);
  assert.deepEqual(commit(s, '3', '1, 1SS'), { changed: ['preds'] }, 'another type between the same tasks is saved');
});

test('a lag takes one sign, so a doubled one is refused and never flips a lead', () => {
  assert.deepEqual(parse('1-1d'), [{ source: '1', type: 'FS', lag: -480 }]);
  assert.deepEqual(parse('1-24eh'), [{ source: '1', type: 'FS', lag: -1440, lagUnit: 'elapsed' }]);
  for (const text of ['1--1d', '1+-1d', '1++1d', '1--50%', '1--24eh']) assert.equal(Array.isArray(parse(text)), false, text);
});

test('text that does not read is refused with its message and writes nothing', () => {
  const s = make(tasks());
  const v = s.version;
  assert.deepEqual(commit(s, '3', '99'), { error: 'Item 1, 99: no task has that name', changed: [] });
  assert.deepEqual(commit(s, '2', 'abc'), { error: 'Item 1, abc: no task has that name', changed: [] });
  assert.equal(s.version, v);
  assert.deepEqual(s.get('2')!.preds, [{ source: '1' }]);
});

test('a commit writes the predecessors key alone, keeping the objects it repeats', () => {
  const a: Predecessor = { source: '1' };
  const b: Predecessor = { source: '2', type: 'SS', lag: 480 };
  const s = make(tasks([a, b]));
  assert.equal(predecessorColumn(s, fields).value!(s.get('3')!), '1, 2SS+1d');
  assert.deepEqual(commit(s, '3', '2SS+1d, 4FF-2h'), { changed: ['preds'] });
  const [kept, added] = s.get('3')!.preds!;
  assert.equal(kept, b, 'an item equal to one there keeps that object');
  assert.deepEqual(added, { source: '4', type: 'FF', lag: -120 });
  assert.deepEqual(commit(s, '3', '2'), { changed: ['preds'] });
  assert.deepEqual(s.get('3')!.preds, [{ source: '2', type: 'FS' }], 'a new item without lag is { source, type }');
  s.undo();
  s.undo();
  assert.deepEqual(s.get('3')!.preds, [a, b]);
});

test('text that reads as the list there writes nothing; a new order is written with the same objects', () => {
  const a: Predecessor = { source: '1' };
  const b: Predecessor = { source: '2', type: 'SS', lag: 480 };
  const s = make(tasks([a, b]));
  const v = s.version;
  for (const text of ['1, 2SS+1d', ' 1FS ; 2ss+8h ', '1fs+0d, 2SS+1d']) assert.deepEqual(commit(s, '3', text), { changed: [] }, text);
  assert.deepEqual(commit(s, '4', ''), { changed: [] }, 'empty text on an empty field writes nothing');
  assert.equal(s.version, v);
  assert.deepEqual(commit(s, '3', '2SS+1d, 1'), { changed: ['preds'] });
  assert.equal(s.get('3')!.preds![0], b);
  assert.equal(s.get('3')!.preds![1], a);
});

test('a predecessor whose task is not in the store is not shown and is kept', () => {
  const gone: Predecessor = { source: '9', type: 'SS' };
  const s = make(tasks([{ source: '1' }, gone]));
  const col = predecessorColumn(s, fields);
  assert.equal(col.value!(s.get('3')!), '1');
  assert.deepEqual(commit(s, '3', '1'), { changed: [] });
  assert.deepEqual(commit(s, '3', '4'), { changed: ['preds'] });
  assert.deepEqual(s.get('3')!.preds, [{ source: '4', type: 'FS' }, gone]);
});

test('with `unloaded` that predecessor is shown by its name, reads back, and survives an edit of the cell', () => {
  const gone: Predecessor = { source: '9', type: 'SS' };
  const s = make(tasks([{ source: '1' }, gone]));
  const col = predecessorColumn(s, fields, { unloaded: (id) => (id === '9' ? { name: 'Deck' } : undefined) });
  assert.equal(col.value!(s.get('3')!), '1, DeckSS', 'the app name stands where the task would');
  assert.equal(col.parse!('1, DeckSS', s.get('3')!), '1, DeckSS', 'the text it shows reads back as itself');
  const kept = col.set!(s.get('3')!, '1, DeckSS');
  assert.equal(kept, s.get('3')!, 'a cell saved unchanged writes nothing');
  assert.deepEqual(col.set!(s.get('3')!, 'DeckSS').preds, [gone], 'dropping the loaded one keeps the unloaded id');
  assert.deepEqual(col.set!(s.get('3')!, '1').preds, [{ source: '1' }], 'taking the shown one out of the text removes it, as for any predecessor');
  const anon = predecessorColumn(s, fields, { unloaded: () => undefined });
  assert.equal(anon.value!(s.get('3')!), '1, 9SS', 'an id the app says nothing about is shown as itself');
});

test('an unloaded name is used only when it reads back to that id alone, else the id, else nothing', () => {
  const two: Predecessor[] = [
    { source: '7', type: 'FS' },
    { source: '8', type: 'FS' },
  ];
  // Two unloaded tasks share a name; the second cannot use it, so it falls back to its own id.
  const dup = make(tasks(two));
  const dupCol = predecessorColumn(dup, fields, { unloaded: () => ({ name: 'Design' }) });
  assert.equal(dupCol.value!(dup.get('3')!), 'Design, 8', 'one takes the shared name, the other its id');
  assert.deepEqual(dupCol.set!(dup.get('3')!, 'Design, 8, 4').preds, [...two, { source: '4', type: 'FS' }], 'adding a predecessor changes nothing else');

  // A name that is a loaded task's text would read back as that task, so the id is used instead.
  const taken = make(tasks([{ source: '7', type: 'FS' }]));
  const takenCol = predecessorColumn(taken, fields, { unloaded: () => ({ name: '1' }) });
  assert.equal(takenCol.value!(taken.get('3')!), '7', 'the name of a loaded task is refused and the id stands');
  assert.deepEqual(takenCol.set!(taken.get('3')!, '7, 4').preds, [{ source: '7', type: 'FS' }, { source: '4', type: 'FS' }], 'and the edit does not touch task 1');

  // A name holding a list separator cannot read back, so the id stands in its place.
  const split = make(tasks([{ source: '7', type: 'SS' }]));
  const splitCol = predecessorColumn(split, fields, { unloaded: (id) => (id === '7' ? { name: 'Review, final' } : undefined) });
  assert.equal(splitCol.value!(split.get('3')!), '7SS', 'the name is refused and the id stands');
  assert.deepEqual(splitCol.set!(split.get('3')!, '7SS, 4').preds, [{ source: '7', type: 'SS' }, { source: '4', type: 'FS' }], 'and the edit keeps it by that text');

  // Neither the name nor the id reads back, so it is hidden and a write keeps it, as a column without the option.
  const none = make(tasks([{ source: 'a, b', type: 'SS' }]));
  const noneCol = predecessorColumn(none, fields, { unloaded: () => ({ name: 'Review, final' }) });
  assert.equal(noneCol.value!(none.get('3')!), '', 'nothing names it, so it is hidden as without the option');
  assert.deepEqual(noneCol.set!(none.get('3')!, '4').preds, [{ source: '4', type: 'FS' }, { source: 'a, b', type: 'SS' }], 'and a write keeps it');
});

test("refs: 'wbs' names tasks by WBS code and follows a row move", () => {
  const s = make([
    { id: 'p', name: 'P' },
    { id: 'a', name: 'A', parent: 'p' },
    { id: 'b', name: 'B', parent: 'p', preds: [{ source: 'a', type: 'FS' }] },
    { id: 'c', name: 'C' },
  ]);
  const col = predecessorColumn(s, fields, { refs: 'wbs' });
  assert.equal(col.value!(s.get('b')!), '1.1');
  s.transact((d) => d.update('c', (r) => col.set!(r, col.parse!('1.2SS+2h, 1.1', r) as string)));
  assert.deepEqual(s.get('c')!.preds, [{ source: 'b', type: 'SS', lag: 120 }, { source: 'a', type: 'FS' }]);
  s.transact((d) => {
    const a = d.get('a')!;
    d.remove('a');
    d.add(a, 2);
  });
  assert.equal(col.value!(s.get('c')!), '1.1SS+2h, 1.2', 'the codes follow the new order');
  assert.ok(col.parse!('1.9', s.get('c')!) instanceof Error);
});

test('a predecessors function only shows', () => {
  const s = make(tasks([{ source: '1' }]));
  const col = predecessorColumn(s, { ...fields, predecessors: (r: T) => r.preds });
  assert.equal(col.value!(s.get('3')!), '1');
  assert.equal(col.set, undefined);
});

test('an accessor over a nested field reads and writes links there, leaving the other keys of the record as they were', () => {
  interface N {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly dep: { readonly blocks?: readonly Predecessor[]; readonly tag: string };
  }
  const blocks: RecordField<N, readonly Predecessor[]> = {
    read: (r) => r.dep.blocks,
    write: (r, list) => ({ ...r, dep: { ...r.dep, blocks: list } }),
  };
  const s = createStore<N>({
    getId: (r) => r.id,
    historyLimit: 20,
    records: [
      { id: '1', name: 'T1', note: 'one', dep: { tag: 'a' } },
      { id: '2', name: 'T2', note: 'two', dep: { tag: 'b', blocks: [{ source: '1' }] } },
      { id: '3', name: 'T3', note: 'three', dep: { tag: 'c' } },
    ],
  });
  const col = predecessorColumn(s, { predecessors: blocks });
  assert.equal(col.value!(s.get('2')!), '1', 'the column reads through the accessor');
  assert.ok(col.set, 'an accessor is writable, unlike a read function');
  const commitNested = (id: string, text: string): void => {
    const value = col.parse!(text, s.get(id)!);
    assert.ok(!(value instanceof Error), String(value));
    s.transact((d) => d.update(id, (r) => col.set!(r, value)));
  };
  commitNested('3', '2SS+1d');
  assert.deepEqual(s.get('3')!.dep, { tag: 'c', blocks: [{ source: '2', type: 'SS', lag: 480 }] }, 'the link is written in the nested field, its sibling key kept');
  assert.equal(s.get('3')!.note, 'three', 'the other keys of the record stay as they were');
  commitNested('2', '');
  assert.deepEqual(s.get('2')!.dep, { tag: 'b', blocks: [] }, 'removing the only link leaves the nested field empty and its sibling key alone');
  assert.equal(s.get('2')!.note, 'two');
  s.undo();
  assert.deepEqual(s.get('2')!.dep.blocks, [{ source: '1' }], 'one undo puts the removed link back');
  s.undo();
  assert.deepEqual(s.get('3')!.dep, { tag: 'c' }, 'one undo takes the added link back');
});

test('the column reads and writes elapsed and percent lags, and a zero lag keeps neither key', () => {
  const s = make(tasks());
  const col = predecessorColumn(s, fields);
  assert.deepEqual(parse('1FS+24eh'), [{ source: '1', type: 'FS', lag: 1440, lagUnit: 'elapsed' }]);
  assert.deepEqual(parse('1SS-50%'), [{ source: '1', type: 'SS', lag: -50, lagUnit: 'percent' }]);
  assert.deepEqual(parse('1FS+0eh'), [{ source: '1', type: 'FS', lag: 0 }], 'a zero lag has no unit');
  assert.deepEqual(commit(s, '3', '1FS+24eh'), { changed: ['preds'] });
  assert.deepEqual(s.get('3')!.preds, [{ source: '1', type: 'FS', lag: 1440, lagUnit: 'elapsed' }]);
  assert.equal(col.value!(s.get('3')!), '1FS+1ed');
  s.undo();
  assert.equal(s.get('3')!.preds, undefined, 'one undo takes the predecessor back');
  assert.deepEqual(commit(s, '3', '1FS+0eh'), { changed: ['preds'] });
  assert.deepEqual(s.get('3')!.preds, [{ source: '1', type: 'FS' }], 'neither key for a zero lag');
  // A percentage keeps its fraction instead of rounding to a minute, so the text reads back as the same entry.
  const pct = make(tasks([{ source: '1', type: 'FS', lag: 12.5, lagUnit: 'percent' }]));
  assert.equal(predecessorColumn(pct, fields).value!(pct.get('3')!), '1FS+12.5%');
  assert.deepEqual(parse('1FS+12.5%'), [{ source: '1', type: 'FS', lag: 12.5, lagUnit: 'percent' }]);
});

test('elapsed and percent lag text round-trips through the column, in the letters of messages', () => {
  const list: Predecessor[] = [
    { source: '1', type: 'FS', lag: 1440, lagUnit: 'elapsed' },
    { source: '1', type: 'SS', lag: -30, lagUnit: 'elapsed' },
    { source: '1', type: 'FF', lag: 50, lagUnit: 'percent' },
    { source: '1', type: 'SF', lag: -12.5, lagUnit: 'percent' },
  ];
  const how = { hoursPerDay: 8, daysPerWeek: 5 };
  assert.deepEqual(list.map((p) => formatPredecessors([p], refs, how)), ['1FS+1ed', '1SS-30em', '1FF+50%', '1SF-12.5%']);
  assert.deepEqual(parsePredecessors(formatPredecessors(list, refs, how), refs, how), list);
  const ko = { ...how, units: { w: '주', d: '일', h: '시간', m: '분' }, elapsed: '경과' };
  assert.equal(formatPredecessors([list[0]!], refs, ko), '1FS+1경과일');
  assert.deepEqual(parsePredecessors('1FS+1경과일', refs, ko), [list[0]]);
  assert.deepEqual(parsePredecessors('1FS+1ed', refs, ko), [list[0]], 'the English form reads whatever the letters say');
});
