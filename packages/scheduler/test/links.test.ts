import assert from 'node:assert/strict';
import test from 'node:test';
import type { Id } from '@flowact/data';
import { linkProblem, nextLink, type ItemLink } from '@flowact/timeline/internal';
import { fixedAxis } from '@flowact/virtual';
import type { Occurrence } from '../src/events.ts';
import type { ResourceRow } from '../src/layout.ts';
import { DEFAULT_LINK_MESSAGES } from '../src/link-messages.ts';
import { timelineLinks } from '../src/links.ts';

const LANE = 24;
const ROW = 53;
const occ = (id: Id, start: number): Occurrence => ({ id, start, end: start + 1, allDay: false }) as unknown as Occurrence;
const row = (...items: [id: Id, start: number, x: number, lane?: number][]): ResourceRow =>
  ({ items: items.map(([id, start, x, lane = 0]) => ({ occurrence: occ(id, start), x, width: 20, lane })), lanes: 2, more: [], buffers: [] }) as unknown as ResourceRow;
const lines = (layout: ResourceRow[], days: readonly number[] | null, ...links: [Id, Id][]) =>
  timelineLinks({ rows: layout as never, layout, axis: fixedAxis(layout.length, ROW), head: () => 0, lanes: 3, days }, LANE, links.map(([source, target], i): ItemLink => ({ id: `${target}:${i}`, source, target, type: 'FS' })));
/** Where a line starts and where it ends. */
const ends = (l: { readonly points: readonly number[] } | undefined): number[] => [...(l?.points.slice(0, 2) ?? []), ...(l?.points.slice(-2) ?? [])];

test('a line leaves the end of one event and enters the start of the next, at the middle of their boxes', () => {
  const [l] = lines([row(['a', 1, 0]), row(['b', 5, 100, 1])], null, ['a', 'b']);
  assert.deepEqual(ends(l), [20, 2 + 11, 100, ROW + 2 + LANE + 11]);
});

test('an event that is not drawn has no line', () => {
  assert.deepEqual(lines([row(['a', 1, 0])], null, ['a', 'b'], ['b', 'a']), []);
});

test('a series is joined at its earliest instance, and an event in several rows in the first', () => {
  const [l] = lines([row(['a', 1, 0], ['s', 9, 200]), row(['s', 5, 100], ['s', 9, 200])], null, ['a', 's']);
  assert.deepEqual(ends(l), [20, 13, 100, ROW + 13]);
  const [m] = lines([row(['a', 1, 0], ['b', 5, 100]), row(['b', 5, 100])], null, ['a', 'b']);
  assert.deepEqual(ends(m), [20, 13, 100, 13]);
});

test('an event over several days of the day timeline is left on its last day and entered on its first', () => {
  const layout = [row(['a', 1, 300]), row(['a', 1, 0], ['b', 30, 200]), row(['b', 30, 0]), row(['c', 50, 100])];
  const [l, m] = lines(layout, [0, 1, 2, 3], ['a', 'b'], ['b', 'c']);
  assert.deepEqual(ends(l), [20, ROW + 13, 200, ROW + 13]);
  assert.deepEqual(ends(m), [20, 2 * ROW + 13, 100, 3 * ROW + 13]);
});

test('a link that joins an event to itself, repeats one, or closes a circle is a problem', () => {
  const next: Record<string, string[]> = { a: ['b'], b: ['c'] };
  const after = (id: string): string[] => next[id] ?? [];
  assert.equal(linkProblem('a', 'a', 'FS', [], after)?.kind, 'self');
  assert.equal(linkProblem('a', 'b', 'FS', [{ source: 'a' }], after)?.kind, 'duplicate');
  assert.equal(linkProblem('a', 'b', 'SS', [{ source: 'a' }], after), null);
  assert.deepEqual(linkProblem('c', 'a', 'FS', [], after), { kind: 'cycle', path: ['a', 'b', 'c'] });
});

test('K goes around the links of an event, and back with Shift', () => {
  const ring = ['x', 'y', 'z'].map((id) => ({ id, source: 1, target: 2, type: 'FS' as const }));
  const from = (id?: string) => new Map(ring.filter((l) => l.id === id).map((l) => [l.id, l]));
  assert.equal(nextLink(ring, from(), false)?.id, 'x');
  assert.equal(nextLink(ring, from(), true)?.id, 'z');
  assert.equal(nextLink(ring, from('z'), false)?.id, 'x');
  assert.equal(nextLink([], from(), false), undefined);
});

test('the texts name what an event waits for and what waits for it', () => {
  const m = DEFAULT_LINK_MESSAGES;
  assert.equal(m.links([], []), '');
  assert.equal(m.links(['A', 'B'], ['C']), 'depends on A, B, followed by C');
  assert.equal(m.unlinked(2, 'A', 'B', 'FS'), 'Deleted 2 links');
});
