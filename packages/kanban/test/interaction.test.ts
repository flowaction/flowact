import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noSelection, pruneSelection, selectCard, step, successor, type GridPos, type StepKey } from '../src/interaction.ts';

const rand = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

test('selection: replace, toggle, and a Shift range inside the anchor cell', () => {
  const cell = ['a', 'b', 'c', 'd', 'e'];
  let s = selectCard(noSelection, 'b', 'replace', cell);
  assert.deepEqual(s, { ids: ['b'], anchor: 'b' });
  s = selectCard(s, 'd', 'range', cell);
  assert.deepEqual(s, { ids: ['b', 'c', 'd'], anchor: 'b' });
  s = selectCard(s, 'a', 'range', cell);
  assert.deepEqual(s.ids, ['a', 'b'], 'a new range from the same anchor replaces the old one');
  s = selectCard(s, 'x', 'toggle', ['x', 'y']);
  assert.deepEqual(s, { ids: ['a', 'b', 'x'], anchor: 'x' });
  assert.deepEqual(selectCard(s, 'a', 'range', cell), { ids: ['a'], anchor: 'a' }, 'anchor in another cell: Shift acts as a plain click');
  assert.deepEqual(selectCard(s, 'a', 'toggle', cell).ids, ['b', 'x']);
  assert.deepEqual(pruneSelection(s, (id) => id !== 'x'), { ids: ['a', 'b'], anchor: null });
  assert.equal(pruneSelection(s, () => true), s);
});

test('property: toggling twice restores the selected set; a range is the contiguous run between anchor and target', () => {
  const next = rand(7);
  const cell = Array.from({ length: 8 }, (_, i) => `c${i}`);
  let s = noSelection;
  for (let k = 0; k < 2000; k++) {
    const id = cell[Math.floor(next() * cell.length)] as string;
    const mode = (['replace', 'toggle', 'range'] as const)[Math.floor(next() * 3)] as 'replace' | 'toggle' | 'range';
    const out = selectCard(s, id, mode, cell);
    if (mode === 'toggle') assert.deepEqual(new Set(selectCard(out, id, 'toggle', cell).ids), new Set(s.ids));
    if (mode === 'range' && s.anchor !== null) {
      const [lo, hi] = [cell.indexOf(s.anchor as string), cell.indexOf(id)].sort((x, y) => x - y) as [number, number];
      assert.deepEqual(out.ids, cell.slice(lo, hi + 1));
    }
    assert.equal(new Set(out.ids).size, out.ids.length, 'no duplicates');
    s = out;
  }
});

test('property: stepping stays on reachable slots, skips empty cells, and up/down and back/forward undo each other', () => {
  const next = rand(11);
  const keys: StepKey[] = ['up', 'down', 'back', 'forward', 'home', 'end'];
  for (let round = 0; round < 300; round++) {
    const lanes = 1 + Math.floor(next() * 4);
    const columns = 1 + Math.floor(next() * 5);
    const sizes = Array.from({ length: lanes }, () => Array.from({ length: columns }, () => (next() < 0.3 ? 0 : Math.floor(next() * 4))));
    const slots = (l: number, c: number) => sizes[l]?.[c] ?? 0;
    const start: GridPos[] = [];
    sizes.forEach((row, lane) => row.forEach((n, column) => { for (let index = 0; index < n; index++) start.push({ lane, column, index }); }));
    for (const pos of start) {
      for (const key of keys) {
        const to = step(pos, key, slots, lanes, columns);
        assert.ok(to.index >= 0 && to.index < slots(to.lane, to.column), `${key} from ${JSON.stringify(pos)} lands on a slot`);
        if (key === 'back' || key === 'forward') {
          assert.equal(to.lane, pos.lane);
          const [lo, hi] = [pos.column, to.column].sort((a, b) => a - b) as [number, number];
          for (let c = lo + 1; c < hi; c++) assert.equal(slots(pos.lane, c), 0, 'only empty columns are skipped');
          if (to.column !== pos.column) assert.equal(step(to, key === 'back' ? 'forward' : 'back', slots, lanes, columns).column, pos.column);
        }
        if (key === 'up' || key === 'down') {
          assert.equal(to.column, pos.column);
          if (to !== pos) assert.deepEqual(step(to, key === 'up' ? 'down' : 'up', slots, lanes, columns), pos);
        }
      }
    }
  }
});

test('property: successor picks the nearest card still shown, by brute force over random cells', () => {
  const next = rand(23);
  for (let round = 0; round < 3000; round++) {
    const lanes = 1 + Math.floor(next() * 4);
    const lane = Math.floor(next() * lanes);
    const before = Array.from({ length: Math.floor(next() * 7) + 1 }, (_, i) => `b${i}`);
    const index = Math.floor(next() * before.length);
    const kept = before.filter((_, i) => i !== index && next() < 0.4);
    const now: string[][] = Array.from({ length: lanes }, (_, l) =>
      l === lane ? (next() < 0.2 ? [...kept, 'new'] : kept) : Array.from({ length: next() < 0.5 ? 0 : 1 + Math.floor(next() * 3) }, (_, i) => `l${l}c${i}`));
    const got = successor(before, { lane, index }, (l) => now[l] ?? [], lanes);

    const survivors = before.map((id, i) => [id, i] as const).filter(([id]) => now[lane]?.includes(id));
    const later = survivors.filter(([, i]) => i > index);
    const earlier = survivors.filter(([, i]) => i < index);
    const cell = now[lane] as string[];
    const others = now.map((ids, l) => [ids, l] as const).filter(([ids, l]) => l !== lane && ids.length)
      .sort(([, a], [, b]) => Math.abs(a - lane) - Math.abs(b - lane) || b - a);
    const [ids, l] = others[0] ?? [[], lane];
    const want = later[0]?.[0] ?? earlier.at(-1)?.[0] ?? cell[Math.min(index, cell.length - 1)] ?? (l > lane ? ids[0] : ids.at(-1)) ?? null;
    assert.equal(got, want, JSON.stringify({ before, index, lane, now }));
  }
  assert.equal(successor(['a'], { lane: 0, index: 0 }, () => [], 3), null, 'no card in the column');
});
