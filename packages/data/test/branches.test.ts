// Rows a server groups or nests, a window for each open branch, over a million records.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type RangeProvider, type RowRequest, type ServerQuery } from '@flowact/data';
import { fakeRange } from './fake.ts';

interface Rec {
  readonly id: number;
  readonly region: string;
  readonly team: string;
  readonly cost: number;
}

const N = 1_000_000;
const REGIONS = ['EU', 'JP', 'KR', 'US'];
const TEAMS = 250;
/** Record `i` is in region i % 4 and team (i / 4) % 250, and costs 1. */
const make = (i: number): Rec => ({ id: i, region: REGIONS[i % 4]!, team: `T${Math.floor(i / 4) % TEAMS}`, cost: 1 });
const PER_REGION = N / 4;
const PER_TEAM = PER_REGION / TEAMS;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function million() {
  const requests: RowRequest[] = [];
  const provider: RangeProvider<Rec> = {
    support: { sort: [], maxSort: 0, filter: {}, group: { keys: { region: ['value'], team: ['value'] }, depth: 2 } },
    async loadRows(request) {
      requests.push(request);
      const { parent = [], start, count } = request;
      if (parent.length === 0) return { records: [], groups: REGIONS.map((value) => ({ value, count: PER_REGION, rows: TEAMS, aggregates: { cost: PER_REGION } })), end: true, totals: { cost: N } };
      const last = (n: number) => Math.min(n, start + count);
      if (parent.length === 1) {
        const groups = Array.from({ length: last(TEAMS) - start }, (_, k) => ({ value: `T${start + k}`, count: PER_TEAM, aggregates: { cost: PER_TEAM } }));
        return { records: [], groups, end: last(TEAMS) === TEAMS };
      }
      const [region, team] = [REGIONS.indexOf(parent[0] as string), Number(String(parent[1]).slice(1))];
      return { records: Array.from({ length: last(PER_TEAM) - start }, (_, k) => make(((start + k) * TEAMS + team) * 4 + region)), end: last(PER_TEAM) === PER_TEAM };
    },
    save: async () => ({}),
  };
  const store = createStore<Rec>({ getId: (r) => r.id });
  return { requests, store, connection: connect(store, provider, { getId: (r) => r.id }) };
}

const query: ServerQuery = { sort: [], filters: {}, zone: 'UTC', group: [{ col: 'region' }, { col: 'team' }] };

test('a million records in two levels: a branch is asked for the rows that show, once, and its totals are the server\'s', async () => {
  const { requests, store, connection } = million();
  const top = connection.rows!(query);
  top.show(0, 20);
  await tick();
  assert.deepEqual([top.length, top.counted, top.totals], [4, true, { cost: N }]);
  assert.deepEqual(top.group(1), { value: 'JP', count: PER_REGION, rows: TEAMS, aggregates: { cost: PER_REGION } });
  assert.deepEqual([top.id(1), top.indexOf('["JP"]')], [undefined, 1]);
  const teams = connection.rows!(query, { parent: ['JP'], count: TEAMS });
  assert.deepEqual([teams.length, teams.counted], [TEAMS, true]);
  teams.show(120, 140);
  await tick();
  assert.equal(teams.group(130)!.value, 'T130');
  const leaf = connection.rows!(query, { parent: ['JP', 'T130'], count: PER_TEAM });
  leaf.show(500, 530);
  await tick();
  assert.deepEqual(requests.map((r) => [r.parent, r.start, r.count]), [[[], 0, 100], [['JP'], 100, 100], [['JP', 'T130'], 500, 100]]);
  assert.equal(store.size, 100);
  assert.deepEqual(store.get(leaf.id(500)!), make((500 * TEAMS + 130) * 4 + 1));
  leaf.show(0, 0); // closed
  leaf.show(500, 530); // open again
  await tick();
  assert.equal(requests.length, 3);
  assert.equal(top.totalsStale, false);
  store.transact((d) => d.update(leaf.id(500)!, { cost: 5 }));
  assert.equal(top.totalsStale, true);
});

test('a tree sends the path of ids and reads each record\'s child count', async () => {
  const server = fakeRange<{ id: string }>();
  const store = createStore<{ id: string }>({ getId: (r) => r.id });
  const connection = connect(store, server.provider, { getId: (r) => r.id });
  const tree: ServerQuery = { sort: [], filters: {}, zone: 'UTC', tree: true };
  const top = connection.rows!(tree);
  top.show(0, 5);
  assert.deepEqual(server.rows[0]!.request.parent, []);
  server.rows[0]!.resolve({ records: [{ id: 'a' }, { id: 'b' }], children: [2], end: true });
  await tick();
  assert.deepEqual([top.children(0), top.children(1), top.indexOf('b')], [2, 0, 1]);
  connection.rows!(tree, { parent: ['a'], count: 2 }).show(0, 5);
  assert.deepEqual([server.rows[1]!.request.parent, server.rows[1]!.request.count], [['a'], 2]);
});

test('without group or tree an adapter gets the request it always got; one that ignores the groups fails the rows', async () => {
  const server = fakeRange<{ id: string }>();
  const store = createStore<{ id: string }>({ getId: (r) => r.id });
  const connection = connect(store, server.provider, { getId: (r) => r.id });
  connection.rows!({ sort: [], filters: {}, zone: 'UTC' }, { parent: ['x'] }).show(0, 5);
  assert.equal('parent' in server.rows[0]!.request, false);
  const grouped = connection.rows!({ ...query });
  grouped.show(0, 5);
  server.rows[1]!.resolve({ records: [{ id: 'a' }], end: true });
  await tick();
  assert.match(String(grouped.error(0)), /answered no groups/);
});
