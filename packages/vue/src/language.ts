import { adoptStyle } from '@flowact/dom/internal';
import { inLanguage, LANGUAGE_CLASS, LANGUAGE_CSS, languageIn, mergeTexts, type LanguageState, type SetKey } from '@flowact/locales/internal';
import { computed, defineComponent, h, inject, provide, type ComputedRef, type InjectionKey, type PropType } from 'vue';

export type { SetKey };

const KEY: InjectionKey<ComputedRef<LanguageState>> = Symbol('fs-language');
const adopt = (el: unknown): void => {
  if (el) adoptStyle(el as Element, LANGUAGE_CSS);
};

/** Sets the language of a part of the page, popups included: the texts the views and the basic UI write, and the locale of their dates and numbers. */
export const Language = /* @__PURE__ */ defineComponent({
  name: 'FsLanguage',
  props: {
    /** The texts of the views and the basic UI inside. Without one they stay those of the `Language` around it, else English. */
    pack: { type: Object as PropType<LanguageState['pack']> },
    /** The BCP 47 tag dates and numbers inside are written by. Default the pack's own, else the one around it. */
    locale: { type: String },
  },
  setup(props, { slots }) {
    const around = inject(KEY, undefined);
    provide(KEY, computed(() => languageIn(props, around?.value)));
    return () => h('div', { lang: props.pack?.locale, class: LANGUAGE_CLASS, ref: adopt }, slots['default']?.());
  },
});

/** For the wrappers, in `setup`: the props with the texts and the locale of the language around where the app gives none. */
export function useInLanguage<P extends object>(key: SetKey | (() => SetKey), props: P): P {
  const around = inject(KEY, undefined);
  return around ? inLanguage(() => around.value, key, props) : props;
}
/** For the wrappers, in `setup` or a render function: `own` over the set `key` of the language around. */
export function useMessages<K extends SetKey>(key: K, own: Partial<NonNullable<LanguageState['pack']>[K]> | undefined) {
  return mergeTexts(inject(KEY, undefined)?.value.pack?.[key], own as object | undefined) as typeof own;
}
