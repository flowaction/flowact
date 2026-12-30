/** The example screens, in the order the site shows them. `file` is under apps/. Each opens in a look of its own. */
export const SCREENS = {
  shop: { title: 'Shop', text: 'A week of sales, where buyers come from, and every order behind it.', views: ['Chart', 'Grid'], look: 'plum', file: 'showcase/src/templates/shop.tsx', tries: ['Pick fewer days, and every number follows.', 'Search the orders for a name.', 'Fold the sidebar to its icons.'] },
  market: { title: 'Market', text: 'Prices that move by themselves, and a ticket that buys.', views: ['Chart', 'Grid'], look: 'midnight', file: 'showcase/src/templates/market.tsx', tries: ['Pick another share in the list.', 'Turn the wheel over the chart to look closer.', 'Buy ten, and watch the boxes.'] },
  plans: { title: 'Plans', text: 'Three projects in one plan, with the load on every team.', views: ['Gantt', 'Grid', 'Kanban', 'Scheduler', 'Timeline'], look: 'house', file: 'demo/src/screens/plans.tsx', tries: ['Drag a bar, and the work after it moves.', 'Go from Gantt to Board to Calendar.', 'Undo all of it.'] },
  today: { title: 'Today', text: 'Habits to tick, three rings to close, and the hours of one day.', views: ['Chart', 'Scheduler'], look: 'sunset', file: 'showcase/src/templates/today.tsx', tries: ['Tick a habit, and its ring grows.', 'Drag dinner to a later hour.', 'Tick every one of them.'] },
  factory: { title: 'Factory', text: 'Find the machine with two jobs at once, and move one with a button.', views: ['Timeline', 'Grid', 'Diagram'], look: 'graphite', file: 'demo/src/screens/factory.tsx', tries: ['Press Move to Weld cell 1.', 'Drag a step to another machine.', 'Show late orders only.'] },
  plant: { title: 'Solar park', text: 'What the panels make this second, row by row.', views: ['Chart'], look: 'nocturne', file: 'showcase/src/templates/plant.tsx', tries: ['Restart row 7.', 'Point at a cell to read it.', 'Hold the live values, then let them go on.'] },
  roster: { title: 'Roster', text: 'Fill the week, and see which day is short of people.', views: ['Scheduler', 'Grid', 'Chart'], look: 'nature', file: 'demo/src/screens/roster.tsx', tries: ['Drag a shift to another person.', 'Watch the chart below while you do.', 'Go to the next week.'] },
  help: { title: 'Help desk', text: 'The questions that wait, one talk, and who you talk with.', views: [], look: 'soft', file: 'showcase/src/templates/help.tsx', tries: ['Send an answer, and Priya writes back.', 'Close a talk, then undo it.', 'Add a label.'] },
  dispatch: { title: 'Dispatch', text: 'Give the visits of the day to the people who are free.', views: ['Timeline', 'Grid'], look: 'ocean', file: 'demo/src/screens/dispatch.tsx', tries: ['Drag a visit from the list to a person.', 'Open a visit and make it longer.', 'Undo it.'] },
  analysis: { title: 'Deliveries', text: 'Press a bar, and the table keeps the deliveries of that day.', views: ['Chart', 'Grid'], look: 'frost', file: 'demo/src/screens/analysis.tsx', tries: ['Press a bar.', 'Press a second one in another chart.', 'Take both away again.'] },
  staffing: { title: 'Staffing', text: 'Who reports to whom, and where every person is booked.', views: ['Diagram', 'Timeline', 'Grid'], look: 'sand', file: 'demo/src/screens/staffing.tsx', tries: ['Press a team in the diagram.', 'Move a booking to another person.', 'Read the load under the names.'] },
  project: { title: 'Project', text: 'One plan with a form for the task you open.', views: ['Gantt'], look: 'classic', file: 'demo/src/screens/project.tsx', tries: ['Open a task and change its days.', 'Drag the end of a bar.', 'Undo it.'] },
  people: { title: 'People', text: 'The day of a team, one row for each person.', views: ['Scheduler'], look: 'pastel', file: 'demo/src/screens/people.tsx', tries: ['Drag an event to another person.', 'Drag over free hours to add one.', 'Go to another day.'] },
  booking: { title: 'Booking', text: 'Pick a day, take a free time, and see it in the week.', views: ['Scheduler'], look: 'touch', file: 'demo/src/screens/booking.tsx', tries: ['Pick a day.', 'Take a free time.', 'Find it in the week.'] },
  settings: { title: 'Settings', text: 'Tabs, switches, and a form that says what is wrong.', views: [], look: 'minimal', file: 'demo/src/screens/settings.tsx', tries: ['Empty a field and save.', 'Go through the tabs with the arrow keys.', 'Turn a switch off.'] },
  login: { title: 'Sign in', text: 'A form that checks itself before it is sent.', views: [], look: 'paper', file: 'demo/src/screens/login.tsx', tries: ['Send it empty.', 'Type half an address.', 'Show the password.'] },
} as const satisfies Record<string, { title: string; text: string; views: readonly string[]; look: string; file: string; tries: readonly string[] }>;
export type ScreenName = keyof typeof SCREENS;

/** The files of a screen under apps/, by what a reader asks for. The screens of the demo exist in every framework, over one data file. */
export function codeOf(name: ScreenName): { readonly value: string; readonly label: string; readonly file: string }[] {
  const { file } = SCREENS[name];
  const react = { value: 'react', label: 'React', file };
  if (!file.startsWith('demo/')) return [react];
  const others = [['vue', 'Vue', 'vue'], ['svelte', 'Svelte', 'svelte'], ['angular', 'Angular', 'ts']] as const;
  return [
    react,
    ...others.map(([value, label, end]) => ({ value, label, file: `demo/src/screens-${value}/${name}.${end}` })),
    ...(name === 'login' ? [] : [{ value: 'data', label: 'Its data', file: `demo/src/screens/${name}-data.ts` }]),
  ];
}

/** The basic components by what they are for. The first word names the group in the demo's gallery. */
export const PART_GROUPS = [
  ['forms', 'Forms'], ['dates', 'Dates and times'], ['menus', 'Menus and commands'], ['dialogs', 'Dialogs'],
  ['navigation', 'Navigation'], ['notices', 'Notices and progress'], ['display', 'Data display'], ['chat', 'Chat'],
] as const;
