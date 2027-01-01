import { createGrid, type ColumnDef, type GridSource } from 'flowact/grid';
import { ko } from 'flowact/locales/ko';

/** The pack of the language an app knows by its tag. Each one is a file of its own, loaded when it is asked for. */
export const packFor = async (tag: string) => (tag === 'ko' ? (await import('flowact/locales/ko')).ko : undefined);

export function itemGrid<R>(el: HTMLElement, source: GridSource<R>, columns: readonly ColumnDef<R>[]) {
  return createGrid(el, { source, columns, locale: ko.locale, messages: ko.grid, timeEditorMessages: ko.timeEditor });
}
