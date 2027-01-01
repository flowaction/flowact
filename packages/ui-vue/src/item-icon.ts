import { adoptWith, mountSvg } from '@flowact/ui/internal';
import { type Component, getCurrentInstance, h, onBeforeMount, onMounted, type VNode } from 'vue';

/** SVG path data or trusted markup as text, or an icon component. */
export type IconSource = string | Component;

/** The icon of a data item. */
export const itemIcon = (icon: IconSource | undefined): VNode | null =>
  icon === undefined ? null : typeof icon === 'string' ? h('span', { class: 'fs-icon fs-icon-slot', 'aria-hidden': 'true', ref: ref(mountSvg(icon)) }) : h('span', { class: 'fs-icon fs-icon-slot', 'aria-hidden': 'true' }, h(icon));

/** One of the kit's mount functions as a template ref. */
export const ref =
  (mount: (el: Element | null) => void) =>
  (el: unknown): void =>
    mount(el as Element | null);

/** Adopts the rules where the component was mounted. */
export function useStyle(css: readonly string[]): void {
  const instance = getCurrentInstance();
  // Before anything is measured: a data view reads its size once it is mounted, and a button without its rules by then
  // fades into its colors. Once mounted it may turn out to stand in a shadow root.
  onBeforeMount(() => adoptWith(...css)(document.documentElement));
  onMounted(() => adoptWith(...css)(instance?.proxy?.$el as Element | null));
}

/** A boolean that may stay unsaid, so the component can keep the value itself. */
export const maybe = { type: Boolean, default: undefined };
