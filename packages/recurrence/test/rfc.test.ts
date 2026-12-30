import assert from 'node:assert/strict';
import { test } from 'node:test';
import { occurrences, parseRule } from '@flowact/recurrence';
import { fmt, local } from './helpers.ts';

// Oracle: the examples of RFC 5545 section 3.8.5.3 (https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.3),
// rule, DTSTART and listed dates transcribed from the RFC text. All examples use America/New_York.
// For a "forever" example, `to` ends the window the day after the last date the RFC lists.

/** Dates of one month at a time of day. `spec` is comma-separated days, `a-b` ranges and `a-b/step`. */
function on(month: string, spec: string, time = '09:00'): string[] {
  return spec.split(',').flatMap((item) => {
    const [range, step = '1'] = item.split('/');
    const [a, b = a] = range!.split('-').map(Number);
    const out: string[] = [];
    for (let d = a!; d <= b!; d += Number(step)) out.push(`${month}-${String(d).padStart(2, '0')} ${time}`);
    return out;
  });
}

const at = (day: string, times: string[]) => times.map((t) => `${day} ${t}`);
const every20 = ['09', '10', '11', '12', '13', '14', '15', '16'].flatMap((h) => [`${h}:00`, `${h}:20`, `${h}:40`]);

interface Example {
  readonly name: string;
  readonly start: string;
  readonly rule: string;
  readonly expect: readonly string[];
  readonly to?: string;
  readonly exdate?: readonly string[];
}

const S = '19970902T090000';

const examples: Example[] = [
  { name: 'daily for 10 occurrences', start: S, rule: 'FREQ=DAILY;COUNT=10', expect: on('1997-09', '2-11') },
  {
    name: 'daily until December 24, 1997',
    start: S,
    rule: 'FREQ=DAILY;UNTIL=19971224T000000Z',
    expect: [...on('1997-09', '2-30'), ...on('1997-10', '1-25'), ...on('1997-10', '26-31'), ...on('1997-11', '1-30'), ...on('1997-12', '1-23')],
  },
  {
    name: 'every other day, forever',
    start: S,
    rule: 'FREQ=DAILY;INTERVAL=2',
    to: '19971204',
    expect: [...on('1997-09', '2-30/2'), ...on('1997-10', '2-24/2'), ...on('1997-10', '26-30/2'), ...on('1997-11', '1-29/2'), ...on('1997-12', '1,3')],
  },
  { name: 'every 10 days, 5 occurrences', start: S, rule: 'FREQ=DAILY;INTERVAL=10;COUNT=5', expect: [...on('1997-09', '2,12,22'), ...on('1997-10', '2,12')] },
  {
    name: 'every day in January for 3 years (yearly form)',
    start: '19980101T090000',
    rule: 'FREQ=YEARLY;UNTIL=20000131T140000Z;BYMONTH=1;BYDAY=SU,MO,TU,WE,TH,FR,SA',
    expect: [...on('1998-01', '1-31'), ...on('1999-01', '1-31'), ...on('2000-01', '1-31')],
  },
  {
    name: 'every day in January for 3 years (daily form)',
    start: '19980101T090000',
    rule: 'FREQ=DAILY;UNTIL=20000131T140000Z;BYMONTH=1',
    expect: [...on('1998-01', '1-31'), ...on('1999-01', '1-31'), ...on('2000-01', '1-31')],
  },
  { name: 'weekly for 10 occurrences', start: S, rule: 'FREQ=WEEKLY;COUNT=10', expect: [...on('1997-09', '2,9,16,23,30'), ...on('1997-10', '7,14,21,28'), ...on('1997-11', '4')] },
  {
    name: 'weekly until December 24, 1997',
    start: S,
    rule: 'FREQ=WEEKLY;UNTIL=19971224T000000Z',
    expect: [...on('1997-09', '2,9,16,23,30'), ...on('1997-10', '7,14,21,28'), ...on('1997-11', '4,11,18,25'), ...on('1997-12', '2,9,16,23')],
  },
  {
    name: 'every other week, forever',
    start: S,
    rule: 'FREQ=WEEKLY;INTERVAL=2;WKST=SU',
    to: '19980218',
    expect: [...on('1997-09', '2,16,30'), ...on('1997-10', '14,28'), ...on('1997-11', '11,25'), ...on('1997-12', '9,23'), ...on('1998-01', '6,20'), ...on('1998-02', '3,17')],
  },
  {
    name: 'weekly on Tuesday and Thursday for five weeks (UNTIL form)',
    start: S,
    rule: 'FREQ=WEEKLY;UNTIL=19971007T000000Z;WKST=SU;BYDAY=TU,TH',
    expect: [...on('1997-09', '2,4,9,11,16,18,23,25,30'), ...on('1997-10', '2')],
  },
  {
    name: 'weekly on Tuesday and Thursday for five weeks (COUNT form)',
    start: S,
    rule: 'FREQ=WEEKLY;COUNT=10;WKST=SU;BYDAY=TU,TH',
    expect: [...on('1997-09', '2,4,9,11,16,18,23,25,30'), ...on('1997-10', '2')],
  },
  {
    name: 'every other week on Monday, Wednesday and Friday until December 24, 1997',
    start: '19970901T090000',
    rule: 'FREQ=WEEKLY;INTERVAL=2;UNTIL=19971224T000000Z;WKST=SU;BYDAY=MO,WE,FR',
    expect: [...on('1997-09', '1,3,5,15,17,19,29'), ...on('1997-10', '1,3,13,15,17,27,29,31'), ...on('1997-11', '10,12,14,24,26,28'), ...on('1997-12', '8,10,12,22')],
  },
  {
    name: 'every other week on Tuesday and Thursday, for 8 occurrences',
    start: S,
    rule: 'FREQ=WEEKLY;INTERVAL=2;COUNT=8;WKST=SU;BYDAY=TU,TH',
    expect: [...on('1997-09', '2,4,16,18,30'), ...on('1997-10', '2,14,16')],
  },
  {
    name: 'monthly on the first Friday for 10 occurrences',
    start: '19970905T090000',
    rule: 'FREQ=MONTHLY;COUNT=10;BYDAY=1FR',
    expect: [...on('1997-09', '5'), ...on('1997-10', '3'), ...on('1997-11', '7'), ...on('1997-12', '5'), ...on('1998-01', '2'), ...on('1998-02', '6'), ...on('1998-03', '6'), ...on('1998-04', '3'), ...on('1998-05', '1'), ...on('1998-06', '5')],
  },
  {
    name: 'monthly on the first Friday until December 24, 1997',
    start: '19970905T090000',
    rule: 'FREQ=MONTHLY;UNTIL=19971224T000000Z;BYDAY=1FR',
    expect: [...on('1997-09', '5'), ...on('1997-10', '3'), ...on('1997-11', '7'), ...on('1997-12', '5')],
  },
  {
    name: 'every other month on the first and last Sunday for 10 occurrences',
    start: '19970907T090000',
    rule: 'FREQ=MONTHLY;INTERVAL=2;COUNT=10;BYDAY=1SU,-1SU',
    expect: [...on('1997-09', '7,28'), ...on('1997-11', '2,30'), ...on('1998-01', '4,25'), ...on('1998-03', '1,29'), ...on('1998-05', '3,31')],
  },
  {
    name: 'monthly on the second-to-last Monday for 6 months',
    start: '19970922T090000',
    rule: 'FREQ=MONTHLY;COUNT=6;BYDAY=-2MO',
    expect: [...on('1997-09', '22'), ...on('1997-10', '20'), ...on('1997-11', '17'), ...on('1997-12', '22'), ...on('1998-01', '19'), ...on('1998-02', '16')],
  },
  {
    name: 'monthly on the third-to-the-last day, forever',
    start: '19970928T090000',
    rule: 'FREQ=MONTHLY;BYMONTHDAY=-3',
    to: '19980227',
    expect: [...on('1997-09', '28'), ...on('1997-10', '29'), ...on('1997-11', '28'), ...on('1997-12', '29'), ...on('1998-01', '29'), ...on('1998-02', '26')],
  },
  {
    name: 'monthly on the 2nd and 15th for 10 occurrences',
    start: S,
    rule: 'FREQ=MONTHLY;COUNT=10;BYMONTHDAY=2,15',
    expect: ['09', '10', '11', '12'].flatMap((m) => on(`1997-${m}`, '2,15')).concat(on('1998-01', '2,15')),
  },
  {
    name: 'monthly on the first and last day for 10 occurrences',
    start: '19970930T090000',
    rule: 'FREQ=MONTHLY;COUNT=10;BYMONTHDAY=1,-1',
    expect: [...on('1997-09', '30'), ...on('1997-10', '1,31'), ...on('1997-11', '1,30'), ...on('1997-12', '1,31'), ...on('1998-01', '1,31'), ...on('1998-02', '1')],
  },
  {
    name: 'every 18 months on the 10th thru 15th for 10 occurrences',
    start: '19970910T090000',
    rule: 'FREQ=MONTHLY;INTERVAL=18;COUNT=10;BYMONTHDAY=10,11,12,13,14,15',
    expect: [...on('1997-09', '10-15'), ...on('1999-03', '10-13')],
  },
  {
    name: 'every Tuesday, every other month',
    start: S,
    rule: 'FREQ=MONTHLY;INTERVAL=2;BYDAY=TU',
    to: '19980401',
    expect: [...on('1997-09', '2,9,16,23,30'), ...on('1997-11', '4,11,18,25'), ...on('1998-01', '6,13,20,27'), ...on('1998-03', '3,10,17,24,31')],
  },
  {
    name: 'yearly in June and July for 10 occurrences',
    start: '19970610T090000',
    rule: 'FREQ=YEARLY;COUNT=10;BYMONTH=6,7',
    expect: ['1997', '1998', '1999', '2000', '2001'].flatMap((y) => [...on(`${y}-06`, '10'), ...on(`${y}-07`, '10')]),
  },
  {
    name: 'every other year on January, February and March for 10 occurrences',
    start: '19970310T090000',
    rule: 'FREQ=YEARLY;INTERVAL=2;COUNT=10;BYMONTH=1,2,3',
    expect: [...on('1997-03', '10'), ...['1999', '2001', '2003'].flatMap((y) => ['01', '02', '03'].flatMap((m) => on(`${y}-${m}`, '10')))],
  },
  {
    name: 'every third year on the 1st, 100th and 200th day for 10 occurrences',
    start: '19970101T090000',
    rule: 'FREQ=YEARLY;INTERVAL=3;COUNT=10;BYYEARDAY=1,100,200',
    expect: [...on('1997-01', '1'), ...on('1997-04', '10'), ...on('1997-07', '19'), ...on('2000-01', '1'), ...on('2000-04', '9'), ...on('2000-07', '18'), ...on('2003-01', '1'), ...on('2003-04', '10'), ...on('2003-07', '19'), ...on('2006-01', '1')],
  },
  {
    name: 'every 20th Monday of the year, forever',
    start: '19970519T090000',
    rule: 'FREQ=YEARLY;BYDAY=20MO',
    to: '19990518',
    expect: [...on('1997-05', '19'), ...on('1998-05', '18'), ...on('1999-05', '17')],
  },
  {
    name: 'Monday of week number 20, forever',
    start: '19970512T090000',
    rule: 'FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO',
    to: '19990518',
    expect: [...on('1997-05', '12'), ...on('1998-05', '11'), ...on('1999-05', '17')],
  },
  {
    name: 'every Thursday in March, forever',
    start: '19970313T090000',
    rule: 'FREQ=YEARLY;BYMONTH=3;BYDAY=TH',
    to: '19990326',
    expect: [...on('1997-03', '13,20,27'), ...on('1998-03', '5,12,19,26'), ...on('1999-03', '4,11,18,25')],
  },
  {
    name: 'every Thursday in June, July and August, forever',
    start: '19970605T090000',
    rule: 'FREQ=YEARLY;BYDAY=TH;BYMONTH=6,7,8',
    to: '19990827',
    expect: [
      ...on('1997-06', '5,12,19,26'), ...on('1997-07', '3,10,17,24,31'), ...on('1997-08', '7,14,21,28'),
      ...on('1998-06', '4,11,18,25'), ...on('1998-07', '2,9,16,23,30'), ...on('1998-08', '6,13,20,27'),
      ...on('1999-06', '3,10,17,24'), ...on('1999-07', '1,8,15,22,29'), ...on('1999-08', '5,12,19,26'),
    ],
  },
  {
    name: 'every Friday the 13th, forever (DTSTART removed by EXDATE)',
    start: S,
    exdate: [S],
    rule: 'FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13',
    to: '20001014',
    expect: [...on('1998-02', '13'), ...on('1998-03', '13'), ...on('1998-11', '13'), ...on('1999-08', '13'), ...on('2000-10', '13')],
  },
  {
    name: 'the first Saturday that follows the first Sunday of the month, forever',
    start: '19970913T090000',
    rule: 'FREQ=MONTHLY;BYDAY=SA;BYMONTHDAY=7,8,9,10,11,12,13',
    to: '19980614',
    expect: [...on('1997-09', '13'), ...on('1997-10', '11'), ...on('1997-11', '8'), ...on('1997-12', '13'), ...on('1998-01', '10'), ...on('1998-02', '7'), ...on('1998-03', '7'), ...on('1998-04', '11'), ...on('1998-05', '9'), ...on('1998-06', '13')],
  },
  {
    name: 'every 4 years, the first Tuesday after a Monday in November, forever',
    start: '19961105T090000',
    rule: 'FREQ=YEARLY;INTERVAL=4;BYMONTH=11;BYDAY=TU;BYMONTHDAY=2,3,4,5,6,7,8',
    to: '20041103',
    expect: [...on('1996-11', '5'), ...on('2000-11', '7'), ...on('2004-11', '2')],
  },
  {
    name: 'the third instance of Tuesday, Wednesday or Thursday, for 3 months',
    start: '19970904T090000',
    rule: 'FREQ=MONTHLY;COUNT=3;BYDAY=TU,WE,TH;BYSETPOS=3',
    expect: [...on('1997-09', '4'), ...on('1997-10', '7'), ...on('1997-11', '6')],
  },
  {
    name: 'the second-to-last weekday of the month',
    start: '19970929T090000',
    rule: 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-2',
    to: '19980331',
    expect: [...on('1997-09', '29'), ...on('1997-10', '30'), ...on('1997-11', '27'), ...on('1997-12', '30'), ...on('1998-01', '29'), ...on('1998-02', '26'), ...on('1998-03', '30')],
  },
  {
    // The RFC text also lists 15:00, but UNTIL=17:00Z is 13:00 EDT, so 15:00 is past UNTIL.
    // RFC 5545 errata 3883 reports the same mistake: https://www.rfc-editor.org/errata/eid3883
    name: 'every 3 hours from 9:00 AM to 5:00 PM on a specific day (RFC listing disagrees with its UNTIL)',
    start: S,
    rule: 'FREQ=HOURLY;INTERVAL=3;UNTIL=19970902T170000Z',
    expect: at('1997-09-02', ['09:00', '12:00']),
  },
  { name: 'every 15 minutes for 6 occurrences', start: S, rule: 'FREQ=MINUTELY;INTERVAL=15;COUNT=6', expect: at('1997-09-02', ['09:00', '09:15', '09:30', '09:45', '10:00', '10:15']) },
  { name: 'every hour and a half for 4 occurrences', start: S, rule: 'FREQ=MINUTELY;INTERVAL=90;COUNT=4', expect: at('1997-09-02', ['09:00', '10:30', '12:00', '13:30']) },
  {
    name: 'every 20 minutes from 9:00 AM to 4:40 PM every day (daily form)',
    start: S,
    rule: 'FREQ=DAILY;BYHOUR=9,10,11,12,13,14,15,16;BYMINUTE=0,20,40',
    to: '19970904',
    expect: [...at('1997-09-02', every20), ...at('1997-09-03', every20)],
  },
  {
    name: 'every 20 minutes from 9:00 AM to 4:40 PM every day (minutely form)',
    start: S,
    rule: 'FREQ=MINUTELY;INTERVAL=20;BYHOUR=9,10,11,12,13,14,15,16',
    to: '19970904',
    expect: [...at('1997-09-02', every20), ...at('1997-09-03', every20)],
  },
  { name: 'WKST=MO changes the generated days', start: '19970805T090000', rule: 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO', expect: on('1997-08', '5,10,19,24') },
  { name: 'WKST=SU changes the generated days', start: '19970805T090000', rule: 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU', expect: on('1997-08', '5,17,19,31') },
  {
    name: 'an invalid date (February 30) is ignored',
    start: '20070115T090000',
    rule: 'FREQ=MONTHLY;BYMONTHDAY=15,30;COUNT=5',
    expect: [...on('2007-01', '15,30'), ...on('2007-02', '15'), ...on('2007-03', '15,30')],
  },
];

test(`RFC 5545 section 3.8.5.3: ${examples.length} example rules expand to the listed dates`, () => {
  for (const ex of examples) {
    const got = [
      ...occurrences(
        { start: local(ex.start), rule: parseRule(ex.rule), exdate: (ex.exdate ?? []).map(local) },
        { from: local(ex.start), to: local(ex.to ?? '20100101') },
        'America/New_York',
      ),
    ].map(fmt);
    assert.deepEqual(got, ex.expect, ex.name);
  }
});
