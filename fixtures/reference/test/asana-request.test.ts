// Asana edits sent the way a data provider adapter sends them: a store edit through asanaTaskFields, saved by
// connect, whose provider turns each change into the asanaTaskUpdate body and throws its refusal. No UI path exists:
// Grid and Scheduler inputs keep a value's kind, so a switch between date-only and timed comes from code. The server
// stand-in applies the body to the task it holds and answers with it, so the store shows what the server holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type DataProvider } from '@flowact/data';
import { wallTime } from '@flowact/recurrence';
import type { TimeValue } from '@flowact/time';
import { asanaTaskFields, asanaTaskUpdate, type AsanaTask } from '@flowact/reference';

const ZONE = 'Asia/Seoul';
const KEYS = { start: ['start_on', 'start_at'], due: ['due_on', 'due_at'] } as const;
type Pair = keyof typeof KEYS;

/** Asana holding `task`. With `emptiesDay` a timed key in a body empties its date key; else the date key stays. */
function asana(task: AsanaTask, emptiesDay: boolean) {
  let held = task;
  const sent: Record<string, unknown>[] = [];
  const provider: DataProvider<AsanaTask> = {
    load: async () => [task],
    async save(changes) {
      for (const { before, after } of changes) {
        const body = asanaTaskUpdate(before!, after!);
        if ('refused' in body) throw new Error(body.refused);
        sent.push(body.data);
        held = { ...held, ...body.data };
        // A date key with a value wins over the timed key and drops the time (Asana staff answer, 2021-12).
        for (const [day, at] of Object.values(KEYS)) if (body.data[day] != null) held = { ...held, [at]: null };
        if (emptiesDay) for (const [day, at] of Object.values(KEYS)) if (at in body.data) held = { ...held, [day]: null };
      }
      return { records: [held] };
    },
  };
  return { provider, sent };
}

/** Writes `value` into `pair` of `task` in a connected store and waits for the save. */
async function edit(task: AsanaTask, pair: Pair, value: TimeValue | null, emptiesDay = false) {
  const store = createStore<AsanaTask>({ getId: (t) => t.gid });
  const server = asana(task, emptiesDay);
  let refusal: string | undefined;
  const c = connect(store, server.provider, { getId: (t) => t.gid, onReject: (e) => (refusal = (e as Error).message) });
  await c.ready;
  store.transact((d) => d.update(task.gid, () => asanaTaskFields[pair].write(task, value, ZONE)));
  await c.idle();
  const now = store.get(task.gid)!;
  return { sent: server.sent, refusal, shown: asanaTaskFields[pair].read(now, ZONE), dayKey: now[KEYS[pair][0]] };
}

const timed = (y: number, m: number, d: number, h: number): TimeValue => ({ wall: wallTime(y, m, d, h, 0), dateOnly: false });
const day = (y: number, m: number, d: number): TimeValue => ({ wall: wallTime(y, m, d), dateOnly: true });
const task = (keys: Record<string, string | null>): AsanaTask => ({ gid: '1', start_on: null, start_at: null, due_on: null, due_at: null, ...keys });

// 17:00 and 09:00 in Seoul are 08:00Z and 00:00Z.
const DUE_AT = '2026-12-11T08:00:00.000Z';
const START_AT = '2026-12-01T00:00:00.000Z';

test('asana request: a switch to timed sends the timed key alone, and the store reads the edit back whether Asana empties the date key or not', async () => {
  for (const emptiesDay of [false, true]) {
    const due = await edit(task({ start_on: '2026-12-01', due_on: '2026-12-11' }), 'due', timed(2026, 12, 11, 17), emptiesDay);
    assert.deepEqual(due.sent, [{ due_at: DUE_AT }], `due, emptiesDay ${emptiesDay}`);
    assert.deepEqual(due.shown, timed(2026, 12, 11, 17));
    assert.equal(due.dayKey, emptiesDay ? null : '2026-12-11', 'the store holds the server answer');
    assert.equal(due.refusal, undefined);
    const start = await edit(task({ start_on: '2026-12-01', due_at: DUE_AT }), 'start', timed(2026, 12, 1, 9), emptiesDay);
    assert.deepEqual(start.sent, [{ start_at: START_AT, due_at: DUE_AT }], `start, emptiesDay ${emptiesDay}`);
    assert.deepEqual(start.shown, timed(2026, 12, 1, 9));
    assert.equal(start.dayKey, emptiesDay ? null : '2026-12-01');
  }
});

test('asana request: a switch to date-only sends the date key alone and the store shows the date', async () => {
  const due = await edit(task({ start_at: START_AT, due_at: DUE_AT }), 'due', day(2026, 12, 11));
  assert.deepEqual(due.sent, [{ due_on: '2026-12-11' }]);
  assert.equal(due.refusal, undefined);
  assert.deepEqual(due.shown, day(2026, 12, 11));
  const start = await edit(task({ start_at: START_AT, due_at: DUE_AT }), 'start', day(2026, 12, 1));
  assert.deepEqual(start.sent, [{ start_on: '2026-12-01', due_at: DUE_AT }], 'a start edit still carries the due key it needs');
  assert.equal(start.refusal, undefined);
  assert.deepEqual(start.shown, day(2026, 12, 1));
});

test('asana request: clearing a pair that holds both keys sends the timed key as null alone', async () => {
  for (const emptiesDay of [true, false]) {
    const due = await edit(task({ due_on: '2026-12-11', due_at: DUE_AT }), 'due', null, emptiesDay);
    assert.deepEqual(due.sent, [{ due_at: null }], `emptiesDay ${emptiesDay}`);
    assert.equal(due.refusal, undefined);
    // Whether Asana empties due_on along with due_at is not documented, so the store shows the server's answer.
    assert.deepEqual(due.shown, emptiesDay ? null : day(2026, 12, 11), `emptiesDay ${emptiesDay}`);
  }
  const start = await edit(task({ start_on: '2026-12-01', start_at: START_AT, due_at: DUE_AT }), 'start', null, true);
  assert.deepEqual(start.sent, [{ start_at: null, due_at: DUE_AT }]);
  assert.equal(start.shown, null);
  const one = await edit(task({ due_at: DUE_AT }), 'due', null);
  assert.deepEqual(one.sent, [{ due_at: null }]);
  assert.equal(one.shown, null);
});
