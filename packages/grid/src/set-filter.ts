/** The list of a set filter: a search, a checkbox over what it shows, and the values, of which only those in sight are drawn. */
import type { Scalar } from '@flowact/data';
import { createVirtualList } from '@flowact/dom';
import type { GridMessages } from './messages.ts';

/** px. The list scrolls past this height. */
const MAX_HEIGHT = 240;

export const SET_FILTER_STYLE = `
.fs-grid-values [role=list]{outline:none}
.fs-grid-values .fs-item{gap:8px}
.fs-grid-values .fs-item-label{line-height:normal}
.fs-grid-find{display:flex;padding:4px}
.fs-grid-find>.fs-field{--_h:var(--fs-control-sm);flex:1;box-sizing:border-box;min-width:0;height:var(--_h);font-size:var(--fs-control-font-size)}
.fs-grid-wide{height:0;overflow:hidden;visibility:hidden}
`;

export interface SetFilterList {
  readonly el: HTMLElement;
  /** Draws the values. Call it once `el` shows, since a row's height is read from the page. */
  show(): void;
  destroy(): void;
}

/**
 * `labels` names the values of `values`, in order. `change` gets the values chosen after each press, null for all.
 * `gone` are those of a filter that no record has now. They stay chosen until the user takes them out, and with any of
 * them only the checkbox over the whole list stands for all.
 * `say` announces. The search takes the text as it reads on screen, case ignored.
 */
export function setFilterList(
  doc: Document,
  header: string,
  values: readonly Scalar[],
  labels: readonly string[],
  given: Iterable<Scalar>,
  gone: ReadonlySet<Scalar>,
  msgs: Required<GridMessages>,
  change: (chosen: readonly Scalar[] | null) => void,
  say: (text: string) => void,
): SetFilterList {
  const chosen = new Set(given);
  const searched = labels.map((l) => l.toLowerCase());
  /** The values the search shows, as indexes of `values`. */
  let shown: readonly number[] = values.map((_, i) => i);
  /** The row arrows move from: the list is one tab stop. */
  let active = 0;

  const row = (): { readonly label: HTMLLabelElement; readonly box: HTMLInputElement; readonly text: HTMLElement } => {
    const label = doc.createElement('label');
    label.className = 'fs-item';
    const box = doc.createElement('input');
    box.type = 'checkbox';
    const text = doc.createElement('span');
    text.className = 'fs-item-label';
    label.append(box, text);
    return { label, box, text };
  };

  const el = doc.createElement('div');
  el.className = 'fs-grid-values';
  const find = doc.createElement('input');
  find.type = 'text';
  find.autocomplete = 'off';
  find.placeholder = msgs.findPlaceholder;
  find.setAttribute('aria-label', msgs.findValues(header));
  const field = doc.createElement('span');
  field.className = 'fs-field';
  field.append(find);
  const top = doc.createElement('div');
  top.className = 'fs-grid-find';
  top.append(field);
  const all = row();
  const none = doc.createElement('div');
  none.className = 'fs-item';
  none.textContent = msgs.valuesFound(0);
  const host = doc.createElement('div');
  // The rows are laid over each other's places and give the popover no width, so the longest label holds it open.
  const wide = doc.createElement('div');
  wide.className = 'fs-grid-wide';
  wide.setAttribute('aria-hidden', 'true');
  const longest = row();
  longest.box.disabled = true;
  longest.text.textContent = labels.reduce((a, b) => (b.length > a.length ? b : a), '');
  wide.append(longest.label);
  el.append(top, all.label, host, none, wide);

  let list: ReturnType<typeof createVirtualList<number>> | undefined;
  let height = 0;
  const drawAll = (): void => {
    const on = shown.reduce((n, i) => n + (chosen.has(values[i]!) ? 1 : 0), 0);
    all.box.checked = shown.length > 0 && on === shown.length;
    all.box.indeterminate = on > 0 && on < shown.length;
    all.text.textContent = msgs.selectValues(find.value.trim() !== '');
    all.label.hidden = shown.length === 0;
    none.hidden = shown.length > 0;
    host.hidden = shown.length === 0;
  };
  const commit = (any = gone.size === 0): void => {
    drawAll();
    change(any && values.every((v) => chosen.has(v)) ? null : values.filter((v) => chosen.has(v)));
  };
  const size = (): void => {
    host.style.height = `${Math.min(shown.length * height, MAX_HEIGHT)}px`;
  };

  /** Moves the tab stop to row `at` and, with `focus`, the focus. */
  const go = (at: number, focus = true): void => {
    active = Math.max(0, Math.min(at, shown.length - 1));
    list?.setPin(active);
    if (focus && list) {
      // By the least that shows the whole row, so an arrow does not throw the list.
      const scroller = list.element;
      const y = active * height;
      if (y < scroller.scrollTop) scroller.scrollTop = y;
      else if (y + height > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = y + height - scroller.clientHeight;
    }
    list?.refresh();
    if (focus) host.querySelector<HTMLElement>('input[tabindex="0"]')?.focus({ preventScroll: true });
  };

  all.box.addEventListener('change', () => {
    for (const i of shown) {
      if (all.box.checked) chosen.add(values[i]!);
      else chosen.delete(values[i]!);
    }
    list?.refresh();
    commit(gone.size === 0 || shown.length === values.length);
  });
  find.addEventListener('input', () => {
    const q = find.value.trim().toLowerCase();
    shown = searched.flatMap((l, i) => (l.includes(q) ? [i] : []));
    drawAll();
    size();
    list?.setCount(shown.length);
    if (list) list.element.scrollTop = 0;
    go(0, false);
    say(msgs.valuesFound(shown.length));
  });
  el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const inList = host.contains(e.target as Node);
    const page = Math.max(1, Math.floor(MAX_HEIGHT / height) - 1);
    let to: number | undefined;
    if (!inList) to = e.key === 'ArrowDown' && shown.length ? active : undefined;
    else if (e.key === 'ArrowUp' && active === 0) {
      e.preventDefault();
      return find.focus();
    } else to = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + page, PageUp: active - page, Home: 0, End: shown.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  });

  drawAll();
  return {
    el,
    show() {
      height = all.label.offsetHeight;
      size();
      list = createVirtualList<number>(host, {
        count: shown.length,
        rowHeight: height,
        pin: 0,
        item: (at) => shown[at]!,
        row(item) {
          item.setAttribute('role', 'listitem');
          const { label, box, text } = row();
          let at = 0;
          box.addEventListener('change', () => {
            const v = values[shown[at]!]!;
            if (box.checked) chosen.add(v);
            else chosen.delete(v);
            commit();
          });
          // A press or a Tab into the list makes its row the one the arrows move from.
          box.addEventListener('focus', () => {
            if (at !== active) go(at, false);
          });
          item.append(label);
          return {
            update(i, index) {
              at = index;
              item.setAttribute('aria-posinset', String(index + 1));
              item.setAttribute('aria-setsize', String(shown.length));
              box.checked = chosen.has(values[i]!);
              box.tabIndex = index === active ? 0 : -1;
              text.textContent = labels[i]!;
              text.title = labels[i]!;
            },
            destroy() {},
          };
        },
      });
      list.element.tabIndex = -1;
      list.element.setAttribute('role', 'list');
      list.element.setAttribute('aria-label', msgs.filterValues(header));
      // The popover opens on the search, which on a touch screen would bring up the keyboard over the list.
      if (doc.defaultView?.matchMedia('(pointer:coarse)').matches) all.box.focus();
    },
    destroy: () => list?.destroy(),
  };
}
