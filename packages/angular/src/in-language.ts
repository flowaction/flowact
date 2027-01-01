import type { LanguagePack } from '@flowact/locales';
import { inLanguage, mergeTexts, type LanguageState, type SetKey } from '@flowact/locales/internal';
import { computed, effect, inject, InjectionToken, untracked, type Signal } from '@angular/core';

export type { SetKey };

/** The language around, in a file without the directive, so an app that draws no `fsLanguage` does not carry it. */
export const LANGUAGE = /* @__PURE__ */ new InjectionToken<Signal<LanguageState>>('fs-language');

/** For the wrappers, where `inject` works: `own` over the set `key` of the language around. */
export function useMessages<K extends SetKey>(key: K | (() => K), own: () => Partial<LanguagePack[K]> | undefined): Signal<Partial<LanguagePack[K]> | undefined> {
  const around = inject(LANGUAGE, { optional: true });
  return computed(() => mergeTexts(around?.().pack?.[typeof key === 'function' ? key() : key] as object | undefined, own()) as Partial<LanguagePack[K]> | undefined);
}
/** For the wrappers, where `inject` works: `own`, or the locale of the language around. */
export function useLocale(own: () => string | undefined): Signal<string | undefined> {
  const around = inject(LANGUAGE, { optional: true });
  return computed(() => own() ?? around?.().locale);
}
/**
 * For the view wrappers, where `inject` works: `view` with the texts and the locale of the language around where the app
 * gives none. `remake` runs once that language is another.
 */
export function useInLanguage<V extends object>(key: SetKey, view: V, remake: () => void): V {
  const around = inject(LANGUAGE, { optional: true });
  if (!around) return view;
  effect(() => {
    around();
    untracked(remake);
  });
  return inLanguage(around, key, view);
}
