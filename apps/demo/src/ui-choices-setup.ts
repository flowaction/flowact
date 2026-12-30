/** What the four pages of the choice components share: the items and texts, so each page draws the same thing. */
import type { AccordionItemProps, AvatarItem, ChoiceItem, TabItem, TabNavItem, ToggleItem } from '@flowact/ui';

export const SPEEDS: readonly ChoiceItem[] = [
  { value: 'standard', label: 'Standard', description: 'Five to seven days' },
  { value: 'express', label: 'Express', description: 'Two days' },
  { value: 'pickup', label: 'Pick up', description: 'Closed for now', disabled: true },
  { value: 'night', label: 'Overnight' },
];
export const DAYS: readonly ChoiceItem[] = [
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday', disabled: true },
  { value: 'thu', label: 'Thursday' },
];
export const SUN = 'M12 3v2M12 19v2M3 12h2M19 12h2M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8';
export const MOON = 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10';
export const ALIGN: readonly ToggleItem[] = [
  { value: 'start', label: 'Align start', icon: 'M4 6h16M4 12h10M4 18h13' },
  { value: 'center', label: 'Align center', icon: 'M4 6h16M7 12h10M6 18h12' },
  { value: 'end', label: 'Align end', icon: 'M4 6h16M10 12h10M7 18h13' },
];
export const VIEWS: readonly ToggleItem[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month', disabled: true },
  { value: 'year', label: 'Year' },
];
export const TABS: readonly TabItem[] = [
  { value: 'inbox', label: 'Inbox', icon: 'M4 13l3-8h10l3 8v6H4zM4 13h5l1 3h4l1-3h5', count: 4 },
  { value: 'drafts', label: 'Drafts', count: 0 },
  { value: 'spam', label: 'Spam', disabled: true },
  { value: 'sent', label: 'Sent' },
];
export const MANY_TABS: readonly TabItem[] = Array.from({ length: 12 }, (_, i) => ({ value: `w${i + 1}`, label: `Week ${i + 1}` }));
export const PAGES: readonly TabNavItem[] = [
  { value: 'home', label: 'Home', href: '#home' },
  { value: 'reports', label: 'Reports', href: '#reports', count: 2 },
  { value: 'billing', label: 'Billing', href: '#billing', disabled: true },
  { value: 'team', label: 'Team', href: '#team' },
];
export const QUESTIONS: readonly (AccordionItemProps & { text: string })[] = [
  { value: 'ship', label: 'When does it ship?', text: 'Orders leave the next working day.' },
  { value: 'return', label: 'Can I return it?', text: 'Within thirty days, in its box.' },
  { value: 'import', label: 'Do you ship abroad?', text: 'Not yet.', disabled: true },
];
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#3b6ea8" d="M0 0h8v8H0z"/><circle cx="4" cy="3" r="1.5" fill="#fff"/><path fill="#fff" d="M1 8a3 3 0 0 1 6 0"/></svg>')}`;
export const PEOPLE: readonly AvatarItem[] = [
  { name: 'Ada Lovelace', src: PICTURE, status: 'online' },
  { name: 'Alan Turing', status: 'away' },
  { name: 'Grace Hopper', src: '/missing.png', status: 'busy' },
  { name: 'Katherine Johnson', status: 'offline' },
  { name: 'Edsger Dijkstra' },
];
/** Other words, to show that no English is left behind. */
export const WORDS = { selectAll: 'Tout choisir' } as const;
export const COUNT_WORDS = { more: (count: number) => `${count} de plus` } as const;
