/**
 * The rows of a view as plain HTML, for the page a server sends. The server does not know the size of the screen, so it
 * is a table and not the view's own drawing. It holds no id, no focus stop and no role of a widget, and the view takes
 * it out in the call that puts itself in, so a reader finds one of the two and never both.
 */

export interface FirstViewOptions {
  /** The most rows drawn. The rest is counted in a last row, such as `+120`. Default 50. */
  readonly rows?: number;
  /** The CSP nonce of the `<style>` element that comes with the table. */
  readonly nonce?: string;
}

/** A cell's text, or a list of texts. */
export type FirstViewCell = string | readonly string[];

export interface FirstViewRow {
  readonly cells: readonly FirstViewCell[];
  /** The one cell is a group's header over every column. */
  readonly group?: boolean;
  /** px before the text of column `at`: the depth of a tree or group row. */
  readonly indent?: number;
  readonly at?: number;
  /** How many columns the cell at `at` covers. The row is drawn as a group's. */
  readonly span?: number;
  /** How many columns each cell covers, 0 for one that another covers. Every cell covers its own when absent. */
  readonly covers?: readonly number[];
}

export interface FirstViewColumn {
  /** Empty for a column with no name. No header row is drawn when none has one. */
  readonly header: string;
  /** px. The table is as wide as its columns when every one has a width, else as wide as the view. */
  readonly width?: number;
  readonly align?: 'start' | 'center' | 'end' | undefined;
  readonly sort?: 'asc' | 'desc' | undefined;
}

export interface FirstViewTable {
  /** Accessible name. */
  readonly label?: string | undefined;
  /** A title above the table, such as the dates shown. */
  readonly title?: string;
  readonly columns: readonly FirstViewColumn[];
  /** Header rows above the column headers, each cell over `[from, to)`. */
  readonly bands?: readonly (readonly { readonly from: number; readonly to: number; readonly label: string }[])[];
  /** An empty header row under the column headers, where the view shows its filters. */
  readonly filters?: boolean;
  /** Rows in display order. Only those that are drawn are read. */
  readonly rows: readonly FirstViewRow[];
  /** Rows left out of `rows`. */
  readonly more?: number;
  /** Rows that stay in view under the others. */
  readonly foot?: readonly FirstViewRow[];
  /** px. Default 32 times the theme's density. */
  readonly rowHeight?: number | undefined;
  /** px of one text of a list. */
  readonly itemHeight?: number;
}

const ROWS = 50;
const CLASS = 'fs-first-view';
const ENTITY: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITY[c]!);
const px = (n: number | undefined): string => (Number.isFinite(n) ? `${n}px` : '');

/** The most rows `first` asks for. */
export function firstViewRows(first?: boolean | FirstViewOptions): number {
  const n = typeof first === 'object' ? first.rows : undefined;
  return n !== undefined && n >= 0 ? Math.floor(n) : ROWS;
}

/** The table as HTML. Every text is escaped. */
export function firstViewHtml(table: FirstViewTable, first?: boolean | FirstViewOptions): string {
  const { columns, rowHeight, foot = [], more = 0 } = table;
  const nonce = typeof first === 'object' ? first.nonce : undefined;
  const sized = columns.length > 0 && columns.every((c) => c.width !== undefined);
  const align = (d: number): string => (columns[d]?.align === 'end' || columns[d]?.align === 'center' ? ` data-align="${columns[d].align}"` : '');
  const indents = new Set<number>();
  const cell = (c: FirstViewCell, d: number, attrs: string): string =>
    `<td${attrs}${align(d)}>${typeof c === 'string' ? `<span dir="auto">${esc(c)}</span>` : c.length ? `<ul>${c.map((t) => `<li dir="auto">${esc(t)}</li>`).join('')}</ul>` : ''}</td>`;
  const row = (r: FirstViewRow): string => {
    if (r.indent) indents.add(r.indent);
    const at = r.indent ? ` data-indent="${Number(r.indent)}"` : '';
    const own = r.at ?? 0;
    const wide = r.group ? columns.length : r.span;
    return `<tr>${r.cells.map((c, d) => (r.covers?.[d] === 0 ? '' : cell(c, wide && d === own ? -1 : d > own ? d + (r.span ?? 1) - 1 : d, `${wide && d === own ? ` colspan="${wide}"` : r.covers ? ` colspan="${Number(r.covers[d])}"` : ''}${wide ? ' data-group' : ''}${d === own ? at : ''}`))).join('')}</tr>`;
  };
  const band = (cells: NonNullable<FirstViewTable['bands']>[number]): string => {
    let html = '';
    let at = 0;
    for (const b of [...cells].sort((x, y) => x.from - y.from)) {
      if (b.from > at) html += `<td colspan="${b.from - at}"></td>`;
      html += b.label ? `<th scope="colgroup" colspan="${b.to - b.from}">${esc(b.label)}</th>` : `<td colspan="${b.to - b.from}"></td>`;
      at = b.to;
    }
    return `<tr>${html}${at < columns.length ? `<td colspan="${columns.length - at}"></td>` : ''}</tr>`;
  };
  const th = (c: FirstViewColumn, d: number): string => (c.header ? `<th scope="col"${align(d)}${c.sort ? ` aria-sort="${c.sort}ending"` : ''}>${esc(c.header)}</th>` : '<td></td>');
  const head = `<thead>${(table.bands ?? []).map(band).join('')}${columns.some((c) => c.header) ? `<tr>${columns.map(th).join('')}</tr>` : ''}${table.filters ? `<tr aria-hidden="true">${'<td></td>'.repeat(columns.length)}</tr>` : ''}</thead>`;
  const body = `<tbody>${table.rows.map(row).join('')}${more > 0 ? row({ cells: [`+${more}`], group: true }) : ''}</tbody>`;
  const html =
    `<table${table.label ? ` aria-label="${esc(table.label)}"` : ''}${sized ? ` data-sized width="${columns.reduce((n, c) => n + c.width!, 0)}"` : ' width="100%"'}>` +
    `${table.title ? `<caption>${esc(table.title)}</caption>` : ''}<colgroup>${columns.map((c) => (c.width === undefined ? '<col>' : `<col width="${Number(c.width)}">`)).join('')}</colgroup>` +
    `${head}${body}${foot.length ? `<tfoot>${foot.map(row).join('')}</tfoot>` : ''}</table>`;
  // Scoped to the element the view is made in, so two views of a page keep their own heights. The size is the views' own:
  // all of the element, whose height the page gives, and nothing of it follows the content.
  const line = 'var(--fs-grid-line,var(--fs-border,#e4e4e7))';
  const surface = 'var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5))';
  const css =
    `@scope{:where(:scope){height:100%}div{contain:strict;overflow:auto;box-sizing:border-box;width:100%;height:100%;background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));font-family:var(--fs-font);font-size:calc(100% * var(--fs-text-scale,1));letter-spacing:var(--fs-letter-spacing)}` +
    `table{border-collapse:separate;border-spacing:0;font:inherit;letter-spacing:inherit}table[data-sized]{table-layout:fixed}caption{padding:8px;font-weight:600;text-align:start}` +
    `th,td{box-sizing:border-box;height:${px(rowHeight) || 'calc(32px * var(--fs-density,1))'};padding:0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:start;font-weight:inherit;border-bottom:1px solid ${line}}` +
    `thead{position:sticky;top:0;z-index:1;font-weight:500}tfoot{position:sticky;bottom:0;font-weight:600}thead,tfoot,[data-group]{background:${surface}}[data-group]{font-weight:600}` +
    `[data-align=end]{text-align:end}[data-align=center]{text-align:center}ul{margin:0;padding:8px 0;list-style:none}tr:has(ul)>td{vertical-align:top}tr:has(ul)>td:not(:has(ul)){padding-top:8px}` +
    `li{box-sizing:border-box;${table.itemHeight === undefined ? '' : `height:${px(table.itemHeight)};`}margin-bottom:8px;padding:6px 8px;overflow:hidden;white-space:pre-line;border:1px solid ${line};border-radius:var(--fs-radius-event,4px)}` +
    `${[...indents].map((n) => `[data-indent="${Number(n)}"]{padding-inline-start:${px(n)}}`).join('')}}`;
  return `<style class="${CLASS}"${nonce ? ` nonce="${esc(nonce)}"` : ''}>${css}</style><div class="${CLASS}">${html}</div>`;
}

/** Takes the server's table out of `host`. A view calls it right before it puts itself in. */
export function dropFirstView(host: Element): void {
  host.querySelectorAll(`:scope>.${CLASS}`).forEach((el) => el.remove());
}
