/**
 * Diagram recipes on the graph view, one per page (`#root[data-recipe]`): `shapes` is the node shape recipe,
 * `flowchart`, `org-chart` and `mind-map` draw the diagram fixtures of fixtures/graph.
 * Symbols, lanes, roles and branches are names of these recipes, not of the graph contract: the view sees opaque
 * `kind` strings, a parent field, edges and, for the trees, a `layout` function.
 */
// First, so a `?theme` query is applied before the recipe reads the density: the theme script loads the preset by a
// dynamic import, and a module that imports it waits for it.
import './theme-query.ts';
import { createStore, type Id, type Relation, type Store } from '@flowact/data';
import { readDensity } from '@flowact/dom';
import { createGraph, layered, listEdges, orthogonal, readGraph, storeEdges, tree, type EdgeAccessor, type EdgeEditorFactory, type GraphFields, type GraphLayout, type GraphOptions, type LayoutGraph, type NodeBox, type NodeFactory, type Size } from '@flowact/graph';
import flowchartJson from '../../../fixtures/graph/flowchart.json?raw';
import mindMapJson from '../../../fixtures/graph/mind-map.json?raw';
import orgChartJson from '../../../fixtures/graph/org-chart.json?raw';

const W = 160;
const H = 64;
const SVG_NS = 'http://www.w3.org/2000/svg';
/** The node symbols as a tag and its attributes: a page that enforces Trusted Types blocks markup, so these are built as DOM. */
const outline: Record<string, [string, Record<string, string>]> = {
  terminal: ['rect', { x: '1', y: '1', width: `${W - 2}`, height: `${H - 2}`, rx: `${H / 2 - 1}` }],
  process: ['rect', { x: '1', y: '1', width: `${W - 2}`, height: `${H - 2}` }],
  decision: ['polygon', { points: `${W / 2},1 ${W - 1},${H / 2} ${W / 2},${H - 1} 1,${H / 2}` }],
  // Slanted sides through the box's side midpoints, where an edge meets the box, so an edge there touches the symbol;
  // two corners reach 10px past the box, less than the router's 12px margin.
  io: ['polygon', { points: `11,1 ${W + 9},1 ${W - 11},${H - 1} -9,${H - 1}` }],
};

/** `<svg>` of the named symbol, filling the node box. */
function symbolOf(name: string): SVGSVGElement | undefined {
  const drawn = outline[name];
  if (!drawn) return undefined;
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({ width: '100%', height: '100%', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  const shape = document.createElementNS(SVG_NS, drawn[0]);
  shape.setAttribute('class', 'shape');
  for (const [key, value] of Object.entries(drawn[1])) shape.setAttribute(key, value);
  svg.append(shape);
  return svg;
}
const shaped = Object.keys(outline).map((k) => `.fs-graph-node[data-kind=${k}]`).join();

// The canvas margin keeps the graph off the scrollport's edge, and a visible overflow lets an edge stroke or a focus
// ring at the layout's edge show instead of being cut by the canvas. A canvas smaller than the scrollport sits in its
// middle; a larger one starts at the margin (safe), so the scroll range still reaches every side. Colors come from the theme's graph variables, so
// a symbol and its text follow a dark mode together. A hierarchy line (`line:` ids, and every org chart line) is
// undirected and draws no arrow.
const style = document.createElement('style');
style.textContent = `
.fs-graph{display:grid;place-content:safe center}
.fs-graph .fs-graph-canvas{margin:24px;overflow:visible}
:is(${shaped}){background:none;border:0;box-shadow:none;overflow:visible;display:grid;place-items:center;text-align:center;padding:0}
:is(${shaped}):focus-visible{outline:none}
:is(${shaped}) svg{position:absolute;inset:0;overflow:visible}
:is(${shaped}) .shape{fill:var(--fs-graph-node,var(--fs-bg,#fff));stroke:var(--fs-graph-rule,var(--fs-border-strong,#8590a2));stroke-width:1.5;vector-effect:non-scaling-stroke}
:is(${shaped}):focus-visible .shape{stroke:var(--fs-graph-focus,var(--fs-ring,#0c66e4));stroke-width:3}
:is(${shaped}) span{position:relative;padding:0 12px}
.fs-graph-node:is([data-kind=decision],[data-kind=io]) span{padding:0 20px}
.fs-graph-node small{display:block;font-size:calc(12px * var(--fs-text-scale,1));color:var(--fs-muted-fg,#44546f)}
.fs-graph-node[data-unresolved]{border-style:dashed}
.fs-graph-edges path[data-kind=dotted]{stroke-dasharray:4 3}
.fs-graph-edges path[data-cross-link]{stroke:var(--fs-accent,#6e5dc6);stroke-dasharray:6 4}
.fs-graph-edges path[data-id^="line:"],[data-recipe=org-chart] .fs-graph-edges path{marker-end:none}
`;
document.head.append(style);

const log = { created: 0, destroyed: 0 };

/** A node template: the symbol `shape` names drawn to the node box when it has one, the text, and a second line. */
const drawn =
  <R>(look: (r: R) => { shape?: string; text: string; note?: string }): NodeFactory<R> =>
  (el) => {
    log.created++;
    return {
      update(r) {
        const { shape, text, note } = look(r);
        const symbol = shape === undefined ? undefined : symbolOf(shape);
        el.replaceChildren(...(symbol ? [symbol] : []), Object.assign(document.createElement('span'), { textContent: text }));
        if (note) el.append(Object.assign(document.createElement('small'), { textContent: note }));
      },
      destroy: () => void log.destroyed++,
    };
  };

/** `more`'s edges after one edge from each parent to its child, the hierarchy `readGraph` reads (a cycle cut). Read only. */
function parentLines<R>(store: Store<R>, id: (r: R) => Id, parent: NonNullable<GraphFields<R>['parent']>, more: EdgeAccessor): EdgeAccessor {
  const refuse = () => ({ kind: 'read-only' }) as const;
  return {
    read: () => [...[...readGraph(store, { id, parent }).parent].map(([child, p]) => ({ id: `line:${String(child)}`, source: p, target: child })), ...more.read()],
    // The view subscribes to the store itself, and a parent line changes only with it.
    subscribe: (listener) => more.subscribe(listener),
    writable: false,
    connect: refuse,
    disconnect: refuse,
    setKind: refuse,
  };
}

/**
 * `laid` with the lone roots `apart` picks moved out of the top row into a row under everything else, one layer gap
 * below, from the left edge, `nodeGap` apart: they have no line to the chart, so they should not read as its peers.
 */
function below(graph: LayoutGraph, laid: GraphLayout, apart: (id: Id) => boolean, { nodeGap, layerGap }: { nodeGap: number; layerGap: number }): GraphLayout {
  const lone = graph.nodes.filter((v) => apart(v.id) && !graph.nodes.some((w) => w.parent === v.id)).map((v) => v.id);
  if (!lone.length) return laid;
  const rest = [...laid.nodes].filter(([k]) => !lone.includes(k));
  const bottom = Math.max(0, ...rest.map(([, b]) => b.y + b.height)) + layerGap;
  const left = Math.min(...rest.map(([, b]) => b.x));
  const nodes = new Map<Id, NodeBox>(rest);
  let x = left;
  for (const k of lone) {
    const b = laid.nodes.get(k)!;
    nodes.set(k, { ...b, x, y: bottom });
    x += b.width + nodeGap;
  }
  return { ...laid, nodes, width: Math.max(laid.width, x - nodeGap), height: bottom + Math.max(...lone.map((k) => laid.nodes.get(k)!.height)) };
}

function show<R>(options: GraphOptions<R>, more: object = {}): void {
  const root = document.getElementById('root') as HTMLElement;
  performance.mark('fs:render-start');
  const graph = createGraph(root, options);
  void root.offsetHeight;
  performance.mark('fs:first-render');
  Object.assign(window, { graph, store: options.store, log, ...more, demo: { unmount: () => graph.destroy() } });
}

/**
 * The gaps between nodes at the theme's density, read on each layout as the view reads it for its default node
 * height: both grow with it, so a touch preset gets the larger targets and room it asks for, and a theme change that
 * moves the density lays the recipe out again. Even px, as the view's node height is, so a half gap (the tree's room
 * beside a stem, the router's margin) is a whole px and every line lands on one.
 */
const gaps = () => {
  const density = readDensity(document.getElementById('root') as HTMLElement);
  return { nodeGap: 2 * Math.round(12 * density), layerGap: 2 * Math.round(24 * density) };
};
/**
 * `orthogonal` on a tree at those gaps, its margin half the node gap as its default is half the default gap: the room
 * the tree leaves beside a stem, so the line past an assistant keeps a margin at every density.
 */
const routed = (g: LayoutGraph, laid: (gap: ReturnType<typeof gaps>) => GraphLayout, sides: 'top-bottom' | 'left-right'): GraphLayout => {
  const gap = gaps();
  return orthogonal(g, laid(gap), { sides, margin: gap.nodeGap / 2 });
};

const recipes: Record<string, () => void> = {
  /** Node shapes: seven steps laid out by `layered`, each drawn as the symbol its `kind` names. */
  shapes() {
    interface Step {
      readonly id: number;
      readonly label: string;
      readonly shape: string;
      readonly after: readonly Relation[];
    }
    const store = createStore<Step>({
      getId: (s) => s.id,
      records: [
        { id: 1, label: 'Start', shape: 'terminal', after: [] },
        { id: 2, label: 'Fill in the form', shape: 'process', after: [{ source: 1 }] },
        { id: 3, label: 'Form complete?', shape: 'decision', after: [{ source: 2 }] },
        { id: 4, label: 'Check the request', shape: 'process', after: [{ source: 3, kind: 'yes' }] },
        { id: 5, label: 'Approve?', shape: 'decision', after: [{ source: 4 }] },
        { id: 6, label: 'Send the result', shape: 'io', after: [{ source: 5, kind: 'yes' }] },
        { id: 7, label: 'End', shape: 'terminal', after: [{ source: 6 }] },
      ],
    });
    show({
      store,
      fields: { id: (s) => s.id, kind: 'shape', edges: listEdges(store, (s) => s.id, 'after') },
      node: drawn((s) => ({ shape: s.shape, text: s.label })),
      nodeSize: { width: W, height: H },
      label: 'Request flowchart',
    });
  },

  /**
   * Flowchart: steps in swimlanes (`container` picks the lane records), symbols by `kind`, labeled edges in their own
   * store. The fixture's `x`, `y` are not mapped: a step with a position value would be drawn there, outside its lane.
   * With `?edit` the edge store is writable and an edge's editor (F2) edits its label.
   */
  flowchart() {
    interface Step {
      readonly id: string;
      readonly label: string;
      readonly shape: string;
      readonly lane?: string;
      readonly w?: number;
      readonly h?: number;
    }
    interface Link {
      readonly id: string;
      readonly from?: string;
      readonly to?: string;
      readonly label?: string;
    }
    const chart = JSON.parse(flowchartJson) as { nodes: Step[]; edges: Link[] };
    const store = createStore<Step>({ getId: (s) => s.id, records: chart.nodes });
    const links = createStore<Link>({ getId: (e) => e.id, records: chart.edges });
    const edit = new URLSearchParams(location.search).has('edit');
    const lane = (id: Id) => (store.get(id)?.shape === 'lane' ? ('lane' as const) : undefined);
    const create = (e: { source: Id; target: Id; kind?: string }): Link => ({ id: crypto.randomUUID(), from: String(e.source), to: String(e.target), ...(e.kind === undefined ? {} : { label: e.kind }) });
    const edges = storeEdges(links, { id: (e) => e.id, source: 'from', target: 'to', kind: 'label', ...(edit && { create }) });
    const edgeEditor: EdgeEditorFactory = (el, edge) => {
      const field = document.createElement('label');
      const input = document.createElement('input');
      input.value = edge.kind ?? '';
      field.append('Label ', input);
      el.append(field);
      return { save: () => edges.setKind(edge.id, input.value || undefined) };
    };
    show(
      {
        store,
        fields: {
          id: (s) => s.id,
          kind: 'shape',
          parent: 'lane',
          size: { width: 'w', height: 'h' },
          edges,
        },
        container: lane,
        // Orthogonal paths, not layered's straight segments: every segment horizontal or vertical and clear of the
        // steps, each end on its own point. Twice the node gap leaves a channel between the steps on either side of a
        // lane border, so a route need not run along it; the margin, a quarter of that, keeps a route in the room
        // between a step and a lane border (half the gap) a margin off both. Neither goes under its density 1 value: a
        // margin under 12 would bring a route to the corners the input symbol reaches 10 px out of its box.
        layout: (g) => {
          const { nodeGap, layerGap } = gaps(), gap = Math.max(24, nodeGap);
          return orthogonal(g, layered(g, { container: lane, nodeGap: 2 * gap, layerGap }), { margin: gap / 2 });
        },
        edgeLabel: (e) => e.kind,
        node: drawn((s) => ({ shape: s.shape, text: s.label })),
        nodeSize: { width: W, height: H },
        label: 'Request flowchart in lanes',
        ...(edit && { edgeEditor }),
      },
      { links },
    );
  },

  /**
   * Org chart: `tree` top down from `reportsTo`, the assistant beside the stem, a dotted reporting line as an edge.
   * `orthogonal` routes the lines around the boxes, so the line to a lead does not cross the assistant.
   */
  'org-chart'() {
    interface Person {
      readonly id: number;
      readonly name: string;
      readonly role: string;
      readonly reportsTo?: number;
      readonly dotted?: readonly Relation[];
    }
    const store = createStore<Person>({ getId: (p) => p.id, records: JSON.parse(orgChartJson) as Person[] });
    const id = (p: Person) => p.id;
    // A manager that is missing or on a cycle leaves a person unresolved: a root drawn dashed in a row under the chart.
    const unresolved = (k: Id) => {
      const p = store.get(k);
      return p?.reportsTo !== undefined && !readGraph(store, { id, parent: 'reportsTo' }).parent.has(k);
    };
    // `?plain` hands the view the hierarchy alone: it draws the lines of the layout, so the page needs no accessor
    // of its own for them. Without it the page builds the same lines as read-only edges, which the view keeps.
    const dotted = listEdges(store, id, 'dotted');
    show({
      store,
      fields: {
        id,
        parent: 'reportsTo',
        edges: new URLSearchParams(location.search).has('plain') ? dotted : parentLines(store, id, 'reportsTo', dotted),
      },
      layout: (g) => routed(g, (gap) => below(g, tree(g, { ...gap, beside: (k) => (store.get(k)?.role === 'assistant' ? 'after' : undefined) }), unresolved, gap), 'top-bottom'),
      marks: { node: (k) => (unresolved(k) ? ['unresolved'] : []) },
      node: drawn((p) => ({ text: p.name, note: p.role })),
      nodeText: (k) => {
        const p = store.get(k);
        return p && { name: p.name, values: p.role };
      },
      label: 'Org chart',
    });
  },

  /**
   * Mind map: `tree` left to right from `parent`, the root's `branch: 'left'` children on its other side, cross links as
   * edges marked `cross-link`, drawn dashed in another color and named so.
   */
  'mind-map'() {
    interface Topic {
      readonly id: string;
      readonly text: string;
      readonly parent?: string;
      readonly branch?: string;
      readonly size?: Size;
      readonly see?: readonly Relation[];
    }
    const store = createStore<Topic>({ getId: (t) => t.id, records: JSON.parse(mindMapJson) as Topic[] });
    const id = (t: Topic) => t.id;
    show({
      store,
      fields: {
        id,
        parent: 'parent',
        size: { read: (t) => t.size, write: (t) => t },
        edges: parentLines(store, id, 'parent', listEdges(store, id, 'see', { points: 'out' })),
      },
      layout: (g) => routed(g, (gap) => tree(g, { ...gap, direction: 'right', opposite: (k) => store.get(k)?.branch === 'left' }), 'left-right'),
      marks: { edge: (e) => (String(e).startsWith('line:') ? [] : ['cross-link']) },
      node: drawn((t) => ({ text: t.text })),
      label: 'Release plan mind map',
    });
  },
};

recipes[(document.getElementById('root') as HTMLElement).dataset.recipe!]!();
