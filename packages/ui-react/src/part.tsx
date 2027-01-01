'use client';

import { useMessages } from '@flowact/react/language';
import type { Attrs } from '@flowact/ui';
import { adoptWith, focusInside, type Part, partAttrs, partRest } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, type ElementType, type Ref, useCallback } from 'react';
import { createElement, takesRef } from './compat.ts';

type Data = { [prop: `data-${string}`]: unknown };
/** The part's own props and those of its element. `as` draws another element or a router's link, and takes the props of that one. */
export interface PartComponent<P extends object, Tag extends keyof React.JSX.IntrinsicElements> {
  <As extends ElementType>(props: P & { as: As } & Omit<ComponentPropsWithRef<As>, keyof P | 'as'> & Data): React.JSX.Element;
  (props: P & { as?: undefined } & Omit<ComponentPropsWithRef<Tag>, keyof P> & Data): React.JSX.Element;
  displayName?: string;
}

/** Hands the element to the kit's rules, or to a function that never changes, and to the app's own ref, without calling either again on a rerender. With `inside`, `ref.current.focus()` goes to the first control in the element. */
export function useAdopt(css: readonly string[] | ((el: Element | null) => void), ref: Ref<never> | undefined, inside = false) {
  return useCallback(
    (el: Element | null) => {
      (typeof css === 'function' ? css : adoptWith(...css))(el);
      if (el && inside) focusInside(el as HTMLElement);
      if (typeof ref === 'function') return (ref as (el: Element | null) => void | (() => void))(el);
      if (ref) (ref as { current: Element | null }).current = el;
      return undefined;
    },
    [css, ref, inside],
  );
}

/** React knows this one attribute of the shared code under another name. */
export const reactAttrs = ({ tabindex, ...attrs }: Attrs): Record<string, unknown> => (tabindex === undefined ? attrs : { ...attrs, tabIndex: Number(tabindex) });

export function part<P extends object, Tag extends keyof React.JSX.IntrinsicElements>(name: string, spec: Part<P>, _tag: Tag): PartComponent<P, Tag> {
  const Component = ({ as, className, ref, ...props }: { as?: ElementType; className?: string; ref?: Ref<never> }) =>
    createElement(as ?? spec.tag, { ...reactAttrs(partAttrs(spec, props as P, useMessages('labels', undefined))), ...partRest(spec, props as P), className: className ? `${spec.class} ${className}` : spec.class, ref: useAdopt(spec.css, ref) });
  Component.displayName = name;
  return takesRef(Component) as unknown as PartComponent<P, Tag>;
}
