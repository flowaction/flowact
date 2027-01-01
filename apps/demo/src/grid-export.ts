/**
 * Export CSV and Export XLSX buttons: in the page header toolbar when the page has one, else in a bar under the grid.
 * Each builds the file in the page and saves it through a Blob URL.
 */
import { toCsv, toXlsx } from '@flowact/export';
import { gridSheet, type Grid, type SheetFormat } from '@flowact/grid';

function save(data: BlobPart, type: string, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function exportControl<R>(now: () => Grid<R>, name: string): void {
  const sheet = (format: SheetFormat) => gridSheet(now(), { format });
  Object.assign(window, { gridSheet });
  const group = document.createElement('div');
  group.className = 'demo-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Export');
  const button = (label: string, run: () => void | Promise<void>): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'demo-btn';
    b.textContent = label;
    b.addEventListener('click', () => void run());
    return b;
  };
  group.append(
    button('Export CSV', () => save(toCsv(sheet('csv').rows, { bom: true }), 'text/csv;charset=utf-8', `${name}.csv`)),
    button('Export XLSX', async () => save((await toXlsx({ sheets: [sheet('xlsx')] })) as Uint8Array<ArrayBuffer>, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${name}.xlsx`)),
  );
  const toolbar = document.querySelector('.demo-head .demo-toolbar');
  if (toolbar) toolbar.append(group);
  else {
    const bar = document.createElement('div');
    bar.className = 'demo-toolbar demo-bar';
    bar.append(group);
    document.body.append(bar);
  }
}
