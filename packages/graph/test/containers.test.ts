import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layered, type GraphLayout, type LayoutGraph, type LayoutNode, type NodeBox, type Point } from '@flowact/graph';

/** A seeded graph of `n` nodes: parents among earlier nodes, some of them groups, edges between any two nodes. */
function forest(seed: number, n = 80): { graph: LayoutGraph; kinds: Map<number, 'group' | 'lane'> } {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const nodes = Array.from({ length: n }, (_, i) => {
    const parent = i > 3 && rand() < 0.7 ? Math.floor(rand() * i) : undefined;
    return { id: i, width: 30 + Math.floor(rand() * 60), height: 16 + Math.floor(rand() * 30), ...(parent === undefined ? {} : { parent }) };
  });
  const edges = Array.from({ length: n }, (_, i) => ({ id: `e${i}`, source: Math.floor(rand() * n), target: Math.floor(rand() * n) }));
  const kinds = new Map<number, 'group' | 'lane'>();
  for (const v of nodes) if (v.parent !== undefined && rand() < 0.8) kinds.set(v.parent, 'group');
  return { graph: { nodes, edges }, kinds };
}

const inside = (a: NodeBox, b: NodeBox) => a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.width <= b.x + b.width + 1e-6 && a.y + a.height <= b.y + b.height + 1e-6;
const overlap = (a: NodeBox, b: NodeBox) => a.x < b.x + b.width - 1e-6 && b.x < a.x + a.width - 1e-6 && a.y < b.y + b.height - 1e-6 && b.y < a.y + a.height - 1e-6;
const onBorder = (b: NodeBox, p: Point) =>
  inside({ ...p, width: 0, height: 0 }, b) && [p.x - b.x, b.x + b.width - p.x, p.y - b.y, b.y + b.height - p.y].some((d) => Math.abs(d) < 1e-6);

/** Each node's container ancestors, read from the input: the parent chain, cycles cut, through the nodes `kinds` names. */
function ancestors(graph: LayoutGraph, kinds: ReadonlyMap<number, string>): Map<number, number[]> {
  const parent = new Map(graph.nodes.map((v) => [v.id as number, v.parent as number | undefined]));
  const out = new Map<number, number[]>();
  for (const v of graph.nodes) {
    const seen = new Set<number>([v.id as number]);
    const up: number[] = [];
    for (let p = parent.get(v.id as number); p !== undefined && !seen.has(p); p = parent.get(p)) {
      seen.add(p);
      if (kinds.has(p)) up.push(p);
    }
    out.set(v.id as number, up);
  }
  return out;
}

function check(graph: LayoutGraph, kinds: ReadonlyMap<number, string>, layout: GraphLayout, what: string, direction: 'down' | 'right' = 'down') {
  const up = ancestors(graph, kinds);
  const box = (id: number) => layout.nodes.get(id)!;
  // `nodeGap / 2` with the default gap: what a container keeps between its border and what it holds.
  const pad = 12, inset = (b: NodeBox) => ({ x: b.x + pad, y: b.y + pad, width: b.width - 2 * pad, height: b.height - 2 * pad });
  for (const v of graph.nodes) for (const c of up.get(v.id as number)!) assert.ok(inside(box(v.id as number), inset(box(c))), `${what}: node ${v.id} closer than ${pad} to its container ${c}'s border`);
  for (const v of graph.nodes) {
    for (const w of graph.nodes) {
      if (v.id >= w.id || up.get(v.id as number)!.includes(w.id as number) || up.get(w.id as number)!.includes(v.id as number)) continue;
      assert.ok(!overlap(box(v.id as number), box(w.id as number)), `${what}: ${v.id} and ${w.id} overlap and neither holds the other`);
    }
  }
  for (const e of graph.edges) {
    const [s, t] = [e.source as number, e.target as number];
    if (up.get(s)!.includes(t) || up.get(t)!.includes(s)) continue;
    if (kinds.get(s) === 'lane' || kinds.get(t) === 'lane') continue;
    const points = layout.edges.get(e.id)!.points;
    assert.ok(onBorder(box(s), points[0]!) && onBorder(box(t), points.at(-1)!), `${what}: edge ${e.id} runs from its source's border to its target's`);
    // Right angles only, through no box but the containers of its ends and lanes, and through no header (a container's
    // own size along the layers). An edge between two lanes, or a lane and none, may cross the boxes of another part.
    const lane = (v: number) => up.get(v)!.find((c) => kinds.get(c) === 'lane');
    const between = lane(s) !== lane(t);
    const head = (b: NodeBox, v: LayoutNode) => (direction === 'down' ? { ...b, height: v.height } : { ...b, width: v.width });
    for (let k = 1; k < points.length; k++) {
      const [p, q] = [points[k - 1]!, points[k]!];
      assert.ok(p.x === q.x || p.y === q.y, `${what}: edge ${e.id} turns at right angles only`);
      const through = (b: NodeBox) => Math.max(p.x, q.x) > b.x + 1e-6 && Math.min(p.x, q.x) < b.x + b.width - 1e-6 && Math.max(p.y, q.y) > b.y + 1e-6 && Math.min(p.y, q.y) < b.y + b.height - 1e-6;
      for (const v of graph.nodes) {
        const id = v.id as number, b = box(id), holds = up.get(s)!.includes(id) || up.get(t)!.includes(id) || kinds.get(id) === 'lane';
        if (id === s || id === t || (between && !holds)) continue;
        assert.ok(!through(holds ? head(b, v) : b), `${what}: edge ${e.id} passes through ${holds ? 'the header of ' : ''}node ${id}`);
      }
    }
  }
}

test('no node box outside its container box, and containers do not overlap siblings', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { graph, kinds } = forest(seed);
    for (const direction of ['down', 'right'] as const) {
      check(graph, kinds, layered(graph, { direction, container: (id) => kinds.get(id as number) }), `seed ${seed} ${direction}`, direction);
    }
  }
});

test('lanes are bands across the layers holding their nodes, as long as the whole layout', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { graph, kinds } = forest(seed);
    const roots = graph.nodes.filter((v) => v.parent === undefined && graph.nodes.some((w) => w.parent === v.id)).map((v) => v.id as number);
    const lanes = roots.slice(0, 3);
    const all = new Map(kinds);
    for (const id of lanes) all.set(id, 'lane');
    for (const direction of ['down', 'right'] as const) {
      const layout = layered(graph, { direction, container: (id) => all.get(id as number) });
      const what = `seed ${seed} ${direction}`;
      check(graph, all, layout, what, direction);
      const bands = lanes.map((id) => layout.nodes.get(id)!);
      const [start, length] = direction === 'down' ? (['y', 'height'] as const) : (['x', 'width'] as const);
      for (const b of bands) assert.deepEqual([b[start], b[length]], [bands[0]![start], bands[0]![length]], `${what}: every lane spans the same layers`);
      const extent = direction === 'down' ? layout.height : layout.width;
      for (const b of bands) assert.ok(b[start] + b[length] >= extent - 24, `${what}: lanes reach the far end of the layout`);
    }
  }
});

test('lanes share one layering: a node follows its source a layer on whatever lane it is in', () => {
  const graph: LayoutGraph = {
    nodes: [
      { id: 'A', width: 80, height: 30 }, { id: 'B', width: 80, height: 30 },
      ...['a1', 'a2', 'a3'].map((id) => ({ id, width: 40, height: 20, parent: 'A' })),
      ...['b0', 'b1'].map((id) => ({ id, width: 40, height: 20, parent: 'B' })),
    ],
    edges: [{ id: '1', source: 'a1', target: 'b1' }, { id: '2', source: 'b1', target: 'a2' }],
  };
  const layout = layered(graph, { container: (id) => (id === 'A' || id === 'B' ? 'lane' : undefined) });
  const y = (id: string) => layout.nodes.get(id)!.y;
  assert.equal(y('b0'), y('a1'), 'two sources on two lanes share the first layer');
  assert.equal(y('a3'), y('a1'));
  assert.ok(y('a1') < y('b1') && y('b1') < y('a2'), 'each edge goes one layer down across the lanes');
  const [A, B] = [layout.nodes.get('A')!, layout.nodes.get('B')!];
  assert.equal(A.x + A.width, B.x, 'lane B starts where lane A ends');
  assert.ok(y('a1') >= A.y + 30, 'the layers start after the lane header, the lane box\'s own height');
});

test('without container the parent field is not read', () => {
  const { graph } = forest(3);
  const plain = { nodes: graph.nodes.map(({ parent: _, ...v }) => v), edges: graph.edges };
  assert.deepEqual(layered(graph), layered(plain));
  assert.deepEqual(layered(graph, { container: () => undefined }), layered(plain));
});

test('same input yields the same layout with containers and lanes', () => {
  const { graph, kinds } = forest(5);
  const container = (id: string | number) => (id === 0 ? 'lane' : kinds.get(id as number));
  assert.deepEqual(layered(graph, { container }), layered(graph, { container }));
});

test('an edge into a container member enters beside the container, past its header', () => {
  // a -> m where m is inside g, under k; the path leaves a, goes down beside g, crosses g's side past its header, goes
  // down beside what g holds to the gap above m and in to m's top side.
  const graph: LayoutGraph = {
    nodes: [{ id: 'a', width: 40, height: 20 }, { id: 'g', width: 60, height: 20 }, { id: 'k', width: 40, height: 20, parent: 'g' }, { id: 'm', width: 40, height: 20, parent: 'g' }],
    edges: [{ id: 'k-m', source: 'k', target: 'm' }, { id: 'a-m', source: 'a', target: 'm' }, { id: 'g-k', source: 'g', target: 'k' }],
  };
  const layout = layered(graph, { container: (id) => (id === 'g' ? 'group' : undefined) });
  const [g, m, k] = ['g', 'm', 'k'].map((id) => layout.nodes.get(id)!);
  const into = layout.edges.get('a-m')!.points;
  const cross = (x: number) => into.findIndex((p, i) => i > 0 && (into[i - 1]!.x - x) * (p.x - x) < 0 && p.y > g!.y && p.y < g!.y + g!.height);
  const side = Math.max(cross(g!.x), cross(g!.x + g!.width));
  assert.ok(side > 0, 'the path crosses a side of g');
  assert.ok(into[side]!.y > g!.y + 20 && into[side]!.y < k!.y, 'below the header, above what g holds');
  for (let i = 1; i < into.length; i++) assert.ok(into[i - 1]!.x === into[i]!.x || into[i - 1]!.y === into[i]!.y, 'right angles');
  assert.deepEqual(into.at(-1), { x: m!.x + m!.width / 2, y: m!.y });
  const header = layout.edges.get('g-k')!.points;
  assert.equal(header[0]!.y, g!.y + 20, 'an edge from a container to its member leaves the header line');
  assert.ok(onBorder(k!, header.at(-1)!));
});

test('with previous, an edit inside one container keeps what the other containers hold', () => {
  const { graph, kinds } = forest(7, 120);
  const container = (id: string | number) => kinds.get(id as number);
  const before = layered(graph, { container });
  const groups = [...kinds.keys()].filter((c) => graph.nodes.some((v) => v.parent === c));
  const target = groups[0]!;
  const members = graph.nodes.filter((v) => v.parent === target).map((v) => v.id);
  const edited: LayoutGraph = { nodes: graph.nodes, edges: [...graph.edges, { id: 'new', source: members[0]!, target: members.at(-1)! }] };
  const after = layered(edited, { container, previous: before });
  const rel = (layout: GraphLayout, c: number, v: string | number) => {
    const a = layout.nodes.get(c)!, b = layout.nodes.get(v)!;
    return [b.x - a.x, b.y - a.y];
  };
  let kept = 0;
  for (const c of groups) {
    if (c === target) continue;
    const held = graph.nodes.filter((v) => v.parent === c);
    if (held.every((v) => String(rel(before, c, v.id)) === String(rel(after, c, v.id)))) kept++;
  }
  assert.ok(kept >= groups.length - 1 - countAncestors(graph, target), `untouched containers keep their drawing: ${kept} of ${groups.length - 1}`);
  check(edited, kinds, after, 'after the edit');
});

/** How many nodes hold `id` through the parent chain: containers whose content an edit inside `id` may change. */
function countAncestors(graph: LayoutGraph, id: number): number {
  const parent = new Map(graph.nodes.map((v) => [v.id, v.parent]));
  let k = 0;
  const seen = new Set([id]);
  for (let p = parent.get(id); p !== undefined && !seen.has(p as number); p = parent.get(p)) { seen.add(p as number); k++; }
  return k;
}

test('with previous, an edit inside a container keeps its untouched members where they were', () => {
  const node = (id: string, parent?: string) => ({ id, width: 40, height: 20, ...(parent ? { parent } : {}) });
  const graph: LayoutGraph = {
    nodes: [node('x'), node('g'), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => node(id, 'g'))],
    edges: [{ id: '1', source: 'a', target: 'b' }, { id: '2', source: 'c', target: 'd' }, { id: '3', source: 'x', target: 'g' }],
  };
  const container = (id: string | number) => (id === 'g' ? 'group' : undefined);
  const before = layered(graph, { container });
  const after = layered({ ...graph, edges: [...graph.edges, { id: '4', source: 'e', target: 'f' }] }, { container, previous: before });
  for (const id of ['g', 'a', 'b', 'c', 'd']) assert.deepEqual(after.nodes.get(id), before.nodes.get(id), `${id} stays`);
});

/**
 * A seeded swimlane graph: lanes L0 to L2 and two free roots; 40 members, each in a lane, the first 8 of them groups
 * holding the last 12; `m` edges between any two members. `item` is each member's child of its lane, the node the root
 * lays out for it.
 */
function lanes(seed: number, m = 35) {
  let s = seed * 31;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const nodes: LayoutNode[] = [...['L0', 'L1', 'L2', 'r0', 'r1'].map((id) => ({ id, width: 160, height: 48 }))];
  const item = new Map<string, string>();
  for (let i = 0; i < 40; i++) {
    const inGroup = i >= 28;
    const parent = inGroup ? `n${Math.floor(rand() * 8)}` : `L${Math.floor(rand() * 3)}`;
    nodes.push({ id: `n${i}`, width: 60 + Math.floor(rand() * 100), height: 30 + Math.floor(rand() * 30), parent });
    item.set(`n${i}`, inGroup ? parent : `n${i}`);
  }
  const edges = Array.from({ length: m }, (_, i) => ({ id: `e${i}`, source: `n${Math.floor(rand() * 40)}`, target: `n${Math.floor(rand() * 40)}` }));
  const container = (id: string | number) => (String(id).startsWith('L') ? 'lane' as const : nodes.some((v) => v.parent === id) ? 'group' as const : undefined);
  return { graph: { nodes, edges }, item, container };
}

test('with lanes and previous, the same input gives the same layout, groups inside lanes included', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { graph, container } = lanes(seed);
    for (const direction of ['down', 'right'] as const) {
      let layout = layered(graph, { direction, container });
      for (let k = 0; k < 3; k++) {
        const again = layered(graph, { direction, container, previous: layout });
        assert.deepEqual(again, layout, `seed ${seed} ${direction}: rebuild ${k + 1} keeps the layout`);
        layout = again;
      }
    }
  }
});

test('with lanes and previous, a one-node edit keeps the nodes it does not reach where they were in their lane', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { graph, item, container } = lanes(seed, 20);
    const before = layered(graph, { container });
    const laneOf = (id: string) => graph.nodes.find((v) => v.id === item.get(id))!.parent as string;
    const resized = `n${seed}`;
    const edits: [string, LayoutGraph, string[]][] = [
      ['a resized node', { nodes: graph.nodes.map((v) => (v.id === resized ? { ...v, width: v.width + 40 } : v)), edges: graph.edges }, [resized]],
      ['a new edge', { nodes: graph.nodes, edges: [...graph.edges, { id: 'new', source: 'n3', target: 'n9' }] }, ['n3', 'n9']],
    ];
    for (const [what, edited, touched] of edits) {
      // The members the edit reaches: those whose lane child is joined, through edges between lane children, to an edited one.
      const reach = new Set(touched.map((id) => item.get(id)!));
      for (let grew = true; grew;) {
        grew = false;
        for (const e of edited.edges) {
          const [a, b] = [item.get(e.source as string)!, item.get(e.target as string)!];
          if (reach.has(a) !== reach.has(b)) { reach.add(a); reach.add(b); grew = true; }
        }
      }
      const after = layered(edited, { container, previous: before });
      const where = `seed ${seed}, ${what}`;
      check(edited, new Map([...graph.nodes].filter((v) => container(v.id)).map((v) => [v.id as never, container(v.id)!])), after, where);
      let still = 0;
      for (const [id, root] of item) {
        if (reach.has(root)) continue;
        const rel = (layout: GraphLayout) => { const b = layout.nodes.get(id)!, l = layout.nodes.get(laneOf(id))!; return [b.x - l.x, b.y - l.y, b.width, b.height]; };
        assert.deepEqual(rel(after), rel(before), `${where}: ${id} keeps its place in its lane`);
        still++;
      }
      assert.ok(still >= 5, `${where}: ${still} members out of the edit's reach`);
      const hit = new Set([...reach].map(laneOf));
      for (const l of ['L0', 'L1', 'L2']) if (!hit.has(l)) assert.equal(after.nodes.get(l)!.width, before.nodes.get(l)!.width, `${where}: lane ${l} keeps its width`);
    }
  }
});

test('with lanes and previous, a re-laid part that still fits keeps its place and the lanes keep their boxes', () => {
  const node = (id: string, parent?: string, height = 20) => ({ id, width: 40, height, ...(parent ? { parent } : {}) });
  const graph: LayoutGraph = {
    nodes: [node('A'), node('B'), ...['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => node(id, 'A')), node('b1', 'B'), node('b2', 'B')],
    edges: [{ id: '1', source: 'a1', target: 'a2' }, { id: '2', source: 'a3', target: 'a4' }, { id: '3', source: 'a4', target: 'a5' }, { id: '4', source: 'b1', target: 'b2' }],
  };
  const container = (id: string | number) => (id === 'A' || id === 'B' ? 'lane' : undefined);
  const before = layered(graph, { container });
  const taller = { ...graph, nodes: graph.nodes.map((v) => (v.id === 'a2' ? node('a2', 'A', 30) : v)) };
  const after = layered(taller, { container, previous: before });
  assert.deepEqual(after.nodes.get('a1'), before.nodes.get('a1'), 'a1 stays where it was in lane A');
  assert.equal(after.nodes.get('A')!.width, before.nodes.get('A')!.width, 'lane A keeps its width');
  assert.equal(after.nodes.get('B')!.x, before.nodes.get('B')!.x, 'lane B does not move across');
});

test('with lanes and previous, a node moved to another lane is drawn in its new lane', () => {
  const node = (id: string, parent?: string) => ({ id, width: 40, height: 20, ...(parent ? { parent } : {}) });
  const graph: LayoutGraph = { nodes: [node('A'), node('B'), node('a1', 'A'), node('a2', 'A'), node('b1', 'B')], edges: [] };
  const container = (id: string | number) => (id === 'A' || id === 'B' ? 'lane' : undefined);
  const moved: LayoutGraph = { nodes: graph.nodes.map((v) => (v.id === 'a1' ? node('a1', 'B') : v)), edges: [] };
  const after = layered(moved, { container, previous: layered(graph, { container }) });
  check(moved, new Map([['A' as never, 'lane'], ['B' as never, 'lane']]), after, 'after the move');
});

test('with lanes and previous, a part laid out again mostly keeps the order of its old nodes in a row', () => {
  // Pairs of old nodes in one lane and one row before and after an edge edit that moved them. Layers ordered band by
  // band inside the crossing reduction flip 40 of 1,128; ordered by band only after it, 104 of 1,251 (8%).
  let pairs = 0, flips = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let s = seed * 31;
    const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const nodes: LayoutNode[] = ['L0', 'L1', 'L2'].map((id) => ({ id, width: 160, height: 48 }));
    for (let i = 0; i < 40; i++) nodes.push({ id: `n${i}`, width: 60 + Math.floor(rand() * 100), height: 40, parent: `L${Math.floor(rand() * 3)}` });
    const pick = () => `n${Math.floor(rand() * 40)}`;
    const edges = Array.from({ length: 45 }, (_, i) => ({ id: `e${i}`, source: pick(), target: pick() }));
    const container = (id: string | number) => (String(id).startsWith('L') ? 'lane' : undefined);
    const before = layered({ nodes, edges }, { container });
    const after = layered({ nodes, edges: [...edges, { id: 'new', source: pick(), target: pick() }] }, { container, previous: before });
    const members = nodes.filter((v) => v.parent !== undefined);
    for (const [i, v] of members.entries()) {
      for (const w of members.slice(i + 1)) {
        const [p, q, P, Q] = [before.nodes.get(v.id)!, before.nodes.get(w.id)!, after.nodes.get(v.id)!, after.nodes.get(w.id)!];
        if (v.parent !== w.parent || p.y !== q.y || P.y !== Q.y || (p.x === P.x && q.x === Q.x)) continue;
        pairs++;
        if ((p.x - q.x) * (P.x - Q.x) < 0) flips++;
      }
    }
  }
  assert.ok(pairs > 500, `${pairs} pairs`);
  assert.ok(flips <= pairs * 0.06, `${flips} of ${pairs} pairs flipped`);
});

test('with previous, a group member given a position moves only its own root part off its box', () => {
  // The ?layered page's 30 chains, nodes 3 to 6 of each in a group, node 2 of that chain. A keyboard move writes node
  // 4's position field, so it leaves its group and is fixed where it was drawn, 10 px off.
  const nodes: LayoutNode[] = Array.from({ length: 300 }, (_, i) => ({ id: i, width: 160, height: 48, ...(i % 10 >= 3 && i % 10 <= 6 ? { parent: i - (i % 10) + 2 } : {}) }));
  const edges = Array.from({ length: 300 }, (_, i) => i).filter((i) => i % 10).map((i) => ({ id: `${i}:0`, source: i - 1, target: i }));
  const groups = new Set(nodes.flatMap((v) => (v.parent === undefined ? [] : [v.parent])));
  const container = (id: string | number) => (groups.has(id) ? ('group' as const) : undefined);
  for (const direction of ['down', 'right'] as const) {
    const before = layered({ nodes, edges }, { direction, container });
    const b = before.nodes.get(4)!;
    const moved: LayoutGraph = { nodes: nodes.map((v) => (v.id === 4 ? { ...v, fixed: { x: b.x + 10, y: b.y + 10 } } : v)), edges };
    const after = layered(moved, { direction, container, previous: before });
    for (let v = 10; v < 300; v++) assert.deepEqual(after.nodes.get(v), before.nodes.get(v), `${direction}: node ${v} outside chain 0 keeps its box`);
    for (const v of nodes) if (v.id !== 4) assert.ok(!overlap(after.nodes.get(v.id)!, after.nodes.get(4)!), `${direction}: node ${v.id} clear of the fixed node`);
  }
});

test('with previous, an edge edit inside a group keeps the other root parts', () => {
  // The ?layered page's 30 chains, nodes 3 to 6 of each in a group, node 2 of that chain. Edge 5:0 (4 to 5) retargeted
  // to 4 to 6 changes group 2's size.
  const nodes: LayoutNode[] = Array.from({ length: 300 }, (_, i) => ({ id: i, width: 160, height: 48, ...(i % 10 >= 3 && i % 10 <= 6 ? { parent: i - (i % 10) + 2 } : {}) }));
  const edges = Array.from({ length: 300 }, (_, i) => i).filter((i) => i % 10).map((i) => ({ id: `${i}:0`, source: i - 1, target: i }));
  const groups = new Set(nodes.flatMap((v) => (v.parent === undefined ? [] : [v.parent])));
  const container = (id: string | number) => (groups.has(id) ? ('group' as const) : undefined);
  for (const direction of ['down', 'right'] as const) {
    const before = layered({ nodes, edges }, { direction, container });
    const edited: LayoutGraph = { nodes, edges: edges.map((e) => (e.id === '5:0' ? { ...e, target: 6 } : e)) };
    const after = layered(edited, { direction, container, previous: before });
    const [b, a] = [before.nodes.get(2)!, after.nodes.get(2)!];
    assert.notDeepEqual([a.width, a.height], [b.width, b.height], `${direction}: group 2 changes size`);
    for (let v = 10; v < 300; v++) assert.deepEqual(after.nodes.get(v), before.nodes.get(v), `${direction}: node ${v} outside chain 0 keeps its box`);
    check(edited, new Map([...groups].map((g) => [g as number, "group"])), after, direction, direction);
  }
});

test('what a container holds starts each layer at its leading side, so a nested box sits nodeGap / 2 in', () => {
  // g holds h (holding x) above a wider layer a, b, c; laid out centered, h would sit over b.
  const graph: LayoutGraph = {
    nodes: [
      { id: 'g', width: 40, height: 20 },
      { id: 'h', width: 40, height: 20, parent: 'g' },
      { id: 'x', width: 40, height: 20, parent: 'h' },
      ...['a', 'b', 'c'].map((id) => ({ id, width: 60, height: 20, parent: 'g' })),
    ],
    edges: ['a', 'b', 'c'].map((t) => ({ id: `h-${t}`, source: 'h', target: t })),
  };
  for (const direction of ['down', 'right'] as const) {
    const layout = layered(graph, { direction, container: (id) => (id === 'g' || id === 'h' ? 'group' : undefined) });
    const [g, h, a] = ['g', 'h', 'a'].map((id) => layout.nodes.get(id)!);
    const lead = direction === 'down' ? 'x' : 'y';
    assert.equal(h![lead] - g![lead], 12, `${direction}: the nested box is 12 px in from its container's leading side`);
    assert.equal(a![lead] - g![lead], 12, `${direction}: so is the wider layer`);
  }
});
