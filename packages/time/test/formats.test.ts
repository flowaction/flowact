import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochMs, isoDate, isoDateTime, isoLocalDateTime, minutes } from '@flowact/time';

test('epochMs keeps string or number, reads into the zone', () => {
  const v = epochMs.parse('1793588400000', 'UTC')!;
  assert.deepEqual(v, { wall: 1793588400000, dateOnly: false });
  assert.equal(epochMs.format(v, 'UTC', '1793588400000'), '1793588400000');
  assert.equal(epochMs.format(v, 'UTC', 1793588400000), 1793588400000);
  assert.equal(epochMs.format(epochMs.parse(1793588400000, 'Asia/Seoul')!, 'Asia/Seoul', undefined), 1793588400000);
  for (const bad of ['', 'abc', '12.5']) assert.equal(epochMs.parse(bad, 'UTC'), bad === '' ? null : undefined, bad);
  assert.equal(epochMs.parse(null as unknown as string, 'UTC'), null);
});

test('isoLocalDateTime is floating: the zone does not move it', () => {
  const a = isoLocalDateTime.parse('2026-12-01T09:30', 'Asia/Seoul');
  assert.deepEqual(a, isoLocalDateTime.parse('2026-12-01T09:30', 'America/New_York'));
  assert.equal(isoLocalDateTime.format(a!, 'UTC', '2026-12-01T09:30'), '2026-12-01T09:30');
  assert.equal(isoLocalDateTime.format(a!, 'UTC', '2026-12-01T09:30:00'), '2026-12-01T09:30:00');
  assert.equal(isoLocalDateTime.parse('2026-12-01T09:30Z', 'UTC'), undefined);
});

test('minutes reads and writes Minute numbers', () => {
  assert.equal(minutes.format(minutes.parse(29_000_000, 'UTC')!, 'UTC', 0), 29_000_000);
  assert.equal(minutes.parse(1.5, 'UTC'), undefined);
});

test('values before 0001-01-01 read as unreadable', () => {
  // 0001-01-01T00:00Z. Asia/Tokyo kept +09:18:59 then, so its 0001-01-01T09:00 is 0000-12-31T23:41:01Z.
  const first = -62_135_596_800_000;
  assert.equal(isoDate.parse('0000-12-31', 'UTC'), undefined);
  assert.equal(isoDateTime.parse('0000-12-31T23:59Z', 'UTC'), undefined);
  assert.equal(isoDateTime.parse('0001-01-01T00:30+01:00', 'UTC'), undefined);
  assert.equal(isoLocalDateTime.parse('0000-12-31T23:59', 'UTC'), undefined);
  assert.equal(isoLocalDateTime.parse('0001-01-01T09:00', 'UTC', 'Asia/Tokyo'), undefined);
  assert.equal(epochMs.parse(first - 1, 'UTC'), undefined);
  assert.equal(epochMs.parse(String(first - 1), 'UTC'), undefined);
  assert.equal(minutes.parse(first / 60_000 - 1, 'UTC'), undefined);
  assert.equal(minutes.parse(first / 60_000 + 9 * 60, 'UTC', 'Asia/Tokyo'), undefined);
  assert.deepEqual(minutes.parse(first / 60_000, 'UTC'), { wall: first, dateOnly: false });
});

test('epoch ms after 9999-12-31 read as unreadable', () => {
  const last = 253_402_300_799_999;
  assert.deepEqual(epochMs.parse(last, 'UTC'), { wall: last, dateOnly: false });
  assert.deepEqual(epochMs.parse(String(last), 'UTC'), { wall: last, dateOnly: false });
  for (const raw of [last + 1, String(last + 1), 8.64e15, '8640000000000000']) assert.equal(epochMs.parse(raw, 'UTC'), undefined, String(raw));
});

test('minutes past 9999-12-31 read as unreadable and never throw', () => {
  const last = 253_402_300_740_000;
  assert.deepEqual(minutes.parse(last / 60_000, 'UTC'), { wall: last, dateOnly: false });
  for (const raw of [last / 60_000 + 1, 144_000_000_000, 144_000_000_001, Number.MAX_SAFE_INTEGER]) {
    assert.equal(minutes.parse(raw, 'UTC'), undefined, String(raw));
    assert.equal(minutes.parse(raw, 'UTC', 'Asia/Seoul'), undefined, `${raw} Asia/Seoul`);
  }
  assert.equal(minutes.parse(last / 60_000, 'UTC', 'America/Los_Angeles'), undefined);
  assert.equal(isoLocalDateTime.parse('9999-12-31T23:59', 'UTC', 'America/Los_Angeles'), undefined);
  assert.equal(isoDateTime.parse('9999-12-31T23:00-05:00', 'UTC'), undefined);
  assert.deepEqual(isoDateTime.parse('9999-12-31T23:59:59.999Z', 'UTC'), { wall: 253_402_300_799_999, dateOnly: false });
});

test('years 1 to 99 read and write as written', () => {
  for (const text of ['0001-01-01', '0050-06-15', '0099-12-31']) assert.equal(isoDate.format(isoDate.parse(text, 'UTC')!, 'UTC', text), text);
  for (const text of ['0001-01-01T00:00', '0050-06-15T12:00', '0099-12-31T23:59']) {
    assert.equal(isoLocalDateTime.format(isoLocalDateTime.parse(text, 'UTC')!, 'UTC', text), text);
    assert.equal(isoDateTime.format(isoDateTime.parse(`${text}Z`, 'UTC')!, 'UTC', `${text}Z`), `${text}Z`);
  }
  const first = -62_135_596_800_000;
  assert.deepEqual(isoDate.parse('0001-01-01', 'UTC'), { wall: first, dateOnly: true });
  assert.deepEqual(epochMs.parse(first, 'UTC'), { wall: first, dateOnly: false });
  assert.equal(epochMs.format(isoLocalDateTime.parse('0001-01-01T00:00', 'UTC')!, 'UTC', undefined), first);
});
