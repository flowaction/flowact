/**
 * The default card view: key, flag, and edit button on top, a two-line title, label badges, a
 * progress bar, and a meta row of due chip, counts, and people. Every part reads a function of the record and is drawn
 * only when that function is given and returns a value, so a card shows the parts its data has. The board knows no
 * field names: the app maps its own fields onto these parts.
 */
import { icon, type DrawnIcon } from './icons.ts';
import type { CardView } from './view.ts';

/** A tone of the flag and the due chip: `danger`, `warning`, or the neutral muted look. */
export type CardTone = 'danger' | 'warning' | 'neutral';

/** An icon the default card can draw. */
export type CardIcon = 'calendar' | 'check' | 'alert' | 'arrow-up' | 'arrow-down' | 'link';

export interface CardParts<R> {
  /** The title, two lines at most. */
  readonly title: (record: R) => string;
  /** A short key on the top row, such as an issue number. */
  readonly key?: (record: R) => string | undefined;
  /** A colored mark on the top row with its spoken name, such as a priority. Default icon `alert`. */
  readonly flag?: (record: R) => { readonly label: string; readonly tone: CardTone; readonly icon?: CardIcon } | undefined;
  /** Label badges. `color` is an item color name (`--fs-item-<color>`) or any CSS color. */
  readonly labels?: (record: R) => readonly { readonly text: string; readonly color?: string }[] | undefined;
  /** Done share, 0 to 1, as a progress bar named by the title. */
  readonly progress?: (record: R) => number | undefined;
  /** A date chip, as the app writes it; `tone: 'warning'` marks it near. */
  readonly due?: (record: R) => { readonly text: string; readonly label?: string; readonly tone?: CardTone } | undefined;
  /** Small counts with an icon each, such as subtasks done. `label` is the spoken text. */
  readonly counts?: readonly { readonly icon: CardIcon; readonly value: (record: R) => string | number | undefined; readonly label: (value: string | number) => string }[];
  /** People as initials, at most three and `+n`. `color` as in `labels`. */
  readonly people?: (record: R) => readonly { readonly name: string; readonly color?: string }[] | undefined;
  /** Shows an edit button on the top row with this spoken name; a click opens the board's editor of the card. */
  readonly editLabel?: (record: R) => string;
}

const ITEM = /^[a-z]+$/;
/** An item color name reads the theme's item color, falling back to the CSS color of that name. */
const color = (c: string): string => (ITEM.test(c) ? `var(--fs-item-${c},${c})` : c);
const ink = (c: string): string => (ITEM.test(c) ? `var(--fs-item-${c}-fg,#fff)` : '#fff');
const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** A card view factory for `KanbanOptions.card` that draws `parts`. */
export function kanbanCard<R>(parts: CardParts<R>): (el: HTMLElement) => CardView<R> {
  return (el) => {
    const doc = el.ownerDocument;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const svg = (name: DrawnIcon): SVGSVGElement => icon(el, name);
    return {
      update(record) {
        const out: HTMLElement[] = [];
        const top = make('div', 'fs-kb-top');
        const key = parts.key?.(record);
        if (key) top.append(make('span', 'fs-kb-key', key));
        const flag = parts.flag?.(record);
        if (flag) {
          const f = make('span', 'fs-kb-flag');
          f.dataset.tone = flag.tone;
          f.setAttribute('role', 'img');
          f.setAttribute('aria-label', flag.label);
          f.append(svg(flag.icon ?? 'alert'));
          top.append(f);
        }
        if (parts.editLabel) {
          const b = make('button', 'fs-btn');
          b.type = 'button';
          b.tabIndex = -1;
          b.dataset.variant = 'ghost';
          b.dataset.size = 'xs';
          b.dataset.icon = '';
          b.dataset.fsEdit = '';
          b.setAttribute('aria-label', parts.editLabel(record));
          b.append(svg('more-horizontal'));
          top.append(b);
        }
        if (top.childElementCount) out.push(top);
        out.push(make('div', 'fs-kb-name', parts.title(record)));
        const labels = parts.labels?.(record);
        if (labels?.length) {
          const row = make('div', 'fs-kb-labels');
          for (const l of labels) {
            const b = make('span', 'fs-badge fs-kb-tag');
            if (l.color) b.style.setProperty('--_c', color(l.color));
            b.append(make('i', 'fs-dot'), l.text);
            row.append(b);
          }
          out.push(row);
        }
        const p = parts.progress?.(record);
        if (p !== undefined) {
          const pct = Math.round(Math.min(1, Math.max(0, p)) * 100);
          const bar = make('div', 'fs-kb-progress');
          bar.setAttribute('role', 'progressbar');
          bar.setAttribute('aria-label', parts.title(record));
          bar.setAttribute('aria-valuenow', String(pct));
          bar.setAttribute('aria-valuemin', '0');
          bar.setAttribute('aria-valuemax', '100');
          const fill = bar.appendChild(make('i', ''));
          fill.style.width = `${pct}%`;
          out.push(bar);
        }
        const meta = make('div', 'fs-kb-meta');
        const due = parts.due?.(record);
        if (due) {
          const d = make('span', 'fs-badge fs-kb-due');
          if (due.tone && due.tone !== 'neutral') d.dataset.tone = due.tone;
          if (due.label) d.setAttribute('aria-label', due.label);
          d.append(svg('calendar'), due.text);
          meta.append(d);
        }
        for (const c of parts.counts ?? []) {
          const v = c.value(record);
          if (v === undefined) continue;
          const s = make('span', 'fs-kb-stat');
          s.setAttribute('aria-label', c.label(v));
          s.append(svg(c.icon), String(v));
          meta.append(s);
        }
        const people = parts.people?.(record);
        if (people?.length) {
          const group = make('span', 'fs-avatars');
          for (const person of people.slice(0, people.length > 3 ? 2 : 3)) {
            const a = make('span', 'fs-avatar', initials(person.name));
            a.dataset.size = 'sm';
            a.title = person.name;
            a.setAttribute('aria-label', person.name);
            a.setAttribute('role', 'img');
            if (person.color) {
              a.style.setProperty('--_c', color(person.color));
              a.style.setProperty('--_on', ink(person.color));
            }
            group.append(a);
          }
          if (people.length > 3) {
            const more = make('span', 'fs-avatar is-more', `+${people.length - 2}`);
            more.dataset.size = 'sm';
            group.append(more);
          }
          meta.append(group);
        }
        if (meta.childElementCount) out.push(meta);
        el.replaceChildren(...out);
      },
      destroy() {
        el.replaceChildren();
      },
    };
  };
}
