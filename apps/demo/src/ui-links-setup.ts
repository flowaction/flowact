/** The data the four link pages share: a good address, and script addresses as a person or a model could write them. */
import type { NavigationMenuItem, TreeViewItem } from '@flowact/ui';

export const BAD = 'javascript:window.ran=1';
/** The browser reads each as the same scheme. */
export const HIDDEN = [' JavaScript:window.ran=1', 'java\nscript:window.ran=1', '\u0001javascript:window.ran=1'];
export const ROWS = [{ value: 'good', label: 'Good', href: '#good' }, { value: 'bad', label: 'Bad', href: BAD }, ...HIDDEN.map((href, n) => ({ value: `hidden-${n}`, label: `Hidden ${n}`, href }))];
export const FILES: readonly TreeViewItem[] = ROWS;
export const SITE: readonly NavigationMenuItem[] = [{ value: 'top', label: 'Top', href: BAD }, { value: 'more', label: 'More', links: ROWS }];
