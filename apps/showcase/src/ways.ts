/** The ways to look at the plan, by the question each one answers. The code of each is in src/views. */
export const WAYS = {
  gantt: { ask: 'When does it happen?', name: 'Gantt', docs: 'gantt', use: 'Move a bar, and the work that waits for it moves too.' },
  grid: { ask: 'What is in it?', name: 'Grid', docs: 'grid', use: 'Every task in a row. Sort, filter, and type in the cells.' },
  board: { ask: 'Who takes it?', name: 'Board', docs: 'kanban', use: 'Drag a card to another team.' },
  calendar: { ask: 'What is on this month?', name: 'Calendar', docs: 'scheduler', use: 'The same tasks as days people know.' },
  load: { ask: 'Who has too much?', name: 'Timeline', docs: 'timeline-view', use: 'A bar under each team grows red where the work does not fit.' },
  network: { ask: 'What waits for what?', name: 'Diagram', docs: 'graph', use: 'The order of the work without the dates.' },
  weeks: { ask: 'Which week is the hardest?', name: 'Chart', docs: 'chart', use: 'Days of work in each week, by project.' },
  effort: { ask: 'Where does the time go?', name: 'Treemap', docs: 'chart', use: 'A bigger box is more days.' },
  pivot: { ask: 'How much for whom?', name: 'Pivot', docs: 'grid/pivot', use: 'Days by team and project, added up.' },
} as const satisfies Record<string, { ask: string; name: string; docs: string; use: string }>;
export type WayName = keyof typeof WAYS;
export const WAY_NAMES = Object.keys(WAYS) as WayName[];
