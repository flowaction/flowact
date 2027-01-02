// An agenda for scheduler-fixture.test.mjs: event "a" carries a Date and an array of objects, the custom editor
// reads them back as new objects with what the test put in `window.draft`, and `?events=N` adds N generated events behind it.
import { createStore } from '@flowact/data';
import { createScheduler } from '@flowact/scheduler';
import { ANCHOR, fields, makeEvents, writer } from '../../src/scheduler-scenario.ts';

const HOUR = 3_600_000;
const DAY = 86_400_000;
const n = Number(new URLSearchParams(location.search).get('events') ?? 0);
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', title: 'Design review', start: ANCHOR + DAY + 10 * HOUR, end: ANCHOR + DAY + 11 * HOUR, due: new Date(Date.UTC(2026, 2, 20)), owners: [{ id: 'p1', units: 1 }] },
    ...makeEvents(n),
  ],
});

const editor = (el, { record }) => {
  const title = document.createElement('input');
  title.name = 'title';
  title.setAttribute('aria-label', 'Title');
  title.value = record.title;
  el.append(title);
  return { read: () => ({ title: title.value, ...(record.due && { due: new Date(record.due.getTime()) }), ...(record.owners && { owners: record.owners.map((o) => ({ ...o })) }), ...window.draft }) };
};

const scheduler = createScheduler(document.getElementById('root'), {
  store,
  fields,
  writer: writer(),
  title: (r) => r.title,
  view: 'agenda',
  date: ANCHOR,
  locale: 'en-US',
  label: 'Team calendar',
  editor,
});
Object.assign(window, { scheduler, store });
