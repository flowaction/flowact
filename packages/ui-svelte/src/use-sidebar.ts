import type { SidebarState } from '@flowact/ui';
import { getContext } from 'svelte';

export interface SidebarAround {
  readonly side: 'start' | 'end';
  readonly state: SidebarState;
  readonly label: string;
  readonly controls: string;
  toggle: () => void;
  outer: SidebarAround | undefined;
}
export const SIDEBAR = Symbol('fs-sidebar');

/** Whether the Sidebar around this shows whole, and whether it opens over the page. Read `state` where it is used. */
export function useSidebar(): { readonly state: SidebarState; toggle: () => void } {
  return getContext<SidebarAround | undefined>(SIDEBAR) ?? { state: { open: true, narrow: false }, toggle: () => {} };
}
