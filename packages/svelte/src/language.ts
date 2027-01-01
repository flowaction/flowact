import { inLanguage, languageIn, mergeTexts, type LanguageState, type SetKey } from '@flowact/locales/internal';
import type { LanguagePack } from '@flowact/locales';
import { getContext, setContext, type Snippet } from 'svelte';
import type { HTMLAttributes } from 'svelte/elements';

export type { SetKey };

export interface LanguageProps extends LanguageState, Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly children?: Snippet;
}

const KEY = Symbol('fs-language');
const around = (): (() => LanguageState) | undefined => getContext(KEY);

/** For `Language`: what is inside reads `own`, and what is around where it says none. */
export function shareLanguage(own: () => LanguageState): void {
  const outer = around();
  setContext(KEY, () => languageIn(own(), outer?.()));
}
/** For the wrappers: a view's props with the texts and the locale of the language around where the app gives none. */
export function useInLanguage<P extends object>(key: SetKey | (() => SetKey), props: () => P): P {
  const language = around();
  return language ? inLanguage(language, key, props()) : props();
}
/** For the wrappers: what gives `own` over the set `key` of the language around. */
export function useMessages<K extends SetKey>(key: K, own: () => Partial<LanguagePack[K]> | undefined): () => Partial<LanguagePack[K]> | undefined {
  const language = around();
  return () => mergeTexts(language?.().pack?.[key], own()) as Partial<LanguagePack[K]> | undefined;
}
/** For the wrappers: what gives `own`, or the locale of the language around. */
export function useLocale(own: () => string | undefined): () => string | undefined {
  const language = around();
  return () => own() ?? language?.().locale;
}
