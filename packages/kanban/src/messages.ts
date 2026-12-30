import type { Id } from '@flowact/data';
import type { MoveRefusal } from './board.ts';

/**
 * Replaceable texts: every label, name, and announcement the board shows. The defaults are English; a translation is a
 * table passed as `messages`, with the plural rules of its language in the functions that take a count. `cardDate` text
 * follows the `locale`, `hourCycle` and `calendarSystem` options instead.
 */
export interface KanbanMessages {
  /** Region name without a `label`. */
  readonly board: string;
  /** Keyboard help of a card; `editable` when Enter opens an editor, `related` when R moves through related cards. */
  help(editable: boolean, related: boolean): string;
  /** Description of a selected card. */
  readonly selected: string;
  readonly dropPosition: string;
  /** A card whose text is empty. */
  readonly card: string;
  /** WIP state of a column header, `inLane` when a lane cell holds the breach, or of a cell. */
  wip(state: 'at' | 'over' | 'blocked', inLane: boolean): string;
  /** `state` is `wip` text, '' within the limit. */
  column(label: string, count: number, limit: number | null, state: string): string;
  lane(label: string, count: number): string;
  toggleColumn(collapsed: boolean, label: string): string;
  toggleLane(collapsed: boolean, label: string): string;
  /** A cell holds `count` cards and renders `shown` of them. */
  cell(name: string, shown: number, count: number, limit: number | null, state: string): string;
  /** The keyboard drop position: `index` of `of` in the cell `name`. */
  position(name: string, index: number, of: number): string;
  /** `place` names the cell or column of a WIP refusal. */
  refused(refusal: MoveRefusal, place: string): string;
  dropBlocked(reason: string): string;
  /** Read when a drag of a card `readOnly` locks is refused. */
  readOnly(name: string): string;
  /** Name of a multi-card drag. */
  cards(count: number): string;
  pickedUp(name: string, position: string): string;
  dropped(name: string, position: string): string;
  /** A drop where the cards already were: nothing moved. */
  notMoved(name: string, position: string): string;
  cannotMove(name: string, reason: string): string;
  /**
   * Why the store refused a drop or an editor save, as a `beforeCommit` hook such as `refuseOverlap` of
   * `@flowact/scheduling` does by throwing; also a save that threw. Default: the error's message. A drop shows it
   * through `cannotMove`.
   */
  writeFailed(error: unknown): string;
  readonly moveCancelled: string;
  /** A drag on a sorted board (`sort`): it moves cards between cells, not inside one. */
  readonly sorted: string;
  /** Ctrl/Cmd+Z or redo on the board. */
  history(kind: 'undo' | 'redo'): string;
  selection(selected: boolean, count: number): string;
  editCard(name: string): string;
  /** Name of a card's relation marker: the card is related to `count` other cards. */
  related(count: number): string;
  /** R moved focus to related card `index` of `of`. */
  relatedCard(index: number, of: number): string;
  /** R on a card none of whose related cards is shown. */
  readonly noRelated: string;
  /** Name of the editor's combobox that adds a relation. */
  readonly addRelation: string;
  /** A relation in the editor's list: the related card's name and the relation's `kind`, an opaque string from the data. */
  relation(name: string, kind: string | undefined): string;
  /** Name of a related card missing from the store. */
  missingCard(id: Id): string;
  /** Name of the button that removes the relation `relation` (the `relation` text). */
  removeRelation(relation: string): string;
  /** The editor added or removed the relation `relation`. */
  relationChanged(added: boolean, relation: string): string;
  readonly editDiscarded: string;
  /** Name of the icon on the date of an overdue card (`KanbanOptions.overdue`). */
  readonly overdue: string;
  readonly cancel: string;
  readonly save: string;
}

const WIP = { at: 'at limit', over: 'over limit', blocked: 'blocked' } as const;
const noun = (count: number): string => (count === 1 ? 'card' : 'cards');

export const DEFAULT_MESSAGES: Required<KanbanMessages> = {
  board: 'Kanban board',
  help: (editable, related) =>
    `Space picks up the card or the selected cards, arrow keys move them, Space drops, Escape cancels. Control Space selects.${editable ? ' Enter edits the card.' : ''}${related ? ' R moves to the next related card, Shift R to the previous.' : ''}`,
  selected: 'selected',
  dropPosition: 'Drop position',
  card: 'card',
  wip: (state, inLane) => `${WIP[state]}${inLane ? ' in a lane' : ''}`,
  column: (label, count, limit, state) => `${label}, ${count}${limit === null ? '' : ` of ${limit}`} ${noun(limit ?? count)}${state && `, ${state}`}`,
  lane: (label, count) => `${label}, ${count} ${noun(count)}`,
  toggleColumn: (collapsed, label) => `${collapsed ? 'Expand' : 'Collapse'} column ${label}`,
  toggleLane: (collapsed, label) => `${collapsed ? 'Expand' : 'Collapse'} lane ${label}`,
  cell(name, shown, count, limit, state) {
    const hidden = shown < count;
    const cap = limit === null ? '' : hidden ? `, limit ${limit}` : ` of ${limit}`;
    return `${name}, ${hidden ? `${shown} of ${count} ${noun(count)} shown${cap}` : `${count}${cap} ${noun(limit ?? count)}`}${state && `, ${state}`}`;
  },
  position: (name, index, of) => `${name}, position ${index} of ${of}.`,
  refused(r, place) {
    switch (r.reason) {
      case 'wip':
        return `${place} allows ${r.limit} ${noun(r.limit)}; the move would make ${r.count}.`;
      case 'unknown-column':
        return `${String(r.column)} is not a column cards can move to.`;
      case 'unknown-lane':
        return `${String(r.lane)} is not a lane cards can move to.`;
      case 'unknown-card':
        return 'A moved card no longer exists.';
      case 'stale':
        return 'The board changed during the move. Try again.';
      case 'not-allowed':
        return 'This card cannot go here.';
    }
  },
  dropBlocked: (reason) => `Drop blocked here. ${reason}`,
  readOnly: (name) => `${name} is read only`,
  cards: (count) => `${count} ${noun(count)}`,
  pickedUp: (name, position) => `Picked up ${name}. ${position} Arrow keys move, Space drops, Escape cancels.`,
  dropped: (name, position) => `Dropped ${name} in ${position}`,
  notMoved: (name, position) => `${name} did not move: still at ${position}`,
  cannotMove: (name, reason) => `Cannot move ${name}. ${reason}`,
  writeFailed: (error) => (error instanceof Error ? error.message : String(error)),
  moveCancelled: 'Move cancelled.',
  sorted: 'The board is sorted: cards keep the sort order inside a cell.',
  history: (kind) => (kind === 'undo' ? 'Undone' : 'Redone'),
  selection: (selected, count) => `${selected ? 'Selected' : 'Not selected'}, ${count} in selection.`,
  editCard: (name) => `Edit ${name}`,
  related: (count) => `${count} related ${noun(count)}`,
  relatedCard: (index, of) => `Related card ${index} of ${of}.`,
  noRelated: 'No related cards shown.',
  addRelation: 'Add related card',
  relation: (name, kind) => (kind === undefined ? name : `${name} (${kind})`),
  missingCard: (id) => `Missing card ${String(id)}`,
  removeRelation: (relation) => `Remove ${relation}`,
  relationChanged: (added, relation) => `${added ? 'Added' : 'Removed'} ${relation}.`,
  editDiscarded: 'Edit discarded: the card was removed.',
  overdue: 'Overdue',
  cancel: 'Cancel',
  save: 'Save',
};
