/** Columns that leave a grid too narrow for them (`ColumnDef.priority`), and the list of their values in a row's detail. */
import type { Id } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import type { Column, ColumnSetting } from '../columns.ts';
import type { Core, RowDetailFactory } from '../grid.ts';

const STYLE = `
.fs-grid-folded{margin:0;padding:4px 8px}
.fs-grid-folded>div{display:flex;align-items:center;gap:8px;min-height:var(--fs-grid-rh)}
.fs-grid-folded dt{flex:0 0 40%;box-sizing:border-box;max-width:160px;overflow-wrap:anywhere;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73))}
.fs-grid-folded dd{position:relative;display:flex;flex:1;align-items:center;gap:4px;min-width:0;min-height:var(--fs-grid-rh);margin:0;overflow-wrap:anywhere}
.fs-grid-folded dd>span{min-width:0}
.fs-grid-folded dd[data-editing]>:not(.fs-grid-editor){visibility:hidden}
/* An editor and its message lie over the values and the rows below. */
.fs-grid-folded dd[data-editing],.fs-grid-detail:has(dd[data-editing]){z-index:2}
.fs-grid-folded .fs-grid-edit{--_h:max(var(--fs-control-xs),24px);flex:none;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73))}
`;

/**
 * The ids of the columns a grid `view` px wide leaves out: by `priority`, the highest first and of equal ones the last,
 * until the rest fit. `tools` is the column of the buttons that open the details, which is left out while it has nothing to
 * open: null for a grid with details of its own, which keeps it.
 */
export function foldColumns<R>(cols: readonly Column<R>[], settings: readonly ColumnSetting[], view: number, tree: string | undefined, tools: string | null): ReadonlySet<string> {
  const ranks = new Map(cols.flatMap((c) => (c.priority === undefined || c.id === tree ? [] : [[c.id, c.priority] as const])));
  const gone = new Set<string>();
  if (!ranks.size) return gone;
  const known = new Set(cols.map((c) => c.id));
  const shown = settings.filter((c) => !c.hidden && known.has(c.id));
  let over = shown.reduce((sum, c) => sum + (c.id === tools ? 0 : c.width), 0) - view;
  if (view > 0 && over > 0) {
    over += shown.find((c) => c.id === tools)?.width ?? 0;
    const order = shown.filter((c) => ranks.has(c.id)).reverse().sort((a, b) => (ranks.get(b.id) as number) - (ranks.get(a.id) as number));
    for (const c of order) {
      if (over <= 0) break;
      gone.add(c.id);
      over -= c.width;
    }
  }
  if (!gone.size && tools) gone.add(tools);
  return gone;
}

let lists = 0;

/** Drawn here: the icon set every component carries has no pencil. */
const pencil = (doc: Document): SVGSVGElement => {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name, value] of Object.entries({ class: 'fs-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' })) svg.setAttribute(name, value);
  const path = doc.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4');
  svg.append(path);
  return svg;
};

/** Draws the values of the columns left out, over the app's own detail when it has one. */
export function foldedRow<R>(core: Core<R>, own: RowDetailFactory<R> | undefined): RowDetailFactory<R> {
  const { doc, container, msgs, drawValue, release, opens, editIn, checkEdit } = core;
  adoptStyle(container, STYLE);
  return (el, at) => {
    const list = doc.createElement('dl');
    list.className = 'fs-grid-folded';
    list.id = `fs-grid-folded-${++lists}`;
    el.append(list);
    let now = at;
    let drawn: readonly Column<R>[] = [];
    const values = new Map<Column<R>, { readonly box: HTMLElement; readonly value: HTMLElement; readonly edit: HTMLButtonElement }>();
    const write = (col: Column<R>): void => {
      const parts = values.get(col);
      if (!parts || core.session?.many?.place(parts.box, now.id, col.id) || parts.box.hasAttribute('data-editing')) return;
      const { box, value, edit } = parts;
      drawValue(value, value, col, now.id, now.record);
      if (!opens(col, now.id)) edit.remove();
      else if (!edit.parentElement) box.append(edit);
    };
    const row = (col: Column<R>): HTMLElement => {
      const [pair, name, box, value, edit] = [doc.createElement('div'), doc.createElement('dt'), doc.createElement('dd'), doc.createElement('span'), doc.createElement('button')];
      name.textContent = col.header;
      edit.type = 'button';
      edit.className = 'fs-btn fs-grid-edit';
      Object.assign(edit.dataset, { variant: 'ghost', size: 'xs', icon: '' });
      edit.setAttribute('aria-label', msgs.editValue(col.header));
      edit.append(pencil(doc));
      edit.addEventListener('click', () =>
        editIn(now.id, col, box, (focus) => {
          write(col);
          if (focus) edit.focus({ preventScroll: true });
        }),
      );
      box.append(value);
      pair.append(name, box);
      values.set(col, { box, value, edit });
      return pair;
    };
    const clear = (): void => {
      for (const { value } of values.values()) release(value);
      values.clear();
    };
    const show = (next: { readonly id: Id; readonly record: R }): void => {
      now = next;
      const cols = core.lay.folded;
      if (cols.length !== drawn.length || cols.some((c, i) => c !== drawn[i])) {
        clear();
        drawn = cols;
        list.replaceChildren(...cols.map(row));
        list.hidden = !cols.length;
        // The detail's cell takes the focus, and a screen reader then says every value in it.
        if (cols.length) el.parentElement?.setAttribute('aria-describedby', list.id);
        else el.parentElement?.removeAttribute('aria-describedby');
        checkEdit();
      }
      for (const col of cols) write(col);
    };
    show(at);
    let view: ReturnType<RowDetailFactory<R>> | undefined;
    if (own) {
      const box = doc.createElement('div');
      el.append(box);
      view = own(box, at);
    }
    return {
      update(next) {
        show(next);
        view?.update?.(next);
      },
      unmount() {
        clear();
        list.remove();
        checkEdit();
        view?.unmount?.();
      },
    };
  };
}
