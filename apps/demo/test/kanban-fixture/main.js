// A small board without lanes for kanban-fixture.test.mjs and kanban-detail.test.mjs: cards carry a Date and
// an array of objects, the custom editor reads them back as new objects, and the Full column sits at its
// blocking WIP limit. `?cards=N` puts N cards in To do instead. `?shape=nested` keeps the status under
// `fields`, read and written through a field accessor, and the editor picks the status. `?editor=strict` makes the Due
// input required, and its editor's read() refuses an empty one in its own words. `?dates=<locale>` gives cards 1 to 3 a
// date-only `day` the board shows on the card in that locale and `?calendarSystem=`; card 4's is empty. `?overlap=1`
// adds card 5, owner a in Open, and refuses from the store a write that books an owner twice on a day (`refuseOverlap`).
import { createStore } from '@flowact/data';
import { createKanban, evenKeys } from '@flowact/kanban';
import { refuseOverlap } from '@flowact/scheduling';
import { isoDate, keyField } from '@flowact/time';

const params = new URLSearchParams(location.search);
const many = Number(params.get('cards') ?? 0);
const nested = params.get('shape') === 'nested';
const strict = params.get('editor') === 'strict';
const dates = params.get('dates');
const overlap = params.get('overlap') === '1';

const keys = evenKeys(4);
const sample = [
  { id: 1, title: 'Task 1', status: 'todo', order: keys[0], due: new Date(Date.UTC(2026, 10, 2)), owners: [{ id: 'a', units: 1 }] },
  { id: 2, title: 'Task 2', status: 'todo', order: keys[1], due: new Date(Date.UTC(2026, 10, 3)), owners: [] },
  { id: 3, title: 'Task 3', status: 'full', order: keys[0], due: new Date(Date.UTC(2026, 10, 4)), owners: [{ id: 'b', units: 0.5 }] },
  { id: 4, title: 'Task 4', status: 'full', order: keys[1], due: new Date(Date.UTC(2026, 10, 5)), owners: [] },
];
if (overlap) sample.push({ id: 5, title: 'Task 5', status: 'open', order: keys[0], due: new Date(Date.UTC(2026, 10, 5)), owners: [{ id: 'a', units: 1 }] });
const records = many
  ? evenKeys(many).map((order, i) => ({ id: i + 1, title: `Task ${i + 1}`, status: 'todo', order, due: new Date(Date.UTC(2026, 10, 2)), owners: [] }))
  : dates
    ? sample.map((r) => ({ ...r, day: r.id === 4 ? '' : r.due.toISOString().slice(0, 10) }))
    : sample;
const store = createStore({
  getId: (t) => t.id,
  records: nested ? records.map(({ status, ...rest }) => ({ ...rest, fields: { status } })) : records,
});

if (overlap) {
  const DAY = 1440;
  refuseOverlap(store, {
    resources: { records: createStore({ getId: (p) => p.id, records: [{ id: 'a' }, { id: 'b' }] }) },
    assignments: { read: (t) => t.owners.map((o) => ({ resource: o.id, units: o.units })), write: (t) => t },
    span: (t) => ({ start: t.due.getTime() / 60_000, end: t.due.getTime() / 60_000 + DAY }),
  });
}

const columns = [
  { id: 'todo', label: 'To do' },
  { id: 'open', label: 'Open' },
  { id: 'full', label: 'Full', limit: { max: 2, policy: 'block' } },
];

const dateEditor = (el, { record }) => {
  const due = document.createElement('input');
  due.type = 'date';
  due.name = 'due';
  due.setAttribute('aria-label', 'Due');
  due.value = record.due.toISOString().slice(0, 10);
  el.append(due);
  return { read: () => ({ due: new Date(`${due.value}T00:00:00Z`), owners: record.owners.map((o) => ({ ...o })) }) };
};

const strictEditor = (el, context) => {
  const { read } = dateEditor(el, context);
  const due = el.querySelector('[name=due]');
  due.required = true;
  return {
    read() {
      if (!due.value) throw new Error('Due: pick a day');
      return read();
    },
  };
};

const statusEditor = (el, { record }) => {
  const select = document.createElement('select');
  select.name = 'status';
  select.setAttribute('aria-label', 'Status');
  for (const c of columns) select.add(new Option(c.label, c.id, false, c.id === record.fields.status));
  el.append(select);
  return { read: () => ({ fields: { ...record.fields, status: select.value } }) };
};

const card = (el) => ({
  update(task) {
    el.textContent = task.title;
  },
});

const kanban = createKanban(document.getElementById('board'), {
  store,
  column: nested ? { read: (r) => r.fields.status, write: (r, status) => ({ ...r, fields: { ...r.fields, status } }) } : 'status',
  columns,
  rank: 'order',
  label: 'Tasks',
  cardHeight: 40,
  card,
  editor: nested ? statusEditor : strict ? strictEditor : dateEditor,
  ...(dates && { cardDate: keyField('day', isoDate), locale: dates, calendarSystem: params.get('calendarSystem') ?? undefined }),
});
Object.assign(window, { kanban, store });
