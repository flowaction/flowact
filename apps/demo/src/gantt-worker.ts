/**
 * A copy of the gantt page's store with its own `autoSchedule`, so a drag preview runs the engine off the main
 * thread. The page sends every committed transaction (`changes`) and each preview request (`seq`, `records`).
 */
import { createStore, type Id } from '@flowact/data';
import { autoSchedule, type AutoScheduler } from '@flowact/scheduling';
import { calendar, calendars, PROJECT_START, setupOf, type IsoTask, type Task } from './gantt-scenario.ts';

type Row = Task | IsoTask;
export type ToWorker = { readonly tasks: number; readonly format: string | null; readonly resources: number; readonly split: boolean; readonly onConflict?: 'accept' } | { readonly changes: readonly (readonly [Id, Row | null])[] } | { readonly seq: number; readonly records: readonly Row[] };

let store = createStore<Row>({ getId: (r) => r.id });
let scheduler: AutoScheduler<Row> | undefined;

addEventListener('message', (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if ('tasks' in m) {
    // The page's resources have no calendar, so the copy schedules the same without them.
    const { records, fields, zone } = setupOf(m.format, m.tasks, m.resources, m.split);
    store = createStore<Row>({ getId: (r) => r.id, records });
    scheduler = autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar, calendars, ...(zone && { zone }), ...(m.onConflict && { onConflict: m.onConflict }) });
  } else if ('changes' in m) {
    store.transact(
      (d) => {
        for (const [id, r] of m.changes) {
          if (r === null) d.remove(id);
          else if (d.get(id)) d.update(id, () => r);
          else d.add(r);
        }
      },
      { origin: 'load' },
    );
  } else {
    const preview = scheduler!.preview((d) => {
      for (const r of m.records) d.update(r.id, () => r);
    });
    postMessage({ seq: m.seq, preview });
  }
});
