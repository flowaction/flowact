import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asMinute, civilFromMinute, epochDayOf, minuteFromCivil, startOfEpochDay, weekdayOf } from '@flowact/scheduling';
import { rng } from './rng.ts';

test('civil conversion round-trips and agrees with Date.UTC across 400 years', () => {
  const random = rng(1);
  for (let i = 0; i < 20000; i++) {
    const t = asMinute(Math.floor((random() - 0.5) * 2 * 200 * 525960));
    const c = civilFromMinute(t);
    const d = new Date(t * 60000);
    assert.deepEqual(c, { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() });
    assert.equal(minuteFromCivil(c), t);
    assert.equal(weekdayOf(epochDayOf(t)), d.getUTCDay());
    assert.equal(startOfEpochDay(epochDayOf(t)) <= t && t < startOfEpochDay(epochDayOf(t) + 1), true);
  }
});

test('minuteFromCivil rejects impossible dates and times', () => {
  assert.equal(minuteFromCivil({ year: 1970, month: 1, day: 1 }), 0);
  assert.equal(minuteFromCivil({ year: 2024, month: 2, day: 29, hour: 23, minute: 59 }), Date.UTC(2024, 1, 29, 23, 59) / 60000);
  for (const bad of [
    { year: 2023, month: 2, day: 29 },
    { year: 2024, month: 13, day: 1 },
    { year: 2024, month: 4, day: 31 },
    { year: 2024, month: 1, day: 1, hour: 24 },
    { year: 2024, month: 1, day: 1, minute: 60 },
    { year: 2024.5, month: 1, day: 1 },
  ]) {
    assert.throws(() => minuteFromCivil(bad), RangeError, JSON.stringify(bad));
  }
  assert.throws(() => asMinute(1.5), RangeError);
});
