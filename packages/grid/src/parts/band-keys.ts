/** The keys and the tab stop of header bands that take the focus: for the bands of `gridBands`, and those of a pivot. */
import type { CellFocus } from '@flowact/virtual';
import type { Core } from '../grid.ts';

/** `own` is the keys of one band, the one at `index` in band row `k`: true when it took the key. */
export function bandKeys<R>(core: Core<R>, own: (k: number, index: number, e: KeyboardEvent) => boolean) {
  /** The index of the named band over the column of `f` in the band row of `f`, -1 for none. */
  const find = (f: CellFocus = core.focus): number => core.placed[f.row + core.top]?.findIndex((b) => b.label !== '' && b.from <= f.col && f.col < b.to) ?? -1;
  return {
    find,
    /** Gives the band under the focus the grid's tab stop. */
    mark(): void {
      const at = find();
      core.bandCells.forEach((cells, k) => {
        for (const [i, c] of cells) if (c.hasAttribute('tabindex')) c.tabIndex = k === core.focus.row + core.top && i === at ? 0 : -1;
      });
    },
    /** The keys of a band, and ArrowUp from the column header under it. */
    key(e: KeyboardEvent): boolean {
      const { row, col } = core.focus;
      const rows = core.placed.length;
      const k = row + core.top;
      if (k > rows || rows === 0) return false;
      const held = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
      /** The band row nearest to `from` in the direction `by` that has a band over this column. */
      const near = (from: number, by: -1 | 1): number => {
        let at = from;
        while (at >= 0 && at < rows && find({ row: at - core.top, col }) < 0) at += by;
        return at;
      };
      const go = (at: number, to = col): void => core.setFocus({ row: at - core.top, col: to }, true);
      if (k === rows) {
        const up = !held && e.key === 'ArrowUp' ? near(rows - 1, -1) : -1;
        if (up < 0) return false;
        go(up);
      } else {
        const index = find();
        if (index < 0) return false;
        if (!own(k, index, e)) {
          const key = core.arrow(e.key);
          const across = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
          if (held) return false;
          else if (e.key === 'ArrowUp') {
            const up = near(k - 1, -1);
            if (up >= 0) go(up);
          } else if (e.key === 'ArrowDown') go(near(k + 1, 1));
          else if (across || key === 'Home' || key === 'End') {
            const bands = core.placed[k]!.filter((b) => b.label !== '');
            const at = across ? bands.indexOf(core.placed[k]![index]!) + across : key === 'Home' ? 0 : bands.length - 1;
            if (bands[at]) go(k, bands[at].from);
          } else return false;
        }
      }
      e.preventDefault();
      return true;
    },
  };
}
