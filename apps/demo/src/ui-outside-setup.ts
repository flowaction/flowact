/** What the four pages with controls of other libraries share: the records of the Grid and what a form sent. */
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { plainText } from './outside/rich-text.ts';
import { change } from './ui-basics-setup.ts';

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
}
export const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: '1', name: 'Oak frames', notes: '<p>Ask for <strong>dry</strong> wood.</p><ul><li><p>Two long</p></li><li><p>Two short</p></li></ul>' },
    { id: '2', name: 'Glass', notes: '<p>Measure twice.</p>' },
    { id: '3', name: 'Hinges', notes: '' },
  ],
});
export const columns: readonly ColumnDef<Task>[] = [
  { id: 'name', header: 'Name', value: (task) => task.name, width: 160 },
  { id: 'notes', header: 'Notes', value: (task) => task.notes, format: plainText, set: (task, notes) => ({ ...task, notes: String(notes ?? '') }), editor: 'richText', width: 360 },
];
/** Also shows that a stored text is not trusted: the script in it is gone once the editor reads it. */
export const STORED = '<p>Call <em>Ada</em> first.</p><img src="x" onerror="window.hacked = true"><script>window.hacked = true</script>';
export const sent = (values: object): void => change('sent', JSON.stringify(values));
Object.assign(window, { store });
