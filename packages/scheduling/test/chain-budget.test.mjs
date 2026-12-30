// The scheduling performance criterion. Budgets are 3x the median measured by
// bench/chain.ts on an Apple M4 Pro, rounded up to a whole ms: preview 0.52 ms and commit 1.07 ms.
import { test } from 'node:test';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { median, timeCalendarSwap, timeChainEdit } from './chain.ts';

const PREVIEW_MS = 2;
const COMMIT_MS = 4;
// A calendar change reschedules everything, so it is budgeted whole: the criterion in the calendar editing design.
const CALENDAR_MS = 300;

test(`FS chain of 1,000 tasks, first task moved one working day: preview median under ${PREVIEW_MS} ms, commit under ${COMMIT_MS} ms`, async (t) => {
  await timingGate(t, 'FS 1,000 chain recalculation', async () => {
    const { preview, commit } = timeChainEdit(15);
    const p = median(preview);
    const c = median(commit);
    t.diagnostic(`preview median ${p.toFixed(2)} ms (${preview.map((x) => x.toFixed(2)).join(', ')}); commit median ${c.toFixed(2)} ms (${commit.map((x) => x.toFixed(2)).join(', ')})`);
    timing.ok(p < PREVIEW_MS, `preview median ${p} ms`);
    timing.ok(c < COMMIT_MS, `commit median ${c} ms`);
  });
});

test(`the same chain with the actual fields given and a status date: preview under ${PREVIEW_MS} ms, commit under ${COMMIT_MS} ms`, async (t) => {
  await timingGate(t, 'FS 1,000 chain recalculation with actual fields', async () => {
    const { preview, commit } = timeChainEdit(15, { actuals: true });
    const p = median(preview);
    const c = median(commit);
    t.diagnostic(`preview median ${p.toFixed(2)} ms; commit median ${c.toFixed(2)} ms`);
    timing.ok(p < PREVIEW_MS, `preview median ${p} ms`);
    timing.ok(c < COMMIT_MS, `commit median ${c} ms`);
  });
});

test(`the same chain with every task solved for its length: preview under ${PREVIEW_MS} ms, commit under ${COMMIT_MS} ms`, async (t) => {
  await timingGate(t, 'FS 1,000 chain recalculation with the effort fields', async () => {
    const { preview, commit } = timeChainEdit(15, { effort: true });
    const p = median(preview);
    const c = median(commit);
    t.diagnostic(`preview median ${p.toFixed(2)} ms; commit median ${c.toFixed(2)} ms`);
    timing.ok(p < PREVIEW_MS, `preview median ${p} ms`);
    timing.ok(c < COMMIT_MS, `commit median ${c} ms`);
  });
});

test(`a chain of 10,000 tasks on another calendar: setCalendars median under ${CALENDAR_MS} ms`, async (t) => {
  await timingGate(t, 'FS 10,000 chain calendar change', async () => {
    const times = timeCalendarSwap(5);
    const m = median(times);
    t.diagnostic(`setCalendars median ${m.toFixed(2)} ms (${times.map((x) => x.toFixed(2)).join(', ')})`);
    timing.ok(m < CALENDAR_MS, `setCalendars median ${m} ms`);
  });
});
