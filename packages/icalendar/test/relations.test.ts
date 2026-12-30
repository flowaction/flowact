// RELATED-TO (RFC 5545 3.8.4.5) read as relations from the contract fixture and written back. Expected lines are written
// by hand from the fixture lines.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { icsRelations, readIcs, writeIcs, type IcsRecord } from '@flowact/icalendar';

const raw = readFileSync(new URL('../../../fixtures/contracts/icalendar/todos.ics', import.meta.url));
const todos = readIcs(new Uint8Array(raw));
const byUid = (uid: string) => todos.records.find((r) => r.id === `${uid}@contract.example`)!;
const lines = (text: string) => text.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean);
const todo = (...properties: string[]): IcsRecord => ({ name: 'VTODO', id: 'x', properties: ['UID:x', ...properties], components: [] });

test('every RELATED-TO line reads as its UID and RELTYPE; a line without RELTYPE is a PARENT', () => {
  assert.deepEqual(
    todos.records.map((r) => [r.id, icsRelations.read(r)] as const).filter(([, rs]) => rs.length),
    [
      ['vendor-reply@contract.example', [{ source: 'spec-draft@contract.example', kind: 'SIBLING' }]],
      ['review-pass@contract.example', [{ source: 'spec-draft@contract.example', kind: 'PARENT' }]],
      ['desk-move@contract.example', [{ source: 'office-lease@contract.example', kind: 'SIBLING' }]],
    ],
  );
  assert.deepEqual(icsRelations.read(todo('RELATED-TO:a\\,b', 'related-to;reltype=child;X-NOTE="q;:":c')), [
    { source: 'a,b', kind: 'PARENT' },
    { source: 'c', kind: 'CHILD' },
  ]);
});

test('writing the relations read gives the same record, and an export of every record is the fixture', () => {
  for (const r of todos.records) assert.equal(icsRelations.write(r, icsRelations.read(r)), r);
  assert.deepEqual(lines(writeIcs(todos, todos.records.map((r) => icsRelations.write(r, icsRelations.read(r))))), lines(raw.toString('utf8')));
});

test('a kept relation keeps its line as written; a dropped one loses its line; a new one is added last, SIBLING without kind', () => {
  const r = todo('RELATED-TO;X-NOTE=kept;RELTYPE=sibling:a', 'SUMMARY:s', 'RELATED-TO:b');
  const next = icsRelations.write(r, [{ source: 'a', kind: 'SIBLING' }, { source: 'c;d' }, { source: 'e', kind: 'child' }]);
  assert.deepEqual(next.properties, ['UID:x', 'RELATED-TO;X-NOTE=kept;RELTYPE=sibling:a', 'SUMMARY:s', 'RELATED-TO;RELTYPE=SIBLING:c\\;d', 'RELATED-TO;RELTYPE=CHILD:e']);
  assert.deepEqual(icsRelations.read(next), [{ source: 'a', kind: 'SIBLING' }, { source: 'c;d', kind: 'SIBLING' }, { source: 'e', kind: 'CHILD' }]);
  assert.throws(() => icsRelations.write(r, [{ source: 'a', kind: 'X:Y' }]), RangeError);
});

test('a relation added to a fixture record exports as one more line, and the relation to a missing UID stays', () => {
  const desk = byUid('desk-move');
  const edited = icsRelations.write(desk, [...icsRelations.read(desk), { source: 'vendor-reply@contract.example' }]);
  const out = lines(writeIcs(todos, todos.records.map((r) => (r === desk ? edited : r))));
  const want = lines(raw.toString('utf8'));
  want.splice(want.indexOf('RELATED-TO;RELTYPE=SIBLING:office-lease@contract.example') + 1, 0, 'RELATED-TO;RELTYPE=SIBLING:vendor-reply@contract.example');
  assert.deepEqual(out, want);
  const back = readIcs(writeIcs(todos, [edited])).records[0]!;
  assert.deepEqual(icsRelations.read(back), [
    { source: 'office-lease@contract.example', kind: 'SIBLING' },
    { source: 'vendor-reply@contract.example', kind: 'SIBLING' },
  ]);
});
