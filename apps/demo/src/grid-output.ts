/**
 * A grid and its output: pick a font file and the page shows the first page of `gridScene` as SVG, with buttons that
 * save the paged scene as SVG and PDF, and as PNG and print once `@flowact/dom` has them. `?rows=` and `?cols=` size
 * the generated table (default 200 by 8): cell text `r<row>c<col>`, the first column pinned, the last a number column
 * (`?sum` sums it, `?sum=format` with a `format` of its own, so the group and summary totals must write it too). `?group` groups by the second column, `?pivot` shows the pivot page's pivot, `?rtl` lays out right to left.
 * `?time` adds a date and time column after the pinned one; `?locale=`, `?hourCycle=` and `?calendarSystem=` set the date,
 * time and number text. `?text=` puts its text in the first row's second column. `?bands` puts header bands over
 * three of the columns. `?wrap` wraps the second column over 1 to 4 lines and lets the rows grow to fit it.
 */
import { createStore, type Scalar } from '@flowact/data';
import * as dom from '@flowact/dom';
import { paginate, readFont, toPdf, toSvg, type Font } from '@flowact/export';
import { createGrid, gridScene, gridSheet, type ColumnDef, type Grid, type GridOptions } from '@flowact/grid';
import { isoDateTime, keyField } from '@flowact/time';
import { options as pivotOptions } from './grid-pivot-setup.ts';
import { LOCALE } from './messages.ts';

const params = new URLSearchParams(location.search);
const ROWS = Number(params.get('rows') ?? 200);
const COLS = Number(params.get('cols') ?? 8);
const root = document.getElementById('root')!;
if (params.has('rtl')) root.dir = 'rtl';

type Row = { readonly id: number; readonly n: number; readonly at: string };
const columns: ColumnDef<Row>[] = Array.from({ length: COLS }, (_, c) =>
  c === COLS - 1
    ? {
        id: `c${c}`,
        header: `Col ${c}`,
        type: 'number',
        value: (r: Row) => r.n,
        align: 'end',
        ...(params.has('sum') && { aggregate: 'sum' as const }),
        ...(params.get('sum') === 'format' && { format: (v: Scalar) => (typeof v === 'number' ? `${v} h` : '') }),
      }
    : {
        id: `c${c}`,
        header: `Col ${c}`,
        value: (r: Row) =>
          (c === 1 && params.has('group') ? `g${r.id % 3}` : c === 1 && params.has('merge') ? `g${Math.floor(r.id / 3)}` : c === 1 && params.has('wrap') ? `r${r.id} wraps over as many lines as it takes `.repeat(1 + (r.id % 4)).trim() : c === 1 && r.id === 0 && params.get('text')) || `r${r.id}c${c}`,
        ...(c === 0 && { pin: 'start' as const }),
        ...(c === 1 && params.has('wrap') && { wrap: true }),
        ...(c === 1 && params.has('merge') && { merge: true }),
      },
);
if (params.has('time')) columns.splice(1, 0, { id: 'at', header: 'At', time: keyField<Row>('at', isoDateTime) });
// `?bands`: a Plan band over columns 1 and 2 and an Actual band over column 3, so the scene and the sheet carry band rows.
if (params.has('bands')) for (const [c, label] of [[1, 'Plan'], [2, 'Plan'], [3, 'Actual']] as const) if (columns[c]) columns[c] = { ...columns[c], headerBands: [label] };
const store = createStore<Row>({ getId: (r) => r.id, records: Array.from({ length: ROWS }, (_, id) => ({ id, n: (id * 7) % 100, at: new Date(Date.UTC(2026, 2, 1, 6) + id * 7 * 3_600_000).toISOString() })) });
const plain: GridOptions<Row> = {
  source: store,
  columns,
  label: 'Generated table',
  ...LOCALE,
  ...(params.has('wrap') && { rowHeights: 'auto' as const }),
  // `?page=<n>`: n rows to a page.
  ...(params.has('page') && { page: { page: 1, size: Number(params.get('page')) } }),
  ...(params.has('group') && { query: { groupBy: [{ value: (r: Row) => `g${r.id % 3}` }] } }),
};
const grid = (params.has('pivot') ? createGrid(root, pivotOptions) : createGrid(root, plain)) as Grid<unknown>;

let fonts: Font[] = [];
const out = document.getElementById('out')!;
const page = document.getElementById('page')!;
const pages = () => paginate(gridScene(grid, { fonts }), { orientation: 'landscape' });

function save(data: BlobPart, type: string, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const button = (label: string, run: () => unknown): HTMLButtonElement => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  // A refused PDF (OutputError) shows its message next to the buttons.
  b.addEventListener('click', () => Promise.resolve().then(run).catch((e: unknown) => out.append(` ${String(e)}`)));
  return b;
};
const helpers = dom as Record<string, unknown>;
const toPng = helpers.toPng as ((scene: unknown, options?: { scale?: number }) => Promise<Blob>) | undefined;
const printPages = helpers.printPages as ((pages: unknown) => Promise<void>) | undefined;

document.getElementById('font')!.addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  fonts = [readFont(new Uint8Array(await file.arrayBuffer()))];
  const all = pages();
  page.replaceChildren(dom.toSvgElement(all[0]!, { fonts: 'embed' }));
  out.replaceChildren(
    `${all.length} pages `,
    button('Save SVG', () => save(toSvg(all[0]!, { fonts: 'embed' }), 'image/svg+xml', 'grid-page-1.svg')),
    button('Save PDF', async () => save((await toPdf(pages())) as Uint8Array<ArrayBuffer>, 'application/pdf', 'grid.pdf')),
    ...(toPng ? [button('Save PNG', async () => save(await toPng(pages()[0]), 'image/png', 'grid-page-1.png'))] : []),
    ...(printPages ? [button('Print', () => printPages(pages()))] : []),
  );
});

Object.assign(window, { grid, gridSheet, store, output: { gridScene, paginate, readFont, toPdf, toSvg, toPng, printPages } });
