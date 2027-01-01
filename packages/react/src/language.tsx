'use client';

import { adoptStyle } from '@flowact/dom/internal';
import { FILLED, filled, LANGUAGE_CLASS, LANGUAGE_CSS, languageIn, mergeTexts, type LanguageState, type SetKey } from '@flowact/locales/internal';
import { createContext, useContext, useMemo, type ComponentPropsWithoutRef, type ReactNode } from 'react';

export type { SetKey };

const Context = createContext<LanguageState | undefined>(undefined);
const adopt = (el: HTMLElement | null): void => {
  if (el) adoptStyle(el, LANGUAGE_CSS);
};

export interface LanguageProps extends LanguageState, Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  readonly children?: ReactNode;
}

/** Sets the language of a part of the page, popups included: the texts the views and the basic UI write, and the locale of their dates and numbers. */
export function Language({ pack, locale, className, children, ...rest }: LanguageProps): ReactNode {
  const around = useContext(Context);
  const state = useMemo(() => languageIn({ pack, locale }, around), [pack, locale, around]);
  return (
    <div lang={pack?.locale} {...rest} className={className ? `${LANGUAGE_CLASS} ${className}` : LANGUAGE_CLASS} ref={adopt}>
      <Context.Provider value={state}>{children}</Context.Provider>
    </div>
  );
}

/** For the wrappers: `own` over the set `key` of the language around. */
export function useMessages<K extends SetKey>(key: K, own: Partial<NonNullable<LanguageState['pack']>[K]> | undefined) {
  return mergeTexts(useContext(Context)?.pack?.[key], own as object | undefined) as typeof own;
}
/** For the wrappers: `own`, or the locale of the language around. */
export function useLocale(own: string | undefined): string | undefined {
  const around = useContext(Context)?.locale;
  return own ?? around;
}
/** For the wrappers: a view's props with the texts and the locale of the language around where the app gives none. */
export function useInLanguage<P extends object>(key: SetKey, props: P): P {
  const around = useContext(Context);
  if (!around) return props;
  const out = { ...props } as Record<string, unknown>;
  for (const name of FILLED) {
    const value = filled(around, key, name, out[name]);
    if (value !== undefined) out[name] = value;
  }
  return out as P;
}
