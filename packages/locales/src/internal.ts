// For the framework packages in this repository, not for apps: any of it may change in any release. Nothing here reads a
// pack by itself, so an app carries only the packs it imports.
import type { LanguagePack, LanguageTexts } from './en.ts';

/** What a `Language` takes, and what it says to its inside. */
export interface LanguageState {
  /** The texts of the views and the basic UI inside. Without one they stay those of the `Language` around it, else English. */
  readonly pack?: LanguageTexts | undefined;
  /** The BCP 47 tag dates and numbers inside are written by. Default the pack's own, else the one around it. */
  readonly locale?: string | undefined;
}
export const LANGUAGE_CLASS = 'fs-direction';
/** The element is there for its `lang` alone, as the one of `Direction` is for its `dir`. */
export const LANGUAGE_CSS = '.fs-direction{display:contents}';
/** The message set a component takes as `messages`. */
export type SetKey = Exclude<keyof LanguagePack, 'locale' | 'plotParts'>;

/** `own` inside `around`: a part that names no pack keeps the one around it. */
export const languageIn = (own: LanguageState, around: LanguageState | undefined): LanguageState => ({
  pack: own.pack ?? around?.pack,
  locale: own.locale ?? own.pack?.locale ?? around?.locale,
});

/** The options a language fills beside `messages`, and the set of each. */
const SETS = { timeEditorMessages: 'timeEditor', gridMessages: 'grid', partMessages: 'plotParts' } as const;
export const FILLED = ['locale', 'messages', ...Object.keys(SETS)];

/** The texts of a set with a component's own over them, key by key; the set itself when it has none, so nothing looks changed. */
export function mergeTexts<T extends object>(texts: T | undefined, own: Partial<T> | undefined): T | undefined {
  if (!texts || !own) return (own as T | undefined) ?? texts;
  // `{ placeholder: undefined }` says nothing, so the pack's text stays.
  const given = Object.entries(own).filter(([, text]) => text !== undefined);
  return given.length ? { ...texts, ...(Object.fromEntries(given) as Partial<T>) } : texts;
}

/** What option `name` of a component is in `language`, where the component itself says `own`. */
export function filled(language: LanguageState, key: SetKey, name: PropertyKey, own: unknown): unknown {
  const { pack, locale } = language;
  if (name === 'locale') return own ?? locale;
  const set = name === 'messages' ? key : Object.hasOwn(SETS, name) ? SETS[name as keyof typeof SETS] : undefined;
  if (!pack || !set) return own;
  if (set !== 'plotParts' || !own) return mergeTexts(pack[set], own as object | undefined);
  const texts = (pack.plotParts ?? {}) as Partial<Record<string, object>>;
  const parts = own as Partial<Record<string, object>>;
  return Object.fromEntries(Object.keys({ ...texts, ...parts }).map((kind) => [kind, mergeTexts(texts[kind], parts[kind])]));
}

/** `props` as `language` fills them, read when asked for, so a reactive object stays one. */
export const inLanguage = <P extends object>(language: () => LanguageState | undefined, key: SetKey | (() => SetKey), props: P): P =>
  new Proxy(props, {
    get(target, name) {
      const own: unknown = Reflect.get(target, name);
      const around = language();
      return around ? filled(around, typeof key === 'function' ? key() : key, name, own) : own;
    },
  });

type Unit = 'day' | 'week' | 'month' | 'quarter' | 'year';
/** How a language names the dates of a filter that moves with the day. Counts are 2 or more but in `ago` and `ahead`. */
export interface RelativeWords {
  /** The unit before, this one, and the next. */
  readonly near: Readonly<Record<Unit, readonly [string, string, string]>>;
  /** So many units up to this one, and from it on. */
  last(count: number, unit: Unit): string;
  next(count: number, unit: Unit): string;
  ago(count: number, unit: Unit): string;
  ahead(count: number, unit: Unit): string;
  /** From one of the above to another. */
  span(from: string, to: string): string;
}
const cased = (text: string, upper: boolean): string => text.charAt(0)[upper ? 'toUpperCase' : 'toLowerCase']() + text.slice(1);

/** The `relativeDates` message of a pack. */
export const relativeText =
  (w: RelativeWords) =>
  (unit: Unit, from: number, to: number): string => {
    const cell = (n: number): string => (n < 0 ? w.ago(-n, unit) : n > 0 ? w.ahead(n, unit) : cased(w.near[unit][1], false));
    if (from === to) return Math.abs(from) < 2 ? w.near[unit][from + 1]! : cased(cell(from), true);
    return to === 0 ? w.last(1 - from, unit) : from === 0 ? w.next(to + 1, unit) : w.span(cell(from), cell(to));
  };
