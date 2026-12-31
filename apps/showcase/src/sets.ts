/** The basic components as sets, in the order the site shows them. The README of the React package says what belongs to each; dates stand on their own here. */
export const SETS = [
  { id: 'actions', title: 'Buttons and menus', text: 'What a person presses, from one button to a menu behind a right click.', from: ['Actions'] },
  { id: 'fields', title: 'Forms', text: 'Fields that carry their own label, hint, and error.', from: ['Form controls'] },
  { id: 'dates', title: 'Dates and times', text: 'One day, a stretch of days, an hour, or a month.', from: [] },
  { id: 'overlays', title: 'Dialogs and panels', text: 'What opens over the page, and gives the focus back when it closes.', from: ['Overlays'] },
  { id: 'navigation', title: 'Navigation', text: 'Where a person is, and how to get to the next place.', from: ['Navigation'] },
  { id: 'feedback', title: 'Notices and progress', text: 'What happened, what still runs, and what is missing.', from: ['Feedback'] },
  { id: 'content', title: 'Content', text: 'Cards, tables, numbers, and the history of a thing.', from: ['Content'] },
  { id: 'chat', title: 'Chat and agents', text: 'A talk between people, or with an assistant that shows its steps.', from: ['Chat and agents'] },
  { id: 'layout', title: 'Layout', text: 'Rows, columns, and panes that hold the rest in place.', from: ['Layout', 'Utilities'] },
] as const;
export type SetId = (typeof SETS)[number]['id'];
