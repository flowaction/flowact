import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveTile, placeTiles, sameTiles, stepTile, type TileGrid, type TileItem, type TilePlace, type TileStep } from '../src/tile-places.ts';

const at = (id: string, x: number, y: number, width: number, height: number): TilePlace => ({ id, x, y, width, height });
const grid = (ids: string, more: Record<string, Partial<TileItem>> = {}): TileGrid => ({ columns: 12, items: [...ids].map((id) => ({ id, label: id, ...more[id] })) });
const text = (layout: readonly TilePlace[]): string => layout.map((p) => `${p.id} ${p.x},${p.y} ${p.width}x${p.height}`).join(' | ');
/** What is wrong with a layout: two cards in one spot, one outside, or a loose one that could rise. */
function faults({ items, columns }: TileGrid, layout: readonly TilePlace[]): string[] {
  const out: string[] = [];
  const meets = (a: TilePlace, b: TilePlace) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  layout.forEach((a, i) => {
    if (a.x < 0 || a.y < 0 || a.x + a.width > columns || ![a.x, a.y, a.width, a.height].every(Number.isInteger)) out.push(`outside: ${text([a])}`);
    for (const b of layout.slice(i + 1)) if (meets(a, b)) out.push(`meet: ${text([a, b])}`);
    const fixed = items.find((item) => item.id === a.id)?.fixed;
    if (!fixed && a.y > 0 && !layout.some((b) => b !== a && meets({ ...a, y: a.y - 1 }, b))) out.push(`floats: ${text([a])}`);
    if (i && (a.y - layout[i - 1]!.y || a.x - layout[i - 1]!.x) <= 0) out.push(`order: ${text(layout)}`);
  });
  return out;
}

const COLUMN = [at('a', 0, 0, 6, 3), at('b', 0, 3, 6, 3), at('c', 0, 6, 6, 3)];

test('a card pushes those in its way down, and a gap it leaves closes', () => {
  const g = grid('abc');
  const row = [at('a', 0, 0, 6, 2), at('b', 6, 0, 6, 2), at('c', 6, 2, 6, 2)];
  assert.equal(text(moveTile(g, row, { ...row[1]!, x: 0 })), 'b 0,0 6x2 | c 6,0 6x2 | a 0,2 6x2');
  assert.equal(text(moveTile(g, row, { ...row[0]!, width: 8 }, true)), 'a 0,0 8x2 | b 6,2 6x2 | c 6,4 6x2');
  assert.equal(text(moveTile(g, row, { ...row[1]!, height: 5 }, true)), 'a 0,0 6x2 | b 6,0 6x5 | c 6,5 6x2');
});

test('two cards change places once the edge that leads passes the middle of the other', () => {
  const g = grid('abc');
  const down = [0, 1, 2, 4, 5, 9].map((y) => moveTile(g, COLUMN, { ...COLUMN[0]!, y }).map((p) => p.id).join(''));
  assert.deepEqual(down, ['abc', 'abc', 'bac', 'bac', 'bca', 'bca']);
  const up = [6, 5, 4, 2, 1, 0].map((y) => moveTile(g, COLUMN, { ...COLUMN[2]!, y }).map((p) => p.id).join(''));
  assert.deepEqual(up, ['abc', 'abc', 'acb', 'acb', 'cab', 'cab']);
});

test('sizes stop at the smallest, and a card stays inside the columns', () => {
  const g = grid('ab', { a: { minWidth: 3, minHeight: 2 } });
  const from = [at('a', 2, 0, 6, 3), at('b', 8, 0, 4, 3)];
  const size = (want: Partial<TilePlace>, sizing = true) => text(moveTile(g, from, { ...from[0]!, ...want }, sizing).filter((p) => p.id === 'a'));
  assert.equal(size({ width: 1, height: 1 }), 'a 2,0 3x2');
  assert.equal(size({ width: 40 }), 'a 2,0 10x3');
  assert.equal(size({ x: 40 }, false), 'a 6,0 6x3');
  assert.equal(size({ x: -3, y: -3 }, false), 'a 0,0 6x3');
});

test('a fixed card stays, and the others go around it', () => {
  const g = grid('fab', { f: { fixed: true } });
  const from = [at('f', 0, 0, 6, 2), at('a', 6, 0, 6, 2), at('b', 0, 2, 6, 2)];
  assert.equal(text(moveTile(g, from, { ...from[1]!, x: 0 })), 'f 0,0 6x2 | a 0,2 6x2 | b 0,4 6x2');
  assert.equal(text(moveTile(g, from, { ...from[0]!, x: 6 })), text(from));
  // With room above it, a card that fits goes there and one that does not goes under.
  const low = placeTiles(g, [at('f', 0, 3, 12, 1), at('a', 0, 0, 6, 2), at('b', 0, 2, 6, 2)]);
  assert.equal(text(low), 'a 0,0 6x2 | f 0,3 12x1 | b 0,4 6x2');
});

test('steps: one column, one size, the next row to rest on, and nothing past the edge', () => {
  const g = grid('abc');
  const walk = (id: string, steps: TileStep[]) => {
    let want = COLUMN.find((p) => p.id === id)!;
    let layout: readonly TilePlace[] = COLUMN;
    return steps.map((step) => {
      const next = stepTile(g, COLUMN, layout, want, step);
      if (next) ({ want, layout } = next);
      return next ? text(layout.filter((p) => p.id === id)).slice(2) : 'no';
    });
  };
  assert.deepEqual(walk('a', ['down', 'down', 'down', 'up', 'up', 'up']), ['0,3 6x3', '0,6 6x3', 'no', '0,3 6x3', '0,0 6x3', 'no']);
  assert.deepEqual(walk('b', ['left', 'right', 'wider', 'narrower', 'taller', 'shorter']), ['no', '1,3 6x3', '1,3 7x3', '1,3 6x3', '1,3 6x4', '1,3 6x3']);
  // Past the others it rises, and on the way back it has its row again.
  assert.deepEqual(walk('b', [...Array<TileStep>(6).fill('right'), 'right', 'left']).slice(-3), ['6,0 6x3', 'no', '5,3 6x3']);
});

test('a broken saved layout is repaired', () => {
  const g = grid('abc');
  for (const saved of [undefined, null, 'x', 7, {}, [null, 3, 'a', [], {}]]) assert.equal(text(placeTiles(g, saved)), 'a 0,0 4x4 | b 4,0 4x4 | c 8,0 4x4', JSON.stringify(saved));
  assert.equal(text(placeTiles(g, [at('a', 0, 0, 6, 2), at('a', 6, 0, 6, 2), at('gone', 0, 0, 12, 9), at('b', 3, 1, 6, 2)])), 'a 0,0 6x2 | b 3,2 6x2 | c 0,4 4x4');
  assert.equal(text(placeTiles(grid('a'), [{ id: 'a', x: -4, y: '2', width: 99, height: NaN }])), 'a 0,0 12x4');
  assert.equal(text(placeTiles(grid('a'), [{ id: 'a', x: 2.4, y: 1e99, width: Infinity, height: -1 }])), 'a 0,0 12x1');
  assert.equal(text(placeTiles({ ...g, columns: 2 }, COLUMN)), 'a 0,0 2x3 | b 0,3 2x3 | c 0,6 2x3');
  assert.equal(text(placeTiles({ ...grid('a'), columns: NaN }, [at('a', 0, 0, 6, 3)])), 'a 0,0 6x3');
});

test('whatever moves, no two cards meet, none floats, and the same input gives the same layout', () => {
  let seed = 7;
  const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 400; round++) {
    const ids = 'abcdefgh'.slice(0, 2 + random(7));
    const g = grid(ids, random(2) ? { b: { fixed: true } } : {});
    let layout = placeTiles(g, [...ids].map((id) => at(id, random(12), random(12), 1 + random(8), 1 + random(5))));
    for (let move = 0; move < 8; move++) {
      assert.deepEqual(faults(g, layout).filter((f) => !/^floats/.test(f) || ids.length < 2 || !g.items[1]!.fixed), [], `round ${round}`);
      assert.ok(sameTiles(placeTiles(g, JSON.parse(JSON.stringify(layout))), layout), `saved and restored, round ${round}: ${text(layout)} became ${text(placeTiles(g, layout))}`);
      const own = layout[random(layout.length)]!;
      const sizing = random(3) === 0;
      const want = sizing ? { ...own, width: 1 + random(12), height: 1 + random(6) } : { ...own, x: random(12), y: random(20) };
      const next = moveTile(g, layout, want, sizing);
      assert.ok(sameTiles(next, moveTile(g, layout, want, sizing)));
      const pin = layout.find((p) => p.id === 'b')!;
      if (g.items[1]!.fixed) assert.deepEqual(next.find((p) => p.id === 'b'), pin);
      layout = next;
    }
  }
});
