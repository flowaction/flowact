import { createStore } from 'flowact/data';
import { createGrid } from 'flowact/grid';

interface Task {
  readonly id: number;
  readonly name: string;
  readonly owner: string;
}

const store = createStore<Task>({ getId: (task) => task.id, records: [] });

createGrid(document.getElementById('app') as HTMLElement, {
  source: store,
  columns: [
    { id: 'name', header: 'Task', value: (task) => task.name },
    { id: 'owner', header: 'Owner', value: (task) => task.owner },
  ],
  /** The accessible name of the grid. Give every view one: a screen reader reads it before the rows. */
  label: 'Tasks of the warehouse project',
  /** The spoken strings. Translate them, and the names a reader hears change with the page. */
  messages: {
    selectAll: 'Alle Zeilen auswählen',
    selectRow: 'Zeile auswählen',
  },
  /** Dates and numbers in cells follow this, not the browser's language. */
  locale: 'de-DE',
});
