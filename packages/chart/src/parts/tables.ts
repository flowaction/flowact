import type { WallTime } from '@flowact/time';
import type { TableRows } from './table.ts';

/** A table cell as a sheet writes it: text, a stored number, a wall time, or no value. */
export type TableValue = string | number | { readonly time: WallTime } | null;

/** One table of `dataTables`. */
export interface Table {
  readonly caption: string;
  readonly rows: TableRows;
  /** Row `i`'s cells before they become text, one per cell of `rows.row(i)`: what `plotSheet` writes. */
  values(i: number): readonly TableValue[];
}

/**
 * The data tables under a plot: `dataTable` with a table per entry of `tables`, none while closed. Its own file, so the
 * `createChart` bundle, which has one table, stays byte for byte the same.
 */
export function dataTables(doc: Document, marker: SVGSVGElement, toggleText: string, tables: () => readonly Table[]): { readonly details: HTMLDetailsElement; fill(): void } {
  const details = doc.createElement('details');
  details.className = 'fs-chart-table';
  const toggle = doc.createElement('summary');
  toggle.append(marker, toggleText);
  details.append(toggle);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.append(...children);
    return e;
  };
  // Each text in a `bdi`, which takes the direction of its first strong letter: "3 reviews" in a right-to-left table does not show as "reviews 3".
  const cell = (tag: 'th' | 'td', content: string, scope?: 'col' | 'row'): HTMLTableCellElement => {
    const e = el(tag, el('bdi', content));
    if (scope) e.scope = scope;
    return e;
  };
  const tableOf = ({ caption, rows: { head, length, row } }: Table): HTMLTableElement => {
    const tbody = el('tbody');
    for (let i = 0; i < length; i++) {
      const [at, ...values] = row(i);
      tbody.append(el('tr', values.length === 0 ? cell('td', at!) : cell('th', at!, 'row'), ...values.map((v) => cell('td', v))));
    }
    return el('table', el('caption', el('bdi', caption)), el('thead', el('tr', ...head.map((h) => cell('th', h, 'col')))), tbody);
  };
  const fill = (): void => {
    // The toggle stays in the page: one taken out and put back loses the focus.
    while (toggle.nextSibling) toggle.nextSibling.remove();
    if (details.open) details.append(...tables().map(tableOf));
  };
  details.addEventListener('toggle', fill);
  return { details, fill };
}
