/**
 * The layout probe's 1,000-task dependency fixture (`fixture` in tools/pert-layout-probe.mjs), ported to TypeScript for
 * the browser: the probe module also holds its node-only runner. `test/graph-layered.test.mjs` checks both give the
 * same edges for seed 1.
 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fixture({ seed = 1, n = 1000, streams = 25, cyclic = false } = {}): { n: number; edges: [number, number][] } {
  const r = rng(seed);
  const pick = (k: number) => Math.floor(r() * k);
  const edges: [number, number][] = [];
  const seen = new Set<number>();
  const add = (a: number, b: number) => { if (a !== b && !seen.has(a * n + b)) { seen.add(a * n + b); edges.push([a, b]); } };
  const tail: number[] = new Array(streams).fill(-1);
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % 50 === 0) {
      for (let k = 3 + pick(4); k > 0; k--) { const t = tail[pick(streams)]!; if (t >= 0) add(t, i); }
      continue;
    }
    const s = pick(streams);
    if (tail[s]! >= 0 && r() < 0.85) add(tail[s]!, i);
    if (i > 1 && r() < 0.4) add(Math.max(0, i - 1 - pick(60)), i);
    tail[s] = i;
  }
  if (cyclic) {
    const out: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) out[a]!.push(b);
    // Adds one back edge v -> u over the only u ~> v path of 4 or more edges, so the graph gets exactly one cycle.
    for (let u = Math.floor(n / 2); u < n; u++) {
      const paths = new Uint8Array(n), dist = new Int32Array(n).fill(-1);
      paths[u] = 1; dist[u] = 0;
      for (let a = u; a < n; a++) if (paths[a]) for (const b of out[a]!) { paths[b] = Math.min(2, paths[b]! + paths[a]!); dist[b] = Math.max(dist[b]!, dist[a]! + 1); }
      const v = paths.findIndex((p, i) => p === 1 && dist[i]! >= 4);
      if (v >= 0) { edges.push([v, u]); break; }
    }
  }
  return { n, edges };
}
