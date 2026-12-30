import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MESSAGES, type KanbanMessages, type KanbanOptions } from '../src/index.ts';

test('a partial table type-checks as the messages option; a member of the wrong type does not', () => {
  const options: Pick<KanbanOptions<unknown>, 'messages'> = { messages: { save: 'Speichern', cards: (n) => `${n} Karten` } };
  // @ts-expect-error a function member takes no string
  const wrong: Partial<KanbanMessages> = { cards: 'Karten' };
  assert.equal(options.messages?.save, 'Speichern');
  assert.equal(typeof wrong.cards, 'string');
});

test('undo and redo announce the wording Grid and Gantt use', () => {
  assert.deepEqual([DEFAULT_MESSAGES.history('undo'), DEFAULT_MESSAGES.history('redo')], ['Undone', 'Redone']);
});

test('English counts take the singular for 1 and the plural otherwise', () => {
  const m = DEFAULT_MESSAGES;
  assert.deepEqual([m.lane('Team a', 1), m.lane('Team a', 2), m.lane('Team a', 0)], ['Team a, 1 card', 'Team a, 2 cards', 'Team a, 0 cards']);
  assert.deepEqual([m.cards(1), m.cards(2)], ['1 card', '2 cards']);
  assert.deepEqual([m.column('Open', 1, null, ''), m.column('Open', 1, 1, 'at limit'), m.column('Open', 1, 3, '')], ['Open, 1 card', 'Open, 1 of 1 card, at limit', 'Open, 1 of 3 cards']);
  assert.deepEqual([m.cell('Open', 1, 1, null, ''), m.cell('Open', 0, 1, null, ''), m.cell('Open', 1, 2, 1, 'over limit')], ['Open, 1 card', 'Open, 0 of 1 card shown', 'Open, 1 of 2 cards shown, limit 1, over limit']);
  assert.equal(m.refused({ reason: 'wip', scope: 'column', column: 'a', lane: null, limit: 1, count: 2 }, 'Open'), 'Open allows 1 card; the move would make 2.');
  assert.deepEqual([m.related(1), m.related(2)], ['1 related card', '2 related cards']);
});
