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
  project: { title: 'Project', text: 'One plan that moves when a task takes longer.', views: ['Gantt'], look: 'classic', file: 'demo/src/screens/project.tsx', tries: ['Double-click the days of a task and change them.', 'Drag the end of a bar.', 'Undo it.'] },
  people: { title: 'People', text: 'The day of a team, one row for each person.', views: ['Scheduler'], look: 'pastel', file: 'demo/src/screens/people.tsx', tries: ['Drag an event to another person.', 'Drag over free hours to add one.', 'Go to another day.'] },
  booking: { title: 'Booking', text: 'Pick a day, take a free time, and see it in the week.', views: ['Scheduler'], look: 'touch', file: 'demo/src/screens/booking.tsx', tries: ['Pick a day.', 'Take a free time.', 'Find it in the week.'] },
  settings: { title: 'Settings', text: 'Tabs, switches, and a form that says what is wrong.', views: [], look: 'minimal', file: 'demo/src/screens/settings.tsx', tries: ['Empty a field and save.', 'Go through the tabs with the arrow keys.', 'Turn a switch off.'] },
  login: { title: 'Sign in', text: 'A form that checks itself before it is sent.', views: [], look: 'paper', file: 'demo/src/screens/login.tsx', tries: ['Send it empty.', 'Type half an address.', 'Show the password.'] },
  catalog: { title: 'Catalog', text: 'Filters on the side, goods in rows, and a basket that counts.', views: [], look: 'sand', file: 'showcase/src/templates/catalog.tsx', tries: ['Lower the highest price.', 'Sort by price.', 'Put a lamp in the basket.'] },
  checkout: { title: 'Checkout', text: 'An address, a delivery, and a sum that follows both.', views: [], look: 'house', file: 'showcase/src/templates/checkout.tsx', tries: ['Change how many you buy.', 'Pick the courier.', 'Pay by bill, and a field appears.'] },
  invoice: { title: 'Invoice', text: 'A sheet that adds itself up, ready for the printer.', views: [], look: 'graphite', file: 'showcase/src/templates/invoice.tsx', tries: ['Change the hours of a row.', 'Add a row and name it.', 'Mark it as paid, then undo it.'] },
  pricing: { title: 'Pricing', text: 'Three offers side by side, and the one that fits your team.', views: [], look: 'plum', file: 'showcase/src/templates/pricing.tsx', tries: ['Move the slider to 60 people.', 'Pay by year.', 'Open a question.'] },
  onboarding: { title: 'First steps', text: 'Four small steps, each checked before the next.', views: [], look: 'ocean', file: 'showcase/src/templates/onboarding.tsx', tries: ['Go on without a name.', 'Invite two people.', 'Go back, and nothing is lost.'] },
  apply: { title: 'Application', text: 'A long form in three parts that counts what is still missing.', views: [], look: 'nature', file: 'showcase/src/templates/apply.tsx', tries: ['Send it with half an address.', 'Drop a file on it.', 'Watch the bar while you fill it in.'] },
  expenses: { title: 'Expenses', text: 'A row for each cost, a sum for each kind, and a limit.', views: [], look: 'classic', file: 'showcase/src/templates/expenses.tsx', tries: ['Add a taxi for 200.', 'Take a row out, then undo it.', 'Add a cost without a sum.'] },
  feedback: { title: 'Survey', text: 'One question at a time, and the answers at the end.', views: [], look: 'sunset', file: 'showcase/src/templates/feedback.tsx', tries: ['Answer with the keyboard.', 'Go back and change an answer.', 'Read what you said.'] },
  contact: { title: 'Customer', text: 'Who they are, what was said, and what is open.', views: [], look: 'soft', file: 'showcase/src/templates/contact.tsx', tries: ['Keep a note.', 'Move her to Signed.', 'Tick what is done.'] },
  assistant: { title: 'Assistant', text: 'A talk that shows its steps and asks before it acts.', views: [], look: 'midnight', file: 'showcase/src/templates/assistant.tsx', tries: ['Ask if the glass can come earlier.', 'Watch the steps on the side.', 'Order it.'] },
  files: { title: 'Files', text: 'Folders, a list that sorts, and the file you picked.', views: [], look: 'frost', file: 'showcase/src/templates/files.tsx', tries: ['Open the photos.', 'Sort by size.', 'Add a file of your own.'] },
} as const satisfies Record<string, { title: string; text: string; views: readonly string[]; look: string; file: string; tries: readonly string[] }>;
export type ScreenName = keyof typeof SCREENS;

/** The screens by the work they are for. Every screen stands in one group. */
export const SCREEN_GROUPS: readonly { readonly id: string; readonly title: string; readonly text: string; readonly names: readonly ScreenName[] }[] = [
  { id: 'plan', title: 'Plan the work', text: 'Tasks, people, and rooms over days and weeks.', names: ['plans', 'roster', 'staffing', 'project', 'people', 'booking'] },
  { id: 'run', title: 'Run the day', text: 'What happens now, and what needs a hand.', names: ['factory', 'dispatch', 'plant', 'analysis', 'help', 'today'] },
  { id: 'sell', title: 'Sell and bill', text: 'From the shelf to the invoice.', names: ['shop', 'market', 'catalog', 'checkout', 'pricing', 'invoice'] },
  { id: 'ask', title: 'Ask and fill in', text: 'Forms, short and long, that say what is wrong.', names: ['onboarding', 'apply', 'expenses', 'feedback', 'settings', 'login'] },
  { id: 'keep', title: 'Keep and find', text: 'Customers, files, and answers in one place.', names: ['contact', 'files', 'assistant'] },
];
/** How many there are, said so that it stays true when one more comes: 27 is 25+. */
export const SCREEN_COUNT = `${Math.floor((Object.keys(SCREENS).length - 1) / 5) * 5}+`;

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
