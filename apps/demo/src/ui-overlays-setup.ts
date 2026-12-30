/** What the four overlay pages of the basic UI kit share: names, texts, menu entries and the work a confirmation waits for. */
import { line } from '@flowact/theme/icons/line';
import type { DialogProps, MenuEntry, OpenChangeDetails, SheetProps } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export { change, mountPage } from './ui-basics-setup.ts';

const icon = (name: keyof typeof line.icons): string => line.icons[name] ?? '';

export const LONG = Array.from({ length: 24 }, (_, index) => `${index + 1}. The title and the buttons stay in place while these lines scroll.`);

type Plain<P> = Pick<P, Extract<keyof P, keyof DialogProps | 'side'>> & { name: string; long?: boolean };
/** Every plain option of a Dialog, by the name of the button that opens it. */
export const DIALOGS: readonly Plain<DialogProps>[] = [
  { name: 'Small', title: 'Small dialog', size: 'sm' },
  { name: 'Large and long', title: 'Terms', description: 'Read them to the end.', size: 'lg', long: true, initialFocus: 'content' },
  { name: 'Full', title: 'Full dialog', size: 'full', long: true },
  { name: 'Strict', title: 'Only its button closes it', closeButton: false, closeOnOutsidePress: false },
  { name: 'Beside the page', title: 'Notes', modal: false },
  { name: 'Focus', title: 'Hidden title', hideTitle: true, initialFocus: '#second', finalFocus: '#elsewhere', messages: { close: 'Fermer' } },
];

export const SHEETS: readonly Plain<SheetProps>[] = [
  { name: 'Start sheet', title: 'Filters', side: 'start', size: 'sm' },
  { name: 'End sheet', title: 'Details', description: 'The side it opens on unless said.', long: true },
  { name: 'Top sheet', title: 'Search', side: 'top', size: 'lg' },
  { name: 'Bottom sheet', title: 'Choose a file', side: 'bottom', closeOnOutsidePress: false },
  { name: 'Full sheet', title: 'Everything', side: 'end', size: 'full' },
];

/** What opened or closed a window, in the words of the kit. */
export const why = (open: boolean, { reason }: OpenChangeDetails): void => change('why', `${open} ${reason}`);

let tries = 0;
/** Fails the first time, so a page can show what stays open. */
export const remove = (): Promise<void> =>
  new Promise((done, fail) =>
    setTimeout(() => {
      change('remove', tries === 0 ? 'failed' : 'done');
      if (tries++ === 0) fail(new Error('No connection'));
      else done();
    }, 400),
  );

export const TRASH = icon('trash');
export const PLUS = icon('plus');

/** One of every kind of row. The page owns `status` and `position`. */
export const entries = (page: { status: boolean; setStatus: (on: boolean) => void; position: string; setPosition: (value: string) => void }): readonly MenuEntry[] => [
  {
    type: 'group',
    label: 'File',
    items: [
      { label: 'Rename', icon: icon('pencil'), shortcut: 'mod+r', onSelect: () => change('rename', 'own') },
      { label: 'Download', icon: icon('download'), shortcut: 'mod+shift+d', value: 'download' },
      { label: 'Locked', disabled: true },
      { label: 'Old docs', href: '#old', disabled: true },
      { label: 'Open the docs', icon: icon('link'), href: '#docs' },
      { label: 'Count', closeOnSelect: false },
    ],
  },
  { type: 'separator' },
  {
    type: 'submenu',
    label: 'Move to',
    icon: icon('arrow-up'),
    items: [{ label: 'Archive' }, { label: 'Backlog' }, { type: 'submenu', label: 'Team', items: [{ label: 'Design' }, { label: 'Research' }] }],
  },
  { type: 'separator' },
  { type: 'checkbox', label: 'Status bar', checked: page.status, onCheckedChange: page.setStatus },
  { type: 'checkbox', label: 'Minimap', defaultChecked: true, onCheckedChange: (on) => change('minimap', String(on)) },
  { type: 'separator' },
  { type: 'radio', label: 'Panel position', value: page.position, onChange: page.setPosition, options: [{ value: 'bottom', label: 'Bottom' }, { value: 'right', label: 'Right' }, { value: 'hidden', label: 'Hidden', disabled: true }] },
  { type: 'separator' },
  { label: 'Delete', icon: TRASH, tone: 'danger', shortcut: 'backspace' },
];
