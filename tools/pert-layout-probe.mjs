// A small layered layout and its project-shaped test graphs, which the tests of `@flowact/graph` compare against.
// After Sugiyama, Tagawa, Toda 1981 (the four phases, barycenter ordering), Barth, Juenger,
// Mutzel 2004 (bilayer cross counting), Brandes, Koepf 2001 (coordinates).
// Phase choices: DFS back edges reversed; longest-path layering; layer-by-layer barycenter sweeps; Brandes-Koepf with
// unit node width.
// Usage: node tools/pert-layout-probe.mjs [runs]   (Chrome via tools/browser-gate.mjs launch(), default 3 runs)
// The module has no static node imports so Chrome can import it as is.

/** Deterministic PRNG (mulberry32), so a seed names one fixture. */
function rng(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Pairs of segments of two different edge paths that properly cross; a touch at an end point is not a crossing. */
export function pathCrossings(paths) {
	const turn = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
	const segments = [];
	paths.forEach((points, e) => {
		for (let k = 0; k + 1 < points.length; k++) {
			const [p, q] = [points[k], points[k + 1]];
			segments.push({ e, p, q, lo: Math.min(p.y, q.y), hi: Math.max(p.y, q.y) });
		}
	});
	segments.sort((a, b) => a.lo - b.lo);
	let total = 0, open = [];
	for (const s of segments) {
		open = open.filter((a) => a.hi > s.lo);
		for (const a of open) {
			if (a.e !== s.e && turn(a.p, a.q, s.p) * turn(a.p, a.q, s.q) < 0 && turn(s.p, s.q, a.p) * turn(s.p, s.q, a.q) < 0) total++;
		}
		open.push(s);
	}
	return total;
}

/**
 * Project-shaped dependency graph: tasks in time order spread over parallel workstreams, each task usually depends on
 * the previous task of its stream, sometimes on a recent task of another stream, and every 50th task is a milestone
 * that waits for the current tail of several streams. Edges go from lower to higher id, so the graph is acyclic.
 * `cyclic` adds one back edge v -> u over a u ~> v path that is the only one, so the graph gets exactly one cycle.
 * Returns { n, edges: [from, to][] }.
 */
export function fixture({ seed = 1, n = 1000, streams = 25, cyclic = false } = {}) {
	const r = rng(seed);
	const pick = (k) => Math.floor(r() * k);
	const edges = [];
	const seen = new Set();
	const add = (a, b) => { if (a !== b && !seen.has(a * n + b)) { seen.add(a * n + b); edges.push([a, b]); } };
	const tail = new Array(streams).fill(-1);
	for (let i = 0; i < n; i++) {
		if (i > 0 && i % 50 === 0) {
			for (let k = 3 + pick(4); k > 0; k--) { const t = tail[pick(streams)]; if (t >= 0) add(t, i); }
			continue;
		}
		const s = pick(streams);
		if (tail[s] >= 0 && r() < 0.85) add(tail[s], i);
		if (i > 1 && r() < 0.4) add(Math.max(0, i - 1 - pick(60)), i);
		tail[s] = i;
	}
	if (cyclic) {
		const out = Array.from({ length: n }, () => []);
		for (const [a, b] of edges) out[a].push(b);
		// Path counts from u, capped at 2, in id order (a topological order here).
		for (let u = Math.floor(n / 2); u < n; u++) {
			const paths = new Uint8Array(n), dist = new Int32Array(n).fill(-1);
			paths[u] = 1; dist[u] = 0;
			for (let a = u; a < n; a++) if (paths[a]) for (const b of out[a]) { paths[b] = Math.min(2, paths[b] + paths[a]); dist[b] = Math.max(dist[b], dist[a] + 1); }
			const v = paths.findIndex((p, i) => p === 1 && dist[i] >= 4);
			if (v >= 0) { edges.push([v, u]); break; }
		}
	}
	return { n, edges };
}

/** Strongly connected components (iterative Tarjan). Returns comp[v]. */
export function components(n, edges) {
	const out = Array.from({ length: n }, () => []);
	for (const [a, b] of edges) out[a].push(b);
	const index = new Int32Array(n).fill(-1), low = new Int32Array(n), comp = new Int32Array(n).fill(-1), on = new Uint8Array(n);
	const stack = [];
	let next = 0, count = 0;
	for (let s = 0; s < n; s++) {
		if (index[s] >= 0) continue;
		const work = [[s, 0]];
		index[s] = low[s] = next++; stack.push(s); on[s] = 1;
		while (work.length) {
			const top = work[work.length - 1];
			const [v, i] = top;
			if (i < out[v].length) {
				top[1]++;
				const w = out[v][i];
				if (index[w] < 0) { index[w] = low[w] = next++; stack.push(w); on[w] = 1; work.push([w, 0]); }
				else if (on[w]) low[v] = Math.min(low[v], index[w]);
				continue;
			}
			work.pop();
			if (work.length) { const p = work[work.length - 1][0]; low[p] = Math.min(low[p], low[v]); }
			if (low[v] === index[v]) { let w; do { w = stack.pop(); on[w] = 0; comp[w] = count; } while (w !== v); count++; }
		}
	}
	return comp;
}

/** Crossings between two adjacent layers: inversions of the south positions in edge order (Barth et al. 2004). */
function bilayerCrossings(north, down, pos, southSize) {
	const tree = new Int32Array(southSize + 1);
	let crossings = 0, inserted = 0;
	for (const u of north) {
		const south = down[u].map((v) => pos[v]).sort((a, b) => a - b);
		for (const p of south) {
			let below = 0;
			for (let i = p + 1; i > 0; i -= i & -i) below += tree[i];
			crossings += inserted - below;
			for (let i = p + 1; i <= southSize; i += i & -i) tree[i]++;
			inserted++;
		}
	}
	return crossings;
}

/** Total crossings of a proper layered drawing. layers: node id arrays in order; down[v]: neighbors one layer below. */
export function countCrossings(layers, down) {
	const pos = [];
	for (const layer of layers) layer.forEach((v, i) => { pos[v] = i; });
	let total = 0;
	for (let i = 0; i + 1 < layers.length; i++) total += bilayerCrossings(layers[i], down, pos, layers[i + 1].length);
	return total;
}

/** Reverses the back edges of a DFS in id order, which leaves an acyclic graph. Returns a flag per edge. */
function breakCycles(n, edges) {
	const out = Array.from({ length: n }, () => []);
	edges.forEach(([a, b], e) => out[a].push(e));
	const state = new Uint8Array(n); // 0 new, 1 on the DFS stack, 2 done
	const reversed = new Uint8Array(edges.length);
	for (let s = 0; s < n; s++) {
		if (state[s]) continue;
		const work = [[s, 0]];
		state[s] = 1;
		while (work.length) {
			const top = work[work.length - 1];
			const [v, i] = top;
			if (i === out[v].length) { state[v] = 2; work.pop(); continue; }
			top[1]++;
			const e = out[v][i], w = edges[e][1];
			if (state[w] === 1) reversed[e] = 1;
			else if (state[w] === 0) { state[w] = 1; work.push([w, 0]); }
		}
	}
	return reversed;
}

/**
 * Longest-path layering from the sources, then every edge longer than one layer split by dummy nodes (ids n and up).
 * Returns { layer, size, down, up } over real and dummy nodes.
 */
function assignLayers(n, edges, reversed) {
	const dag = edges.map(([a, b], e) => (reversed[e] ? [b, a] : [a, b]));
	const out = Array.from({ length: n }, () => []), indeg = new Int32Array(n);
	for (const [a, b] of dag) { out[a].push(b); indeg[b]++; }
	const layer = new Array(n).fill(0), queue = [];
	for (let v = 0; v < n; v++) if (!indeg[v]) queue.push(v);
	for (let q = 0; q < queue.length; q++) for (const w of out[queue[q]]) { layer[w] = Math.max(layer[w], layer[queue[q]] + 1); if (!--indeg[w]) queue.push(w); }
	const down = Array.from({ length: n }, () => []), up = Array.from({ length: n }, () => []);
	let size = n;
	for (const [a, b] of dag) {
		let prev = a;
		for (let l = layer[a] + 1; l < layer[b]; l++) { const d = size++; layer[d] = l; down.push([]); up.push([prev]); down[prev].push(d); prev = d; }
		down[prev].push(b); up[b].push(prev);
	}
	return { layer, size, down, up };
}

/** Places the movable nodes of `layer` by barycenter of their fixed-side neighbors; nodes without any keep their slot. */
function sortByBarycenter(layer, fixedSide, pos) {
	const bary = new Map();
	for (const v of layer) { const ns = fixedSide[v]; if (ns.length) bary.set(v, ns.reduce((s, u) => s + pos[u], 0) / ns.length); }
	const movable = layer.filter((v) => bary.has(v)).sort((a, b) => bary.get(a) - bary.get(b) || pos[a] - pos[b]);
	let m = 0;
	const next = layer.map((v) => (bary.has(v) ? movable[m++] : v));
	next.forEach((v, i) => { pos[v] = i; });
	return next;
}

/** Alternating down and up barycenter sweeps, keeping the best order; stops after 4 sweeps without improvement. */
function reduceCrossings(g, maxSweeps = 24) {
	const height = Math.max(...g.layer) + 1;
	let layers = Array.from({ length: height }, () => []);
	for (let v = 0; v < g.size; v++) layers[g.layer[v]].push(v);
	const pos = new Int32Array(g.size);
	for (const l of layers) l.forEach((v, i) => { pos[v] = i; });
	for (let i = 1; i < height; i++) layers[i] = sortByBarycenter(layers[i], g.up, pos);
	let best = layers.map((l) => l.slice()), bestCrossings = countCrossings(layers, g.down), stale = 0, sweeps = 0;
	while (sweeps < maxSweeps && stale < 4 && bestCrossings > 0) {
		if (sweeps % 2 === 0) for (let i = height - 2; i >= 0; i--) layers[i] = sortByBarycenter(layers[i], g.down, pos);
		else for (let i = 1; i < height; i++) layers[i] = sortByBarycenter(layers[i], g.up, pos);
		sweeps++;
		const c = countCrossings(layers, g.down);
		if (c < bestCrossings) { bestCrossings = c; best = layers.map((l) => l.slice()); stale = 0; } else stale++;
	}
	return { layers: best, crossings: bestCrossings, sweeps };
}

/**
 * Brandes-Koepf for one of the four directions, on layers already flipped to it: `layers` top to bottom in the sweep
 * direction, `up` the neighbors on the previous layer. Returns x per node with unit separation.
 */
function alignAndCompact(layers, up, marked, size) {
	const pos = new Int32Array(size), pred = new Int32Array(size).fill(-1);
	for (const l of layers) l.forEach((v, i) => { pos[v] = i; if (i) pred[v] = l[i - 1]; });
	const root = Int32Array.from({ length: size }, (_, v) => v), align = Int32Array.from(root);
	for (let i = 1; i < layers.length; i++) {
		let r = -1;
		for (const v of layers[i]) {
			const us = up[v].slice().sort((a, b) => pos[a] - pos[b]), d = us.length;
			if (!d) continue;
			for (const m of new Set([Math.floor((d - 1) / 2), Math.ceil((d - 1) / 2)])) {
				const u = us[m];
				if (align[v] === v && !marked.has(u * size + v) && r < pos[u]) { align[u] = v; root[v] = root[u]; align[v] = root[v]; r = pos[u]; }
			}
		}
	}
	const sink = Int32Array.from({ length: size }, (_, v) => v), x = new Float64Array(size).fill(NaN), pushes = [];
	const placeBlock = (v) => {
		if (!Number.isNaN(x[v])) return;
		x[v] = 0;
		let w = v;
		do {
			if (pred[w] >= 0) {
				const u = root[pred[w]];
				placeBlock(u);
				if (sink[v] === v) sink[v] = sink[u];
				if (sink[v] !== sink[u]) pushes.push(sink[u], sink[v], x[v] - x[u] - 1);
				else x[v] = Math.max(x[v], x[u] + 1);
			}
			w = align[w];
		} while (w !== v);
	};
	for (let v = 0; v < size; v++) if (root[v] === v) placeBlock(v);
	// The 2001 compaction shifts a class only against its neighbor's unshifted coordinates, which overlaps once that
	// neighbor class moves too. Shifts are taken as constraints shift[a] <= shift[b] + d and relaxed to a fixpoint.
	const shift = new Float64Array(size).fill(Infinity);
	for (let changed = true; changed;) {
		changed = false;
		for (let i = 0; i < pushes.length; i += 3) {
			const [a, b, d] = [pushes[i], pushes[i + 1], pushes[i + 2]];
			const s = (shift[b] < Infinity ? shift[b] : 0) + d;
			if (s < shift[a]) { shift[a] = s; changed = true; }
		}
	}
	const xs = new Float64Array(size);
	for (const l of layers) for (const v of l) { const s = shift[sink[root[v]]]; xs[v] = x[root[v]] + (s < Infinity ? s : 0); }
	return xs;
}

/** Type 1 conflicts: non-inner segments that cross an inner segment (dummy to dummy) are not aligned. Keys both ways. */
function markConflicts(layers, up, isDummy, size) {
	const marked = new Set(), pos = new Int32Array(size);
	for (const l of layers) l.forEach((v, i) => { pos[v] = i; });
	for (let i = 1; i + 1 < layers.length; i++) {
		const lower = layers[i + 1];
		let k0 = 0, l = 0;
		for (let l1 = 0; l1 < lower.length; l1++) {
			const v = lower[l1];
			const inner = isDummy(v) && up[v].length === 1 && isDummy(up[v][0]) ? up[v][0] : -1;
			if (l1 === lower.length - 1 || inner >= 0) {
				const k1 = inner >= 0 ? pos[inner] : layers[i].length - 1;
				for (; l <= l1; l++) for (const u of up[lower[l]]) if (pos[u] < k0 || pos[u] > k1) marked.add(u * size + lower[l]).add(lower[l] * size + u);
				k0 = k1;
			}
		}
	}
	return marked;
}

/** Balanced Brandes-Koepf x: four alignments, aligned to the narrowest, then the mean of the two median candidates. */
function assignCoordinates(layers, g, n) {
	const isDummy = (v) => v >= n;
	const marked = markConflicts(layers, g.up, isDummy, g.size);
	const runs = [];
	for (const vertical of ['down', 'up']) for (const horizontal of ['left', 'right']) {
		let ls = vertical === 'down' ? layers : layers.slice().reverse();
		if (horizontal === 'right') ls = ls.map((l) => l.slice().reverse());
		const xs = alignAndCompact(ls, vertical === 'down' ? g.up : g.down, marked, g.size);
		if (horizontal === 'right') for (let v = 0; v < g.size; v++) xs[v] = -xs[v];
		let min = Infinity, max = -Infinity;
		for (const x of xs) { min = Math.min(min, x); max = Math.max(max, x); }
		runs.push({ xs, min, max, left: horizontal === 'left' });
	}
	const narrow = runs.reduce((a, b) => (b.max - b.min < a.max - a.min ? b : a));
	for (const r of runs) { const d = r.left ? narrow.min - r.min : narrow.max - r.max; for (let v = 0; v < g.size; v++) r.xs[v] += d; }
	const x = new Float64Array(g.size);
	for (let v = 0; v < g.size; v++) { const c = runs.map((r) => r.xs[v]).sort((a, b) => a - b); x[v] = (c[1] + c[2]) / 2; }
	return x;
}

/** Full layout with per-phase times in ms. `now` is the clock (performance.now in Chrome and node). */
export function layout({ n, edges }, now = () => performance.now()) {
	const t0 = now();
	const reversed = breakCycles(n, edges);
	const t1 = now();
	const g = assignLayers(n, edges, reversed);
	const t2 = now();
	const { layers, crossings, sweeps } = reduceCrossings(g);
	const t3 = now();
	const x = assignCoordinates(layers, g, n);
	const t4 = now();
	return {
		layers, x, g, crossings, sweeps,
		reversed: reversed.reduce((s, r) => s + r, 0),
		dummies: g.size - n,
		height: layers.length,
		ms: { cycles: t1 - t0, layering: t2 - t1, crossings: t3 - t2, coordinates: t4 - t3, total: t4 - t0 },
	};
}

/** Runs the layout in a fresh page and returns the numbers the probe reports. Executed inside Chrome. */
async function inPage(moduleUrl, variant) {
	const m = await import(moduleUrl);
	const f = m.fixture({ seed: 1, cyclic: variant === 'cyclic' });
	const cold = m.layout(f);
	let warm;
	for (let i = 0; i < 5; i++) warm = m.layout(f);
	return { edges: f.edges.length, crossings: cold.crossings, sweeps: cold.sweeps, reversed: cold.reversed, dummies: cold.dummies, height: cold.height, cold: cold.ms, warm: warm.ms.total };
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
	const { readFileSync } = await import('node:fs');
	const { launch } = await import('./browser-gate.mjs');
	const runs = Number(process.argv[2] ?? 3);
	const origin = 'http://probe.test';
	const source = readFileSync(new URL(import.meta.url), 'utf8');
	const browser = await launch();
	const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
	const out = { chrome: browser.version(), runs, variants: {} };
	try {
		for (const variant of ['acyclic', 'cyclic']) {
			const results = [];
			for (let i = 0; i < runs; i++) {
				const page = await browser.newPage();
				await page.route(`${origin}/**`, (route) => route.request().url().endsWith('.mjs')
					? route.fulfill({ contentType: 'text/javascript', body: source })
					: route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>probe</title>' }));
				await page.goto(`${origin}/`);
				results.push(await page.evaluate(`(${inPage})(${JSON.stringify(`${origin}/pert-layout-probe.mjs`)}, ${JSON.stringify(variant)})`));
				await page.close();
			}
			const phase = (k) => median(results.map((r) => r.cold[k]));
			out.variants[variant] = {
				...results[0], cold: undefined, warm: undefined,
				median_ms: { cycles: phase('cycles'), layering: phase('layering'), crossings: phase('crossings'), coordinates: phase('coordinates'), total: phase('total'), warm_total: median(results.map((r) => r.warm)) },
				total_ms_runs: results.map((r) => r.cold.total),
				crossings_runs: results.map((r) => r.crossings),
			};
		}
	} finally {
		await browser.close();
	}
	console.log(JSON.stringify(out, null, 1));
}
