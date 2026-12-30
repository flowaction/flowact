/**
 * A Gantt and its output: pick a font file and the page shows the first page of `ganttScene` as SVG, with buttons that
 * save the paged scene as SVG and PDF, and as PNG and print once `@flowact/dom` has them. The Gantt is the Gantt
 * page's (`?tasks=`, `?zoom=`, `?split`, `?markers`, `?slack`, `?hide` and the rest of its query); `?rtl` lays it out
 * right to left. `?tree=start` (a time column with `?create`), `?tree=work` (a duration column with `?decimal`) or
 * `?tree=mount` (a first column that mounts its cells) makes that column the tree column.
 */
import * as dom from '@flowact/dom';
import { paginate, readFont, toPdf, toSvg, type Font } from '@flowact/export';
import { createGantt, ganttScene } from '@flowact/gantt';
import type { CellContext, ColumnDef } from '@flowact/grid';
import { options, plan, store, type Row } from './gantt-setup.ts';

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.querySelector('main')!.dir = 'rtl';
const tree = params.get('tree');
const mounted: ColumnDef<Row> = {
  id: 'mount',
  header: 'Mounted',
  value: (r) => r.name ?? null,
  mount(el, cell) {
    const show = (c: CellContext<Row>) => void (el.textContent = `M:${String(c.value ?? '')}`);
    show(cell);
    return { update: show, unmount: () => {} };
  },
};
const gantt = createGantt(document.getElementById('root')!, tree ? { ...options, columns: tree === 'mount' ? [mounted, ...options.columns] : options.columns, treeColumn: tree } : options);
// `?schedule` columns read the Gantt's own pass; the first paint ran before this line, so the Gantt draws the grid again.
plan.read = () => gantt.getSchedule();
plan.read();

let fonts: Font[] = [];
const out = document.getElementById('out')!;
const page = document.getElementById('page')!;
const pages = () => paginate(ganttScene(gantt, { fonts }), { orientation: 'landscape' });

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
  b.className = 'demo-btn';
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
    button('Save SVG', () => save(toSvg(all[0]!, { fonts: 'embed' }), 'image/svg+xml', 'gantt-page-1.svg')),
    button('Save PDF', async () => save((await toPdf(pages())) as Uint8Array<ArrayBuffer>, 'application/pdf', 'gantt.pdf')),
    ...(toPng ? [button('Save PNG', async () => save(await toPng(pages()[0]), 'image/png', 'gantt-page-1.png'))] : []),
    ...(printPages ? [button('Print', () => printPages(pages()))] : []),
  );
});

Object.assign(window, { gantt, store, output: { ganttScene, paginate, readFont, toPdf, toSvg, toSvgElement: dom.toSvgElement, toPng, printPages } });
