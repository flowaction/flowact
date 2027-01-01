// Scheduler builder for scheduler-detail.test.mjs. A test passes plain options to `mount` (or `mountWrapper`), so one
// page covers zones, ISO fields, resources, maxLanes, and period loading. The period server answers only when the test
// says so: `server.calls[i].answer()` or `.fail(message)`.
import { connect, createStore } from '@flowact/data';
import { Scheduler as ReactScheduler } from '@flowact/react';
import { createScheduler, eventOccurrences } from '@flowact/scheduler';
import { assignmentField } from '@flowact/scheduling';
import { isoDate, isoDateTime, isoLocalDateTime, keyField } from '@flowact/time';
import { Scheduler as VueScheduler } from '@flowact/vue';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, ref } from 'vue';
import { ANCHOR, CALENDARS, fields as wallFields, makePeople, writer } from '../../src/scheduler-scenario.ts';

const root = document.getElementById('root');
const getId = (r) => r.id;
const day = (t) => new Date(t).toISOString().slice(0, 10);
const FIELDS = {
  wall: wallFields,
  dateTime: { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) },
  date: { start: keyField('start', isoDate), end: keyField('end', isoDate) },
  local: { start: keyField('start', isoLocalDateTime, { zone: 'zone' }), end: keyField('end', isoLocalDateTime, { zone: 'zone' }) },
  split: { start: keyField('start', isoLocalDateTime, { zone: 'zone' }), end: keyField('end', isoLocalDateTime, { zone: 'endZone' }) },
};

function periodServer(fields) {
  const calls = [];
  const overlapping = (period, zone) => {
    const ids = new Set(eventOccurrences({ records: server.records, fields, zone }, period).map((o) => o.id));
    return [...ids].map((id) => server.records.get(id));
  };
  const server = {
    records: createStore({ getId }),
    calls,
    provider: {
      loadPeriod: ({ period, zone, signal }) =>
        new Promise((resolve, reject) => {
          const call = { period, zone, state: 'pending' };
          const end = (state, settle) => {
            if (call.state !== 'pending') return;
            call.state = state;
            settle();
          };
          call.answer = () => end('answered', () => resolve(overlapping(period, zone)));
          call.fail = (message) => end('failed', () => reject(new Error(message)));
          signal.addEventListener('abort', () => end('aborted', () => reject(signal.reason)));
          calls.push(call);
        }),
      save: async (changes) => ({ records: changes.flatMap((c) => (c.after ? [c.after] : [])) }),
    },
    log: () => calls.map((c) => ({ period: `${day(c.period.from)}..${day(c.period.to)}`, zone: c.zone, state: c.state })),
    answerAll: () => calls.forEach((c) => c.answer()),
  };
  return server;
}

/**
 * Scheduler options from plain data. `fields`: 'wall' (wall-time numbers, the demo's records), 'dateTime' (ISO offset
 * strings), 'date' (ISO dates), 'local' (ISO local date-times, floating unless the record's `zone` names one), or 'split' (as 'local', the end in `endZone`).
 * `people`: resource rows from the demo's people and calendars. `server`: records held by a period server, reached
 * through a connection. `full`: records loaded through a connection without `loadPeriod`.
 */
function build({ records = [], fields: kind = 'wall', people = 0, server: held, full, ...rest }) {
  const fields = FIELDS[kind];
  const store = createStore({ getId, records });
  const txLog = [];
  store.subscribe((tx) => txLog.push(tx.changes.length));
  let connection, server;
  if (held) {
    server = periodServer(fields);
    server.records.transact((d) => held.forEach((r) => d.add(r)));
    connection = connect(store, server.provider, { getId });
  } else if (full) {
    connection = connect(store, { load: async () => full, save: async () => ({}) }, { getId });
  }
  const options = {
    store,
    fields,
    writer: writer(),
    title: (r) => r.title,
    create: ({ start, end }) => ({ id: `new${txLog.length}`, title: 'New event', start, end }),
    date: ANCHOR,
    now: () => ANCHOR + 10.5 * 3_600_000,
    locale: 'en-US',
    label: 'Calendar',
    ...(connection && { connection }),
    ...(people > 0 && {
      resources: { records: createStore({ getId, records: makePeople(people) }), assignments: assignmentField('assignees'), name: (p) => p.name, calendar: (p) => p.calendar, calendars: CALENDARS },
    }),
    ...rest,
  };
  Object.assign(window, { store, txLog, server, connection });
  return options;
}

let shown, current;
window.mount = (config = {}) => {
  current?.destroy();
  shown = build(config);
  window.scheduler = current = createScheduler(root, shown);
};

/** Recreates the scheduler on the same store and connection with `changes` applied, as an app that changes an option without a setter. */
window.remount = (changes) => {
  current.destroy();
  shown = { ...shown, ...changes };
  window.scheduler = current = createScheduler(root, shown);
};

/** The React, Vue, Angular, or Svelte Scheduler over `config`; `setZone` passes a new `zone` prop. */
window.mountWrapper = async (fw, config = {}) => {
  const options = build(config);
  if (fw === 'angular') {
    const [{ mountAngular }, { Scheduler }] = await Promise.all([import('../angular-mount.js'), import('@flowact/angular')]);
    const app = await mountAngular(Scheduler, root, options);
    window.setZone = (zone) => app.set({ zone });
    return;
  }
  if (fw === 'svelte') {
    const [{ flushSync, mount }, { default: Page }] = await Promise.all([import('svelte'), import('./scheduler.svelte')]);
    const app = mount(Page, { target: root, props: { options } });
    flushSync();
    window.setZone = (zone) => {
      app.setZone(zone);
      flushSync();
    };
    return;
  }
  if (fw === 'react') {
    const app = createRoot(root);
    const show = (zone) => app.render(createElement(ReactScheduler, { ...options, zone, style: { height: '100%' } }));
    show(options.zone);
    window.setZone = show;
    return;
  }
  const zone = ref(options.zone);
  createApp({ render: () => h(VueScheduler, { ...options, zone: zone.value, style: { height: '100%' } }) }).mount(root);
  window.setZone = (z) => void (zone.value = z);
};
