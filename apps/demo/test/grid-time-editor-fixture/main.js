// A Grid in Berlin with one column per time representation, for grid-time-editor.test.mjs. Alpha and
// Beta hold the same representations in the other raw type where a format keeps it (epoch and seconds as number or
// digit string). Weekends are days off in the work calendar. The Name editor refuses a name without a capital first
// letter by throwing from `read`.
import { createStore } from '@flowact/data';
import { createGrid, EDITORS } from '@flowact/grid';
import { WorkCalendar } from '@flowact/scheduling';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, keyDuration, keyField, seconds, workUnits } from '@flowact/time';
import { createTimeEditor, dateGrid, segmentedInput } from '@flowact/time-editor';

const q = new URLSearchParams(location.search);
// ?dateGrid with optional locale, hourCycle, calendarSystem and weekStart: the host settings its editors' date grid follows.
const host = q.has('dateGrid')
  ? { dateGrid, ...Object.fromEntries(['locale', 'hourCycle', 'calendarSystem', 'weekStart'].filter((k) => q.has(k)).map((k) => [k, k === 'weekStart' && /^\d$/.test(q.get(k)) ? Number(q.get(k)) : q.get(k)])) }
  : {};
// ?filters: the header filter row, whose date filters take the date grid with ?dateGrid.
if (q.has('filters')) host.headerFilters = true;
const units = { hoursPerDay: 8, daysPerWeek: 5 };
const day = [[540, 1020]];
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', name: 'Alpha', due: '2026-12-18', created: '2026-10-05T09:12:40.118+0100', start: 1791187200000, meet: '2026-11-10T12:00', local: '2026-03-10T09:00', zone: 'America/New_York', estimate: '1d 4h', spent: 5400 },
    { id: 'b', name: 'Beta', due: '2026-12-19', created: '2026-10-06T16:30:00+01:00', start: '1791187200000', meet: '2026-11-10T12:00:00', local: '2026-03-10T09:00', zone: 'America/New_York', estimate: '1.5h', spent: '5400' },
  ],
});
const grid = createGrid(document.getElementById('root'), {
  source: store,
  label: 'Times',
  cellSelection: true,
  zone: 'Europe/Berlin',
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  ...host,
  // ?segments: the date and time inputs as the suite's own sections.
  ...(q.has('segments') && { segmentedInput }),
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: v }), editor: 'capital', width: 80 },
    { id: 'due', header: 'Due', time: keyField('due', isoDate), width: 110 },
    { id: 'created', header: 'Created', time: keyField('created', isoDateTime), width: 170 },
    { id: 'start', header: 'Start', time: keyField('start', epochMs), width: 170 },
    { id: 'meet', header: 'Meet', time: keyField('meet', isoLocalDateTime), width: 170 },
    { id: 'local', header: 'Local', time: keyField('local', isoLocalDateTime, { zone: 'zone' }), width: 170 },
    { id: 'estimate', header: 'Estimate', duration: keyDuration('estimate', workUnits(units), 'work'), workDay: units, width: 100 },
    { id: 'spent', header: 'Spent', duration: keyDuration('spent', seconds, 'elapsed'), width: 100 },
  ],
  editors: {
    // ?custom: the Due column's editor built by the app on `ctx.time`, as a consumer cell editor would be.
    ...(q.has('custom') && {
      date(ctx) {
        const t = ctx.time;
        const editor = createTimeEditor(ctx.doc.createElement('div'), {
          label: ctx.column.header,
          value: typeof ctx.value === 'string' ? { wall: Date.parse(ctx.value), dateOnly: true } : null,
          dateOnly: true,
          zone: t.zone,
          calendar: t.calendar,
          dateGrid: t.dateGrid,
          segmentedInput: t.segmentedInput,
          locale: t.locale,
          hourCycle: t.hourCycle,
          calendarSystem: t.calendarSystem,
          weekStart: t.weekStart,
        });
        const read = () => {
          const v = editor.read();
          return v && new Date(v.wall).toISOString().slice(0, 10);
        };
        return { el: editor.element, read, focus: () => editor.focus(), destroy: () => editor.destroy() };
      },
    }),
    capital(ctx) {
      const text = EDITORS.text(ctx);
      return {
        ...text,
        read() {
          const v = text.read();
          if (!/^[A-Z]/.test(String(v))) throw new Error('Start with a capital letter');
          return v;
        },
      };
    },
  },
});
Object.assign(window, { grid, store, createGrid });
