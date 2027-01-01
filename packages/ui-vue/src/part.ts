import { adoptWith, partAttrs, partRest, type Part } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { type Component, type FunctionalComponent, h, type HTMLAttributes, mergeProps } from 'vue';

/** `as` draws another element or a router's link. Attributes and listeners reach the element as they are. */
export type PartComponent<P extends object> = FunctionalComponent<P & { as?: string | Component } & HTMLAttributes & Partial<Record<`data-${string}` | 'href' | 'src' | 'alt' | 'for' | 'colspan' | 'rowspan' | 'scope' | 'type' | 'target' | 'datetime', unknown>>>;

export function part<P extends object>(name: string, spec: Part<P>): PartComponent<P> {
  const adopt = (el: unknown) => adoptWith(...spec.css)(((el as { $el?: Element } | null)?.$el ?? el) as Element | null);
  const component: FunctionalComponent<{ as?: string | Component }> = (_, { attrs, slots }) => {
    const { as, ...props } = attrs as { as?: string | Component };
    const data = mergeProps({ class: spec.class }, partAttrs(spec, props as P, useMessages('labels', undefined)), partRest(spec, props as P), { ref: adopt as never });
    return typeof as === 'object' ? h(as, data, slots as never) : h(as ?? spec.tag, data, slots['default']?.());
  };
  component.displayName = `Fs${name}`;
  // No declared props: everything arrives in `attrs`, and the part sorts out what is its own.
  component.inheritAttrs = false;
  return component as unknown as PartComponent<P>;
}
