import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { scaleWidth, timeScale, ZOOM_LEVELS } from '@flowact/timeline';
import { fitZoom } from '../src/tasks.ts';

const at = (month: number, day: number, year = 2026) => minuteFromCivil({ year, month, day });
const names = (span: Parameters<typeof fitZoom>[1], room: number) => {
  const { level, pxPerDay } = fitZoom(ZOOM_LEVELS, span, room);
  return [ZOOM_LEVELS[level]!.name, Math.round(pxPerDay * 100) / 100];
};

test('the finest level the span fits at, widened to fill the room', () => {
  assert.deepEqual(names({ start: at(11, 2), end: at(11, 12) }, 1000), ['day', 100]);
  assert.deepEqual(names({ start: at(1, 1), end: at(4, 11) }, 1000), ['month', 10]);
  assert.deepEqual(names({ start: at(11, 2), end: at(11, 3) }, 960), ['hour', 960], 'exactly as wide as the level');
});

test('a short or empty span stops at the finest level, and a long one squeezes the last', () => {
  assert.deepEqual(names({ start: at(11, 2), end: (at(11, 2) + 60) as never }, 1000), ['hour', 960]);
  assert.deepEqual(names({ start: at(11, 2), end: at(11, 2) }, 1000), ['hour', 960]);
  assert.deepEqual(names({ start: at(1, 1, 2000), end: at(1, 1, 2020) }, 1000), ['year', 0.14]);
});

test('hidden time takes no room', () => {
  const week = [[540, 1020]] as const;
  const calendar = new WorkCalendar({ week: [[], week, week, week, week, week, []] });
  const span = { start: at(11, 2), end: at(11, 16), hideNonWorking: calendar };
  const { level, pxPerDay } = fitZoom(ZOOM_LEVELS, span, 1000);
  assert.equal(ZOOM_LEVELS[level]!.name, 'day');
  assert.equal(Math.round(scaleWidth(timeScale({ ...span, zoom: { ...ZOOM_LEVELS[level]!, pxPerDay } }))), 1000);
  assert.equal(pxPerDay, 100, 'ten work days');
});
