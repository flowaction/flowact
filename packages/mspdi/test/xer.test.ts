import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiStatusDate, mspdiText, readMspdi, readXer, writeMspdi, type MspdiElement, type XerError } from '@flowact/mspdi';
import { asMinute, autoSchedule } from '@flowact/scheduling';
import { ORDER } from '../src/order.ts';

type Cells = Readonly<Record<string, string | number>>;
const table = (name: string, ...rows: Cells[]): string[] => {
  const fields = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [`%T\t${name}`, `%F\t${fields.join('\t')}`, ...rows.map((r) => `%R\t${fields.map((f) => r[f] ?? '').join('\t')}`)];
};
const HEADER = 'ERMHDR\t20.12\t2027-01-04\tProject\tuser\tuser\tdb\tProject Management\tEUR';
const file = (...lines: string[][]) => [HEADER, ...lines.flat(), '%E', ''].join('\r\n');

const shift = '(0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())';
const days = (hours: string) => [1, 2, 3, 4, 5, 6, 7].map((d) => `(0||${d}()(${d === 1 || d === 7 ? '' : hours}))`).join('');
/** 46027 is 2026-01-05, a Monday; 46028 is worked in the morning alone. */
const data = (hours: string, exceptions = '') => `(0||CalendarData()(\x7f\x7f(0||DaysOfWeek()(${days(hours)}))(0||VIEW(ShowTotal|Y)())(0||Exceptions()(${exceptions}))))`;
const CALENDAR = table(
  'CALENDAR',
  { clndr_id: 10, default_flag: 'Y', clndr_name: 'Five days', clndr_type: 'CA_Base', day_hr_cnt: 8, week_hr_cnt: 40, clndr_data: data(shift, '(0||0(d|46028)((0||0(f|12:00|s|08:00)())))(0||1(d|46027)())') },
  { clndr_id: 11, default_flag: 'N', clndr_name: 'Round the clock', base_clndr_id: 10, day_hr_cnt: 24, week_hr_cnt: 168, clndr_data: data('(0||0(s|00:00|f|00:00)())') },
);
const PROJECT = { proj_id: 1, proj_short_name: 'YARD', clndr_id: 10, last_recalc_date: '2026-01-12 00:00', plan_start_date: '2026-01-07 08:00', scd_end_date: '2026-01-30 17:00' };
const WBS = table(
  'PROJWBS',
  { wbs_id: 103, proj_id: 1, parent_wbs_id: 101, seq_num: 2, wbs_short_name: 'B', wbs_name: 'Berth' },
  { wbs_id: 102, proj_id: 1, parent_wbs_id: 101, seq_num: 1, wbs_short_name: 'H', wbs_name: 'Hull & deck' },
  { wbs_id: 101, proj_id: 1, parent_wbs_id: 7, seq_num: 1, proj_node_flag: 'Y', wbs_short_name: 'YARD', wbs_name: 'Yard plan' },
);
const TASK = table(
  'TASK',
  // Done; its number is also the number of a WBS row.
  { task_id: 102, proj_id: 1, wbs_id: 102, clndr_id: 10, task_code: 'A10', task_name: 'Cut', task_type: 'TT_Task', status_code: 'TK_Complete', complete_pct_type: 'CP_Drtn', duration_type: 'DT_FixedDUR2', target_drtn_hr_cnt: 16, remain_drtn_hr_cnt: 0, act_start_date: '2026-01-07 08:00', act_end_date: '2026-01-09 17:00', target_start_date: '2026-01-07 08:00', target_end_date: '2026-01-08 17:00' },
  // Running, a quarter done by length, with a comma as the decimal sign.
  { task_id: 2, proj_id: 1, wbs_id: 102, clndr_id: 10, task_code: 'A20', task_name: 'Weld', task_type: 'TT_Task', status_code: 'TK_Active', complete_pct_type: 'CP_Drtn', duration_type: 'DT_FixedRate', target_drtn_hr_cnt: 16, remain_drtn_hr_cnt: '12,0', act_work_qty: 4, remain_work_qty: 12, act_start_date: '2026-01-12 08:00', early_start_date: '2026-01-12 13:00', early_end_date: '2026-01-13 17:00', expect_end_date: '2026-01-20 17:00' },
  { task_id: 3, proj_id: 1, wbs_id: 103, clndr_id: 11, task_code: 'A30', task_name: 'Flood', task_type: 'TT_Task', status_code: 'TK_NotStart', complete_pct_type: 'CP_Phys', phys_complete_pct: 40, target_drtn_hr_cnt: 24, remain_drtn_hr_cnt: 24, early_start_date: '2026-01-14 08:00', early_end_date: '2026-01-15 08:00', cstr_type: 'CS_MSOA', cstr_date: '2026-01-14 08:00', cstr_type2: 'CS_MEOB', cstr_date2: '2026-02-01 17:00' },
  { task_id: 4, proj_id: 1, wbs_id: 103, clndr_id: 10, task_code: 'A40', task_name: 'Afloat', task_type: 'TT_FinMile', status_code: 'TK_NotStart', target_drtn_hr_cnt: 0, remain_drtn_hr_cnt: 0, early_end_date: '2026-01-15 17:00' },
  { task_id: 5, proj_id: 1, wbs_id: 101, clndr_id: 10, task_code: 'A50', task_name: 'Supervise', task_type: 'TT_LOE', status_code: 'TK_NotStart', target_drtn_hr_cnt: 48, remain_drtn_hr_cnt: 48, early_start_date: '2026-01-07 08:00', early_end_date: '2026-01-15 17:00' },
);
const TASKPRED = table(
  'TASKPRED',
  { task_pred_id: 1, task_id: 2, pred_task_id: 102, pred_type: 'PR_FS', lag_hr_cnt: 0 },
  { task_pred_id: 2, task_id: 3, pred_task_id: 2, pred_type: 'PR_SS', lag_hr_cnt: 1.5 },
  { task_pred_id: 3, task_id: 4, pred_task_id: 3, pred_type: 'PR_FF', lag_hr_cnt: -8 },
  { task_pred_id: 4, task_id: 4, pred_task_id: 99, pred_type: 'PR_FS', lag_hr_cnt: 0 },
);
const RESOURCES = [
  ...table('RSRC', { rsrc_id: 20, clndr_id: 10, rsrc_name: 'Welders', rsrc_short_name: 'W', rsrc_type: 'RT_Labor' }, { rsrc_id: 21, rsrc_name: 'Steel', rsrc_short_name: 'S', rsrc_type: 'RT_Mat' }),
  ...table('RSRCRATE', { rsrc_rate_id: 1, rsrc_id: 20, max_qty_per_hr: 2, start_date: '2026-01-01 00:00' }, { rsrc_rate_id: 2, rsrc_id: 20, max_qty_per_hr: 3, start_date: '2026-02-01 00:00' }),
  ...table('TASKRSRC', { taskrsrc_id: 30, task_id: 2, rsrc_id: 20, target_qty: 32, act_reg_qty: 4, remain_qty: 12, target_qty_per_hr: 2 }, { taskrsrc_id: 31, task_id: 2, rsrc_id: 21, target_qty: 5 }, { taskrsrc_id: 32, task_id: 2, role_id: 9, target_qty: 5 }),
];
// The lines of text a table nobody reads may hold do not stop the reader.
const MEMO = [...table('TASKMEMO', { memo_id: 1, task_id: 2, task_memo: 'two' }), 'lines of a note'];
const plan = file(MEMO, table('PROJECT', PROJECT), CALENDAR, table('SCHEDOPTIONS', { proj_id: 1, sched_calendar_on_relationship_lag: 'rcal_Predecessor' }), WBS, TASK, TASKPRED, RESOURCES);
const at = (text: string) => asMinute(Date.parse(`${text}:00Z`) / 60_000);

test('reads a plan with its outline, dates, progress, links, calendars and resources', () => {
  const xer = readXer(plan);
  assert.equal(xer.version, '20.12');
  const [project] = xer.projects;
  assert.deepEqual([project!.id, project!.code, project!.name, project!.baselineOf], ['1', 'YARD', 'Yard plan', undefined]);
  const plans = project!.file;
  const f = mspdiFields(plans, { actuals: true, effort: true });
  const rows = plans.tasks.map((t) => [t.id, t.parent, f.name.read(t), mspdiText(t, 'WBS'), f.kind.read(t), mspdiText(t, 'Start'), mspdiText(t, 'Finish'), f.duration.read(t), f.progress.read(t), f.remaining.read(t)]);
  assert.deepEqual(rows, [
    ['101', undefined, 'Yard plan', 'YARD', 'summary', '2026-01-07T08:00:00', '2026-01-15T17:00:00', 7 * 480, undefined, null],
    ['5', '101', 'Supervise', 'A50', 'task', '2026-01-07T08:00:00', '2026-01-15T17:00:00', 7 * 480, 0, 48 * 60],
    ['104', '101', 'Hull & deck', 'H', 'summary', '2026-01-07T08:00:00', '2026-01-13T17:00:00', 5 * 480, undefined, null],
    ['102', '104', 'Cut', 'A10', 'task', '2026-01-07T08:00:00', '2026-01-09T17:00:00', 3 * 480, 1, 0],
    ['2', '104', 'Weld', 'A20', 'task', '2026-01-12T08:00:00', '2026-01-13T17:00:00', 2 * 480, 0.25, 720],
    ['103', '101', 'Berth', 'B', 'summary', '2026-01-14T08:00:00', '2026-01-15T17:00:00', 2 * 480, undefined, null],
    ['3', '103', 'Flood', 'A30', 'task', '2026-01-14T08:00:00', '2026-01-15T08:00:00', 1440, 0, 1440],
    ['4', '103', 'Afloat', 'A40', 'milestone', '2026-01-15T17:00:00', '2026-01-15T17:00:00', 0, 0, 0],
  ]);
  const task = (id: string) => plans.tasks.find((t) => t.id === id)!;
  assert.deepEqual(task('2').predecessors, [{ source: '102', type: 'FS' }]);
  assert.deepEqual(task('3').predecessors, [{ source: '2', type: 'SS', lag: 90 }]);
  assert.deepEqual(task('4').predecessors, [{ source: '3', type: 'FF', lag: -480 }]);
  assert.deepEqual(f.constraint.read(task('3')), { type: 'SNET', date: at('2026-01-14T08:00') });
  assert.deepEqual([f.calendar.read(task('3')), f.fixed(task('2')), f.fixed(task('102')), f.manual(task('5')), f.manual(task('2'))], ['11', 'units', 'duration', true, false]);
  assert.equal(mspdiText(task('102'), 'ActualFinish'), '2026-01-09T17:00:00');
  assert.deepEqual(f.assignments.read(task('2')), [{ resource: '20', units: 2 }]);
  assert.equal(f.work.read(task('2')), 960);
  assert.equal(mspdiStatusDate(plans), at('2026-01-12T00:00'));

  const { calendar, calendars, resources } = mspdiCalendars(plans);
  assert.equal(calendar.workBetween(at('2026-01-05T00:00'), at('2026-01-08T00:00')), 240 + 480);
  // The second calendar inherits the exceptions of its base.
  assert.equal(calendars.get('11')!.workBetween(at('2026-01-05T00:00'), at('2026-01-08T00:00')), 240 + 1440);
  assert.deepEqual(resources.capacity(plans.resources[0]!), [{ end: at('2026-02-01T00:00'), units: 2 }, { start: at('2026-02-01T00:00'), units: 3 }]);
  assert.equal(resources.calendar(plans.resources[0]!), '10');
});

test('reports what it did not read', () => {
  const { unread, problems } = readXer(plan);
  assert.deepEqual(unread, [
    { table: 'TASKMEMO', rows: 1 },
    { table: 'CALENDAR', rows: 2, fields: ['clndr_type'] },
    { table: 'TASK', rows: 5, fields: ['expect_end_date', 'cstr_date2'] },
    { table: 'TASKPRED', rows: 4, fields: ['task_pred_id'] },
    { table: 'RSRCRATE', rows: 2, fields: ['rsrc_rate_id'] },
    { table: 'TASKRSRC', rows: 3, fields: ['role_id'] },
  ]);
  const lines = plan.split('\r\n');
  assert.deepEqual(
    problems.map((p) => [lines[p.line - 1]!.split('\t')[1], p.message]),
    [
      ['3', 'TASK: a task here holds one constraint, so the second one, CS_MEOB, is left out'],
      ['4', 'TASKPRED: task 99 is not in the file, so the link is left out'],
      ['32', 'TASKRSRC: the assignment names a role and no resource, so it is left out'],
    ],
  );
});

test('gives a file that is written as project XML, schedules, and keeps the schema order', () => {
  const { file: plans } = readXer(plan).projects[0]!;
  const again = readMspdi(writeMspdi(plans));
  assert.deepEqual(again.tasks.map((t) => [t.id, t.parent, t.predecessors]), plans.tasks.map((t) => [t.id, t.parent, t.predecessors]));
  const check = (e: MspdiElement): void => {
    const order = ORDER.get(e.name);
    const places = (e.children ?? []).map((c) => order?.get(c.name) ?? (order ? assert.fail(`${e.name} has ${c.name}`) : 0));
    assert.deepEqual(places, places.toSorted((a, b) => a - b), e.name);
    e.children?.forEach(check);
  };
  check(plans.project);

  const f = mspdiFields(plans);
  const store = createStore({ getId: (t) => t.id, records: plans.tasks });
  const { calendar, calendars } = mspdiCalendars(plans);
  autoSchedule(store, f, { calendar, calendars, project: { start: at('2026-01-07T08:00') }, zone: 'UTC' });
  store.transact((d) => d.update('3', (t) => f.constraint.write(t, { type: 'SNET', date: at('2026-01-20T08:00') })));
  assert.deepEqual(['3', '4', '5'].map((id) => mspdiText(store.get(id)!, 'Finish')), ['2026-01-21T08:00:00', '2026-01-19T17:00:00', '2026-01-15T17:00:00']);
});

test('reads a saved project of the same file as a baseline', () => {
  const saved = [
    { task_id: 52, proj_id: 2, task_code: 'A10', target_start_date: '2026-01-06 08:00', target_end_date: '2026-01-07 17:00' },
    { task_id: 1, proj_id: 1, task_code: 'A10', target_start_date: '2026-01-07 08:00', target_end_date: '2026-01-08 17:00' },
  ];
  const { projects } = readXer(file(table('PROJECT', PROJECT, { proj_id: 2, proj_short_name: 'YARD - B1', orig_proj_id: 1 }), table('TASK', ...saved)));
  assert.deepEqual(projects.map((p) => p.baselineOf), [undefined, '1']);
  const [task] = projects[0]!.file.tasks;
  assert.deepEqual(mspdiFields(projects[0]!.file).baselines.read(task!), [{ key: '0', start: at('2026-01-06T08:00'), end: at('2026-01-07T17:00') }]);
  assert.equal(mspdiFields(readXer(plan).projects[0]!.file).baselines.read(readXer(plan).projects[0]!.file.tasks[1]!)?.length ?? 0, 0);
});

test('names the line of a broken file', () => {
  const base = table('PROJECT', PROJECT);
  const cases: [string, number, RegExp][] = [
    ['<Project/>', 1, /ERMHDR/],
    [file(base).replace('%E', ''), 6, /%E/],
    [file(base, ['%T\tTASK', '%F\ttask_id\tproj_id', '%R\t1\t1\t1']), 7, /3 cells for 2 columns/],
    [file(base, ['%T\tTASK', '%F\ttask_id\tproj_id', '%R\t1\t1', 'rest of a name']), 8, /none of/],
    [file(base, ['%T\tTASK', '%R\t1\t1']), 6, /%F/],
    [file(base, table('TASK', { task_id: 1, proj_id: 1, target_drtn_hr_cnt: '8h' })), 7, /target_drtn_hr_cnt "8h"/],
    [file(base, table('TASK', { task_id: 1, proj_id: 1, early_start_date: '2026-02-30 08:00' })), 7, /early_start_date/],
    [file(base, table('TASK', { task_id: 1, proj_id: 1 }, { task_id: 1, proj_id: 1 })), 8, /on line 7 too/],
    [file(base, table('TASK', { task_id: 1, proj_id: 9 })), 7, /proj_id 9/],
    [file(base, table('PROJWBS', { wbs_id: 1, proj_id: 1, parent_wbs_id: 2 }, { wbs_id: 2, proj_id: 1, parent_wbs_id: 1 })), 7, /above itself/],
    [file(table('CALENDAR', { clndr_id: 1, clndr_data: '(0||CalendarData()(' })), 4, /clndr_data is broken/],
    [file(table('CALENDAR', { clndr_id: 1, clndr_data: data('(0||0(s|12:00|f|08:00)())') })), 4, /12:00 to 08:00/],
  ];
  for (const [text, line, message] of cases) assert.throws(() => readXer(text), (e: XerError) => e.name === 'XerError' && e.line === line && message.test(e.message), String(message));
  // A row may leave out its empty cells at the end, which is said and not refused.
  const short = readXer(file(base, ['%T\tTASK', '%F\ttask_id\tproj_id\ttask_name', '%R\t1\t1']));
  assert.deepEqual(short.problems.filter((p) => p.message.startsWith('TASK')), [{ line: 7, message: 'TASK: the row has 2 cells for 3 columns, so the rest are read as empty' }]);
});

test('reads bytes in the encoding they are in', () => {
  const named = (name: string) => file(table('PROJECT', PROJECT), table('TASK', { task_id: 1, proj_id: 1, task_name: name }));
  const nameOf = (bytes: Uint8Array, encoding?: string) => {
    const xer = readXer(bytes, encoding === undefined ? {} : { encoding });
    return [xer.encoding, mspdiText(xer.projects[0]!.file.tasks[0]!, 'Name')];
  };
  assert.deepEqual(nameOf(new TextEncoder().encode(named('Rückfahrt'))), ['utf-8', 'Rückfahrt']);
  assert.deepEqual(nameOf(Uint8Array.from(Buffer.from(named('Rückfahrt'), 'latin1'))), ['windows-1252', 'Rückfahrt']);
  assert.deepEqual(nameOf(Uint8Array.from(Buffer.from(named('\xd1\xf2\xe0\xf0\xf2'), 'latin1')), 'windows-1251'), ['windows-1251', 'Старт']);
  assert.deepEqual(nameOf(Uint8Array.from(Buffer.from(`\uFEFF${named('Rückfahrt')}`, 'utf16le'))), ['utf-16le', 'Rückfahrt']);
  assert.throws(() => readXer(Uint8Array.of(0x45, 0x81, 0xff), { encoding: 'shift_jis' }), { code: 'bad-encoding' });
});
