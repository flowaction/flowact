import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asMinute, assignmentField, type Assignment } from '@flowact/scheduling';
import { assignmentLanes, packLanes, parentLanes, valueLanes } from '@flowact/timeline';
import { int, rng } from './rng.ts';

/** Maximum number of items covering one minute, by a sweep over sorted endpoints. Zero-length items cover their minute. */
function depth(items: readonly { s: number; e: number }[]): number {
  const events = items.flatMap(({ s, e }) => [
    [s, 1],
    [Math.max(e, s + 1), -1],
  ]);
  events.sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
  let cur = 0;
  let max = 0;
  for (const [, d] of events) max = Math.max(max, (cur += d!));
  return max;
}

test('packed items never overlap in a lane and the lane count is the maximum overlap depth (oracle: sweep line)', () => {
  const r = rng(31);
  for (let k = 0; k < 2000; k++) {
    const items = Array.from({ length: int(r, 0, 60) }, () => {
      const s = int(r, 0, 500);
      return { s, e: r() < 0.1 ? s : s + int(r, 1, 120) };
    });
    const { lane, count } = packLanes(items, (i) => i.s, (i) => i.e);
    assert.equal(lane.length, items.length);
    assert.equal(count, depth(items), `seed 31 case ${k}`);
    for (let i = 0; i < items.length; i++) {
      assert.ok(lane[i]! >= 0 && lane[i]! < count);
      for (let j = i + 1; j < items.length; j++) {
        if (lane[i] !== lane[j]) continue;
        const a = items[i]!;
        const b = items[j]!;
        const overlap = a.s < Math.max(b.e, b.s + 1) && b.s < Math.max(a.e, a.s + 1);
        assert.ok(!overlap, `seed 31 case ${k}: items ${i} and ${j} share lane ${lane[i]}`);
      }
    }
  }
});

test('back-to-back items share a lane; a long item sits above the short ones starting with it', () => {
  const items = [
    { s: 0, e: 60 },
    { s: 60, e: 120 },
    { s: 60, e: 300 },
  ];
  assert.deepEqual(packLanes(items, (i) => i.s, (i) => i.e), { lane: [0, 1, 0], count: 2 });
  assert.deepEqual(packLanes([], () => 0, () => 0), { lane: [], count: 0 });
});

type Task = { readonly id: string; readonly who?: readonly Assignment[] };
const lanes = assignmentLanes(assignmentField<Task>('who'));
const capped = assignmentLanes<Task>({ ...assignmentField<Task>('who'), max: 1 });

test('assignmentLanes reads each assigned resource once, and none for a record without the key', () => {
  assert.deepEqual(lanes.read({ id: 't', who: [{ resource: 'a' }, { resource: 'b', units: 0.5 }, { resource: 'a' }] }), ['a', 'b']);
  assert.deepEqual(lanes.read({ id: 't' }), []);
});

test('assignmentLanes moves swap the resource and keep units; from none adds, to none removes; the input is not mutated', () => {
  const t: Task = { id: 't', who: [{ resource: 'a', units: 0.5 }, { resource: 'b' }] };
  assert.deepEqual(lanes.move!(t, 'a', 'c'), { id: 't', who: [{ resource: 'c', units: 0.5 }, { resource: 'b' }] });
  assert.deepEqual(lanes.move!(t, null, 'c'), { id: 't', who: [{ resource: 'a', units: 0.5 }, { resource: 'b' }, { resource: 'c' }] });
  assert.deepEqual(lanes.move!(t, 'b', null), { id: 't', who: [{ resource: 'a', units: 0.5 }] });
  assert.deepEqual(lanes.move!({ id: 'u' }, null, 'a'), { id: 'u', who: [{ resource: 'a' }] });
  assert.equal(lanes.move!(t, 'a', 'a'), t, 'same lane is no change');
  assert.deepEqual(t, { id: 't', who: [{ resource: 'a', units: 0.5 }, { resource: 'b' }] });
});

test('assignmentLanes moves keep the assignment interval fields', () => {
  const t: Task = { id: 't', who: [{ resource: 'a', units: 0.5, delay: 60, duration: 240 }, { resource: 'b', start: asMinute(10), end: asMinute(20) }, { resource: 'c', delay: 30 }] };
  assert.deepEqual(lanes.move!(t, 'a', 'x')!.who, [{ resource: 'x', units: 0.5, delay: 60, duration: 240 }, t.who![1], t.who![2]]);
  assert.deepEqual(lanes.move!(t, 'b', 'x')!.who, [t.who![0], { resource: 'x', start: 10, end: 20 }, t.who![2]]);
  assert.deepEqual(lanes.move!(t, 'c', 'x')!.who, [t.who![0], t.who![1], { resource: 'x', delay: 30 }]);
});

test('assignmentLanes refuses a move onto an assigned resource, from a resource not assigned, or an add past max', () => {
  const t: Task = { id: 't', who: [{ resource: 'a' }, { resource: 'b' }] };
  assert.equal(lanes.move!(t, 'a', 'b'), undefined);
  assert.equal(lanes.move!(t, 'z', 'c'), undefined);
  assert.equal(capped.move!({ id: 'u', who: [{ resource: 'a' }] }, null, 'b'), undefined);
  assert.deepEqual(capped.move!({ id: 'u', who: [{ resource: 'a' }] }, 'a', 'b'), { id: 'u', who: [{ resource: 'b' }] });
  assert.deepEqual(capped.move!(t, 'a', 'c'), { id: 't', who: [{ resource: 'c' }, { resource: 'b' }] }, 'a replace on a record over max keeps its count');
});

test('the lowest free lane is reused, and zero-length items make no extra lane', () => {
  const pack = (spans: readonly (readonly [number, number])[]) => packLanes(spans, (s) => s[0], (s) => s[1]);
  assert.deepEqual(pack([[78, 102], [74, 89], [122, 146], [136, 159], [102, 112], [97, 103], [92, 98]]), { lane: [1, 0, 0, 1, 0, 2, 0], count: 3 });
  const v3 = pack([[5, 26], [98, 112], [92, 94], [15, 15], [42, 49], [68, 94], [128, 139], [39, 64], [57, 81], [40, 68], [53, 83], [30, 45], [37, 42]]);
  assert.deepEqual(v3, { lane: [0, 0, 0, 1, 1, 2, 0, 2, 1, 3, 0, 0, 1], count: 4 });
});

type Item = { readonly id: string; readonly status?: string; readonly parent?: string };
const status = valueLanes<Item, string>('status');

test('valueLanes reads one lane per value and none for an empty one', () => {
  assert.deepEqual(status.read({ id: 'a', status: 'todo' }), ['todo']);
  assert.deepEqual(status.read({ id: 'a' }), []);
});

test('valueLanes moves only from the current value; to none clears the key; the input is not mutated', () => {
  const a: Item = { id: 'a', status: 'todo' };
  assert.deepEqual(status.move!(a, 'todo', 'doing'), { id: 'a', status: 'doing' });
  assert.deepEqual(status.move!(a, 'todo', null), { id: 'a' });
  assert.deepEqual(status.move!({ id: 'b' }, null, 'doing'), { id: 'b', status: 'doing' });
  assert.equal(status.move!(a, 'todo', 'todo'), a, 'same lane is no change');
  assert.equal(status.move!(a, 'doing', 'done'), undefined, 'from is not the current value');
  assert.equal(status.move!(a, null, 'done'), undefined, 'from none while the record has a value');
  assert.equal(status.move!({ id: 'b' }, 'todo', 'done'), undefined, 'from a value while the record has none');
  assert.deepEqual(a, { id: 'a', status: 'todo' });
});

test('valueLanes through a RecordField: a field cleared with null reads null as none and writes null to clear', () => {
  type Row = { readonly id: string; readonly status: string | null };
  const nullable = valueLanes<Row, string>({ read: (r) => r.status ?? undefined, write: (r, v) => ({ ...r, status: v ?? null }) });
  assert.deepEqual(nullable.read({ id: 'a', status: null }), []);
  assert.deepEqual(nullable.move!({ id: 'a', status: 'todo' }, 'todo', null), { id: 'a', status: null });
  assert.deepEqual(nullable.move!({ id: 'a', status: null }, null, 'doing'), { id: 'a', status: 'doing' });
  assert.equal(nullable.move!({ id: 'a', status: null }, 'todo', 'doing'), undefined);
});

test('parentLanes moves under another parent and refuses the record itself or a descendant, a changed copy included', () => {
  const tree: Item[] = [{ id: 'root' }, { id: 'a', parent: 'root' }, { id: 'b', parent: 'a' }, { id: 'c', parent: 'b' }, { id: 'x', parent: 'root' }];
  const byId = new Map(tree.map((r) => [r.id, r]));
  const lanes = parentLanes<Item, string>('parent', byId, (r) => r.id);
  const a = byId.get('a')!;
  assert.deepEqual(lanes.read(a), ['root']);
  assert.deepEqual(lanes.read(byId.get('root')!), []);
  assert.deepEqual(lanes.move!(a, 'root', 'x'), { id: 'a', parent: 'x' });
  assert.deepEqual(lanes.move!(a, 'root', null), { id: 'a' });
  assert.deepEqual(lanes.move!(byId.get('root')!, null, 'x'), undefined, 'under its own descendant');
  assert.equal(lanes.move!(a, 'root', 'a'), undefined, 'itself');
  assert.equal(lanes.move!(a, 'root', 'c'), undefined, 'a descendant');
  assert.equal(lanes.move!({ id: 'a', parent: 'x' }, 'x', 'b'), undefined, 'a changed copy with the same id');
  assert.equal(lanes.move!(a, 'x', 'c'), undefined, 'from is not the current parent');
});

test('parentLanes stops on data that already has a cycle: a record off the cycle may join it, one on it is still refused', () => {
  const loop: Item[] = [{ id: 'p', parent: 'q' }, { id: 'q', parent: 'r' }, { id: 'r', parent: 'p' }];
  const byId = new Map(loop.map((r) => [r.id, r]));
  const lanes = parentLanes<Item, string>('parent', byId, (r) => r.id);
  assert.deepEqual(lanes.move!({ id: 'z' }, null, 'p'), { id: 'z', parent: 'p' });
  assert.deepEqual(lanes.move!({ id: 'z' }, null, 'missing'), { id: 'z', parent: 'missing' }, 'a parent not in the records ends the walk');
  assert.equal(lanes.move!(byId.get('p')!, 'q', 'r'), undefined);
});
