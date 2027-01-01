/** Cut, and copying from a button of the app's own (`GridOptions.clipboard`, `Grid.copy`). */
import type { Copied, Core } from '../grid.ts';
import { toHtml, toTsv } from '../selection.ts';
import { clearCells } from './ranges.ts';

export interface GridClipboard {
  /** Puts the headers of the copied columns above the cells. Default false. */
  readonly headers?: boolean;
  /**
   * Ctrl/Cmd+X copies and then clears the cells, as one undo step. A cell that Delete would leave alone, one whose
   * column has no `set` or that `editable` refuses, is copied and keeps its value. Default false.
   */
  readonly cut?: boolean;
}

export function gridClipboard<R>(core: Core<R>) {
  const { doc, options, announce, msgs, copied, copyEvent } = core;
  const clear = (block: Copied<R>): void =>
    void clearCells(core, block.rows, block.cols, (cells, rejected) => announce(msgs.cut(cells, rejected)));
  const onCut = (e: ClipboardEvent): void => {
    const block = copyEvent(e);
    if (block) clear(block);
  };
  if (options.clipboard?.cut) doc.addEventListener('cut', onCut);
  return {
    async copy({ headers = options.clipboard?.headers, cut }: GridClipboard = {}): Promise<boolean> {
      const block = copied(headers);
      if (!block) return false;
      const { navigator, ClipboardItem } = doc.defaultView as Window & typeof globalThis;
      const blob = (type: string, text: string): Blob => new Blob([text], { type });
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob('text/plain', toTsv(block.cells)), 'text/html': blob('text/html', toHtml(block.cells)) })]);
      } catch {
        // The browser refused: no cell is cleared that is nowhere else.
        return false;
      }
      if (core.destroyed) return true;
      announce(msgs.copied(block.rows.length, block.cols.length));
      if (cut) clear(block);
      return true;
    },
    destroy: (): void => doc.removeEventListener('cut', onCut),
  };
}
