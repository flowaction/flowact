/**
 * Export of every row of a server grid: `loadAllRows` reads the query the grid shows while the grid goes on as it is, and
 * `gridSheet` writes the rows. A progress bar and a cancel button show while it runs; Escape in the bar cancels too. The
 * live region speaks at the start, at each quarter, and at the end. The server is the one of grid-range-setup.ts
 * (`?rows=`, `?delay=`, `?total=off`). `?max=` sets the most rows, and `?dir=rtl` turns the page.
 */
import { toXlsx } from '@flowact/export';
import { createGrid, gridSheet, loadAllRows, RowLimitError } from '@flowact/grid';
import { connection, options, server, store, type Item } from './grid-range-setup.ts';

const params = new URLSearchParams(location.search);
document.documentElement.dir = params.get('dir') ?? 'ltr';
performance.mark('fs:render-start');
const grid = createGrid<Item>(document.getElementById('root') as HTMLElement, { ...options, locale: 'en-US' });
performance.mark('fs:first-render');

const bar = document.getElementById('bar') as HTMLElement;
const button = (text: string): HTMLButtonElement => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'demo-btn';
  b.textContent = text;
  return b;
};
const start = button('Export all rows');
const cancel = button('Cancel');
const progress = document.createElement('progress');
progress.setAttribute('aria-label', 'Rows read');
/** What is going on, for the eye: it changes with every page, so a screen reader is not told each time. */
const note = document.createElement('span');
const status = document.createElement('span');
status.className = 'sr-only';
status.setAttribute('role', 'status');
cancel.hidden = progress.hidden = true;
bar.append(start, progress, cancel, note, status);

const count = (n: number): string => n.toLocaleString('en-US');
const say = (text: string): void => void (note.textContent = status.textContent = text);

let stop: AbortController | null = null;
async function run(): Promise<void> {
  const own = (stop = new AbortController());
  cancel.hidden = progress.hidden = false;
  cancel.focus();
  start.disabled = true;
  progress.removeAttribute('value');
  say('Reading the rows');
  let quarter = 0;
  let said: string;
  try {
    const rows = await loadAllRows(grid, {
      signal: own.signal,
      ...(params.has('max') && { max: Number(params.get('max')) }),
      onProgress({ loaded, total }) {
        note.textContent = total === undefined ? `${count(loaded)} rows` : `${count(loaded)} of ${count(total)} rows`;
        if (!total) return;
        progress.max = total;
        progress.value = loaded;
        const now = Math.floor((loaded / total) * 4);
        if (now > quarter && now < 4) status.textContent = `${now * 25}% read`;
        quarter = now;
      },
    });
    const sheet = gridSheet(grid, { rows, autoFilter: true, lists: true, currency: { m1: 'USD' } });
    const bytes = await toXlsx({ sheets: [{ ...sheet, print: { titles: sheet.freeze!, orientation: 'landscape', fit: { width: 1 } } }] });
    own.signal.throwIfAborted();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = 'items.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    said = `Exported ${count(rows.records.size)} rows${rows.changed ? '. Rows changed meanwhile, so one may be missing' : ''}`;
  } catch (error) {
    said = own.signal.aborted ? 'Export canceled' : error instanceof RowLimitError ? `Not exported: more than ${count(error.max)} rows. Filter the rows first` : `Not exported: ${(error as Error).message}`;
  }
  stop = null;
  start.disabled = false;
  // The button under the focus goes, so the focus goes back to where it came from. Safari takes the focus off a button the mouse presses.
  if (document.activeElement === cancel || document.activeElement === document.body) start.focus();
  cancel.hidden = progress.hidden = true;
  say(said);
}
start.addEventListener('click', () => void run());
cancel.addEventListener('click', () => stop?.abort());
bar.addEventListener('keydown', (e) => e.key === 'Escape' && stop?.abort());

Object.assign(window, { grid, store, connection, server });
