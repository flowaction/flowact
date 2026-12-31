// Records and options by `?case=`. Every record has an id, so a row is found by the text of its first data column.
import { createStore } from '@flowact/data';

const make = (records) => createStore({ getId: (r) => r.id, records });
const id = { id: 'id', header: 'Id', value: (r) => r.id, width: 120 };
const text = (key, header, width = 140) => ({ id: key, header, value: (r) => r[key] ?? null, set: (r, v) => ({ ...r, [key]: v }), width });

export const cases = {
  /** Six rows and a tree of three, none with an order key yet. `?flat` leaves out the parent field. */
  order(params) {
    const store = make([
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: `Row ${id}`, parent: null })),
      { id: 'c1', name: 'Child 1', parent: 'c' },
      { id: 'c2', name: 'Child 2', parent: 'c' },
    ]);
    return {
      store,
      options: {
        source: store,
        columns: [id, text('name', 'Name')],
        query: { parent: (r) => r.parent },
        label: 'Rows',
        rowSelection: true,
        rowOrder: { field: 'rank', ...(!params.has('flat') && { parent: 'parent' }), canDrop: ({ to }) => to.parent !== 'f' },
      },
    };
  },
};
