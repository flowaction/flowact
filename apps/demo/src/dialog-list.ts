/**
 * A listbox popup the page draws itself, with no UI kit: the `?editor=list` card and event editors use it to show the
 * recipe for a kit's select or popover inside an edit dialog. `container` is the only difference between the two pages
 * the tests drive. The dialog element is the one that works; `document.body` is the broken case, because a modal
 * dialog paints in the top layer above everything under `body` and makes the rest of the page inert.
 */

export interface ListPopup {
  /** The value last chosen, for the editor's `read()`. */
  value(): string;
  destroy(): void;
}

export interface ListPopupOptions {
  /** Accessible name of the trigger and of the list. */
  readonly label: string;
  readonly items: readonly string[];
  readonly value: string;
  /** Where the list is drawn. The recipe passes the editor element's `closest('dialog')`. */
  readonly container: HTMLElement;
}

const LIST_STYLE =
  'position:fixed;z-index:1;min-width:14rem;padding:4px;border:1px solid var(--fs-border, #888);border-radius:6px;background:var(--fs-bg, Canvas);color:var(--fs-fg, CanvasText);box-shadow:0 2px 8px rgb(0 0 0 / 30%)';

let seq = 0;

/** Draws the trigger in `host` and returns the popup. */
export function listPopup(host: HTMLElement, options: ListPopupOptions): ListPopup {
  const { label, items, container } = options;
  const id = `fs-demo-list-${++seq}`;
  let value = options.value;
  let active = Math.max(0, items.indexOf(value));

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'fs-btn';
  trigger.dataset.variant = 'outline';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', label);
  trigger.textContent = value;
  host.append(trigger);

  const list = document.createElement('div');
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  list.tabIndex = -1;
  list.style.cssText = LIST_STYLE;
  const cells = items.map((item, i) => {
    const cell = document.createElement('div');
    cell.id = `${id}-${i}`;
    cell.setAttribute('role', 'option');
    cell.textContent = item;
    cell.style.cssText = 'padding:4px 8px;cursor:pointer';
    cell.addEventListener('click', () => choose(i));
    list.append(cell);
    return cell;
  });

  const paint = (): void => {
    for (const [i, cell] of cells.entries()) {
      cell.setAttribute('aria-selected', String(items[i] === value));
      cell.style.background = i === active ? 'var(--fs-accent, Highlight)' : '';
      cell.style.color = i === active ? 'var(--fs-accent-fg, HighlightText)' : '';
    }
    list.setAttribute('aria-activedescendant', cells[active]?.id ?? '');
  };

  const open = (): void => {
    const box = trigger.getBoundingClientRect();
    list.style.left = `${box.left}px`;
    list.style.top = `${box.bottom + 2}px`;
    container.append(list);
    trigger.setAttribute('aria-expanded', 'true');
    paint();
    // Refused when the list is under `body` while a modal dialog is open: that page keeps focus on the trigger.
    list.focus();
  };

  const close = (): void => {
    if (!list.isConnected) return;
    list.remove();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  };

  function choose(i: number): void {
    value = items[i] as string;
    active = i;
    trigger.textContent = value;
    close();
  }

  trigger.addEventListener('click', () => (list.isConnected ? close() : open()));
  trigger.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || list.isConnected) return;
    e.preventDefault();
    open();
  });
  list.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // The dialog ends the edit on Escape unless the control that used it prevents the default.
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : cells.length - 1)) % cells.length;
      paint();
    } else if (e.key === 'Enter' || e.key === ' ') {
      // Enter inside the dialog's form would submit it, which is Save.
      e.preventDefault();
      choose(active);
    }
  });

  // Limit: no outside-click close and no focusout close. The Kanban and Scheduler dialogs write on Save alone, so
  // neither changes what the recipe has to prove; a kit's own popup brings both.
  return { value: () => value, destroy: () => list.remove() };
}

/** Where a dialog editor draws its list: the dialog itself, or `body` for the broken case the tests reproduce. */
export const listContainer = (el: HTMLElement, underBody: boolean): HTMLElement =>
  underBody ? el.ownerDocument.body : (el.closest('dialog') ?? el);
