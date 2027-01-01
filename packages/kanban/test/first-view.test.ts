// The table a server writes for a board: the columns side by side with the app's text of each card.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { kanbanFirstView, type KanbanOptions } from '../src/index.ts';

interface Card {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly team: string;
  readonly rank: string;
}
const options: KanbanOptions<Card> = {
  store: createStore<Card>({
    getId: (c) => c.id,
    records: [
      { id: '1', name: 'Two', status: 'todo', team: 'a', rank: 'b' },
      { id: '2', name: 'One <br>', status: 'todo', team: 'a', rank: 'a' },
      { id: '3', name: 'Done', status: 'done', team: 'b', rank: 'a' },
    ],
  }),
  column: 'status',
  columns: [{ id: 'todo', label: 'To do', limit: { max: 3 } }, { id: 'done', label: 'Done' }],
  rank: 'rank',
  cardHeight: 60,
  card: () => assert.fail('the card is drawn in a browser only'),
};
const rows = (html: string): string[] => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => m[1]!.replace(/<\/t[hd]>/g, '|').replace(/<\/li>/g, ';').replace(/<[^>]*>/g, ''));

test('the columns hold their cards in order, with counts and limits', () => {
  assert.deepEqual(rows(kanbanFirstView(options, { card: (c) => c.name })), ['To do 2 / 3|Done 1|', 'One &lt;br&gt;;Two;|Done;|']);
});

test('lanes are rows, and the limit holds for a cell', () => {
  const lanes = { ...options, lane: 'team' as const, lanes: [{ id: 'a', label: 'Red' }, { id: 'b', label: 'Blue' }] };
  assert.deepEqual(rows(kanbanFirstView(lanes, { card: (c) => c.name, rows: 1 })).slice(1), ['Red 2|', 'One &lt;br&gt;;+1;||', 'Blue 1|', '|Done;|']);
});

test('a collapsed column holds no card and is narrow, a collapsed lane is its header alone', () => {
  const html = kanbanFirstView({ ...options, collapsed: { columns: ['todo'], lanes: [] } }, { card: (c) => c.name });
  assert.deepEqual(rows(html), ['To do 2 / 3|Done 1|', '|Done;|']);
  assert.match(html, /<col width="48">/);
  const lanes = { ...options, lane: 'team' as const, lanes: [{ id: 'a', label: 'Red' }, { id: 'b', label: 'Blue' }], collapsed: { columns: [], lanes: ['a'] } };
  assert.deepEqual(rows(kanbanFirstView(lanes, { card: (c) => c.name })).slice(1), ['Red 2|', 'Blue 1|', '|Done;|']);
});

test('a card has the board\'s height, and with `auto` the height of its text', () => {
  const css = (cardHeight: number | 'auto') => /li\{[^}]*\}/.exec(kanbanFirstView({ ...options, cardHeight }, { card: (c) => c.name }))![0];
  assert.match(css(60), /height:60px/);
  assert.doesNotMatch(css('auto'), /height:/);
});
