import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RRuleError, parseRule, serializeRule, wallTime, type Rule } from '@flowact/recurrence';

test('rejects rules RFC 5545 section 3.3.10 forbids or this package does not support', () => {
  for (const text of [
    '',
    'INTERVAL=2',
    'FREQ=DAILY;FREQ=WEEKLY',
    'FREQ=FORTNIGHTLY',
    'FREQ=SECONDLY',
    'FREQ=DAILY;BYSECOND=5',
    'FREQ=DAILY;X-NAME=1',
    'FREQ=DAILY;COUNT=3;UNTIL=20260101',
    'FREQ=DAILY;COUNT=0',
    'FREQ=DAILY;INTERVAL=0',
    'FREQ=DAILY;INTERVAL=-1',
    'FREQ=DAILY;UNTIL=20260230',
    'FREQ=DAILY;UNTIL=2026-01-01',
    'FREQ=MONTHLY;BYSETPOS=1',
    'FREQ=MONTHLY;BYSETPOS=0;BYDAY=MO',
    'FREQ=WEEKLY;BYMONTHDAY=1',
    'FREQ=MONTHLY;BYWEEKNO=1',
    'FREQ=DAILY;BYYEARDAY=1',
    'FREQ=WEEKLY;BYYEARDAY=1',
    'FREQ=MONTHLY;BYYEARDAY=1',
    'FREQ=WEEKLY;BYDAY=1MO',
    'FREQ=DAILY;BYDAY=-1FR',
    'FREQ=YEARLY;BYWEEKNO=1;BYDAY=1MO',
    'FREQ=YEARLY;BYDAY=0MO',
    'FREQ=YEARLY;BYDAY=54MO',
    'FREQ=YEARLY;BYDAY=MON',
    'FREQ=YEARLY;BYMONTH=13',
    'FREQ=YEARLY;BYMONTH=-1',
    'FREQ=YEARLY;BYMONTHDAY=32',
    'FREQ=YEARLY;BYYEARDAY=-367',
    'FREQ=YEARLY;BYWEEKNO=0',
    'FREQ=DAILY;BYHOUR=24',
    'FREQ=DAILY;BYMINUTE=60',
    'FREQ=DAILY;BYMINUTE=',
    'FREQ=DAILY;BYMINUTE=1,,2',
    'FREQ=DAILY;WKST=XX',
    'FREQ=DAILY;;COUNT=2',
  ]) {
    assert.throws(() => parseRule(text), RRuleError, text);
  }
});

test('an x-name part is refused by name: RFC 5545 no longer allows one in a RECUR value', () => {
  assert.throws(() => parseRule('FREQ=DAILY;X-NAME=1;COUNT=2'), { name: 'RRuleError', message: /X-NAME: x-name parts are not allowed in RRULE/ });
});

test('accepts any part order, lower case and an RRULE: prefix, and serializes canonically', () => {
  const rule = parseRule('rrule:bysetpos=-1;byday=MO,TU,WE,TH,FR;interval=1;wkst=MO;freq=monthly');
  assert.equal(serializeRule(rule), 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1');
  assert.equal(serializeRule(parseRule('FREQ=YEARLY;BYDAY=+20MO,-1FR;WKST=SU')), 'FREQ=YEARLY;BYDAY=20MO,-1FR;WKST=SU');
  assert.deepEqual(parseRule('FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=19971007T000000Z'), {
    freq: 'WEEKLY',
    interval: 1,
    wkst: 'MO',
    byDay: ['TU', 'TH'],
    end: { until: { kind: 'utc', at: Date.UTC(1997, 9, 7) } },
  });
  assert.deepEqual(parseRule('FREQ=MONTHLY;BYDAY=1SU,-1SU;UNTIL=19971224T090000').end, { until: { kind: 'local', at: wallTime(1997, 12, 24, 9) } });
  assert.deepEqual(parseRule('FREQ=MONTHLY;UNTIL=19971224').end, { until: { kind: 'date', at: wallTime(1997, 12, 24) } });
});

test('an UNTIL past year 9999 serializes as the last value of its form, which parses back', () => {
  const at = Date.UTC(10000, 0, 1, 7, 59, 59);
  const cases = [
    [{ kind: 'date', at: Date.UTC(10000, 0, 1) }, 'UNTIL=99991231'],
    [{ kind: 'local', at }, 'UNTIL=99991231T235959'],
    [{ kind: 'utc', at }, 'UNTIL=99991231T235959Z'],
    [{ kind: 'utc', at: Date.UTC(9999, 11, 31, 7, 59, 59) }, 'UNTIL=99991231T075959Z'],
  ] as const;
  for (const [until, text] of cases) {
    const rrule = serializeRule({ freq: 'DAILY', interval: 1, wkst: 'MO', end: { until } } as Rule);
    assert.equal(rrule, `FREQ=DAILY;${text}`, until.kind);
    assert.equal(serializeRule(parseRule(rrule)), rrule, `${until.kind} reads back`);
  }
});
