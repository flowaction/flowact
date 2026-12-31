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

/** A sentence for the components whose README starts with a detail, or with the example at once. */
export const SAID: Readonly<Record<string, string>> = {
  Button: 'Does something when it is pressed.', IconButton: 'A button that shows an icon and says its name.', CopyButton: 'Copies a text, and says that it did.',
  Form: 'Checks its fields and sends them once.', Field: 'A label, a hint, and an error around one control.', Input: 'One line of text.', PasswordInput: 'A password that can be shown.',
  NativeSelect: 'The list of the browser itself, best on a phone.', Select: 'One or several from a short list.', Combobox: 'One or several from a long list, by typing.', Checkbox: 'Yes or no, or some of a group.',
  NumberInput: 'A number, typed or stepped, in the format of the reader.', OtpInput: 'A code of a few digits, a box for each.', TagsInput: 'Several short words in one field.', TreeSelect: 'One or several from a tree, such as a place or a folder.', FileUpload: 'Files, dropped or chosen, with their limits.',
  TreeView: 'Rows inside rows, to open and to pick.', Sidebar: 'The pages of an app, folded to icons or a sheet.', NavigationMenu: 'The links of a site, some with a panel under them.',
  Alert: 'A message that stays on the page.', Banner: 'One message for the whole page, from edge to edge.', SortableList: 'Rows a person puts in order, by drag, press, or keys.', ProgressCircle: 'A ring for work whose end is known.', Indicator: 'A count or a dot on the corner of a thing.',
  Avatar: 'A picture of a person, or their initials.', Tag: 'A word that can be picked or taken away.', Image: 'A picture that keeps its place while it loads.', Carousel: 'Slides, one or several at a time.', CodeBlock: 'Code with lines, colors, and a copy button.',
  Message: 'What one side said, with a name and a time.', MessageScroller: 'A talk that stays at its last line.', PromptInput: 'A box to write in, with files and a send button.', Attachment: 'A file in a talk, while it is sent and after.', Trace: 'The steps of an assistant, open or folded.', Questionnaire: 'Questions of an assistant, one at a time or all at once.',
};
