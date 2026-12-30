/**
 * The cell edit session as a state machine. One session at a time; the cell is a record id and a
 * column id, so the session follows its record through sorting and re-derivation. `A` is what to
 * do once the value is written (where focus goes); transitions carry it without reading it.
 */
import type { Id, Scalar } from '@flowact/data';

export interface EditCell {
  readonly row: Id;
  readonly col: string;
}

/**
 * - `editing`: the editor is open. The grid reads its draft on commit.
 * - `validating`: a commit waits for an async validator; `token` names that attempt.
 * - `committing`: the value passed validation and is being written.
 * - `error`: parsing, validation, or the write failed; the editor stays open with `message`.
 */
export type EditState<A> =
  | { readonly kind: 'idle' }
  | { readonly kind: 'editing'; readonly cell: EditCell }
  | { readonly kind: 'validating'; readonly cell: EditCell; readonly then: A; readonly token: number }
  | { readonly kind: 'committing'; readonly cell: EditCell; readonly value: Scalar; readonly then: A }
  | { readonly kind: 'error'; readonly cell: EditCell; readonly message: string };

export type EditEvent<A> =
  | { readonly type: 'start'; readonly cell: EditCell }
  | { readonly type: 'input' }
  | { readonly type: 'commit'; readonly then: A; readonly token: number }
  /** A validation result for attempt `token`: an error message, or null with the parsed `value`. */
  | { readonly type: 'validated'; readonly token: number; readonly message: string | null; readonly value: Scalar }
  | { readonly type: 'written' }
  | { readonly type: 'failed'; readonly message: string }
  | { readonly type: 'cancel' };

export const IDLE: EditState<never> = { kind: 'idle' };

/** Returns `state` itself for an event that does not apply, so callers can tell a no-op by identity. */
export function transition<A>(state: EditState<A>, event: EditEvent<A>): EditState<A> {
  switch (state.kind) {
    case 'idle':
      return event.type === 'start' ? { kind: 'editing', cell: event.cell } : state;
    case 'editing':
    case 'error':
      if (event.type === 'input') return { kind: 'editing', cell: state.cell };
      if (event.type === 'commit') return { kind: 'validating', cell: state.cell, then: event.then, token: event.token };
      return event.type === 'cancel' ? IDLE : state;
    case 'validating':
      // Typing during an async check abandons it: its result arrives under a stale token.
      if (event.type === 'input') return { kind: 'editing', cell: state.cell };
      if (event.type === 'cancel') return IDLE;
      if (event.type !== 'validated' || event.token !== state.token) return state;
      return event.message === null
        ? { kind: 'committing', cell: state.cell, value: event.value, then: state.then }
        : { kind: 'error', cell: state.cell, message: event.message };
    case 'committing':
      if (event.type === 'written') return IDLE;
      return event.type === 'failed' ? { kind: 'error', cell: state.cell, message: event.message } : state;
  }
}
