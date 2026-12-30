// Edit session state machine: every state against every event. An invalid value keeps the cell in edit
// mode, Escape discards the draft, and a pending async check blocks the commit until it settles.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDLE, transition, type EditEvent, type EditState } from '../src/edit.ts';

type S = EditState<string>;
type E = EditEvent<string>;
const cell = { row: 7, col: 'qty' };
const states: Record<string, S> = {
  idle: IDLE,
  editing: { kind: 'editing', cell },
  validating: { kind: 'validating', cell, then: 'down', token: 3 },
  committing: { kind: 'committing', cell, value: 12, then: 'down' },
  error: { kind: 'error', cell, message: 'not a number' },
};
const events: Record<string, E> = {
  start: { type: 'start', cell: { row: 8, col: 'name' } },
  input: { type: 'input' },
  commit: { type: 'commit', then: 'right', token: 4 },
  'validated ok': { type: 'validated', token: 3, message: null, value: 12 },
  'validated error': { type: 'validated', token: 3, message: 'too big', value: null },
  'validated stale': { type: 'validated', token: 2, message: null, value: 12 },
  written: { type: 'written' },
  failed: { type: 'failed', message: 'write threw' },
  cancel: { type: 'cancel' },
};

// `same` means the event does not apply and the state comes back by identity.
const expected: Record<string, Record<string, S | 'same'>> = {
  idle: {
    start: { kind: 'editing', cell: { row: 8, col: 'name' } },
    input: 'same', commit: 'same', 'validated ok': 'same', 'validated error': 'same', 'validated stale': 'same', written: 'same', failed: 'same', cancel: 'same',
  },
  editing: {
    start: 'same',
    input: { kind: 'editing', cell },
    commit: { kind: 'validating', cell, then: 'right', token: 4 },
    'validated ok': 'same', 'validated error': 'same', 'validated stale': 'same', written: 'same', failed: 'same',
    cancel: IDLE,
  },
  validating: {
    start: 'same',
    input: { kind: 'editing', cell },
    commit: 'same',
    'validated ok': { kind: 'committing', cell, value: 12, then: 'down' },
    'validated error': { kind: 'error', cell, message: 'too big' },
    'validated stale': 'same', written: 'same', failed: 'same',
    cancel: IDLE,
  },
  committing: {
    start: 'same', input: 'same', commit: 'same', 'validated ok': 'same', 'validated error': 'same', 'validated stale': 'same',
    written: IDLE,
    failed: { kind: 'error', cell, message: 'write threw' },
    cancel: 'same',
  },
  error: {
    start: 'same',
    input: { kind: 'editing', cell },
    commit: { kind: 'validating', cell, then: 'right', token: 4 },
    'validated ok': 'same', 'validated error': 'same', 'validated stale': 'same', written: 'same', failed: 'same',
    cancel: IDLE,
  },
};

test('every state against every event matches the table', () => {
  for (const [s, state] of Object.entries(states)) {
    for (const [e, event] of Object.entries(events)) {
      const want = expected[s]?.[e];
      assert.ok(want !== undefined, `table has ${s} x ${e}`);
      const got = transition(state, event);
      if (want === 'same') assert.equal(got, state, `${s} x ${e} is a no-op`);
      else assert.deepEqual(got, want, `${s} x ${e}`);
    }
  }
});

test('property: random event runs never commit an unvalidated draft or a stale check', () => {
  let seed = 42;
  const rand = (n: number): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed % n;
  };
  for (let run = 0; run < 500; run++) {
    let state: S = IDLE;
    let token = 0;
    /** The token of the commit that is still waiting, as the grid tracks it. */
    let open: number | null = null;
    for (let step = 0; step < 30; step++) {
      const k = rand(7);
      const event: E =
        k === 0 ? { type: 'start', cell }
        : k === 1 ? { type: 'input' }
        : k === 2 ? { type: 'commit', then: 'down', token: ++token }
        : k === 3 ? { type: 'validated', token: rand(token + 1), message: rand(2) ? null : 'bad', value: rand(9) }
        : k === 4 ? { type: 'written' }
        : k === 5 ? { type: 'failed', message: 'x' }
        : { type: 'cancel' };
      const next = transition(state, event);
      if (next.kind === 'validating' && state.kind !== 'validating') open = next.token;
      if (next.kind === 'committing') {
        assert.equal(state.kind, 'validating', 'committing only from validating');
        assert.ok(event.type === 'validated' && event.token === open && event.message === null, 'only the open check passing commits');
        assert.equal(next.value, event.value);
      }
      if (next.kind !== 'idle' && state.kind !== 'idle') assert.deepEqual(next.cell, state.cell, 'a session keeps its cell');
      state = next;
    }
  }
});
