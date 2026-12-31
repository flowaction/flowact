// Records and options by `?case=`. Every record has an id, so a row is found by the text of its first data column.
import { createStore } from '@flowact/data';
import { readFont } from '@flowact/export';
import { gridScene } from '@flowact/grid';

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
  /** `?rows` records (200) with a number each, whose sum is the summary row. */
  pins(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 200) }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, n: i })));
    return {
      store,
      gridScene,
      readFont,
      options: { source: store, columns: [id, text('name', 'Name'), { ...text('n', 'N'), type: 'number', aggregate: 'sum' }], label: 'Rows', cellSelection: true },
    };
  },
  /** `?rows` records (200) whose detail area the page draws in its framework: a note to type and a box that scrolls. */
  detail(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 200) }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` })));
    return { store, detail: true, options: { source: store, columns: [id, text('name', 'Name')], label: 'Rows' } };
  },
  /** 400 records in 4 regions of 5 teams each. */
  groups() {
    const store = make(Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, region: `Region ${Math.floor(i / 100)}`, team: `Team ${Math.floor((i % 100) / 20)}` })));
    return {
      store,
      options: { source: store, columns: [id, text('name', 'Name')], label: 'Rows', stickyGroups: true, query: { groupBy: [{ value: (r) => r.region }, { value: (r) => r.team }] } },
    };
  },
};
