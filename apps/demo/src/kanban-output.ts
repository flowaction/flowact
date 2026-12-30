/**
 * Kanban output page: the board of `kanban-scenario.ts` (the same query: `?rows=`, `?relations=1`, `?dates=1`)
 * with its scene written as SVG into the page and as a PDF file. A font file the user picks draws the text; no font
 * ships with the demo. `?dir=rtl` puts the board in a right-to-left host, whose PDF the writer refuses.
 */
import { toSvgElement, type RowFactory } from '@flowact/dom';
import { paginate, readFont, toPdf, type Font } from '@flowact/export';
import { createKanban, kanbanScene } from '@flowact/kanban';
import { boardOptions, meta, type Task } from './kanban-scenario.ts';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const card: RowFactory<Task> = (el) => {
  const title = document.createElement('div');
  const info = document.createElement('div');
  info.dir = 'auto';
  info.className = 'meta';
  el.append(title, info);
  return {
    update(task) {
      title.textContent = task.title;
      info.textContent = meta(task);
    },
    destroy() {},
  };
};
const kanban = createKanban(root, { ...boardOptions(), card });
const status = document.getElementById('status') as HTMLElement;
const preview = document.getElementById('preview') as HTMLElement;
const svgButton = document.getElementById('svg') as HTMLButtonElement;
const pdfButton = document.getElementById('pdf') as HTMLButtonElement;
let fonts: Font[] = [];

/** Reads the font the scene's text is set in. The browser tests pass a generated test font. */
function useFont(bytes: Uint8Array): void {
  fonts = [readFont(bytes)];
  svgButton.disabled = pdfButton.disabled = false;
  status.textContent = fonts[0]!.name;
}

const scene = () => kanbanScene(kanban, { fonts });

svgButton.addEventListener('click', () => {
  preview.replaceChildren(toSvgElement(scene()));
});
pdfButton.addEventListener('click', async () => {
  try {
    const bytes = await toPdf(paginate(scene(), { orientation: 'landscape', scale: 'fit-width' }));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })), download: 'kanban.pdf' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (e) {
    status.textContent = (e as Error).message;
  }
});
(document.getElementById('font') as HTMLInputElement).addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) useFont(new Uint8Array(await file.arrayBuffer()));
});

Object.assign(window, { kanban, kanbanScene, useFont, readFont });
