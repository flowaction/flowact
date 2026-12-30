import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colorScale } from '../../src/plot/color.ts';
import { ScaleError } from '../../src/plot/ticks.ts';

const reason = (r: ScaleError['reason']) => (e: unknown) => e instanceof ScaleError && e.reason === r;

test('piecewise color map returns the unknown color outside its thresholds', () => {
  const color = colorScale({ type: 'piecewise', thresholds: [0, 10, 20], colors: ['low', 'var(--high)'], unknown: 'gray' });
  assert.deepEqual([-1, 0, 9.99, 10, 20, 20.01, Number.NaN].map(color), ['gray', 'low', 'low', 'var(--high)', 'var(--high)', 'gray', 'gray']);
  const open = colorScale({ type: 'piecewise', thresholds: [Number.NEGATIVE_INFINITY, 0, Number.POSITIVE_INFINITY], colors: ['neg', 'pos'] });
  assert.deepEqual([-1e300, 0, 1e300, Number.NaN].map(open), ['neg', 'pos', 'pos', undefined], 'no unknown color: undefined keeps the series color');
});

test('piecewise color maps refuse thresholds that do not bound the colors', () => {
  assert.throws(() => colorScale({ type: 'piecewise', thresholds: [0, 10], colors: ['a', 'b'] }), reason('colors'));
  assert.throws(() => colorScale({ type: 'piecewise', thresholds: [0, 20, 10], colors: ['a', 'b'] }), reason('thresholds'));
  assert.throws(() => colorScale({ type: 'piecewise', thresholds: [0, 0], colors: ['a'] }), reason('thresholds'));
});

test('continuous color map blends in Oklab and clamps past the ends', () => {
  const color = colorScale({ type: 'continuous', min: 0, max: 100, colors: ['#000', '#ffffff'], unknown: 'none' });
  assert.equal(color(0), '#000000');
  assert.equal(color(100), '#ffffff');
  assert.equal(color(50), '#636363', 'Oklab L 0.5, as color-mix(in oklab, black, white)');
  assert.equal(color(-5), '#000000');
  assert.equal(color(200), '#ffffff');
  assert.equal(color(Number.NaN), 'none');
  const three = colorScale({ type: 'continuous', min: -1, max: 1, colors: ['#ff0000', '#00ff00', '#0000ff'] });
  assert.deepEqual([-1, 0, 1].map(three), ['#ff0000', '#00ff00', '#0000ff'], 'stops spread evenly');
  assert.equal(colorScale({ type: 'continuous', min: 5, max: 5, colors: ['#123456', '#ffffff'] })(5), '#123456');
});

test('continuous color maps refuse colors they cannot blend', () => {
  assert.throws(() => colorScale({ type: 'continuous', min: 0, max: 1, colors: ['red', '#fff'] }), reason('colors'));
  assert.throws(() => colorScale({ type: 'continuous', min: 0, max: 1, colors: ['#fff'] }), reason('colors'));
  assert.throws(() => colorScale({ type: 'continuous', min: 0, max: Number.NaN, colors: ['#000', '#fff'] }), reason('not-finite'));
});

test('ordinal color map names its values and repeats its colors', () => {
  const color = colorScale({ type: 'ordinal', values: ['a', 'b', 'c'], colors: ['x', 'y'], unknown: 'other' });
  assert.deepEqual(['a', 'b', 'c', 'd'].map(color), ['x', 'y', 'x', 'other']);
  assert.throws(() => colorScale({ type: 'ordinal', values: [1], colors: [] }), reason('colors'));
});
