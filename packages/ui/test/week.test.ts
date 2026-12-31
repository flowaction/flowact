import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weekOf, weekRules } from '../src/week.ts';

const week = (iso: string, locale: string, weekStart?: number) => {
  const { start, number, year } = weekOf(Date.parse(iso) / 86_400_000, weekRules(locale, weekStart));
  return `${new Date(start * 86_400_000).toISOString().slice(0, 10)} ${number} ${year}`;
};

test('the week of a locale at the turn of the year', () => {
  // Week 1 of 2027 has only two of its days in the year in the United States, too few for ISO 8601.
  assert.equal(week('2026-12-31', 'en-US'), '2026-12-27 1 2027');
  assert.equal(week('2027-01-01', 'de-DE'), '2026-12-28 53 2026');
  assert.equal(week('2027-01-01', 'pt-PT'), '2026-12-27 52 2026');
  assert.equal(week('2027-01-01', 'ar-EG'), '2026-12-26 1 2027');
  assert.equal(week('2024-12-30', 'fr'), '2024-12-30 1 2025');
  assert.equal(week('2027-01-01', 'en-US', 1), '2026-12-28 1 2027');
});
