import type { Part } from '@flowact/ui/internal';
import type { Component, Snippet } from 'svelte';
import type { HTMLAttributes } from 'svelte/elements';
import PartComponent from './Part.svelte';

type Native = Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & Partial<Record<'href' | 'src' | 'alt' | 'for' | 'colspan' | 'rowspan' | 'scope' | 'type' | 'target' | 'datetime', string | number>>;
/** `as` draws another element. */
export type PartOf<P extends object> = Component<P & Omit<Native, keyof P> & { as?: keyof HTMLElementTagNameMap; children?: Snippet; class?: string }, Record<string, never>, ''>;

/** A Svelte component is a function of its target and its props, on the client and on the server alike. */
export const part =
  <P extends object>(spec: Part<P>): PartOf<P> =>
    ((target: unknown, props: object) => (PartComponent as unknown as (target: unknown, props: object) => unknown)(target, { spec, props })) as unknown as PartOf<P>;
