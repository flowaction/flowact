/** What the four shell pages of the basic UI kit share: every entry, option and text. A page only draws them. */
import { line } from '@flowact/theme/icons/line';
import type { CommandEntry, CommandProps, DrawerProps, MenuEntry, MenubarMenu, NavigationMenuItem, ScrollAreaProps, SidebarEntry, SidebarProps, ToolbarProps } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export { change, mountPage } from './ui-basics-setup.ts';

export const icon = (name: keyof typeof line.icons): string => line.icons[name] ?? '';
export const LONG = Array.from({ length: 24 }, (_, index) => `${index + 1}. A line that is long enough to scroll past the edge of a box that is narrow.`);

/** The pages stay where they are: a press writes the value and keeps the address. */
export const navigated =
  (name: string, set?: (value: string) => void) =>
  (value: string, event: Event): void => {
    event.preventDefault();
    set?.(value);
    change(name, value);
  };

const more: readonly MenuEntry[] = [{ label: 'Rename', icon: icon('pencil') }, { label: 'Delete', icon: icon('trash'), tone: 'danger', onSelect: () => change('row', 'delete') }];
export const SIDEBAR: readonly SidebarEntry[] = [
  { value: 'home', label: 'Home', icon: icon('calendar'), href: '#home' },
  { value: 'inbox', label: 'Inbox', icon: icon('info'), href: '#inbox', badge: 12 },
  { value: 'search', label: 'Search', icon: icon('search'), onSelect: () => change('search', 'pressed') },
  {
    type: 'group',
    label: 'Workspace',
    action: { label: 'Add a page', icon: icon('plus'), onPress: () => change('group', 'add') },
    items: [
      {
        value: 'files',
        label: 'Files',
        icon: icon('filter'),
        href: '#files',
        action: { label: 'Actions for Files', items: more, quiet: true },
        items: [
          { value: 'recent', label: 'Recent', href: '#recent' },
          { value: 'shared', label: 'Shared', href: '#shared', items: [{ value: 'by-me', label: 'By me', href: '#by-me' }, { value: 'with-me', label: 'With me', href: '#with-me', badge: 3 }] },
        ],
      },
      { value: 'settings', label: 'Settings', icon: icon('settings'), items: [{ value: 'general', label: 'General', href: '#general' }, { value: 'members', label: 'Members', href: '#members' }] },
      { value: 'billing', label: 'Billing', href: '#billing', disabled: true },
    ],
  },
  { type: 'separator' },
  { type: 'group', label: 'Archive', collapsible: true, defaultExpanded: false, items: [{ value: 'old', label: 'Old files', icon: icon('download'), href: '#old' }] },
];
const FEW: readonly SidebarEntry[] = [
  { value: 'one', label: 'Outline', icon: icon('filter'), href: '#one' },
  { value: 'two', label: 'Comments', icon: icon('pencil'), href: '#two', badge: 'new' },
];
/** The looks besides the first one, in small boxes that never become a sheet. */
export const SIDEBARS: readonly SidebarProps[] = [
  { items: FEW, label: 'Floating', value: 'one', variant: 'floating', collapse: 'hide', sheetBelow: 0, shortcut: 'mod+shift+f' },
  { items: FEW, label: 'Inset', value: 'two', variant: 'inset', defaultOpen: false, sheetBelow: 0, shortcut: false },
  { items: FEW, label: 'Loading', loading: true, collapse: 'none', width: 200, sheetBelow: 0 },
];
/** A sidebar the app holds: it takes what was asked for only when `Apply` is pressed. */
export const OWNED: SidebarProps = {
  items: [
    { value: 'board', label: 'Board', icon: icon('filter'), href: '#board' },
    { value: 'team', label: 'Team', icon: icon('settings'), items: [{ value: 'people', label: 'People', href: '#people' }] },
  ],
  label: 'Owned',
  collapse: 'hide',
  sheetBelow: 0,
  shortcut: false,
  resizable: true,
};
export type Held = Required<Pick<SidebarProps, 'open' | 'width' | 'expanded'>>;
export const HELD: Held = { open: true, width: 220, expanded: {} };
let wanted: Partial<Held> = {};
export const ask = (part: Partial<Held>): void => {
  wanted = { ...wanted, ...part };
  change('asked', JSON.stringify(part));
};
export const asked = (): Partial<Held> => wanted;

export const DETAILS: SidebarProps = { items: FEW, label: 'Details', side: 'end', collapse: 'hide', defaultOpen: false, defaultWidth: 200, resizable: true, minWidth: 160, maxWidth: 320, messages: { toggle: 'Toggle details' } };

const wait = () => new Promise<void>((done) => setTimeout(done, 1500));
export const COMMANDS: readonly CommandEntry[] = [
  {
    type: 'group',
    label: 'Suggestions',
    items: [
      { value: 'new', label: 'New file', icon: icon('plus'), shortcut: 'mod+shift+n', keywords: ['create', 'add'] },
      { value: 'download', label: 'Download', icon: icon('download'), description: 'Everything as one archive', onSelect: wait },
      { value: 'docs', label: 'Open the docs', icon: icon('link'), href: '#docs' },
      { value: 'locked', label: 'Locked', disabled: true },
    ],
  },
  { type: 'separator' },
  {
    type: 'group',
    label: 'Settings',
    items: [
      {
        value: 'theme',
        label: 'Change theme',
        icon: icon('pencil'),
        items: [
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'accent', label: 'Accent', items: [{ value: 'blue', label: 'Blue' }, { value: 'plum', label: 'Plum' }] },
        ],
      },
      { value: 'profile', label: 'Profile' },
    ],
  },
];
export const STATES: readonly CommandProps[] = [
  { items: [], label: 'Loading commands', status: 'loading' },
  { items: [], label: 'Failed commands', status: 'error', messages: { error: 'Try again later' } },
  { items: COMMANDS, emptyItems: [{ value: 'recent', label: 'Recent file' }], label: 'Recent commands', filter: 'contains', loop: false, messages: { empty: 'Nothing like that', placeholder: 'Find' } },
];

/** A list that grows by 20 each time its end is reached, up to 60. */
export const endless = (count: number): readonly CommandEntry[] => Array.from({ length: count }, (_, index) => ({ value: `row-${index + 1}`, label: `Row ${index + 1}` }));
export const grown = (count: number): number => {
  change('more', String(count));
  return Math.min(count + 20, 60);
};

export const menus = (page: { ruler: boolean; setRuler: (on: boolean) => void; zoom: string; setZoom: (value: string) => void }): readonly MenubarMenu[] => [
  {
    label: 'File',
    items: [
      { label: 'New', icon: icon('plus'), shortcut: 'mod+n' },
      { label: 'Open the docs', href: '#docs' },
      { type: 'separator' },
      { type: 'submenu', label: 'Export', items: [{ label: 'PDF' }, { label: 'PNG' }] },
      { label: 'Delete', tone: 'danger' },
    ],
  },
  {
    label: 'View',
    items: [
      { type: 'checkbox', label: 'Ruler', checked: page.ruler, onCheckedChange: page.setRuler },
      { type: 'radio', label: 'Zoom', value: page.zoom, onChange: page.setZoom, options: [{ value: 'fit', label: 'Fit' }, { value: 'full', label: '100%' }] },
    ],
  },
  { label: 'Help', disabled: true, items: [] },
];

export const NAVIGATION: readonly NavigationMenuItem[] = [
  { label: 'Overview', href: '#overview' },
  {
    label: 'Products',
    columns: 2,
    links: [
      { label: 'Gantt', href: '#gantt', icon: icon('filter'), description: 'Plans on a time axis' },
      { label: 'Grid', href: '#grid', icon: icon('download'), description: 'Rows and columns to edit' },
      { label: 'Kanban', href: '#kanban', icon: icon('link'), description: 'Cards in columns' },
      { label: 'Scheduler', href: '#scheduler', icon: icon('plus'), description: 'Resources by the hour' },
    ],
  },
  { label: 'Resources', panel: true },
  { label: 'Docs', href: '#docs', links: [{ label: 'Guides', href: '#guides' }, { label: 'Reference', href: '#reference' }] },
  { label: 'Later', disabled: true },
];

type Plain<P> = Pick<P, Exclude<keyof P, 'snapPoint' | 'onSnapPointChange' | 'open' | 'onOpenChange'>> & { name: string; long?: boolean };
export const DRAWERS: readonly Plain<DrawerProps>[] = [
  { name: 'Drawer', title: 'Move goal', description: 'Drag it down to close it.', closeButton: true },
  { name: 'Snap points', title: 'Places', snapPoints: ['200px', 0.6, 1], defaultSnapPoint: '200px', long: true },
  { name: 'Over a live page', title: 'Player', snapPoints: ['160px', 1], modalAbove: '160px', long: true, closeOnOutsidePress: false },
  { name: 'Start drawer', title: 'Pages', side: 'start', size: 'sm' },
  { name: 'End drawer', title: 'Details', side: 'end', long: true, handle: false },
  { name: 'Top drawer', title: 'Hidden title', hideTitle: true, side: 'top' },
  { name: 'Kept drawer', title: 'Only its button closes it', dismissible: false, onDismissAttempt: () => change('drawer', 'kept') },
];

export const AREAS: readonly (ScrollAreaProps & { label: string })[] = [
  { label: 'Under the pointer', fade: true },
  { label: 'Both ways', axis: 'both', scrollbars: 'always', fade: true },
  { label: 'Sideways', axis: 'horizontal', scrollbars: 'auto' },
  { label: 'From the end', scrollbars: 'scroll', hideDelay: 1500, stickToEnd: true },
  { label: 'Native', axis: 'both', scrollbars: 'native' },
];

export const TOOLBARS: readonly ToolbarProps[] = [
  { label: 'Formatting' },
  { label: 'Plain', variant: 'plain', loop: false },
  { label: 'Off', disabled: true },
  { label: 'Upright', orientation: 'vertical' },
];
export const ALIGN = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];
