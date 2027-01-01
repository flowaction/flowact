// Group levels as plain data: what a saved state keeps, the keys and labels of date levels, and the rows of a server's
// tree over a window for each open branch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, deriveRows, type RowRequest } from '@flowact/data';
import { openBranches } from '../src/branches.ts';
import { normalizeState, resolveColumn, type ColumnDef } from '../src/columns.ts';
import { groupItems, groupLevels } from '../src/group.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';

interface Rec {
  readonly id: string;
  readonly size: string;
  readonly due: string;
}
const SIZES = ['S', 'M', 'L'];
const defs: readonly ColumnDef<Rec>[] = [
  { id: 'size', header: 'Size', value: (r) => r.size, compare: (a, b) => SIZES.indexOf(String(a)) - SIZES.indexOf(String(b)), format: (v) => `Size ${v}` },
  { id: 'due', header: 'Due', value: (r) => r.due, type: 'date' },
  { id: 'id', header: 'Id', value: (r) => r.id, groupable: false },
];
const text = { msgs: DEFAULT_MESSAGES as Required<typeof DEFAULT_MESSAGES>, text: { locale: 'en-US' } };

test('a saved state keeps the levels that fit the columns', () => {
  const read = (group: unknown) => normalizeState(defs, { columns: [], sort: [], filters: {}, group } as never).group;
  assert.deepEqual(read([{ col: 'due', unit: 'week' }, { col: 'size' }]), [{ col: 'due', unit: 'week' }, { col: 'size' }]);
  assert.deepEqual(read([{ col: 'gone' }, { col: 'id' }, { col: 'size', unit: 'month' }, { col: 'due', unit: 'hour' }, null, 3, { col: 'due' }, { col: 'due', unit: 'day' }]), [{ col: 'due' }]);
  assert.equal(read([]), undefined);
  assert.equal(read('size'), undefined);
});

test('levels group by value in the column order and by calendar cell, whose key is its first day', () => {
  const records: Rec[] = [
    { id: 'a', size: 'L', due: '2026-03-31T10:00' },
    { id: 'b', size: 'S', due: '2026-01-02' },
    { id: 'c', size: 'L', due: '' },
    { id: 'd', size: 'M', due: '2026-02-01' },
    { id: 'e', size: 'L', due: 'soon' },
  ];
  const store = createStore<Rec>({ getId: (r) => r.id, records });
  const cols = defs.map((d) => resolveColumn(d, 'UTC'));
  const shown = (group: Parameters<typeof groupLevels>[1], options = text) => {
    const levels = groupLevels(cols, group, options);
    return deriveRows(store, { groupBy: levels }).rows.flatMap((r) => (r.kind === 'group' ? [[r.key, levels[r.depth]!.label!(r.value)]] : []));
  };
  assert.deepEqual(shown([{ col: 'size' }]), [['["S"]', 'Size S'], ['["M"]', 'Size M'], ['["L"]', 'Size L']]);
  assert.deepEqual(shown([{ col: 'due', unit: 'quarter' }]), [['["2026-01-01"]', 'Q1 2026'], ['["soon"]', 'soon'], ['[null]', text.msgs.empty]]);
  assert.deepEqual(groupItems([{ col: 'due', unit: 'week' }, { col: 'size' }], { text: {}, weekStart: 0 }), [{ col: 'due', unit: 'week', weekStart: 0 }, { col: 'size' }]);
  assert.deepEqual(groupItems([{ col: 'due', unit: 'month' }], { text: { locale: 'en-US', calendarSystem: 'hebrew' } }), [{ col: 'due', unit: 'month', calendarSystem: 'hebrew' }]);
});

test('a tree below a server group: the rows, their places, and one request a branch', async () => {
  const requests: RowRequest[] = [];
  const store = createStore<{ id: string }>({ getId: (r) => r.id });
  const connection = connect(
    store,
    {
      async loadRows(q) {
        requests.push(q);
        const path = q.parent!.join('/');
        if (!path) return { records: [], groups: [{ value: 'x', count: 3 }, { value: null, count: 1 }], end: true };
        if (path === 'x') return { records: [{ id: 'p' }, { id: 'q' }], children: [1, 0], end: true };
        return { records: [{ id: 'p1' }], end: true };
      },
      save: async () => ({}),
    },
    { getId: (r) => r.id },
  );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const b = openBranches(connection.rows!, { sort: [], filters: {}, zone: 'UTC', group: [{ col: 'g' }], tree: true }, (id) => store.has(id), () => {});
  const read = async (groups: string[], ids: string[]) => {
    for (let k = 0; k < 3; k++) {
      b.layout(new Set(groups), new Set(ids));
      b.win.show(0, b.win.length);
      await settle();
    }
    b.layout(new Set(groups), new Set(ids));
    return Array.from({ length: b.win.length }, (_, i) => b.rowAt(i)).map((r) => (r?.kind === 'group' ? [r.key, r.count, r.collapsed] : r && [r.id, r.level, r.hasChildren, r.expanded, r.group]));
  };
  const closed = [['["x"]', 3, true], ['[null]', 1, true]];
  assert.deepEqual(await read([], []), closed);
  const all = [['["x"]', 3, false], ['p', 0, true, true, '["x"]'], ['p1', 1, false, false, '["x"]'], ['q', 0, false, false, '["x"]'], ['[null]', 1, true]];
  assert.deepEqual(await read(['["x"]'], ['p']), all);
  assert.deepEqual([b.indexOf('p1'), b.indexOf('q'), b.indexOf('none'), b.indexOfGroup('[null]'), b.records()], [2, 3, -1, 4, 4]);
  assert.deepEqual(await read([], ['p']), closed);
  assert.equal(b.indexOf('p1'), -1);
  assert.deepEqual(await read(['["x"]'], ['p']), all);
  assert.deepEqual(requests.map((q) => q.parent), [[], ['x'], ['x', 'p']]);
});
