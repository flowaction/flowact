/** The blocks by what a person builds: several components that already work together. The code of each is one file in src/blocks. */
export interface Block { readonly title: string; readonly text: string; /** The file of records it reads. */ readonly data?: 'plan' | 'orders' }
export const BLOCK_GROUPS = [
  { id: 'schedule', title: 'Plans and people', text: 'What stands around a plan: its toolbar, its dates, and who does the work.', blocks: {
    'schedule-toolbar': { title: 'Schedule toolbar', text: 'Add, undo, zoom, and come back to today.', data: 'plan' },
    'task-detail': { title: 'Task detail', text: 'A task opens in a panel, and what you save moves the plan.', data: 'plan' },
    'plan-load': { title: 'Plan with load', text: 'Bars above, the load of each person below, over one store.', data: 'plan' },
    'plan-views': { title: 'Views of one plan', text: 'The same tasks as a plan, a table, and a board.', data: 'plan' },
    'unscheduled-list': { title: 'Work without a date', text: 'Drag waiting work onto a person and a day.', data: 'plan' },
    'assignment-picker': { title: 'Assignment picker', text: 'Give a task to people, and see who has too much.', data: 'plan' },
    'team-calendar': { title: 'Team calendar', text: 'A week with a row for each person.', data: 'plan' },
    'calendar-sidebar': { title: 'Calendar with a side panel', text: 'A small calendar and people to choose from.', data: 'plan' },
    'date-navigator': { title: 'Date navigator', text: 'Step, jump to a day, or go back to today.', data: 'plan' },
  } },
  { id: 'tables', title: 'Tables', text: 'Find, choose, and change rows.', blocks: {
    'table-toolbar': { title: 'Table toolbar', text: 'Search, one filter, and an export.', data: 'orders' },
    'bulk-actions': { title: 'Actions on many rows', text: 'Pick rows and change them together, with an undo.', data: 'orders' },
    'faceted-filters': { title: 'Filters with counts', text: 'Each choice says how many rows it leaves.', data: 'orders' },
    'column-chooser': { title: 'Column chooser', text: 'Show, hide, and order the columns.', data: 'orders' },
    'saved-views': { title: 'Saved views', text: 'Keep a filter under a name.', data: 'orders' },
    'row-detail': { title: 'Rows that open', text: 'The details of a row, inside the table.', data: 'orders' },
  } },
  { id: 'numbers', title: 'Numbers and charts', text: 'What a dashboard is made of.', blocks: {
    'dashboard-filters': { title: 'Dashboard filters', text: 'One row of filters that every card follows.' },
    'chart-range': { title: 'Chart with a range', text: 'Choose the days; the total follows.' },
    'kpi-spark': { title: 'Numbers with a line', text: 'Each number with the days that led to it.' },
    'kpi-row': { title: 'Row of numbers', text: 'Four numbers and how they changed.' },
  } },
  { id: 'forms', title: 'Forms', text: 'From one choice to three steps.', blocks: {
    'form-sections': { title: 'Form in sections', text: 'A long form with a word on each part.' },
    'form-steps': { title: 'Form in steps', text: 'Three short steps and a last look.' },
    'create-dialog': { title: 'Create in a dialog', text: 'A few fields, and the new record in the list.' },
    'date-range': { title: 'Date range with presets', text: 'The usual days, one press away.' },
    'upload-list': { title: 'Upload list', text: 'Progress for each file, and a second try.' },
    'choice-cards': { title: 'Choice cards', text: 'A choice that needs a sentence.' },
  } },
  { id: 'frame', title: 'App frame', text: 'What stays while the page changes.', blocks: {
    'app-shell': { title: 'App with a sidebar', text: 'Pages on the side, folded to icons or a sheet.' },
    'page-header': { title: 'Page header', text: 'The path, the title, and the actions.' },
    'workspace-switcher': { title: 'Workspace switcher', text: 'Find, change, or make a workspace.' },
    'user-menu': { title: 'User menu', text: 'Your profile, your state, and the way out.' },
  } },
  { id: 'records', title: 'Records and talk', text: 'One thing, its history, and what people say about it.', blocks: {
    'record-header': { title: 'Record header', text: 'Name, state, people, and the first facts.' },
    'activity-feed': { title: 'Activity', text: 'What happened, by kind, with older ones on demand.' },
    'comment-thread': { title: 'Comments', text: 'Answer, settle, and open again.' },
  } },
  { id: 'account', title: 'Account', text: 'Getting in, and what you hear about.', blocks: {
    'sign-in': { title: 'Sign in', text: 'With an answer for a wrong password.' },
    'notification-settings': { title: 'Notification settings', text: 'What, where, and how often.' },
  } },
  { id: 'assistant', title: 'Assistant', text: 'Ask, watch, and decide.', blocks: {
    'assistant-panel': { title: 'Assistant panel', text: 'It shows its steps, and can be stopped.' },
    approval: { title: 'Approval', text: 'See what changes before you say yes.' },
  } },
  { id: 'states', title: 'Empty, wrong, waiting', text: 'The moments between the good ones.', blocks: {
    'empty-page': { title: 'Empty page', text: 'Two ways to start.' },
    'delete-confirm': { title: 'Delete with care', text: 'Undo for the small, the name again for the large.' },
    'page-error': { title: 'Page error', text: 'What happened, and what still works.' },
    'page-skeleton': { title: 'Loading page', text: 'The shape of the page while it waits.' },
  } },
] as const satisfies readonly { readonly id: string; readonly title: string; readonly text: string; readonly blocks: Readonly<Record<string, Block>> }[];

export type BlockGroup = (typeof BLOCK_GROUPS)[number]['id'];
/** `[id, block]` of every block, in the order the site shows them. */
export const BLOCKS: readonly (readonly [string, Block])[] = BLOCK_GROUPS.flatMap(({ blocks }) => Object.entries<Block>(blocks));
