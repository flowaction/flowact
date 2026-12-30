import { test } from 'node:test';
import assert from 'node:assert/strict';
import { components, countCrossings, fixture, layout, pathCrossings } from './pert-layout-probe.mjs';

/** Non-trivial strongly connected components, each with its node and inner edge counts. */
function cycles({ n, edges }) {
	const comp = components(n, edges);
	const by = new Map();
	for (let v = 0; v < n; v++) by.set(comp[v], (by.get(comp[v]) ?? 0) + 1);
	const inner = new Map();
	for (const [a, b] of edges) if (comp[a] === comp[b]) inner.set(comp[a], (inner.get(comp[a]) ?? 0) + 1);
	return [...by].filter(([c, size]) => size > 1 || inner.has(c)).map(([c, size]) => ({ size, edges: inner.get(c) ?? 0 }));
}

test('same seed yields the same 1,000-task fixture', () => {
	const a = fixture({ seed: 7 }), b = fixture({ seed: 7 });
	assert.equal(a.n, 1000);
	assert.deepEqual(a, b);
	assert.notDeepEqual(fixture({ seed: 8 }).edges, a.edges);
	assert.deepEqual(fixture({ seed: 7, cyclic: true }), fixture({ seed: 7, cyclic: true }));
});

test('acyclic variant has no cycle', () => {
	for (const seed of [1, 2, 3]) assert.deepEqual(cycles(fixture({ seed })), []);
});

test('cyclic variant has exactly one cycle', () => {
	// A strongly connected component with as many edges as nodes is one simple cycle.
	for (const seed of [1, 2, 3]) {
		const found = cycles(fixture({ seed, cyclic: true }));
		assert.equal(found.length, 1);
		assert.equal(found[0].edges, found[0].size);
		assert.ok(found[0].size >= 5, `cycle of ${found[0].size} tasks`);
	}
});

test('crossing count matches hand-counted small graphs', () => {
	// a b over c d with a-d and b-c: one crossing, none once c and d swap.
	const down = { a: ['d'], b: ['c'], c: [], d: [] };
	assert.equal(countCrossings([['a', 'b'], ['c', 'd']], down), 1);
	assert.equal(countCrossings([['a', 'b'], ['d', 'c']], down), 0);
	// K(3,3): every pair of top nodes crosses every pair of bottom nodes once, 3 * 3 = 9.
	const k33 = { a: ['d', 'e', 'f'], b: ['d', 'e', 'f'], c: ['d', 'e', 'f'], d: [], e: [], f: [] };
	assert.equal(countCrossings([['a', 'b', 'c'], ['d', 'e', 'f']], k33), 9);
	// Three layers add up per layer pair: a-g crosses b-f, f-h and g-i do not cross until h and i swap.
	const three = { a: ['g'], b: ['f'], f: ['h'], g: ['i'], h: [], i: [] };
	assert.equal(countCrossings([['a', 'b'], ['f', 'g'], ['h', 'i']], three), 1);
	assert.equal(countCrossings([['a', 'b'], ['f', 'g'], ['i', 'h']], three), 2);
});

test('layout of the cyclic 1,000-task fixture is a proper layered drawing', () => {
	const f = fixture({ seed: 1, cyclic: true });
	const r = layout(f);
	assert.equal(r.reversed, 1);
	const layerOf = new Map();
	r.layers.forEach((l, i) => l.forEach((v) => layerOf.set(v, i)));
	assert.equal(layerOf.size, f.n + r.dummies);
	for (let v = 0; v < r.g.size; v++) for (const w of r.g.down[v]) assert.equal(layerOf.get(w), layerOf.get(v) + 1);
	for (const l of r.layers) for (let i = 1; i < l.length; i++) assert.ok(r.x[l[i]] - r.x[l[i - 1]] >= 1, `nodes ${l[i - 1]} and ${l[i]} overlap`);
	assert.equal(r.crossings, countCrossings(r.layers, r.g.down));
	assert.deepEqual(layout(f).x, r.x, 'same input yields the same layout');
});

const at = (x, y) => ({ x, y });

test('path crossings match hand-counted small drawings', () => {
	assert.equal(pathCrossings([[at(0, 0), at(10, 10)], [at(10, 0), at(0, 10)]]), 1, 'an X crosses once');
	assert.equal(pathCrossings([[at(0, 0), at(10, 10)], [at(0, 0), at(-10, 10)]]), 0, 'paths from one end point touch, not cross');
	assert.equal(pathCrossings([[at(0, 0), at(0, 10)], [at(5, 0), at(5, 10)]]), 0, 'parallel paths');
	assert.equal(pathCrossings([[at(0, 0), at(0, 20)], [at(-5, 0), at(5, 10), at(-5, 20)]]), 2, 'a bent path crosses a straight one twice');
	assert.equal(pathCrossings([[at(0, 0), at(10, 0)], [at(5, -5), at(5, 5)]]), 1, 'a level segment crosses');
	assert.equal(pathCrossings([[at(0, 0), at(5, 5), at(0, 10)], [at(10, 0), at(10, 10)]]), 0, 'segments of one path do not count');
});
