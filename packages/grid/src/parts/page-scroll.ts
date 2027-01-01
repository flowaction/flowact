/**
 * A grid as tall as its rows, which the page scrolls (`GridOptions.autoHeight`). A box as tall as the rows stands in the
 * page, and the grid sticks inside it, never taller than the screen: as the page scrolls, the grid moves its own rows by
 * as much, so its header stays by CSS alone and only the rows on the screen are in the page.
 */
import { adoptStyle } from '../adopt-style.ts';
import type { Core } from '../grid.ts';

const STYLE = `
.fs-grid-tall{position:relative;overflow-anchor:none}
.fs-grid-tall>.fs-grid{position:sticky;top:var(--fs-grid-page-top,0px);overflow-y:hidden}
`;

export function pageScroll<R>(core: Core<R>) {
  const { doc, grid, container } = core;
  const win = doc.defaultView as Window;
  adoptStyle(container, STYLE);
  const tall = doc.createElement('div');
  tall.className = 'fs-grid-tall';
  grid.replaceWith(tall);
  tall.append(grid);
  // The place the app gave the grid grows with it, so what follows on the page stays under it.
  const was = container.style.height;
  container.style.height = 'auto';

  /** What the grid sticks in: the nearest element around it that cuts or scrolls, or null for the page itself. */
  let box: HTMLElement | null = null;
  /** The px under which the grid sticks, and the height it has there. */
  let inset = 0;
  let room = 0;
  /** The scrollbar and borders the last sizing counted. */
  let bars = -1;
  /** The scroll top the page last gave the grid, so an event of it is not taken for a move of the grid's own. */
  let given = 0;
  const barsNow = (): number => grid.offsetHeight - grid.clientHeight;
  const scrollerOf = (): HTMLElement | null => {
    for (let el = tall.parentNode; el; el = el.parentNode ?? (el as ShadowRoot).host ?? null) {
      if (el === doc.body || el === doc.documentElement) return null;
      if (el.nodeType === 1 && !/^(?:visible|clip)$/.test(win.getComputedStyle(el as Element).overflowY)) return el as HTMLElement;
    }
    return null;
  };
  /** How far the page has scrolled into the rows. */
  const into = (): number => grid.getBoundingClientRect().top - tall.getBoundingClientRect().top;
  /** Where the grid's top stands on the screen while it sticks. */
  const line = (): number => (box ? box.getBoundingClientRect().top + box.clientTop : 0) + inset;
  const by = (px: number): void => void (box ?? win).scrollBy({ top: px, behavior: 'instant' });

  const follow = (): void => {
    const at = into();
    if (!grid.clientHeight || Math.abs(grid.scrollTop - at) < 1) return;
    grid.scrollTop = at;
    given = grid.scrollTop;
    core.sync();
  };
  /** Moves the page to where the grid moved its rows. */
  const lead = (): void => {
    if (!grid.clientHeight || Math.abs(grid.scrollTop - into()) < 1) return;
    given = grid.scrollTop;
    by(tall.getBoundingClientRect().top - line() + given);
  };

  const off = new AbortController();
  const on = { passive: true, signal: off.signal };
  let bound: EventTarget | null = null;
  let boxed = 0;
  /** On the next frame: a size written while the browser reports sizes is an observer loop. */
  const later = (): void => {
    cancelAnimationFrame(boxed);
    boxed = requestAnimationFrame(() => size());
  };
  const boxSize = new ResizeObserver(later);
  const size = (): void => {
    box = scrollerOf();
    if (bound !== (box ?? win)) {
      bound?.removeEventListener('scroll', follow);
      boxSize.disconnect();
      (bound = box ?? win).addEventListener('scroll', follow, on);
      // The box itself reports that the grid came into the page, or into sight.
      boxSize.observe(tall);
      if (box) boxSize.observe(box);
    }
    inset = parseFloat(win.getComputedStyle(grid).top) || 0;
    bars = barsNow();
    const all = core.headHeight() + core.extent + core.foot * core.rh + bars;
    room = (box ? box.clientHeight : win.innerHeight) - inset;
    tall.style.height = `${all}px`;
    grid.style.height = `${Math.min(all, Math.max(room, core.headHeight() + 3 * core.rh))}px`;
  };
  win.addEventListener('resize', size, on);
  // Focus inside a detail, or a drag at the edge, scrolls the grid itself.
  grid.addEventListener('scroll', () => grid.scrollTop !== given && lead(), on);

  return {
    size,
    lead,
    /** Sizes the grid again after its horizontal scrollbar came or went. */
    check(): void {
      if (grid.clientHeight && barsNow() !== bars) later();
    },
    /** Scrolls the page until row `i` shows, when the grid itself is only partly on the screen. */
    bring(i: number): void {
      const g = grid.getBoundingClientRect();
      if (!g.height) return;
      const inBody = i >= 0 && i < core.derived.rows.length;
      const over = inBody ? core.headHeight() : 0;
      const y = inBody ? g.top + over + core.rowTop(i) - core.rowPos() : i < 0 ? g.top : g.bottom - core.rh;
      const above = y - over - line();
      const below = y + (inBody ? core.rowSize(i) : core.rh) - line() - room;
      if (above < 0) by(above);
      else if (below > 0) by(Math.min(below, above));
    },
    destroy(): void {
      off.abort();
      boxSize.disconnect();
      cancelAnimationFrame(boxed);
      bound?.removeEventListener('scroll', follow);
      tall.remove();
      container.style.height = was;
    },
  };
}
