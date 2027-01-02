// Formatting rules without a page: what untrusted rules become, which cells each kind marks and what it says, which rule
// goes first, and that a fill of any color leaves the text of a light and a dark theme its contrast.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Scalar } from '@flowact/data';
import { hitOf, markOf, MAX_RULES, paintHex, parseRules, TONE_NAMES, type FormatRule } from '../src/format-rules.ts';
import { DEFAULT_FORMAT_MESSAGES } from '../src/messages.ts';

type Row = Scalar;
const col = { value: (r: Row) => r };
const marked = (rule: unknown, rows: readonly Row[]) => {
  const [own] = parseRules([{ col: 'a', color: 'danger', ...(rule as object) }]);
  assert.ok(own, JSON.stringify(rule));
  const numbers = Float64Array.from(rows.filter((r): r is number => typeof r === 'number'));
  const mark = markOf<Row>(own, col, () => numbers, 'what it looks for', DEFAULT_FORMAT_MESSAGES);
  return rows.map((r) => mark(r));
};
const cells = (rule: unknown, rows: readonly Row[]): readonly Row[] => marked(rule, rows).flatMap((m, i) => (m ? [rows[i]!] : []));

test('rules come from untrusted data, and a malformed one is dropped alone', () => {
  const good: FormatRule[] = [
    { col: 'a', kind: 'match', filter: { kind: 'text', op: 'contains', value: 'x' }, color: 'danger' },
    { col: 'a', name: 'Top', kind: 'rank', count: 3, pick: 'smallest', color: '#A0b1c2' },
    { col: 'b', kind: 'average', side: 'over', color: 'info' },
    { col: 'b', kind: 'scale', colors: ['none', 'warning', '#ff0000'] },
    { col: 'b', kind: 'bar', color: 'neutral' },
  ];
  const bad = [
    null, 1, 'x', [], {}, { kind: 'bar', color: 'info' }, { col: 1, kind: 'bar', color: 'info' }, { col: 'a', kind: 'bar' }, { col: 'a', kind: 'bar', color: 'red' }, { col: 'a', kind: 'bar', color: 'toString' },
    { col: 'a', kind: 'bar', color: '#fff' }, { col: 'a', kind: 'bar', color: '#ffffff;}' }, { col: 'a', kind: 'bar', color: 'none' }, { col: 'a', kind: 'other', color: 'info' },
    { col: 'a', kind: 'match', filter: { kind: 'text', op: 'contains', value: '' }, color: 'info' }, { col: 'a', kind: 'match', filter: { kind: 'x' }, color: 'info' },
    { col: 'a', kind: 'rank', count: 0, color: 'info' }, { col: 'a', kind: 'rank', count: 1.5, color: 'info' }, { col: 'a', kind: 'rank', count: 1e9, color: 'info' }, { col: 'a', kind: 'rank', count: 1, pick: 'x', color: 'info' },
    { col: 'a', kind: 'average', side: 'x', color: 'info' }, { col: 'a', kind: 'scale', colors: ['info'] }, { col: 'a', kind: 'scale', colors: ['info', 'x'] }, { col: 'a', kind: 'scale', colors: Array(4).fill('info') },
  ];
  assert.deepEqual(parseRules([...bad, ...good, ...bad]), good);
  assert.deepEqual(parseRules(JSON.parse(JSON.stringify(good))), good);
  for (const input of [undefined, null, 'x', { length: 2 }]) assert.deepEqual(parseRules(input), []);
  assert.equal(parseRules(Array(200).fill(good[4])).length, MAX_RULES);
  assert.deepEqual(parseRules([{ ...good[4], name: '  ', extra: 1 }]), [good[4]], 'nothing but its own fields');
  assert.equal(parseRules([{ ...good[4], name: 'x'.repeat(500) }])[0]!.name!.length, 200);
});

test('each kind marks its cells', () => {
  const rows = [5, null, 1, 9, 9, 3, '', 'x', -2];
  assert.deepEqual(cells({ kind: 'match', filter: { kind: 'compare', op: 'greaterThan', value: 4 } }, rows), [5, 9, 9]);
  assert.deepEqual(cells({ kind: 'rank', count: 1 }, rows), [9, 9], 'an equal one counts too');
  assert.deepEqual(cells({ kind: 'rank', count: 3 }, rows), [5, 9, 9]);
  assert.deepEqual(cells({ kind: 'rank', count: 2, pick: 'smallest' }, rows), [1, -2]);
  assert.deepEqual(cells({ kind: 'rank', count: 1000 }, rows).length, 6, 'fewer numbers than asked for');
  assert.deepEqual(cells({ kind: 'average', side: 'over' }, [1, 2, 3, null]), [3]);
  assert.deepEqual(cells({ kind: 'average', side: 'under' }, [1, 2, 3, null]), [1]);
  for (const side of ['over', 'under']) for (const n of [0.1, 0.7, -0.1, 1e308]) assert.deepEqual(cells({ kind: 'average', side }, Array(6).fill(n)), [], `${n} is not ${side} itself`);
  assert.deepEqual(cells({ kind: 'scale', colors: ['none', 'info'] }, rows).length, 6);
  for (const kind of ['rank', 'average', 'bar', 'scale']) assert.deepEqual(cells({ kind, count: 1, side: 'over', colors: ['none', 'info'] }, [null, 'x']), [], `${kind} without a number`);
  const all = Array.from({ length: 200_000 }, (_, i) => i);
  assert.equal(cells({ kind: 'scale', colors: ['none', 'info'] }, all).length, all.length, 'more numbers than a call takes arguments');
});

test('a scale and a bar place a number, and say where', () => {
  const scale = marked({ kind: 'scale', colors: ['success', 'warning', 'danger'] }, [0, 25, 50, 100]);
  assert.deepEqual(scale.map((m) => m!.fill), [['success', 'warning', 0], ['success', 'warning', 0.5], ['warning', 'danger', 0], ['warning', 'danger', 1]]);
  assert.equal(scale[1]!.words, '25% of the way from the smallest to the largest');
  assert.deepEqual(marked({ kind: 'scale', colors: ['none', 'info'] }, [7, 7]).map((m) => m!.fill![2]), [0, 0]);
  const bar = (rows: readonly number[]) => marked({ kind: 'bar', color: 'info' }, rows).map((m) => m && [m.bar!.from, m.bar!.to, m.words.split('%')[0]]);
  assert.deepEqual(bar([10, 20]), [[0, 0.5, '50'], [0, 1, '100']], 'from zero, not from the smallest');
  assert.deepEqual(bar([-10, 30, 0]), [[0, 0.25, '-33'], [0.25, 1, '100'], [0.25, 0.25, '0']]);
  assert.deepEqual(bar([-10, -5]), [[0, 1, '-100'], [0.5, 1, '-50']]);
  assert.deepEqual(bar([0, 0]), [null, null]);
  assert.equal(marked({ kind: 'bar', color: 'info', name: 'Load' }, [1])[0]!.words, 'Load: 100% of the largest', 'a name alone would say the same of every number');
});

test('the first rule that fills a cell fills it, a bar goes over it, and the cell says both', () => {
  const numbers = () => Float64Array.of(1, 9);
  const make = (rule: object) => markOf<Row>(parseRules([{ col: 'a', color: 'danger', ...rule }])[0]!, col, numbers, 'over 5', DEFAULT_FORMAT_MESSAGES);
  const over = make({ kind: 'match', filter: { kind: 'compare', op: 'greaterThan', value: 5 } });
  const named = make({ kind: 'match', filter: { kind: 'compare', op: 'greaterThan', value: 0 }, color: '#123456', name: 'Any' });
  const bar = make({ kind: 'bar' });
  assert.deepEqual(hitOf([bar, over, named], 9), { fill: ['danger'], bar: { paint: ['danger'], from: 0, to: 1 }, strong: true, words: 'Critical: over 5; 100% of the largest' });
  assert.equal(hitOf([named, over], 9)!.words, 'Any');
  assert.equal(hitOf([over, named], 1)!.words, 'Any', 'the next one where the first does not hold');
  assert.equal(hitOf([over], 1), null);
  assert.equal(hitOf([make({ kind: 'match', filter: { kind: 'compare', op: 'greaterThan', value: 5 }, color: '#123456' })], 9)!.words, 'over 5', 'a color of the app has no word');
});

test('a fill of any color keeps the text readable in a light and a dark theme', () => {
  const light = (hex: string): number => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string): number => {
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const colors = [...TONE_NAMES, ...['#000000', '#ffffff', '#ffff00', '#00ffff', '#0000ff', '#ff00ff', '#00ff00', '#ff0000'] as const];
  for (const [bg, fg] of [['#ffffff', '#1f2328'], ['#0f0f10', '#ededee'], ['#1e1e20', '#f4f4f5']] as const)
    for (const a of colors) for (const b of colors) for (const at of [0, 0.5]) {
      const hex = paintHex([a, b, at], bg, () => undefined);
      assert.ok(contrast(hex, fg) >= 4.5, `${fg} on ${a} to ${b} over ${bg}: ${contrast(hex, fg).toFixed(2)}`);
    }
  assert.equal(paintHex(['none'], '#102030', () => undefined), '#102030');
  assert.equal(paintHex(['danger'], '#000000', (name) => (name === '--fs-danger' ? '#ffffff' : undefined)), '#525252', 'the theme gives the color');
});
