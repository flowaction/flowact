import { adoptStyle } from '@flowact/dom/internal';
import type { LanguagePack } from '@flowact/locales';
import { inLanguage, LANGUAGE_CLASS, LANGUAGE_CSS, languageIn, mergeTexts, type LanguageState, type SetKey } from '@flowact/locales/internal';
import { afterNextRender, computed, Directive, effect, ElementRef, inject, input, untracked, type Signal } from '@angular/core';

export type { SetKey };

/** Sets the language of a part of the page, popups included: the texts the views and the basic UI write, and the locale of their dates and numbers. */
@Directive({ selector: '[fsLanguage]', host: { class: LANGUAGE_CLASS, '[attr.lang]': 'pack()?.locale ?? null' } })
export class Language {
  /** The texts of the views and the basic UI inside. Without one they stay those of the `fsLanguage` around it, else English. */
  readonly pack = input<LanguageState['pack']>();
  /** The BCP 47 tag dates and numbers inside are written by. Default the pack's own, else the one around it. */
  readonly locale = input<string>();
  private readonly around = inject(Language, { optional: true, skipSelf: true });
  /** What holds inside. */
  readonly current: Signal<LanguageState> = computed(() => languageIn({ pack: this.pack(), locale: this.locale() }, this.around?.current()));

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => adoptStyle(element, LANGUAGE_CSS));
  }
}

/** For the wrappers, where `inject` works: `own` over the set `key` of the language around. */
export function useMessages<K extends SetKey>(key: K | (() => K), own: () => Partial<LanguagePack[K]> | undefined): Signal<Partial<LanguagePack[K]> | undefined> {
  const around = inject(Language, { optional: true });
  return computed(() => mergeTexts(around?.current().pack?.[typeof key === 'function' ? key() : key] as object | undefined, own()) as Partial<LanguagePack[K]> | undefined);
}
/** For the wrappers, where `inject` works: `own`, or the locale of the language around. */
export function useLocale(own: () => string | undefined): Signal<string | undefined> {
  const around = inject(Language, { optional: true });
  return computed(() => own() ?? around?.current().locale);
}
/**
 * For the view wrappers, where `inject` works: `view` with the texts and the locale of the language around where the app
 * gives none. `remake` runs once that language is another.
 */
export function useInLanguage<V extends object>(key: SetKey, view: V, remake: () => void): V {
  const around = inject(Language, { optional: true });
  if (!around) return view;
  effect(() => {
    around.current();
    untracked(remake);
  });
  return inLanguage(around.current, key, view);
}
