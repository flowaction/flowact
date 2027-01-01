// The grid's search over the text on screen: which rows match, which cells hold a word, and what the made text costs.
// The rules here are column rules only; the grid wires them to rows, marks and `findNext` in the browser tests.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { cellText, createFinder, localText, resolveColumn, screenText, searchWords, type Column, type ColumnDef } from '../src/columns.ts';

interface Item {
  readonly id: number;
  readonly name: string;
  readonly cost: number | null;
  readonly due: string;
  readonly note: string;
}

const ko = localText({ locale: 'ko-KR' });
const defs: ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
  { id: 'due', header: 'Due', type: 'date', value: (r) => r.due, dateFormat: { year: 'numeric', month: 'long' } },
  { id: 'note', header: 'Note', value: (r) => r.note, searchable: false },
];
const cols = (loc = ko): Column<Item>[] => defs.map((d) => resolveColumn(d, 'UTC', undefined, loc));
/** The finder over the columns the grid shows, in display order. */
const finderOf = (text: string, shown: readonly Column<Item>[] = cols()) => createFinder(cellText(shown), searchWords(text));

const items: Item[] = [
  { id: 0, name: 'Kim Minji', cost: 1200, due: '2026-12-05', note: 'kim' },
  { id: 1, name: 'Kim Minji', cost: 80, due: '2026-03-02', note: '' },
  { id: 2, name: 'Lee Park', cost: 1200, due: '2026-12-20', note: '' },
];

test('a word may sit in any shown column, so two words find a row that splits them', () => {
  const find = finderOf('kim 12월');
  assert.deepEqual(items.map((r) => find.match(r)), [true, false, false], 'the name holds one word and the date the other');
  assert.deepEqual(find.found(items[0] as Item), [0, 2], 'both cells are marked, by display column');
  assert.deepEqual(find.found(items[1] as Item), [], 'a row short of one word is no match, so none of its cells is marked');
});

test('matching ignores case and reads the text on screen, not the stored value', () => {
  assert.equal(screenText(cols()[2] as Column<Item>, '2026-12-05', items[0] as Item), '2026년 12월');
  assert.equal(finderOf('KIM').match(items[0] as Item), true);
  assert.equal(finderOf('2026-12').match(items[0] as Item), false, 'the ISO value is not what the row shows');
  assert.equal(finderOf('2026년').match(items[0] as Item), true);
  const ja = cols(localText({ locale: 'ja-JP', calendarSystem: 'japanese' }));
  assert.equal(createFinder(cellText(ja), searchWords('2026年')).match(items[0] as Item), false, 'another calendar writes another year');
  assert.equal(createFinder(cellText(ja), searchWords(screenText(ja[2] as Column<Item>, '2026-12-05', items[0] as Item))).match(items[0] as Item), true);
});

test('a column left out of the search is not read, and neither is one the grid does not show', () => {
  assert.deepEqual(finderOf('kim').found(items[0] as Item), [0], 'the Note cell holds the word but opts out');
  assert.equal(finderOf('1,200', cols().slice(0, 1)).match(items[0] as Item), false, 'the Cost column is hidden, so its text is nowhere');
  assert.deepEqual(finderOf('1,200').match(items[0] as Item), true, 'and when shown it matches the number as the locale writes it');
});

test('the text of a record is made once and made again for the record that replaces it', () => {
  let made = 0;
  const counted: Column<Item>[] = [{ id: 'name', header: 'Name', value: (r) => (made++, r.name) }];
  const text = cellText(counted);
  const find = createFinder(text, searchWords('kim'));
  const next = createFinder(text, searchWords('minji'));
  assert.equal(find.match(items[0] as Item), true);
  assert.equal(next.match(items[0] as Item), true);
  assert.equal(made, 1, 'a longer search text reads the text already made');
  assert.equal(next.match({ ...(items[0] as Item) }), true);
  assert.equal(made, 2, 'a record the store replaced is read again');
});

test('a search over 100,000 rows by 12 columns filters in under 100 ms once the text is made', () => {
  const wide: ColumnDef<Item>[] = [
    ...Array.from({ length: 8 }, (_, j): ColumnDef<Item> => ({ id: `t${j}`, header: `T${j}`, value: (r) => `${r.name} ${j}` })),
    { id: 'n1', header: 'N1', type: 'number', value: (r) => r.cost },
    { id: 'n2', header: 'N2', type: 'number', value: (r) => r.id },
    { id: 'd1', header: 'D1', type: 'date', value: (r) => r.due },
    { id: 'd2', header: 'D2', type: 'date', value: (r) => r.due },
  ];
  const shown = wide.map((d) => resolveColumn(d, 'UTC', undefined, ko));
  const rows = Array.from({ length: 100_000 }, (_, i): Item => ({ id: i, name: `Name ${i % 997}`, cost: i % 1000, due: `2026-${String((i % 12) + 1).padStart(2, '0')}-0${(i % 9) + 1}`, note: '' }));
  const text = cellText(shown);
  const run = (q: string): number => {
    const find = createFinder(text, searchWords(q));
    const start = performance.now();
    const n = rows.filter((r) => find.match(r)).length;
    const ms = performance.now() - start;
    assert.ok(n > 0, `${q} matched nothing`);
    return ms;
  };
  const first = run('n');
  // Best of five: the machine runs other work, and one GC pause inside a single run says nothing about the search.
  let ms = Infinity;
  for (const q of ['na', 'nam', 'name', 'name 1', 'name 12']) ms = Math.min(ms, run(q));
  console.log(`search 100,000 x 12: first ${first.toFixed(0)} ms (text made), best of the next five ${ms.toFixed(1)} ms`);
  timing.ok(ms < 100, `${ms.toFixed(1)} ms, with the text made in the first search`);
});

test('a word under a wider cell is not found', () => {
  const find = createFinder(cellText(cols()), searchWords('1,200'), (r: Item) => (r.id === 0 ? [0, 0, 2, 3] : null));
  assert.deepEqual(items.map((r) => find.match(r)), [false, false, true]);
  assert.deepEqual(items.map((r) => find.found(r)), [[], [], [1]]);
});
