/**
 * Output performance page. `?case=` picks a case (default `grid-xlsx`): the page builds the case's component and
 * marks `fs:first-render`; `window.write(font)` then runs the case's file write once and returns each stage's ms, the
 * file size, and what it wrote (rows of a sheet, pages of a PDF). The PDF cases draw text in `font`, the bytes of a font
 * file, since the suite carries none. The page keeps the last write's outputs on `window.held`, so a heap
 * read after it counts them. Each case imports its component on its own, so a case's heap holds no other case's data.
 *
 * `grid-xlsx`: a client mode Grid of 100,000 rows in 30 columns (grid-scenario.ts, no tree or groups), then
 * `gridSheet` and `toXlsx`.
 * `grid-pdf`: the same Grid at 10,000 rows, then `gridScene`, `paginate` on landscape A4 and `toPdf`.
 * `gantt-pdf`: the Gantt page's 10,000 tasks (gantt-setup.ts), then `ganttScene`, `paginate` on landscape A4 and `toPdf`.
 * `graph-pdf`: graph-scale-s.html's 10,000 nodes and 20,000 edges placed by `layered`, then `graphScene`, `paginate`
 * on A4 at `fit-width` and `toPdf`. At scale 1 the layered graph is far wider than tall and A4 cuts it into about
 * 200,000 mostly empty pages, which measures the empty pages, not the graph.
 */
import type { Font, PageOptions, Scene } from '@flowact/export';

interface Written {
  /** Stage name to ms, in run order. */
  readonly ms: Record<string, number>;
  /** The file's leading bytes as a string, so a test can check its signature. */
  readonly head: string;
  readonly size: number;
  /** Rows of the written sheet (header included) or pages of the written PDF. */
  readonly count: number;
}

type Write = (font?: Uint8Array) => Promise<Written>;
/** Builds the case's component in `root` and returns its write. */
type Case = (root: HTMLElement) => Promise<Write>;

const head = (bytes: Uint8Array, n: number) => String.fromCharCode(...bytes.subarray(0, n));

/**
 * The write of a PDF case: `readFont`, `scene` in that font, `paginate` with `page`, then `toPdf`, each timed, and
 * `total` from the font bytes in memory to the PDF bytes.
 */
async function pdfWrite(scene: (fonts: Font[]) => Scene, page: PageOptions): Promise<Write> {
  const { paginate, readFont, toPdf } = await import('@flowact/export');
  return async (font) => {
    if (!font) throw new TypeError('a PDF case needs font bytes');
    const t0 = performance.now();
    const fonts = [readFont(font)];
    const t1 = performance.now();
    const whole = scene(fonts);
    const t2 = performance.now();
    const pages = paginate(whole, page);
    const t3 = performance.now();
    const bytes = await toPdf(pages);
    const t4 = performance.now();
    Object.assign(window, { held: { pages, bytes } });
    const ms = { readFont: t1 - t0, scene: t2 - t1, paginate: t3 - t2, toPdf: t4 - t3, total: t4 - t0 };
    return { ms, head: head(bytes, 5), size: bytes.length, count: pages.length };
  };
}

const CASES: Record<string, Case> = {
  'grid-xlsx': async (root) => {
    const [{ createStore }, { toXlsx }, { createGrid, gridSheet }, { columns, makeItems }] = await Promise.all([import('@flowact/data'), import('@flowact/export'), import('@flowact/grid'), import('./grid-scenario.ts')]);
    const store = createStore({ getId: (r) => r.id, records: makeItems(100_000) });
    const grid = createGrid(root, { source: store, columns, label: 'Items' });
    return async () => {
      let t = performance.now();
      const sheet = gridSheet(grid);
      const gridSheetMs = performance.now() - t;
      t = performance.now();
      const bytes = await toXlsx({ sheets: [sheet] });
      const xlsx = performance.now() - t;
      Object.assign(window, { held: { sheet, bytes } });
      return { ms: { gridSheet: gridSheetMs, toXlsx: xlsx }, head: head(bytes, 4), size: bytes.length, count: sheet.rows.length };
    };
  },
  'grid-pdf': async (root) => {
    const [{ createStore }, { createGrid, gridScene }, { columns, makeItems }] = await Promise.all([import('@flowact/data'), import('@flowact/grid'), import('./grid-scenario.ts')]);
    const store = createStore({ getId: (r) => r.id, records: makeItems(10_000) });
    const grid = createGrid(root, { source: store, columns, label: 'Items' });
    return pdfWrite((fonts) => gridScene(grid, { fonts }), { orientation: 'landscape' });
  },
  'gantt-pdf': async (root) => {
    const [{ createGantt, ganttScene }, { options }] = await Promise.all([import('@flowact/gantt'), import('./gantt-setup.ts')]);
    const gantt = createGantt(root, options);
    return pdfWrite((fonts) => ganttScene(gantt, { fonts }), { orientation: 'landscape' });
  },
  'graph-pdf': async (root) => {
    root.dataset['scale'] = 'S';
    const [{ graphScene }] = await Promise.all([import('@flowact/graph'), import('./graph-scale.ts')]);
    const { graph } = window as unknown as { graph: Parameters<typeof graphScene>[0] };
    return pdfWrite((fonts) => graphScene(graph, { fonts }), { scale: 'fit-width' });
  },
};

const name = new URLSearchParams(location.search).get('case') ?? 'grid-xlsx';
const make = CASES[name];
if (!make) throw new Error(`unknown output case ${name}`);
performance.mark('fs:render-start');
const write = await make(document.getElementById('root') as HTMLElement);
void document.body.offsetHeight;
performance.mark('fs:first-render');
Object.assign(window, { write });
