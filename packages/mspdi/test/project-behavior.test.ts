// What the scheduling engine does with a Microsoft Project file: the tasks the file holds in place stay there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiText, newMspdiTask, readMspdi, writeMspdi, type MspdiFile, type MspdiTask } from '@flowact/mspdi';
import { asMinute, autoSchedule } from '@flowact/scheduling';
import type { WallTime } from '@flowact/time';

const HOURS = '<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime></WorkingTimes>';
const WEEK = [1, 2, 3, 4, 5, 6, 7].map((d) => `<WeekDay><DayType>${d}</DayType><DayWorking>${d === 1 || d === 7 ? 0 : 1}</DayWorking>${d === 1 || d === 7 ? '' : HOURS}</WeekDay>`).join('');
/** A file of the week of Monday 2026-11-02, 08:00 to 17:00 with an hour off at noon, Monday to Friday. */
const project = (...tasks: string[]) =>
  readMspdi(
    `<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><SaveVersion>14</SaveVersion><StartDate>2026-11-02T08:00:00</StartDate><CalendarUID>1</CalendarUID>` +
      `<Calendars><Calendar><UID>1</UID><Name>Standard</Name><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID><WeekDays>${WEEK}</WeekDays></Calendar></Calendars><Tasks>${tasks.join('')}</Tasks></Project>`,
  );
/** Task `uid` over whole days of November 2026, with `flags` after its name and a link behind task 1 unless it is that task. */
const days = (uid: number, from: number, to: number, flags = '', link = '<LinkLag>0</LinkLag><LagFormat>7</LagFormat>', source = 1) => {
  const [start, finish] = [`2026-11-0${from}T08:00:00`, `2026-11-0${to}T17:00:00`];
  const manual = flags.includes('<Manual>1<') ? `<ManualStart>${start}</ManualStart><ManualFinish>${finish}</ManualFinish>` : '';
  const pred = uid === 1 ? '' : `<PredecessorLink><PredecessorUID>${source}</PredecessorUID><Type>1</Type>${link}</PredecessorLink>`;
  return `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${uid}</Name>${flags}<OutlineNumber>${uid}</OutlineNumber><OutlineLevel>1</OutlineLevel><Start>${start}</Start><Finish>${finish}</Finish><Duration>PT${(to - from + 1) * 8}H0M0S</Duration>${manual}<DurationFormat>7</DurationFormat>${pred}</Task>`;
};

/** The `Start` and `Finish` of each task of `file` once task 1 ends at 17:00 on November `day` under the engine. */
function afterLengthening(file: MspdiFile, day: number) {
  const fields = mspdiFields(file);
  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC', onConflict: 'accept' });
  store.transact((d) => d.update('1', (r) => fields.end.write(r, { wall: Date.UTC(2026, 10, day, 17) as WallTime, dateOnly: false }, 'UTC')));
  return Object.fromEntries(store.ids().map((id) => [id, ['Start', 'Finish'].map((n) => mspdiText(store.get(id)!, n)!.slice(8, 16))]));
}

// https://support.microsoft.com/en-us/project/task-mode-task-field
test('a manually scheduled task and what follows it keep their dates when its predecessor grows', () => {
  const tasks = (flag: string) => project(days(1, 2, 3), days(2, 4, 4, flag), days(3, 5, 5, '', undefined, 2));
  assert.deepEqual(afterLengthening(tasks('<Manual>1</Manual>'), 6), { 1: ['02T08:00', '06T17:00'], 2: ['04T08:00', '04T17:00'], 3: ['05T08:00', '05T17:00'] });
  assert.deepEqual(afterLengthening(tasks('<Manual>0</Manual>'), 6), { 1: ['02T08:00', '06T17:00'], 2: ['09T08:00', '09T17:00'], 3: ['10T08:00', '10T17:00'] }, 'an automatic one moves');
});

// https://support.microsoft.com/en-us/project/inactivate-a-task
test('an inactive task pushes nothing when it grows', () => {
  const tasks = (flag: string) => project(days(1, 2, 3, flag), days(2, 2, 2), days(3, 4, 4));
  assert.deepEqual(afterLengthening(tasks('<Active>0</Active>'), 6), { 1: ['02T08:00', '06T17:00'], 2: ['02T08:00', '02T17:00'], 3: ['04T08:00', '04T17:00'] });
  for (const flag of ['', '<Active>1</Active>']) {
    assert.deepEqual(afterLengthening(tasks(flag), 6), { 1: ['02T08:00', '06T17:00'], 2: ['09T08:00', '09T17:00'], 3: ['09T08:00', '09T17:00'] }, `an active one does: ${flag || 'no Active element'}`);
  }
});

// LagFormat 19 is %, 20 e%, 51 %? and 52 e%? in the schema, and LinkLag is then the percentage itself:
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-tasks-element
// https://github.com/joniles/mpxj/blob/92faa9a/src/main/java/org/mpxj/mspdi/MSPDIReader.java#L1870
// https://github.com/Pyraxi/gantt/blob/main/packages/engine/src/mspdi/parse.ts
test('a percent lag is that share of the length of the predecessor', () => {
  for (const format of [19, 51]) {
    const file = project(days(1, 2, 3), days(2, 5, 5, '', `<LinkLag>50</LinkLag><LagFormat>${format}</LagFormat>`));
    // Half of 24 work hours after Wednesday 17:00: all of Thursday, then Friday 08:00 to 12:00.
    assert.deepEqual(afterLengthening(file, 4), { 1: ['02T08:00', '04T17:00'], 2: ['06T13:00', '09T12:00'] }, `LagFormat ${format}`);
  }
});

test('a percent lag writes back in the format it was read in, and a new one as LagFormat 19', () => {
  const lagOf = (file: MspdiFile) => file.tasks[1]!.predecessors;
  const written = (file: MspdiFile, lag: { lag?: number; lagUnit?: 'work' | 'percent' }) =>
    /<LinkLag>.*<\/LagFormat>/.exec(writeMspdi(file, { tasks: [file.tasks[0]!, { ...file.tasks[1]!, predecessors: [{ source: '1', type: 'FS', ...lag }] }] }))![0];
  for (const format of [19, 20, 51, 52]) {
    const file = project(days(1, 2, 3), days(2, 5, 5, '', `<LinkLag>-25</LinkLag><LagFormat>${format}</LagFormat>`));
    assert.deepEqual(lagOf(file), [{ source: '1', type: 'FS', lag: -25, lagUnit: 'percent' }], `LagFormat ${format}`);
    assert.equal(written(file, { lag: 50, lagUnit: 'percent' }), `<LinkLag>50</LinkLag><LagFormat>${format}</LagFormat>`);
    assert.equal(written(file, { lag: 480 }), '<LinkLag>4800</LinkLag><LagFormat>7</LagFormat>', 'to work minutes');
  }
  const work = project(days(1, 2, 3), days(2, 5, 5, '', '<LinkLag>4800</LinkLag><LagFormat>7</LagFormat>'));
  assert.equal(written(work, { lag: 50, lagUnit: 'percent' }), '<LinkLag>50</LinkLag><LagFormat>19</LagFormat>', 'from work minutes');
  const bare = project(days(1, 2, 3), days(2, 5, 5, '', ''));
  assert.equal(written(bare, { lag: 12.5, lagUnit: 'percent' }), '<LinkLag>13</LinkLag><LagFormat>19</LagFormat>', 'LinkLag is an integer');
});

// A plan with three blank rows, written for this test. A blank row has IsNull 1, no Name, no OutlineNumber,
// OutlineLevel 0 and dates of its own.
const BLANK_ROWS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
	<Tasks>
${[
  [0, 'Office move', 0, 0],
  [1, 'Prepare', 1, 1],
  [2, 'Measure rooms', 2, 1.1],
  [3],
  [4, 'Order desks', 2, 1.2],
  [5],
  [6, 'Move in', 1, 2],
  [7],
  [8, 'Unpack', 2, 2.1],
]
  .map(([uid, name, level, number]) =>
    [
      `<UID>${uid}</UID>`,
      `<ID>${uid}</ID>`,
      ...(name === undefined ? ['<IsNull>1</IsNull>', '<OutlineLevel>0</OutlineLevel>'] : [`<Name>${name}</Name>`, '<IsNull>0</IsNull>', `<WBS>${number}</WBS>`, `<OutlineNumber>${number}</OutlineNumber>`, `<OutlineLevel>${level}</OutlineLevel>`]),
      '<Start>2026-11-02T08:00:00</Start>',
      `<Finish>${name === undefined ? '2026-11-02T17:00:00' : '2026-11-13T17:00:00'}</Finish>`,
    ]
      .map((l) => `\t\t\t${l}\n`)
      .join(''),
  )
  .map((t) => `\t\t<Task>\n${t}\t\t</Task>`)
  .join('\n')}
	</Tasks>
</Project>
`;
/** Every row of the `Tasks` of `text`, blank ones included, as its UID, ID and OutlineNumber. */
const rows = (text: string) =>
  text
    .split('<Task>')
    .slice(1)
    .map((t) => ['UID', 'ID', 'OutlineNumber'].map((n) => new RegExp(`<${n}>([^<]*)`).exec(t)?.[1] ?? '-').join(' '));

test('blank rows are no tasks and no parents, and a file with them writes back as read', () => {
  const file = readMspdi(BLANK_ROWS);
  assert.deepEqual(
    file.tasks.map((t) => [t.id, mspdiText(t, 'Name'), t.parent]),
    [['0', 'Office move', undefined], ['1', 'Prepare', '0'], ['2', 'Measure rooms', '1'], ['4', 'Order desks', '1'], ['6', 'Move in', '0'], ['8', 'Unpack', '6']],
  );
  assert.equal(writeMspdi(file), BLANK_ROWS);
  assert.equal(writeMspdi(file, { tasks: file.tasks }), BLANK_ROWS);
  const renamed = file.tasks.map((t) => (t.id === '4' ? mspdiFields(file).name.write(t, 'Renamed') : t));
  assert.equal(writeMspdi(file, { tasks: renamed }), BLANK_ROWS.replace('Order desks', 'Renamed'), 'an edit changes its own element only');
});

test('a blank row stays below the task above it when the outline changes, and counts in ID', () => {
  const file = readMspdi(BLANK_ROWS);
  const deleted = writeMspdi(file, { tasks: file.tasks.filter((t) => t.id !== '4') });
  assert.deepEqual(rows(deleted), ['0 0 0', '1 1 1', '2 2 1.1', '3 3 -', '5 4 -', '6 5 2', '7 6 -', '8 7 2.1'], 'Order desks is gone, the blank row after it is not');
  const swapped = writeMspdi(file, { tasks: ['0', '6', '8', '1', '2', '4'].map((id) => file.tasks.find((t) => t.id === id)!) });
  assert.deepEqual(rows(swapped), ['0 0 0', '6 1 1', '7 2 -', '8 3 1.1', '1 4 2', '2 5 2.1', '3 6 -', '4 7 2.2', '5 8 -']);
  assert.deepEqual(readMspdi(swapped).tasks.map((t) => [t.id, t.parent]), [['0', undefined], ['6', '0'], ['8', '6'], ['1', '0'], ['2', '1'], ['4', '1']]);
});

test('a new task never takes the UID of a blank row', () => {
  const file = readMspdi(BLANK_ROWS.replace('<UID>7</UID>', '<UID>70</UID>'));
  assert.equal(newMspdiTask(file, file.tasks).id, '71');
  const taken: MspdiTask = { name: 'Task', id: '70', children: [{ name: 'UID', text: '70' }], parent: '0', predecessors: [], assignments: [] };
  assert.throws(() => writeMspdi(file, { tasks: [...file.tasks, taken] }), { name: 'RangeError', message: /70 .*blank row/ });
});

// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/durationformat-element
// "Elapsed time counts all time, including non-working time specified in the project, resource, or task calendar."
// DurationFormat 6 is elapsed hours, so PT24H0M0S is a day of clock time, not three working days.
test('an elapsed DurationFormat keeps its clock length when the task moves across a weekend, and writes back', () => {
  const cure = `<Task><UID>2</UID><ID>2</ID><Name>Cure</Name><OutlineNumber>2</OutlineNumber><OutlineLevel>1</OutlineLevel><Start>2026-11-03T17:00:00</Start><Finish>2026-11-04T17:00:00</Finish><Duration>PT24H0M0S</Duration><DurationFormat>6</DurationFormat><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type></PredecessorLink></Task>`;
  const file = project(days(1, 2, 3), cure);
  const fields = mspdiFields(file);
  assert.deepEqual(file.tasks.map((t) => [t.durationUnit, fields.duration.read(t)]), [[undefined, 16 * 60], ['elapsed', 24 * 60]]);

  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC' });
  // The pour now ends on Friday evening, so the cure runs through Saturday instead of through Wednesday night.
  store.transact((d) => d.update('1', (r) => fields.end.write(r, { wall: Date.UTC(2026, 10, 6, 17) as WallTime, dateOnly: false }, 'UTC')));
  const at = (id: string) => ['Start', 'Finish'].map((n) => mspdiText(store.get(id)!, n)!.slice(8, 16));
  assert.deepEqual([at('1'), at('2')], [['02T08:00', '06T17:00'], ['06T17:00', '07T17:00']], 'Friday 17:00 to Saturday 17:00, still 24 hours');

  const out = writeMspdi(file, { tasks: store.ids().map((id) => store.get(id)!) });
  assert.ok(out.includes('<Start>2026-11-06T17:00:00</Start><Finish>2026-11-07T17:00:00</Finish><Duration>PT24H0M0S</Duration>'), out);
  assert.equal(writeMspdi(readMspdi(out)), out, 'the written text round-trips');
  const back = readMspdi(out).tasks[1]!;
  assert.deepEqual([back.durationUnit, mspdiFields(readMspdi(out)).duration.read(back)], ['elapsed', 24 * 60]);
});
