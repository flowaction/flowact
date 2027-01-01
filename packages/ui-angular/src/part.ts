import { useMessages } from '@flowact/angular/in-language';
import type { Attrs } from '@flowact/ui';
import { adoptWith, partAttrs, type Part } from '@flowact/ui/internal';
import { isPlatformBrowser } from '@angular/common';
import { afterNextRender, effect, ElementRef, HostAttributeToken, inject, PLATFORM_ID, Renderer2 } from '@angular/core';

/** Puts attributes that change on the host element and takes off what they stop saying. Runs in a constructor. */
export function drawAttrs(attrs: () => Attrs): HTMLElement {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const renderer = inject(Renderer2);
  // What the app writes on its own element stays, as `scope="row"` on a head of a row.
  const theirs = new Set(['scope', 'role'].filter((name) => inject(new HostAttributeToken(name), { optional: true }) !== null));
  let last: Attrs = {};
  effect(() => {
    const next = attrs();
    for (const name of new Set([...Object.keys(last), ...Object.keys(next)])) {
      const value = next[name];
      if (value === last[name] || theirs.has(name)) continue;
      if (value === undefined) renderer.removeAttribute(element, name);
      else renderer.setAttribute(element, name, value === true ? '' : value);
    }
    last = next;
  });
  return element;
}

/**
 * Gives the page the rules of `element` before anything beside it is measured: a data view reads its size as soon as its
 * view is made, and a button without its rules by then fades into its colors. Runs in a constructor.
 */
export function adopts(element: HTMLElement, adopt: (element: Element) => void): void {
  if (isPlatformBrowser(inject(PLATFORM_ID))) effect(() => adopt(element));
  afterNextRender(() => adopt(element)); // it may stand in a shadow root only now
}

/** What every generated part directive does: the class, the attributes and the rules of its row in the table. */
export function drawPart<P extends object>(spec: Part<P>, props: () => P): void {
  const words = useMessages('labels', () => undefined);
  const element = drawAttrs(() => partAttrs(spec, props(), words()));
  const renderer = inject(Renderer2);
  for (const one of spec.class.split(' ')) renderer.addClass(element, one);
  adopts(element, adoptWith(...spec.css));
}

/** An attribute without a value, `<div fsStack wrap>`, means true. */
export const flag = (value: boolean | '' | undefined): boolean => value === '' || value === true;

/** Leaves out the inputs nobody set, as exactOptionalPropertyTypes asks. */
export const given = <T extends object>(props: T): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
