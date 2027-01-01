import { adoptStyle } from '@flowact/dom/internal';
import { LANGUAGE_CLASS, LANGUAGE_CSS, languageIn, type LanguageState } from '@flowact/locales/internal';
import { afterNextRender, computed, Directive, ElementRef, inject, input, type Signal } from '@angular/core';
import { LANGUAGE } from './in-language.ts';

/** Sets the language of a part of the page, popups included: the texts the views and the basic UI write, and the locale of their dates and numbers. */
@Directive({ selector: '[fsLanguage]', providers: [{ provide: LANGUAGE, useFactory: () => inject(Language).current }], host: { class: LANGUAGE_CLASS, '[attr.lang]': 'pack()?.locale ?? null' } })
export class Language {
  /** The texts of the views and the basic UI inside. Without one they stay those of the `fsLanguage` around it, else English. */
  readonly pack = input<LanguageState['pack']>();
  /** The BCP 47 tag dates and numbers inside are written by. Default the pack's own, else the one around it. */
  readonly locale = input<string>();
  private readonly around = inject(LANGUAGE, { optional: true, skipSelf: true });
  /** What holds inside. */
  readonly current: Signal<LanguageState> = computed(() => languageIn({ pack: this.pack(), locale: this.locale() }, this.around?.()));

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => adoptStyle(element, LANGUAGE_CSS));
  }
}
