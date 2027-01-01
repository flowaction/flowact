/**
 * Scheduler output page: the scheduler of the scheduler pages (scheduler-setup.ts, the same query) with its
 * scene written as SVG into the page and as a PDF file. A font file the user picks draws the text; no font ships with the
 * demo. `?view=month` writes every event of a day where the screen shows "+K", `?view=agenda` every row of the list,
 * `?grid&view=grid` the grid view's grid. `?dir=rtl` puts the scheduler in a right-to-left host.
 */
import { toSvgElement } from '@flowact/dom';
import { paginate, readFont, toPdf, type Font } from '@flowact/export';
import { createScheduler, schedulerScene } from '@flowact/scheduler';
import { WorkCalendar } from '@flowact/scheduling';
import { options, richHeader, store, vanillaResource } from './scheduler-setup.ts';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const scheduler = createScheduler(root, { ...options, ...(richHeader && { resourceContent: vanillaResource }) });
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

const scene = () => schedulerScene(scheduler, { fonts });

svgButton.addEventListener('click', () => {
  preview.replaceChildren(toSvgElement(scene()));
});
pdfButton.addEventListener('click', async () => {
  try {
    const bytes = await toPdf(paginate(scene(), { orientation: 'landscape', scale: 'fit-width' }));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })), download: 'scheduler.pdf' });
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

Object.assign(window, { scheduler, schedulerScene, store, useFont, readFont, WorkCalendar });
