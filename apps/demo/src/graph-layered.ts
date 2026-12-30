/**
 * Layered layout page: the layout probe's 1,000-task fixture with one cycle (graph-layered-data.ts), laid out by `layered`. The
 * input is built before `fs:render-start` and the mark `fs:first-render` follows the layout, so the measured time is
 * the layout alone (46 ms). The drawing after the mark only shows the result: one
 * SVG rect per node and one polyline per edge, a reversed edge dashed. `?acyclic` drops the cycle.
 */
import { layered, type LayoutGraph } from '@flowact/graph';
import { fixture } from './graph-layered-data.ts';

const f = fixture({ seed: 1, cyclic: !new URLSearchParams(location.search).has('acyclic') });
const graph: LayoutGraph = {
  nodes: Array.from({ length: f.n }, (_, i) => ({ id: i, width: 40, height: 20 })),
  edges: f.edges.map(([source, target], i) => ({ id: `e${i}`, source, target })),
};

performance.mark('fs:render-start');
const layout = layered(graph);
performance.mark('fs:first-render');

const SVG = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(SVG, 'svg');
// The whole layout fitted to the page, not 1:1 with only its top row in view.
svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
svg.setAttribute('width', '100%');
svg.style.height = 'calc(100vh - 32px)';
svg.setAttribute('role', 'img');
svg.setAttribute('aria-label', `Layered layout of ${graph.nodes.length} tasks and ${graph.edges.length} dependencies`);
const draw = (name: string, attributes: Record<string, string>) => {
  const el = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  svg.append(el);
};
for (const [id, path] of layout.edges) {
  draw('polyline', {
    'data-edge': id,
    points: path.points.map((p) => `${p.x},${p.y}`).join(' '),
    fill: 'none',
    stroke: path.reversed ? '#b3261e' : '#6b7280',
    ...(path.reversed ? { 'stroke-dasharray': '4 3' } : {}),
  });
}
for (const [id, box] of layout.nodes) draw('rect', { 'data-node': String(id), x: String(box.x), y: String(box.y), width: String(box.width), height: String(box.height), fill: '#dbeafe', stroke: '#1d4ed8' });
document.getElementById('root')!.append(svg);
Object.assign(window, { layout });
