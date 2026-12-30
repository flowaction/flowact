/** The rows of a data table, made on demand: a large series costs nothing until the table is opened. */
export interface TableRows {
  /** The column heads: what a row is, then one per series. */
  readonly head: readonly string[];
  readonly length: number;
  /** Row `i`'s cells: what it is, such as its time, bucket, or bin, then each series' value, as text. */
  row(i: number): readonly string[];
}

/**
 * The data table under a chart: a `details` whose rows are made only while it is open, from `rows` of the moment.
 * `fill` remakes them, as a chart does after each draw.
 */
export function dataTable(doc: Document, marker: SVGSVGElement, toggleText: string, caption: string, rows: () => TableRows): { readonly details: HTMLDetailsElement; fill(): void } {
  const details = doc.createElement('details');
  details.className = 'fs-chart-table';
  const toggle = doc.createElement('summary');
  toggle.append(marker, toggleText);
  const table = doc.createElement('table');
  details.append(toggle, table);
  const cell = (tag: 'th' | 'td', content: string, scope?: 'col' | 'row'): HTMLTableCellElement => {
    const e = doc.createElement(tag);
    e.textContent = content;
    if (scope) e.scope = scope;
    return e;
  };
  // Limit: an open table holds a row per value, 100,000 for the perf page; page it if a consumer opens such tables.
  const fill = (): void => {
    if (!details.open) return void table.replaceChildren();
    const { head, length, row } = rows();
    const captionEl = doc.createElement('caption');
    captionEl.textContent = caption;
    const tr = (cells: HTMLTableCellElement[]): HTMLTableRowElement => {
      const e = doc.createElement('tr');
      e.append(...cells);
      return e;
    };
    const thead = doc.createElement('thead');
    thead.append(tr(head.map((h) => cell('th', h, 'col'))));
    const tbody = doc.createElement('tbody');
    // `append`, not `insertRow()`: each `insertRow` counts the section's rows again, quadratic over 100,000 rows.
    for (let i = 0; i < length; i++) {
      const [at, ...values] = row(i);
      // A row without values (a record's time) is data, not a header of nothing.
      tbody.append(tr([values.length === 0 ? cell('td', at!) : cell('th', at!, 'row'), ...values.map((v) => cell('td', v))]));
    }
    table.replaceChildren(captionEl, thead, tbody);
  };
  details.addEventListener('toggle', fill);
  return { details, fill };
}
