// Header bands a user collapses and moves: which columns a collapsed band keeps, what a saved state may hold, and where
// a band can go. No DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridBands, gridFirstView, type ColumnDef, type ColumnState } from '../src/index.ts';
import { moveBand, moveColumn, settledBands, shownColumns } from '../src/parts/bands.ts';

type Def = ColumnDef<{ readonly id: string }>;
const col = (id: string, headerBands?: readonly string[], bandShow?: Def['bandShow']): Def => ({ id, header: id.toUpperCase(), value: (r) => `${id}-${r.id}`, ...(headerBands && { headerBands }), ...(bandShow && { bandShow }) });
const stateOf = (ids: readonly string[], collapsedBands: ColumnState['collapsedBands'] = [], more: Readonly<Record<string, object>> = {}): ColumnState => ({
  columns: ids.map((id) => ({ id, width: 100, pin: null, hidden: false, ...more[id] })),
  sort: [],
  filters: {},
  collapsedBands,
});
const shown = (defs: readonly Def[], state: ColumnState): string => shownColumns(defs, state).flatMap((c) => (c.hidden ? [] : [c.id])).join(' ');
const order = (state: Pick<ColumnState, 'columns'>): string => state.columns.map((c) => c.id).join(' ');
const all = (defs: readonly Def[]): string[] => defs.map((d) => d.id);

const plan = [col('name'), col('start', ['Plan']), col('end', ['Plan']), col('cost', ['Actual']), col('hours', ['Actual'])];

test('a collapsed band keeps its first column, or the columns that say so', () => {
  assert.equal(shown(plan, stateOf(all(plan))), 'name start end cost hours');
  assert.equal(shown(plan, stateOf(all(plan), [['Plan']])), 'name start cost hours');
  const marked = [col('name'), col('a', ['Plan']), col('b', ['Plan'], 'always'), col('sum', ['Plan'], 'collapsed')];
  assert.equal(shown(marked, stateOf(all(marked))), 'name a b');
  assert.equal(shown(marked, stateOf(all(marked), [['Plan']])), 'name b sum');
  // A column outside every band has nothing to wait for.
  assert.equal(shown([col('x', undefined, 'collapsed')], stateOf(['x'])), 'x');
  // An open band whose columns all wait for it to collapse does not vanish.
  assert.equal(shown([col('n'), col('a', ['P'], 'collapsed'), col('b', ['P'], 'collapsed')], stateOf(['n', 'a', 'b'])), 'n a');
});

test('hidden by the user and hidden by a band stay apart', () => {
  const state = stateOf(all(plan), [['Plan']], { start: { hidden: true } });
  assert.equal(shown(plan, state), 'name end cost hours', 'the band stands for what the user left in it');
  assert.equal(shown(plan, { ...state, collapsedBands: [] }), 'name end cost hours');
  assert.equal(state.columns.filter((c) => c.hidden).length, 1);
  assert.equal(shown(plan, stateOf(all(plan), [['Plan']], { start: { hidden: true }, end: { hidden: true } })), 'name cost hours');
});

const years = [
  col('q1a', ['2026', 'Q1']), col('q1b', ['2026', 'Q1']), col('q1', ['2026', 'Q1'], 'collapsed'),
  col('q2a', ['2026', 'Q2']), col('q2b', ['2026', 'Q2']), col('q2', ['2026', 'Q2'], 'collapsed'),
  col('year', ['2026'], 'collapsed'),
];
test('bands inside bands: a collapsed one keeps its own columns, and without them those of the bands in it', () => {
  assert.equal(shown(years, stateOf(all(years))), 'q1a q1b q2a q2b');
  assert.equal(shown(years, stateOf(all(years), [['2026', 'Q1']])), 'q1 q2a q2b');
  assert.equal(shown(years, stateOf(all(years), [['2026']])), 'year');
  assert.equal(shown(years, stateOf(all(years), [['2026'], ['2026', 'Q1']])), 'year');
  assert.equal(shown(years.slice(0, 6), stateOf(all(years.slice(0, 6)), [['2026']])), 'q1 q2');
});

test('a band in two places collapses as one, and on two pinned sides as two', () => {
  const apart = stateOf(['start', 'name', 'end', 'cost', 'hours'], [['Plan']]);
  assert.equal(shown(plan, apart), 'start name cost hours');
  assert.equal(shown(plan, stateOf(['start', 'name', 'end', 'cost', 'hours'], [['Plan']], { start: { pin: 'start' } })), 'start name end cost hours');
});

test('a saved state keeps only the names of bands that are there, each once', () => {
  assert.deepEqual(settledBands(years, [['2026'], ['2026'], ['2026', 'Q1'], ['Q1'], ['2027'], '2026', null, 7, [['2026']]]), { collapsedBands: [['2026'], ['2026', 'Q1']] });
  for (const raw of [undefined, null, {}, 'x', [[]], [['']]]) assert.deepEqual(settledBands(years, raw), {});
  assert.deepEqual(settledBands([col('a', ['', 'X'])], [['', 'X'], ['']]), { collapsedBands: [['', 'X']] });
});

const go = (defs: readonly Def[], state: ColumnState, id: string, path: readonly string[], target: string, after: boolean): string => {
  const moved = moveBand(defs, state, id, path, target, after);
  return 'why' in moved ? [moved.why, moved.parent].filter(Boolean).join(' ') : order(moved.state);
};
test('a band moves whole, past whole bands and single columns', () => {
  const state = stateOf(all(plan));
  assert.equal(go(plan, state, 'start', ['Plan'], 'cost', true), 'name cost hours start end', 'past both columns of the next band');
  assert.equal(go(plan, state, 'start', ['Plan'], 'hours', false), 'name start end cost hours', 'before that band is where it stands');
  assert.equal(go(plan, state, 'start', ['Plan'], 'name', false), 'start end name cost hours');
  // What a collapsed band, or the user, hides goes along.
  assert.equal(go(plan, stateOf(all(plan), [['Plan'], ['Actual']]), 'start', ['Plan'], 'cost', true), 'name cost hours start end');
  assert.equal(go(plan, stateOf(all(plan), [], { end: { hidden: true } }), 'start', ['Plan'], 'name', false), 'start end name cost hours');
  // One part of a band in two places moves alone.
  assert.equal(go(plan, stateOf(['start', 'name', 'end', 'cost', 'hours']), 'end', ['Plan'], 'cost', true), 'start name cost hours end');
});

test('a band stays inside the band over it and on its pinned side', () => {
  const two = [...years, col('a', ['2027', 'Q1']), col('x')];
  const state = stateOf(all(two));
  assert.equal(go(two, state, 'q1a', ['2026', 'Q1'], 'q2b', true), 'q2a q2b q2 q1a q1b q1 year a x');
  assert.equal(go(two, state, 'q2a', ['2026', 'Q2'], 'a', true), 'parent 2026');
  assert.equal(go(two, state, 'q2a', ['2026', 'Q2'], 'x', true), 'parent 2026');
  assert.equal(go(two, state, 'q1a', ['2026'], 'a', true), 'a q1a q1b q1 q2a q2b q2 year x');
  assert.equal(go(two, stateOf(all(two), [], { x: { pin: 'end' } }), 'a', ['2027'], 'x', true), 'pinned');
  // A band under a blank level is in no band, so it goes past a whole outer one.
  const blank = [col('b', ['', 'X']), col('c', ['P', 'Y']), col('d', ['P', 'Z'])];
  assert.equal(go(blank, stateOf(all(blank)), 'b', ['', 'X'], 'c', true), 'c d b');
  assert.equal(go(blank, stateOf(all(blank)), 'c', ['P', 'Y'], 'b', false), 'parent P');
});

test('a column moved beside a collapsed band stays out of it, and one of it takes the band along', () => {
  const state = stateOf(all(plan), [['Plan']]);
  assert.equal(order(moveColumn(plan, state, 'name', 'start', true)), 'start end name cost hours');
  assert.equal(order(moveColumn(plan, state, 'cost', 'start', false)), 'name cost start end hours');
  assert.equal(order(moveColumn(plan, state, 'start', 'name', false)), 'start end name cost hours');
  assert.equal(order(moveColumn(plan, { ...state, collapsedBands: [] }, 'name', 'start', true)), 'start name end cost hours', 'an open band is no limit');
});

test('the first view shows the columns the grid shows', () => {
  const source = { ids: () => ['r'], get: (id: string | number) => ({ id: String(id) }), subscribe: () => () => {} };
  const html = (bands: boolean): string => gridFirstView({ columns: plan, source, ...(bands && { bands: gridBands() }), columnState: stateOf([], [['Plan']]) });
  assert.ok(html(true).includes('start-r') && !html(true).includes('end-r'));
  assert.ok(html(false).includes('end-r'), 'without the option a saved band is left out');
  const back = gridFirstView({ columns: plan, source, columnState: stateOf([]) });
  assert.equal(html(false), back);
});
