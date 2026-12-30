/**
 * `?search`: the page's own search box, in the header toolbar. The grid draws no control and binds no
 * key for a search, so the page owns the input, Enter, and the match count. Added on the grid pages,
 * vanilla and wrapper alike, so the browser test can type into the same box on each.
 */
import type { Grid } from '@flowact/grid';

/** What the box calls on the grid itself, whichever framework holds the `search` prop. */
type Finder = Pick<Grid<never>, 'findNext' | 'getFound'>;

export function searchBox(apply: (text: string | null) => void, finder: () => Finder | null | undefined): void {
  if (!new URLSearchParams(location.search).has('search')) return;
  const group = document.createElement('div');
  group.className = 'demo-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Search');
  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'demo-input';
  input.id = 'search-text';
  input.setAttribute('aria-label', 'Search rows');
  const count = document.createElement('span');
  count.className = 'demo-status';
  count.id = 'search-count';
  input.setAttribute('aria-describedby', count.id);
  /** The grid announces every find itself; this is the same number on screen. */
  const told = (): void => {
    const found = finder()?.getFound() ?? null;
    count.textContent = found ? `${found.at}/${found.count}` : '';
  };
  const button = (label: string, step: 1 | -1): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'demo-btn';
    b.textContent = label;
    b.addEventListener('click', () => {
      finder()?.findNext(step);
      told();
    });
    return b;
  };
  input.addEventListener('input', () => {
    apply(input.value.trim() === '' ? null : input.value);
    told();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    finder()?.findNext(e.shiftKey ? -1 : 1);
    told();
  });
  group.append(input, button('Previous match', -1), button('Next match', 1), count);
  const toolbar = document.querySelector('.demo-head .demo-toolbar');
  if (toolbar) toolbar.append(group);
  else {
    const bar = document.createElement('div');
    bar.className = 'demo-toolbar demo-bar';
    bar.append(group);
    document.body.append(bar);
  }
}
