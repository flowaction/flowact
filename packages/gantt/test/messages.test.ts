import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Minute } from '@flowact/scheduling';
import { DEFAULT_MESSAGES, formatMinute, type BarInfo, type GanttMessages, type GanttOptions, type LinkInfo } from '../src/index.ts';

test('a message table written before `moved` existed still type-checks; the default names the move', () => {
  const { moved: _, ...older } = DEFAULT_MESSAGES;
  const table: GanttMessages = older;
  assert.equal(table.moved, undefined);
  assert.equal(DEFAULT_MESSAGES.moved('Task A', 'before', 'Task B'), 'Moved Task A before Task B');
});

test('a partial table and a partial task grid table type-check as options; undo and redo use the shared wording', () => {
  const options: Pick<GanttOptions<unknown>, 'messages' | 'gridMessages'> = { messages: { timeline: 'Zeitleiste' }, gridMessages: { retry: 'Erneut' } };
  // @ts-expect-error a function member takes no string
  const wrong: Partial<GanttMessages> = { saved: 'gespeichert' };
  assert.equal(options.gridMessages?.retry, 'Erneut');
  assert.equal(typeof wrong.saved, 'string');
  assert.deepEqual([DEFAULT_MESSAGES.history('undo'), DEFAULT_MESSAGES.history('redo')], ['Undone', 'Redone']);
});

test('finishMoved names the project finish before and after; a table written before it existed still type-checks', () => {
  const { finishMoved: _, ...older } = DEFAULT_MESSAGES;
  const table: GanttMessages = older;
  assert.equal(table.finishMoved, undefined);
  assert.equal(DEFAULT_MESSAGES.finishMoved('2026-03-02 17:00', '2026-03-03 17:00'), 'project finish from 2026-03-02 17:00 to 2026-03-03 17:00');
});

test('a bar names its constraint and a schedule conflict; ASAP, the default placement, says nothing', () => {
  const bar: BarInfo = { name: 'Task B', kind: 'task', start: 0 as Minute, end: 480 as Minute, duration: 480, critical: false, late: false, selected: false };
  const date = 29_000_000 as Minute;
  assert.equal(
    DEFAULT_MESSAGES.bar({ ...bar, constraint: { type: 'FNLT', date }, conflict: true }),
    `Task B, start ${formatMinute(0 as Minute)}, end ${formatMinute(480 as Minute)}, duration 1d, finish no later than ${formatMinute(date)}, schedule conflict`,
  );
  const words = (['SNET', 'SNLT', 'FNET', 'MSO', 'MFO'] as const).map((type) => DEFAULT_MESSAGES.bar({ ...bar, kind: 'milestone', constraint: { type, date } }).split(', ')[3]);
  assert.deepEqual(words, ['start no earlier than', 'start no later than', 'finish no earlier than', 'must start on', 'must finish on'].map((w) => `${w} ${formatMinute(date)}`));
  assert.ok(DEFAULT_MESSAGES.bar({ ...bar, constraint: { type: 'ALAP' } }).endsWith(', as late as possible'));
  assert.equal(DEFAULT_MESSAGES.bar({ ...bar, constraint: { type: 'ASAP' } }), DEFAULT_MESSAGES.bar(bar));
});

test('a link names its lag in the lag unit: work as a work length, elapsed as a clock length, percent as a percentage', () => {
  const link = (lag: number, lagUnit?: LinkInfo['lagUnit']): LinkInfo => ({ name: 'T1', type: 'FS', lag, ...(lagUnit && { lagUnit }) });
  assert.equal(DEFAULT_MESSAGES.links([link(480)], []), 'Depends on T1 (finish to start, lag 1d).');
  assert.equal(DEFAULT_MESSAGES.links([link(1440, 'elapsed')], []), 'Depends on T1 (finish to start, lag 1d elapsed).');
  assert.equal(DEFAULT_MESSAGES.links([link(-90, 'elapsed')], []), 'Depends on T1 (finish to start, lag -1h 30m elapsed).');
  assert.equal(DEFAULT_MESSAGES.links([], [link(50, 'percent')]), 'Followed by T1 (finish to start, lag 50%).');
  assert.equal(DEFAULT_MESSAGES.links([link(0)], []), 'Depends on T1 (finish to start).');
});

test('an elapsed bar names a clock length, not a work length of 8-hour days', () => {
  const bar: BarInfo = { name: 'Cure', kind: 'task', start: 0 as Minute, end: 1440 as Minute, duration: 1440, critical: false, late: false, selected: false };
  const dates = `start ${formatMinute(0 as Minute)}, end ${formatMinute(1440 as Minute)}`;
  // 1,440 minutes of a 24-hour cure read as three 8-hour days before the unit reached the name.
  assert.equal(DEFAULT_MESSAGES.bar(bar), `Cure, ${dates}, duration 3d`);
  assert.equal(DEFAULT_MESSAGES.bar({ ...bar, elapsed: true }), `Cure, ${dates}, duration 1d elapsed`);
  assert.equal(DEFAULT_MESSAGES.bar({ ...bar, elapsed: true, duration: 90 }), `Cure, ${dates}, duration 1h 30m elapsed`);
  // A drag step and a segment say the length in the same unit.
  assert.equal(DEFAULT_MESSAGES.editAt({ ...bar, elapsed: true }, 0, 'resize-end'), `end ${formatMinute(1440 as Minute)}, duration 1d elapsed`);
  assert.equal(DEFAULT_MESSAGES.segment({ index: 1, count: 2, start: 0 as Minute, end: 1440 as Minute, duration: 1440, elapsed: true }), `Segment 1 of 2, start ${formatMinute(0 as Minute)}, end ${formatMinute(1440 as Minute)}, duration 1d elapsed`);
});

test('a bar says how much of its own time hideNonWorking folds away', () => {
  const bar: BarInfo = { name: 'Cure', kind: 'task', start: 0 as Minute, end: 1440 as Minute, duration: 1440, elapsed: true, critical: false, late: false, selected: false };
  const dates = `start ${formatMinute(0 as Minute)}, end ${formatMinute(1440 as Minute)}`;
  assert.equal(DEFAULT_MESSAGES.bar({ ...bar, hidden: 480 }), `Cure, ${dates}, duration 1d elapsed, 8h not shown`);
  // Nothing hidden says nothing, so a Gantt without the option reads as it did.
  assert.equal(DEFAULT_MESSAGES.bar({ ...bar, hidden: 0 }), DEFAULT_MESSAGES.bar(bar));
});

test('a table written before the duration column existed still type-checks; the defaults name it', () => {
  const { durationColumn: _c, notDuration: _d, notElapsed: _e, ...older } = DEFAULT_MESSAGES;
  const table: GanttMessages = older;
  assert.equal(table.durationColumn, undefined);
  assert.equal(DEFAULT_MESSAGES.durationColumn, 'Duration');
  assert.equal(DEFAULT_MESSAGES.notDuration('soon'), 'soon is not a length such as 1d 4h');
  assert.equal(DEFAULT_MESSAGES.notElapsed('24eh'), '24eh is elapsed time, which this task cannot hold');
});
