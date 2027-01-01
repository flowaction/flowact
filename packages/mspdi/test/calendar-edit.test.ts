// writeMspdi with edits.calendars, over the contract fixtures (fixtures/contracts/mspdi) and a file written here that
// holds what the reader skips, merges or cannot say again: a repeating exception, an unreadable date, inheritance,
// two exceptions on one day, a time past midnight, seconds, and elements the schema does not name.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mspdiCalendars, mspdiText, readMspdi, setMspdiCapacity, writeMspdi, type MspdiFile } from '@flowact/mspdi';
import { WorkCalendar, type CalendarSpec, type DayHours, type Minute } from '@flowact/scheduling';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const source = (file: string) => readFileSync(new URL(file, dir), 'utf8');
const manifest = JSON.parse(source('manifest.json')) as { files: string[] };
const crlf = (s: string) => s.replaceAll('\n', '\r\n');
const day = (iso: string) => Date.parse(`${iso}T00:00Z`) / 86_400_000;
const iso = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
const specs = (file: MspdiFile) => new Map([...mspdiCalendars(file).calendars].map(([id, c]) => [id, c.spec] as const));
const spec = (file: MspdiFile, id: string) => mspdiCalendars(file).calendars.get(id)!.spec;
const edit = (file: MspdiFile, id: string, next: CalendarSpec) => writeMspdi(file, { calendars: new Map([[id, next]]) });
const days = (s: CalendarSpec) => new Map([...(s.exceptions ?? [])]);
const names = (s: CalendarSpec) => new Map([...(s.exceptionNames ?? [])]);
const weeks = (s: CalendarSpec) => [...(s.weeks ?? [])];

/** `after` against `before` line by line, each line of the shortest edit as `+ added` or `- removed`, trimmed. */
function lineDiff(before: string, after: string): string[] {
  const a = before.split('\n');
  const b = after.split('\n');
  // Longest common subsequence, by length: these are short files written by hand.
  const same: number[][] = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) [i, j] = [i + 1, j + 1];
    else if (j < b.length && (i === a.length || same[i]![j + 1]! >= same[i + 1]![j]!)) out.push(`+ ${b[j++]!.trim()}`);
    else out.push(`- ${a[i++]!.trim()}`);
  }
  return out;
}

/** The child element names, in file order, of the `name` element of `text` that holds `holds`. */
function childNames(text: string, name: string, holds: string): string[] {
  const from = text.lastIndexOf(`<${name}>`, text.indexOf(holds));
  const inner = text.slice(text.indexOf('\n', from), text.indexOf(`</${name}>`, from));
  const all = [...inner.matchAll(/^([ \t]*)<([A-Za-z:]+)[ />]/gm)];
  return all.filter((m) => m[1] === all[0]?.[1]).map((m) => m[2]!);
}

const WEEK_DAY = (type: number, ...times: [string, string][]) =>
  `        <WeekDay>
          <DayType>${type}</DayType>
          <DayWorking>${times.length ? 1 : 0}</DayWorking>${
            times.length
              ? `
          <WorkingTimes>${times
            .map(
              ([from, to]) => `
            <WorkingTime>
              <FromTime>${from}</FromTime>
              <ToTime>${to}</ToTime>
            </WorkingTime>`,
            )
            .join('')}
          </WorkingTimes>`
              : ''
          }
        </WeekDay>`;

/**
 * Calendar 1 keeps a repeating exception (2026 to 2030 every July 4th), an exception whose date does not read, a
 * second exception on one of the repeated days, a Monday whose working time has seconds, a Saturday that works to
 * midnight, a ranged week that names one week day, an old-form `DayType` 0 exception over two days, and elements no
 * schema page names. Calendar 2 inherits it, calendar 3 inherits calendar 2, and both tasks and resources point at 2.
 */
const AWKWARD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project" xmlns:x="urn:example">
  <CalendarUID>1</CalendarUID>
  <WeekStartDay>1</WeekStartDay>
  <Calendars>
    <Calendar>
      <UID>1</UID>
      <Name>Base &amp; more</Name>
      <IsBaseCalendar>1</IsBaseCalendar>
      <BaseCalendarUID>-1</BaseCalendarUID>
      <x:Note kind='calendar'>kept</x:Note>
      <WeekDays>
        <!-- Sunday is off -->
${WEEK_DAY(1)}
${WEEK_DAY(2, ['08:00:30', '12:00:00'], ['13:00:00', '17:00:00'])}
${[3, 4, 5, 6].map((t) => WEEK_DAY(t, ['08:00:00', '12:00:00'], ['13:00:00', '17:00:00'])).join('\n')}
${WEEK_DAY(7, ['22:00:00', '00:00:00'])}
        <WeekDay>
          <DayType>0</DayType>
          <DayWorking>0</DayWorking>
          <TimePeriod>
            <FromDate>2026-03-02T00:00:00</FromDate>
            <ToDate>2026-03-03T23:59:00</ToDate>
          </TimePeriod>
        </WeekDay>
      </WeekDays>
      <Exceptions>
        <Exception>
          <TimePeriod>
            <FromDate>whenever</FromDate>
          </TimePeriod>
          <Name>Unreadable</Name>
          <Type>1</Type>
          <DayWorking>0</DayWorking>
        </Exception>
        <Exception>
          <EnteredByOccurrences>1</EnteredByOccurrences>
          <TimePeriod>
            <FromDate>2026-07-04T00:00:00</FromDate>
          </TimePeriod>
          <Occurrences>5</Occurrences>
          <Name>Summer break</Name>
          <Type>2</Type>
          <Month>6</Month>
          <MonthDay>4</MonthDay>
          <DayWorking>0</DayWorking>
        </Exception>
        <Exception>
          <TimePeriod>
            <FromDate>2027-07-04T00:00:00</FromDate>
            <ToDate>2027-07-04T23:59:00</ToDate>
          </TimePeriod>
          <Occurrences>1</Occurrences>
          <Name>Half day</Name>
          <Type>1</Type>
          <DayWorking>1</DayWorking>
          <WorkingTimes>
            <WorkingTime>
              <FromTime>09:00:00</FromTime>
              <ToTime>13:00:00</ToTime>
            </WorkingTime>
          </WorkingTimes>
        </Exception>
        <x:Note>kept as well</x:Note>
      </Exceptions>
      <WorkWeeks>
        <WorkWeek>
          <TimePeriod>
            <FromDate>2026-09-07T00:00:00</FromDate>
            <ToDate>2026-09-25T23:59:00</ToDate>
          </TimePeriod>
          <Name>September</Name>
${WEEK_DAY(2, ['09:00:00', '15:00:00'])}
        </WorkWeek>
      </WorkWeeks>
    </Calendar>
    <Calendar>
      <UID>2</UID>
      <Name>No Wednesdays</Name>
      <IsBaseCalendar>0</IsBaseCalendar>
      <BaseCalendarUID>1</BaseCalendarUID>
      <WeekDays>
${WEEK_DAY(4)}
      </WeekDays>
    </Calendar>
    <Calendar>
      <UID>3</UID>
      <Name>From the one that inherits</Name>
      <BaseCalendarUID>2</BaseCalendarUID>
    </Calendar>
  </Calendars>
  <Tasks>
    <Task>
      <UID>1</UID>
      <ID>1</ID>
      <Name>On calendar 2</Name>
      <OutlineLevel>1</OutlineLevel>
      <Start>2026-07-01T08:00:00</Start>
      <Finish>2026-07-07T17:00:00</Finish>
      <CalendarUID>2</CalendarUID>
    </Task>
    <Task>
      <UID>2</UID>
      <ID>2</ID>
      <Name>On calendar 2 as well</Name>
      <OutlineLevel>1</OutlineLevel>
      <Start>2026-09-07T09:00:00</Start>
      <Finish>2026-09-11T15:00:00</Finish>
      <CalendarUID>2</CalendarUID>
    </Task>
  </Tasks>
  <Resources>
    <Resource>
      <UID>1</UID>
      <Name>Ada</Name>
      <MaxUnits>1</MaxUnits>
      <CalendarUID>2</CalendarUID>
    </Resource>
    <Resource>
      <UID>2</UID>
      <Name>Bo</Name>
      <MaxUnits>0.5</MaxUnits>
      <CalendarUID>2</CalendarUID>
    </Resource>
  </Resources>
</Project>
`;

test('a calendar written with the spec it was read with keeps every byte', () => {
  for (const name of [...manifest.files, 'AWKWARD']) {
    const lf = name === 'AWKWARD' ? AWKWARD : source(name);
    for (const text of [lf, crlf(lf)]) {
      const label = `${name}${text === lf ? '' : ' CRLF'}`;
      const file = readMspdi(text);
      assert.equal(writeMspdi(file, { calendars: specs(file) }), text, label);
      // The edit is a no-op whichever way round the spec travels, and whichever other edits ride along.
      const json = new Map([...specs(file)].map(([id, s]) => [id, JSON.parse(JSON.stringify(s)) as CalendarSpec]));
      assert.equal(writeMspdi(file, { calendars: json, tasks: file.tasks, resources: file.resources }), text, `${label} from JSON`);
      assert.equal(writeMspdi(file, { calendars: new Map() }), text, `${label} with no calendar edit`);
      // Reading what was written gives the same calendars again, not only the same bytes.
      for (const [id, s] of specs(readMspdi(writeMspdi(file, { calendars: specs(file) })))) {
        assert.deepEqual(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(specs(file).get(id))), `${label} calendar ${id}`);
      }
    }
  }
});

test('one day of a repeating exception changes on its own, and the rule stays', () => {
  const file = readMspdi(AWKWARD);
  const one = spec(file, '1');
  assert.deepEqual([...days(one).keys()].map(iso), ['2026-03-02', '2026-03-03', '2026-07-04', '2027-07-04', '2028-07-04', '2029-07-04', '2030-07-04']);
  assert.deepEqual([...names(one)].map(([d, n]) => [iso(d), n]), [['2026-07-04', 'Summer break'], ['2027-07-04', 'Half day'], ['2028-07-04', 'Summer break'], ['2029-07-04', 'Summer break'], ['2030-07-04', 'Summer break']], 'the later exception on 2027-07-04 wins, and a DayType 0 day has no name');

  const half: DayHours = [[540, 780]];
  const next: CalendarSpec = { ...one, exceptions: [...days(one)].map(([d, h]) => [d, d === day('2029-07-04') ? half : h]), exceptionNames: [...names(one)] };
  const text = edit(file, '1', next);
  assert.deepEqual(lineDiff(AWKWARD, text), [
    '+ <Exception>',
    '+ <TimePeriod>',
    '+ <FromDate>2029-07-04T00:00:00</FromDate>',
    '+ <ToDate>2029-07-04T23:59:00</ToDate>',
    '+ </TimePeriod>',
    '+ <Occurrences>1</Occurrences>',
    '+ <Name>Summer break</Name>',
    '+ <Type>1</Type>',
    '+ <DayWorking>1</DayWorking>',
    '+ <WorkingTimes>',
    '+ <WorkingTime>',
    '+ <FromTime>09:00:00</FromTime>',
    '+ <ToTime>13:00:00</ToTime>',
    '+ </WorkingTime>',
    '+ </WorkingTimes>',
    '+ </Exception>',
  ], 'one added element, nothing taken away or rewritten');
  const again = spec(readMspdi(text), '1');
  assert.deepEqual([...days(again).keys()].map(iso), [...days(one).keys()].map(iso), 'the same exception days');
  assert.deepEqual(days(again).get(day('2029-07-04')), half);
  assert.deepEqual(days(again).get(day('2030-07-04')), [], 'the rule still holds the days around it');
  assert.equal(text.match(/<Type>2<\/Type>/g)?.length, 1, 'the yearly rule is not unrolled');
});

test('the days a calendar inherits are overridden, not deleted from the calendar they come from', () => {
  const file = readMspdi(AWKWARD);
  const two = spec(file, '2');
  assert.deepEqual([...days(two).keys()].map(iso), [...days(spec(file, '1')).keys()].map(iso), 'calendar 2 reads its base calendar days');
  // Calendar 2 works through the inherited 2026-07-04 holiday and drops the 2026-03-02 old-form exception.
  const kept = [...days(two)].filter(([d]) => d !== day('2026-07-04') && d !== day('2026-03-02'));
  const text = edit(file, '2', { ...two, exceptions: kept, exceptionNames: [...names(two)] });
  const diff = lineDiff(AWKWARD, text);
  assert.equal(diff.filter((l) => l.startsWith('- ')).length, 0, 'nothing is taken away');
  assert.deepEqual(diff.filter((l) => l.startsWith('+ <FromDate')), ['+ <FromDate>2026-03-02T00:00:00</FromDate>', '+ <FromDate>2026-07-04T00:00:00</FromDate>']);
  const after = readMspdi(text);
  assert.equal(spec(after, '1').exceptions && [...days(spec(after, '1')).keys()].length, 7, 'the base calendar keeps its days');
  const now = mspdiCalendars(after).calendars;
  assert.deepEqual(now.get('2')!.dayHours(day('2026-07-04')), [[1320, 1440]], 'a working Saturday again');
  assert.deepEqual(now.get('2')!.dayHours(day('2026-03-02')), [[480, 720], [780, 1020]], 'a working Monday again');
  assert.deepEqual(now.get('3')!.dayHours(day('2026-07-04')), [[1320, 1440]], 'and so does the calendar that inherits calendar 2');
  assert.deepEqual(now.get('1')!.dayHours(day('2026-07-04')), [], 'the base calendar still rests');
  assert.equal(names(spec(after, '2')).get(day('2026-07-04')), undefined, 'the name of the holiday it dropped is gone');
  // Every task and resource still finds the calendar it names.
  assert.deepEqual(after.tasks.map((t) => mspdiText(t, 'CalendarUID')), ['2', '2']);
  assert.deepEqual([...now.keys()], ['1', '2', '3']);
});

test('a week day, a ranged week and a name write without disturbing their neighbours', () => {
  const file = readMspdi(AWKWARD);
  const one = spec(file, '1');
  assert.deepEqual(weeks(one).map((w) => [iso(w.from), iso(w.to - 1), w.name]), [['2026-09-07', '2026-09-25', 'September']]);
  assert.deepEqual(weeks(one)[0]!.week[2], [[480, 720], [780, 1020]], 'a week day the range leaves out reads the calendar week');

  // Monday 10:00 to 18:00 and Wednesday 10:00 to 15:00. The range names only its Monday, so the days it leaves to the
  // calendar week must be written into it to stay as they are.
  const text = edit(file, '1', { ...one, week: one.week.map((h, i) => (i === 1 ? ([[600, 1080]] as DayHours) : i === 3 ? ([[600, 900]] as DayHours) : h)) });
  const after = readMspdi(text);
  const now = spec(after, '1');
  assert.deepEqual([now.week[1], now.week[3]], [[[600, 1080]], [[600, 900]]]);
  assert.deepEqual(weeks(now).map((w) => [iso(w.from), iso(w.to - 1), w.name]), [['2026-09-07', '2026-09-25', 'September']], 'one range, its name kept');
  assert.deepEqual(weeks(now)[0]!.week, weeks(one)[0]!.week, 'and the hours of every day it covers');
  assert.equal(mspdiText(after.calendars.find((c) => c.id === '1')!, 'Name'), 'Base & more');
  assert.deepEqual(lineDiff(AWKWARD, text).filter((l) => l.includes(':30')), ['- <FromTime>08:00:30</FromTime>'], 'the seconds of the day it rewrites are the only ones lost');

  // A new range, a renamed one, and a name with characters XML escapes.
  const odd = 'R&D <half> "days"';
  const added = { from: day('2026-10-05'), to: day('2026-10-10'), week: one.week.map((h, i) => (i === 3 ? ([[540, 720]] as DayHours) : h)), name: odd };
  const renamed = weeks(one).map((w) => ({ ...w, name: odd }));
  const both = readMspdi(edit(file, '1', { ...one, weeks: [...renamed, added] }));
  assert.deepEqual(weeks(spec(both, '1')).map((w) => w.name), [odd, odd]);
  assert.deepEqual(mspdiCalendars(both).calendars.get('1')!.dayHours(day('2026-10-07')), [[540, 720]]);
  assert.deepEqual(mspdiCalendars(both).calendars.get('2')!.dayHours(day('2026-10-07')), [[540, 720]], 'the inherited range beats the Wednesday calendar 2 takes off, as a range beats a week day');
});

test('a calendar edit writes its elements in schema order', () => {
  const file = readMspdi(AWKWARD);
  const one = spec(file, '1');
  const next: CalendarSpec = {
    ...one,
    week: one.week.map((h, i) => (i === 0 ? ([[600, 720]] as DayHours) : h)),
    exceptions: [...days(one), [day('2026-12-24'), [[480, 720]] as DayHours]],
    exceptionNames: [...names(one), [day('2026-12-24'), 'Christmas Eve']],
    weeks: [...weeks(one), { from: day('2027-02-01'), to: day('2027-02-06'), week: one.week, name: 'February' }],
  };
  const text = edit(file, '1', next);
  const calendar = text.slice(text.indexOf('<Calendar>'), text.indexOf('</Calendar>'));
  assert.deepEqual(
    [...calendar.matchAll(/^ {6}<([A-Za-z:]+)[ >]/gm)].map((m) => m[1]),
    ['UID', 'Name', 'IsBaseCalendar', 'BaseCalendarUID', 'x:Note', 'WeekDays', 'Exceptions', 'WorkWeeks'],
    'the unknown element keeps its place and no group moves',
  );
  assert.deepEqual(childNames(text, 'Exception', '<FromDate>2026-12-24'), ['TimePeriod', 'Occurrences', 'Name', 'Type', 'DayWorking', 'WorkingTimes']);
  assert.deepEqual(childNames(text, 'WorkWeek', '<FromDate>2027-02-01'), ['TimePeriod', 'Name', ...Array<string>(7).fill('WeekDay')]);
  assert.deepEqual(childNames(text, 'WeekDay', '<DayType>1</DayType>'), ['DayType', 'DayWorking', 'WorkingTimes'], 'the Sunday that gained working time');
  // Sunday is written in its DayType place, before the old-form dated week day.
  assert.deepEqual(
    [...text.slice(text.indexOf('<WeekDays>'), text.indexOf('</WeekDays>')).matchAll(/<DayType>(\d)<\/DayType>/g)].map((m) => m[1]),
    ['1', '2', '3', '4', '5', '6', '7', '0'],
  );
});

test('a calendar id the file has no calendar for, and days a file cannot hold, are refused', () => {
  const file = readMspdi(AWKWARD);
  const one = spec(file, '1');
  assert.throws(() => edit(file, '9', one), /no calendar 9/, 'writing adds no calendar');
  assert.throws(() => edit(file, '1', { ...one, exceptions: [[day('2026-12-24'), [[0, 60], [120, 180], [240, 300], [360, 420], [480, 540], [600, 660]]]] }), /more than the 5 a day holds/);
  assert.throws(() => edit(file, '1', { ...one, exceptions: [[-800_000, []]] }), /outside 0001-01-01 to 9999-12-31/);
  assert.throws(() => edit(file, '1', { ...one, week: [[[60, 30]], [], [], [], [], [], []] }), { name: 'CalendarError' });
  assert.equal(writeMspdi(file, { calendars: new Map() }), AWKWARD, 'and a refused write leaves no half-written file');
});

test('a calendar handed over with its base keeps the hours its own spec says', () => {
  const file = readMspdi(AWKWARD);
  const all = specs(file);
  const one = all.get('1')!;
  const thursday = day('2026-10-15');
  const independence = day('2026-07-04');
  const wednesday = day('2029-07-04');
  const held: [string, CalendarSpec][] = [
    ['a holiday added to the base', { ...one, exceptions: [...days(one), [thursday, []]], exceptionNames: [...names(one), [thursday, 'Base holiday']] }],
    ['a holiday taken off the base', { ...one, exceptions: [...days(one)].filter(([d]) => d !== independence), exceptionNames: [...names(one)].filter(([d]) => d !== independence) }],
    ['a week day of the base changed', { ...one, week: one.week.map((h, i) => (i === 4 ? [[600, 900]] : h)) as CalendarSpec['week'] }],
    ['a range added to the base', { ...one, weeks: [...weeks(one), { from: day('2027-03-01'), to: day('2027-03-08'), week: one.week.map(() => [[480, 600]] as DayHours), name: 'March' }] }],
    // The base can only override this one, inside its repeating rule, so what it writes is an exception the others inherit.
    ['one day of a repeating holiday of the base dropped', { ...one, exceptions: [...days(one)].filter(([d]) => d !== wednesday), exceptionNames: [...names(one)].filter(([d]) => d !== wednesday) }],
  ];
  for (const [what, edited] of held) {
    // Every calendar as the app holds it, the derived ones as they read before the edit, the map upside down.
    const handed = new Map([...all, ['1', edited] as const]);
    const got = mspdiCalendars(readMspdi(writeMspdi(file, { calendars: new Map([...handed].reverse()) }))).calendars;
    for (const [id, want] of handed) {
      const wanted = new WorkCalendar(want);
      for (let d = day('2026-01-01'); d < day('2031-01-01'); d++) {
        if (JSON.stringify(got.get(id)!.dayHours(d)) !== JSON.stringify(wanted.dayHours(d))) {
          assert.fail(`${what}: calendar ${id} on ${iso(d)} is ${JSON.stringify(got.get(id)!.dayHours(d))}, not ${JSON.stringify(wanted.dayHours(d))}`);
        }
      }
      for (const [d, name] of names(wanted.spec)) assert.equal(names(got.get(id)!.spec).get(d), name, `${what}: calendar ${id} keeps the name on ${iso(d)}`);
    }
  }
  // The other half of the rule: left out of the map, a calendar follows the base wherever it goes.
  const [, holiday] = held[0]!;
  const following = mspdiCalendars(readMspdi(edit(file, '1', holiday))).calendars;
  assert.deepEqual(following.get('2')!.dayHours(thursday), [], 'calendar 2 takes the holiday of the base it follows');
  assert.deepEqual(following.get('3')!.dayHours(thursday), [], 'and so does calendar 3, two levels down');
  assert.equal(writeMspdi(readMspdi(AWKWARD), { calendars: new Map([...specs(file)].reverse()) }), AWKWARD, 'and every calendar as read changes no byte');
});

/** 32-bit mulberry: the same sequence everywhere, so a failure repeats. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

test('a run of edits written and read back keeps the working time of every day', () => {
  const FIRST = day('2026-01-01');
  const LAST = day('2029-01-01');
  const HOURS: DayHours[] = [[], [[540, 780]], [[480, 720], [780, 1020]], [[0, 1440]], [[1320, 1440]]];
  // Each calendar of the three levels edited, saved on its own and as part of the whole map the app holds.
  for (const [mode, only] of ['1', '2', '3'].flatMap((id) => [['one', id] as const, ['all', id] as const])) {
    const next = random(7 * Number(only) + (mode === 'one' ? 0 : 1));
    const pick = (n: number) => Math.floor(next() * n);
    let file = readMspdi(AWKWARD);
    for (let step = 0; step < 40; step++) {
      // One calendar saved on its own, run by run; the whole map over any of the three, as a screen edits them.
      const id = mode === 'one' ? only : String(1 + pick(3));
      const was = spec(file, id);
      const exceptions = [...days(was)];
      const named = [...names(was)];
      const ranges = weeks(was);
      let want: CalendarSpec = was;
      const kind = pick(5);
      if (kind === 0) {
        const d = FIRST + pick(LAST - FIRST);
        want = { ...was, exceptions: [...exceptions.filter(([x]) => x !== d), [d, HOURS[pick(HOURS.length)]!]], exceptionNames: [...named.filter(([x]) => x !== d), [d, `day ${step}`]] };
      } else if (kind === 1 && exceptions.length) {
        const [d] = exceptions[pick(exceptions.length)]!;
        want = { ...was, exceptions: exceptions.filter(([x]) => x !== d), exceptionNames: named.filter(([x]) => x !== d) };
      } else if (kind === 2) {
        const weekday = pick(7);
        want = { ...was, week: was.week.map((h, i) => (i === weekday ? HOURS[pick(HOURS.length)]! : h)), exceptions, exceptionNames: named };
      } else if (kind === 3) {
        const from = FIRST + pick(LAST - FIRST - 40);
        const to = from + 1 + pick(39);
        if (ranges.some((r) => from < r.to && r.from < to)) continue;
        want = { ...was, weeks: [...ranges, { from, to, week: was.week.map((h, i) => (i === pick(7) ? HOURS[pick(HOURS.length)]! : h)), name: `week ${step}` }] };
      } else if (ranges.length) {
        want = { ...was, weeks: ranges.filter((_, i) => i !== pick(ranges.length)) };
      }
      // Either the calendar edited alone, or every calendar as the app holds them, the map upside down.
      const whole = new Map([...specs(file)].map(([k, s]) => [k, k === id ? want : s] as const));
      const handed = mode === 'one' ? new Map([[id, want]]) : new Map([...whole].reverse());
      file = readMspdi(writeMspdi(file, { calendars: handed }));
      const read = mspdiCalendars(file).calendars;
      for (const [k, s] of handed) {
        const wanted = new WorkCalendar(s);
        const got = read.get(k)!;
        for (let d = FIRST; d < LAST; d++) {
          if (JSON.stringify(got.dayHours(d)) !== JSON.stringify(wanted.dayHours(d))) {
            assert.fail(`${mode} ${id} step ${step} kind ${kind}: calendar ${k} on ${iso(d)} is ${JSON.stringify(got.dayHours(d))}, not ${JSON.stringify(wanted.dayHours(d))}`);
          }
        }
        for (const [d, name] of names(wanted.spec)) assert.equal(names(got.spec).get(d), name, `${mode} ${id} step ${step}: calendar ${k} keeps the name on ${iso(d)}`);
        // A range dropped from a base calendar leaves an unnamed range of this calendar's own over its days.
        const rangeNames = (s: CalendarSpec) => weeks(s).flatMap((r) => r.name ?? []).sort();
        assert.deepEqual(rangeNames(got.spec), rangeNames(wanted.spec), `${mode} ${id} step ${step}: calendar ${k} range names`);
      }
    }
    // The file the run leaves behind is still the file it started from everywhere else.
    assert.equal(writeMspdi(file, { calendars: new Map([...specs(file)].reverse()) }), writeMspdi(file), 'the last file writes back byte for byte');
    for (const other of ['1', '2', '3'].filter((x) => x !== only)) {
      assert.ok(mspdiCalendars(file).calendars.has(other), `calendar ${other} is still there`);
    }
  }
});

test('AvailabilityPeriods read as capacity over time, and a written capacity reads back', () => {
  const periods = `<AvailabilityPeriods>
        <AvailabilityPeriod><AvailableFrom>1984-01-01T00:00:00</AvailableFrom><AvailableTo>2026-03-31T23:59:00</AvailableTo><AvailableUnits>1</AvailableUnits></AvailabilityPeriod>
        <AvailabilityPeriod><AvailableFrom>2026-04-01T00:00:00</AvailableFrom><AvailableTo>2049-12-31T23:59:00</AvailableTo><AvailableUnits>2</AvailableUnits></AvailabilityPeriod>
      </AvailabilityPeriods>`;
  const april = (Date.UTC(2026, 3, 1) / 60_000) as Minute;
  const capacityOf = (text: string, i = 0) => {
    const file = readMspdi(text);
    return mspdiCalendars(file).resources.capacity(file.resources[i]!);
  };
  const text = AWKWARD.replace('<MaxUnits>1</MaxUnits>\n      <CalendarUID>2</CalendarUID>', `<MaxUnits>1</MaxUnits>\n      <CalendarUID>2</CalendarUID>\n      ${periods}`);
  const want = [{ end: april, units: 1 }, { start: april, units: 2 }];
  assert.deepEqual(capacityOf(text), want);
  assert.equal(capacityOf(text, 1), 0.5, 'a resource without periods keeps MaxUnits');

  const file = readMspdi(AWKWARD);
  const written = writeMspdi(file, { resources: [setMspdiCapacity(file.resources[0]!, want), file.resources[1]!] });
  assert.deepEqual(capacityOf(written), want);
  assert.match(written, /<AvailableTo>2026-03-31T23:59:00<\/AvailableTo>/);
  const again = readMspdi(written);
  assert.equal(capacityOf(writeMspdi(again, { resources: [setMspdiCapacity(again.resources[0]!, 3), again.resources[1]!] })), 3);
  assert.throws(() => setMspdiCapacity(file.resources[0]!, [{ units: 1 }, { start: april, units: 2 }]), RangeError);
});
