import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ICON_NAMES } from '@flowact/theme';
import { NAMES, absoluteStart, boxedMarkup, toPath } from './icons.mjs';

const SETS = ['line', 'line-bold', 'filled', 'weight', 'rounded', 'compact'];

test('the tool and the theme name the same icons', () => {
	assert.deepEqual(NAMES, [...ICON_NAMES]);
});

test('every set file keeps a blank line after its header, so the copyright line stays in dist', () => {
	for (const set of SETS) {
		const lines = readFileSync(new URL(`../src/icons/${set}.ts`, import.meta.url), 'utf8').split('\n');
		assert.match(lines[0], /^\/\/ Source: /, set);
		assert.equal(lines[2], '', `${set}: a header touching the erased \`import type\` is erased with it`);
	}
});

test('shapes become path data that draws the same stroke, and a joined path starts absolute', () => {
	assert.equal(toPath({ tag: 'circle', a: { cx: '12', cy: '12', r: '3' } }), 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0');
	assert.equal(toPath({ tag: 'line', a: { x1: '1', y1: '2', x2: '3', y2: '4' } }), 'M1 2L3 4');
	assert.equal(toPath({ tag: 'polyline', a: { points: '1 2 3 4 5 6' } }), 'M1 2L3 4L5 6');
	assert.equal(toPath({ tag: 'rect', a: { x: '3', y: '4', width: '18', height: '18' } }), 'M3 4h18v18h-18z');
	assert.equal(absoluteStart('m6 6 12 12'), 'M6 6l12 12');
	assert.equal(absoluteStart('m21 3-7 7'), 'M21 3l-7 7');
	assert.equal(absoluteStart('m6 9l6 6'), 'M6 9l6 6');
	assert.equal(absoluteStart('M3 3v5'), 'M3 3v5');
});

test('a filled icon keeps its own grid in a nested viewBox, and its even-odd rule', () => {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" class="a" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M1 1h2v2z"/><circle cx="8" cy="8" r="2"/></svg>';
	assert.equal(boxedMarkup(svg), '<svg viewBox="0 0 16 16" fill="currentColor" stroke="none"><path fill-rule="evenodd" d="M1 1h2v2z"/><path d="M6 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/></svg>');
});
