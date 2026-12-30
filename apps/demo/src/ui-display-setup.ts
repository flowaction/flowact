/** What the four pages of the display components share: the items and texts, so each page draws the same thing. */
import type { StepItem, TreeViewItem } from '@flowact/ui';

export const SLIDES = ['Dunes', 'Forest', 'Glacier', 'Canyon', 'Meadow', 'Harbor'] as const;
export const PER_VIEW = { base: 1, sm: 2, md: 3 } as const;
export const slideName = (item: string): string => `Photo of ${item}`;
export const FRENCH_SLIDES = { carousel: 'carrousel', slide: 'image', position: (n: number, all: number) => `${n} sur ${all}`, previous: 'Avant', next: 'Suivant', pages: 'Pages', page: (n: number) => `Page numéro ${n}` } as const;

export const STAR = 'M12 4l2.5 5.2l5.5 .8l-4 4l1 5.7l-5 -2.7l-5 2.7l1 -5.7l-4 -4l5.5 -.8z';
export const FOLDER = 'M4 6h5l2 2h9v11H4z';
export const FILE = 'M6 3h8l4 4v14H6z';
export const TAGS = ['Design', 'Research', 'Backend', 'Mobile'] as const;

export const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 32 18"><path fill="#7fb2e5" d="M0 0h32v18H0z"/><circle cx="25" cy="5" r="2.5" fill="#fff3b0"/><path fill="#2f6b4f" d="M0 18l9 -10l7 7l5 -5l11 8z"/></svg>')}`;
export const BROKEN = '/missing-picture.png';

export const FILES: readonly TreeViewItem[] = [
  {
    value: 'src',
    label: 'src',
    icon: FOLDER,
    children: [
      { value: 'app', label: 'app.ts', icon: FILE },
      { value: 'parts', label: 'parts', icon: FOLDER, children: [{ value: 'button', label: 'button.ts', icon: FILE }, { value: 'card', label: 'card.ts', icon: FILE }] },
      { value: 'secret', label: 'secret.ts', icon: FILE, disabled: true },
    ],
  },
  { value: 'docs', label: 'docs', icon: FOLDER, children: [{ value: 'guide', label: 'guide.md', icon: FILE }] },
  { value: 'readme', label: 'readme.md', icon: FILE },
];
export const PAGES: readonly TreeViewItem[] = [
  { value: 'start', label: 'Getting started', children: [{ value: 'install', label: 'Install', href: '#install' }, { value: 'theme', label: 'Theme', href: '#theme' }] },
  { value: 'news', label: 'News', href: '#news' },
  { value: 'old', label: 'Old pages', href: '#old', disabled: true },
];
/** Branches whose children come when they open. `Archive` fails the first time. */
export const REMOTE: readonly TreeViewItem[] = [
  { value: 'users', label: 'Users', children: [] },
  { value: 'archive', label: 'Archive', children: [] },
];
let failed = false;
export async function fetchChildren(value: string): Promise<TreeViewItem[]> {
  await new Promise((done) => setTimeout(done, 300));
  if (value === 'archive' && !failed) {
    failed = true;
    throw new Error('offline');
  }
  return [1, 2, 3].map((n) => ({ value: `${value}-${n}`, label: `${value} ${n}` }));
}
export const withChildren = (items: readonly TreeViewItem[], value: string, children: readonly TreeViewItem[]): TreeViewItem[] => items.map((item) => (item.value === value ? { ...item, children } : item));

export const STEPS: readonly StepItem[] = [
  { value: 'address', label: 'Address', description: 'Where it ships' },
  { value: 'payment', label: 'Payment', description: 'How you pay' },
  { value: 'gift', label: 'Gift wrap', optional: true },
  { value: 'review', label: 'Review' },
];
export const STATES: readonly StepItem[] = [
  { value: 'build', label: 'Build', icon: STAR },
  { value: 'test', label: 'Test', invalid: true, description: '2 tests failed' },
  { value: 'pack', label: 'Pack', loading: true },
  { value: 'ship', label: 'Ship', completed: true },
  { value: 'tell', label: 'Announce', disabled: true },
];
export const EVENTS = [
  { title: 'Deployed', at: '2026-11-10T14:32', time: '14:32', text: 'Version 2.4.1 is live.', tone: 'success' },
  { title: 'Checks failed', at: '2026-11-10T14:20', time: '14:20', text: 'Two tests need a look.', tone: 'danger' },
  { title: 'Merged', at: '2026-11-10T13:58', time: '13:58', text: 'Into the main branch.', tone: 'info' },
] as const;
