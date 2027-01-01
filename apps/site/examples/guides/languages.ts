import { createGantt, type GanttOptions } from 'flowact/gantt';
import type { LanguagePack } from 'flowact/locales';

/** The pack of the language an app knows by its tag. Each one is a file of its own, loaded when it is asked for. */
export const packFor = async (tag: string) => (tag === 'ko' ? (await import('flowact/locales/ko')).ko : undefined);

export function planGantt<R>(el: HTMLElement, options: GanttOptions<R>, pack?: LanguagePack) {
  return createGantt(el, pack ? { ...options, locale: pack.locale, messages: pack.gantt, gridMessages: pack.grid, timeEditorMessages: pack.timeEditor } : options);
}
