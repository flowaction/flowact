import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id, RowSource } from '@flowact/data';
import {
  asMinute,
  assignmentField,
  CalendarError,
  mergeCalendars,
  taskCalendars,
  WorkCalendar,
  type Assignment,
  type DayHours,
  type ResourceSource,
} from '@flowact/scheduling';
import { int, rng } from './rng.ts';

const DAY = 1440;
const every = (hours: DayHours) => new WorkCalendar({ week: Array(7).fill(hours) });
const officeHours: DayHours = [[480, 720], [780, 1020]];
const office = new WorkCalendar({ week: [[], officeHours, officeHours, officeHours, officeHours, officeHours, []] });
const early = every([[360, 840]]);
const late = every([[720, 1200]]);
const night = every([[1200, 1440]]);
const calendars = new Map([['office', office], ['early', early], ['late', late], ['night', night]]);

interface Person {
  readonly calendar?: string;
}
const rows = <U>(entries: Map<Id, U>): RowSource<U> => ({ ids: () => [...entries.keys()], get: (id) => entries.get(id) });
const people = (entries: Record<string, Person>): ResourceSource<Person> => ({
  records: rows(new Map(Object.entries(entries))),
  calendar: (p) => p.calendar,
});
const on = (...resources: Id[]): Assignment[] => resources.map((resource) => ({ resource }));
const merged = (cal: WorkCalendar | undefined) => cal?.workingIntervals(asMinute(0), asMinute(14 * DAY));

test('task calendar resolution: each rule of the design, by its resulting key', () => {
  const resources = people({ ann: { calendar: 'early' }, bob: { calendar: 'late' }, cat: {}, dan: { calendar: 'early' }, eve: { calendar: 'missing' } });
  const cals = taskCalendars(office, calendars, resources);
  assert.equal(cals.key(undefined, []), undefined, 'no task calendar, no resources: the default calendar');
  assert.equal(cals.key('office', []), 'office', 'the task calendar alone');
  assert.equal(cals.key(undefined, on('cat')), undefined, 'a resource without a calendar limits nothing');
  assert.equal(cals.key('office', on('cat', 'zed')), 'office', 'a resource not in the source is ignored');
  assert.equal(cals.key(undefined, on('ann')), 'early', 'one resource calendar alone');
  assert.equal(cals.key('early', on('ann', 'dan')), 'early', 'the same key from the task and resources is one key');
  assert.equal(cals.key(undefined, [{ resource: 'ann', units: 0 }]), 'early', 'units 0 still sets the calendar');
  assert.equal(cals.key('office', on('ann', 'eve')), 'missing', 'an unknown key comes back as is, for the engine to report');
  assert.equal(calendars.size, 4, 'the given Map is not written');

  const both = cals.key(undefined, on('ann', 'bob'));
  assert.ok(both !== undefined && both.startsWith('\0'), `merged key ${JSON.stringify(both)}`);
  assert.deepEqual(merged(cals.calendars.get(both)), merged(mergeCalendars([early, late])));
  assert.equal(cals.key(undefined, on('bob', 'ann', 'bob')), both, 'order and repeats do not change the key');
  const three = cals.key('office', on('ann', 'bob', 'cat'));
  assert.notEqual(three, both);
  assert.deepEqual(merged(cals.calendars.get(three!)), merged(mergeCalendars([office, early, late])));
  assert.equal(cals.calendars.size, 6, 'the four given calendars and one per merged key set');
  assert.equal(cals.calendars.get('office'), office);
});

test('task calendar resolution reads resource calendars once, when it is made', () => {
  const entries = new Map<Id, Person>([['ann', { calendar: 'early' }]]);
  const cals = taskCalendars(office, calendars, { records: rows(entries), calendar: (p) => p.calendar });
  entries.set('ann', { calendar: 'late' });
  entries.set('bob', { calendar: 'night' });
  assert.equal(cals.key(undefined, on('ann', 'bob')), 'early');
});

test('task calendar resolution without calendars or resources', () => {
  const cals = taskCalendars(office);
  assert.equal(cals.key('office', on('ann')), 'office');
  assert.equal(cals.calendars.size, 0);
  assert.equal(taskCalendars(office, calendars, { records: rows(new Map([['ann', { calendar: 'early' }]])) }).key(undefined, on('ann')), undefined, 'no calendar accessor');
  assert.throws(() => taskCalendars(office, new Map([['\0x', office]])), RangeError, 'a given key in the merged key space');
});

test('task and resource calendars in the merged key space throw, whether or not that merged key exists yet', () => {
  const cals = taskCalendars(office, calendars, people({ ann: { calendar: 'early' }, bob: { calendar: 'late' } }));
  const both = cals.key(undefined, on('ann', 'bob'))!;
  assert.throws(() => cals.key(both, []), RangeError, 'a task calendar equal to a made merged key');
  assert.throws(() => cals.key('\0["x"]', on('ann')), RangeError, 'a task calendar no merged key has used');
  assert.throws(() => taskCalendars(office, calendars, people({ ann: { calendar: both } })), RangeError, 'a resource calendar');
});

test('no working time: a merged calendar with no weekly working time', () => {
  const resources = people({ ann: { calendar: 'early' }, bob: { calendar: 'late' }, nia: { calendar: 'night' }, fin: { calendar: 'finite' } });
  // Working only on day 10, the one day `finite` works the early shift.
  const finite = new WorkCalendar({ week: night.week, exceptions: [[10, [[360, 840]]]] });
  const empty = new WorkCalendar({ week: [[], [], [], [], [], [], []] });
  const cals = taskCalendars(office, new Map([...calendars, ['finite', finite], ['empty', empty]]), resources);
  assert.equal(cals.hasWork(cals.key(undefined, on('ann', 'bob'))), true, '6:00-14:00 and 12:00-20:00 share 12:00-14:00');
  assert.equal(cals.hasWork(cals.key(undefined, on('ann', 'nia'))), false, '6:00-14:00 and 20:00-24:00 share nothing');
  const once = cals.key(undefined, on('ann', 'fin'));
  assert.equal(cals.hasWork(once), false, 'working time on exception days only');
  assert.throws(() => cals.calendars.get(once!)!.add(asMinute(11 * DAY), 1), (e) => e instanceof CalendarError && e.code === 'no-working-time');
  assert.equal(cals.hasWork(undefined), true, 'the default calendar');
  assert.equal(cals.hasWork('empty'), false);
});

test('assignmentField: a key reads and writes the list, an accessor passes through', () => {
  interface Task {
    readonly id: string;
    readonly who?: readonly Assignment[];
  }
  const field = assignmentField<Task>('who');
  const bare: Task = { id: 'a' };
  assert.deepEqual(field.read(bare), []);
  assert.equal(field.write(bare, []), bare, 'writing none where the key is missing keeps the record');
  const one = field.write(bare, on('ann'));
  assert.deepEqual(one, { id: 'a', who: [{ resource: 'ann' }] });
  assert.deepEqual(bare, { id: 'a' }, 'the record is not changed');
  assert.deepEqual(field.write(one, []), { id: 'a', who: [] });
  const accessor = { read: () => [], write: (r: Task) => r, max: 1 };
  assert.equal(assignmentField<Task>(accessor), accessor);
});

function randomHours(random: () => number): DayHours {
  if (random() < 0.15) return [];
  const a = int(random, 0, 22);
  const b = int(random, a + 1, 24);
  return [[a * 60, b * 60]];
}

test('oracle: merged calendars match mergeCalendars of the expected keys on random calendars and assignments', (ctx) => {
  const seed = 20261120;
  const random = rng(seed);
  const verified = { none: 0, one: 0, merged: 0 };
  for (let c = 0; c < 40; c++) {
    const lo = int(random, -20000, 30000);
    const keys = Array.from({ length: int(random, 2, 6) }, (_, i) => `c${i}`);
    const given = new Map(
      keys.map((k) => {
        const exceptions = Array.from({ length: int(random, 0, 4) }, () => [lo + int(random, 0, 13), randomHours(random)] as const);
        return [k, new WorkCalendar({ week: Array.from({ length: 7 }, () => randomHours(random)), exceptions: new Map(exceptions) })];
      }),
    );
    const pick = () => keys[int(random, 0, keys.length - 1)]!;
    const staff = new Map<Id, Person>(Array.from({ length: 6 }, (_, i) => [`p${i}`, random() < 0.3 ? {} : { calendar: pick() }]));
    const cals = taskCalendars(office, given, { records: rows(staff), calendar: (p) => p.calendar });
    const sets = new Set<string>();
    for (let k = 0; k < 30; k++) {
      const label = `seed ${seed} project ${c} case ${k}`;
      const task = random() < 0.4 ? undefined : pick();
      const assignments = Array.from({ length: int(random, 0, 4) }, () => ({ resource: `p${int(random, 0, 7)}`, units: int(random, 0, 4) / 2 }));
      const expected = new Set([task, ...assignments.map((a) => staff.get(a.resource)?.calendar)].filter((x) => x !== undefined));
      const key = cals.key(task, assignments);
      if (expected.size <= 1) {
        assert.equal(key, [...expected][0], label);
        verified[expected.size === 0 ? 'none' : 'one']++;
        continue;
      }
      sets.add([...expected].sort().join());
      const window = [asMinute((lo - 7) * DAY), asMinute((lo + 21) * DAY)] as const;
      assert.deepEqual(cals.calendars.get(key!)!.workingIntervals(...window), mergeCalendars([...expected].map((x) => given.get(x)!)).workingIntervals(...window), label);
      verified.merged++;
    }
    assert.equal(cals.calendars.size, given.size + sets.size, `seed ${seed} project ${c}: one merged calendar per key set`);
  }
  for (const key of ['none', 'one', 'merged'] as const) assert.ok(verified[key] >= 100, `${key}: ${verified[key]} verified cases`);
  ctx.diagnostic(`resolution cases verified: ${JSON.stringify(verified)}`);
});
