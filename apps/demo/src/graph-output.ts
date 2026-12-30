/**
 * Graph output page: a graph view and its scene (`graphScene`) written as SVG by `toSvg` under it. The graph is
 * graph.html's (graph-setup.ts lists its query parameters: `?layered`, `&groups&containers`, `&lanes`, `?pert`,
 * `&axis=`, `?dir=rtl`), or with `?scale` graph-scale-s.html's 10,000 nodes that `layered` places, whose
 * `window.expected()` lays the same graph out again. The suite carries no font, so the scene waits for
 * one: a font file the reader picks, or the font bytes a test passes to `window.output.draw`, which returns the scene and,
 * unless `paged` is false, its A4 page count and its PDF size and bytes, or the `OutputError` code `toPdf` refuses it
 * with. `svg: false` leaves the SVG out of the page.
 */
import { toSvgElement } from '@flowact/dom';
import { OutputError, paginate, readFont, toPdf } from '@flowact/export';
import { graphScene, type Graph } from '@flowact/graph';

const params = new URLSearchParams(location.search);
const root = document.getElementById('root') as HTMLElement;
if (params.has('scale')) {
  root.dataset['scale'] = 'S';
  await import('./graph-scale.ts');
} else await import('./graph.ts');

const label = document.createElement('label');
label.textContent = 'Font file for the scene ';
const file = document.createElement('input');
file.type = 'file';
label.append(file);
const out = document.createElement('div');
out.className = 'scene';
document.body.append(label, out);

/** Builds the scene of the graph now in the font `font`, writes it as SVG under the graph, and pages it as A4 PDF. */
async function draw(font: Uint8Array, { paged = true, svg = true } = {}) {
  const graph = (window as unknown as { graph: Graph<unknown> }).graph;
  const scene = graphScene(graph, { fonts: [readFont(font)] });
  out.replaceChildren(...(svg ? [toSvgElement(scene, { fonts: 'embed' })] : []));
  if (!paged) return { scene };
  const pages = paginate(scene);
  const bytes = await toPdf(pages).catch((e: unknown) => (e instanceof OutputError ? e.code : Promise.reject(e)));
  return { scene, pages: pages.length, pdf: typeof bytes === 'string' ? bytes : bytes.length, bytes };
}
file.addEventListener('change', async () => {
  const f = file.files?.[0];
  if (f) await draw(new Uint8Array(await f.arrayBuffer()));
});

Object.assign(window, { output: { draw } });
