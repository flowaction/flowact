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
      ['32', 'TASKRSRC: the assignment names no resource, so it is left out'],
    ],
  );
});

test('gives a file that is written as project XML, schedules, and keeps the schema order', () => {
  const { file: plans } = readXer(plan).projects[0]!;
  const again = readMspdi(writeMspdi(plans));
  assert.deepEqual(again, plans, 'the elements are those of the text');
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
    [file(base, table('TASK', { task_id: 1, proj_id: 1, remain_drtn_hr_cnt: -8 })), 7, /remain_drtn_hr_cnt "-8" is out of range/],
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

/** The problems of a file as `[what the line starts with, message]`. */
const said = (text: string) => {
  const lines = text.split('\r\n');
  return readXer(text).problems.map((p) => [lines[p.line - 1]!.split('\t').slice(1, 2).join(), p.message]);
};
const ACTIVITY = { task_id: 2, proj_id: 1, clndr_id: 10, task_code: 'A', task_name: 'Weld', target_drtn_hr_cnt: 8, early_start_date: '2026-01-12 08:00', early_end_date: '2026-01-12 17:00' };
const steel = table('RSRC', { rsrc_id: 21, rsrc_name: 'Steel', rsrc_type: 'RT_Mat' });

test('reads more records than a call takes arguments', () => {
  const count = 130_000;
  /** A table of `count` rows, each `cells` with its number, from 2, in place of `#`. */
  const many = (name: string, cells: Cells) => {
    const [head, fields, row] = table(name, cells);
    return [`${head}\r\n${fields}\r\n${Array.from({ length: count }, (_, i) => row!.replaceAll('#', String(i + 2))).join('\r\n')}`];
  };
  const planOf = (...lines: string[][]) => readXer(file(table('PROJECT', PROJECT), CALENDAR, ...lines)).projects[0]!.file;
  assert.equal(planOf(many('TASK', { ...ACTIVITY, task_id: '#', task_code: 'A#' })).tasks.length, count);
  assert.equal(planOf(many('PROJWBS', { wbs_id: '#', proj_id: 1, parent_wbs_id: 1 }), table('PROJWBS', { wbs_id: 1, proj_id: 1 })).tasks.length, count + 1);
  const crew = table('RSRC', { rsrc_id: 21, rsrc_type: 'RT_Labor' });
  assert.equal(mspdiText(planOf(crew, many('RSRCRATE', { rsrc_id: 21, max_qty_per_hr: '#' })).resources[0]!, 'MaxUnits'), String(count + 1));
});

test('reads a quantity of any size and keeps its decimals', () => {
  const quantity = (target_qty: string | number) => {
    const xer = readXer(file(table('PROJECT', PROJECT), CALENDAR, table('TASK', ACTIVITY), steel, table('TASKRSRC', { taskrsrc_id: 1, task_id: 2, rsrc_id: 21, target_qty })));
    assert.deepEqual(xer.problems, []);
    return mspdiText(xer.projects[0]!.file.tasks[0]!.assignments[0]!, 'Units');
  };
  assert.deepEqual([150_000_000, '0,01', '2.345'].map(quantity), ['150000000', '0.01', '2.345']);
  const order = table('PROJWBS', { wbs_id: 5, proj_id: 1, seq_num: 2_000_000_000, wbs_name: 'Last' }, { wbs_id: 6, proj_id: 1, seq_num: -1, wbs_name: 'First' });
  assert.deepEqual(readXer(file(table('PROJECT', PROJECT), CALENDAR, order)).projects[0]!.file.tasks.map((t) => mspdiText(t, 'Name')), ['First', 'Last']);
});

test('reads a shift up to 24:00 and a row with an empty cell too many', () => {
  const night = table('CALENDAR', { clndr_id: 10, clndr_data: data('(0||0(s|16:00|f|24:00)())') });
  const text = file(table('PROJECT', PROJECT).map((l) => (l.startsWith('%R') ? `${l}\t\t ` : l)), night);
  const xer = readXer(text);
  assert.deepEqual(xer.problems, []);
  assert.equal(mspdiCalendars(xer.projects[0]!.file).calendar.workBetween(at('2026-01-06T00:00'), at('2026-01-07T00:00')), 480);
});

test('reports every record that is not in the file', () => {
  const text = file(
    table('PROJECT', { ...PROJECT, clndr_id: 70, orig_proj_id: 71, sum_base_proj_id: 72 }),
    table('CALENDAR', { clndr_id: 10, base_clndr_id: 99, clndr_data: data(shift) }, { clndr_id: 11, base_clndr_id: 12, clndr_data: data(shift) }, { clndr_id: 12, base_clndr_id: 11, clndr_data: data(shift) }),
    table('SCHEDOPTIONS', { proj_id: 73, sched_calendar_on_relationship_lag: 'rcal_24Hour' }),
    table('PROJWBS', { wbs_id: 101, proj_id: 1, parent_wbs_id: 7, proj_node_flag: 'Y' }, { wbs_id: 102, proj_id: 1, parent_wbs_id: 74 }, { wbs_id: 103, proj_id: 75 }),
    table('TASK', { ...ACTIVITY, clndr_id: 76, wbs_id: 77 }),
    table('RSRC', { rsrc_id: 20, clndr_id: 78 }),
    table('RSRCRATE', { rsrc_id: 79, max_qty_per_hr: 1 }),
    table('TASKRSRC', { taskrsrc_id: 1, task_id: 2, rsrc_id: 80 }, { taskrsrc_id: 2, task_id: 81, rsrc_id: 20 }),
  );
  assert.deepEqual(said(text), [
    ['1', 'PROJECT: sum_base_proj_id 72 is not in the file, so its dates are not read as a baseline'],
    ['1', 'PROJECT: orig_proj_id 71 is not in the file, so this project is not read as its baseline'],
    ['1', 'PROJECT: clndr_id 70 is not in the file, so the default calendar is used'],
    ['10', 'CALENDAR: base_clndr_id 99 is not in the file, so the calendar has no base'],
    ['11', 'CALENDAR: base_clndr_id 12 leads back to this calendar, so the calendar has no base'],
    ['12', 'CALENDAR: base_clndr_id 11 leads back to this calendar, so the calendar has no base'],
    ['73', 'SCHEDOPTIONS: proj_id 73 is not in the file, so the row is left out'],
    ['102', 'PROJWBS: parent_wbs_id 74 is not in the project, so the row is at the top level'],
    ['103', 'PROJWBS: proj_id 75 is not in the file, so the row is left out'],
    ['2', 'TASK: wbs_id 77 is not in the project, so the activity is at the top level'],
    ['2', 'TASK: clndr_id 76 is not in the file, so the default calendar is used'],
    ['20', 'RSRC: clndr_id 78 is not in the file, so the resource has no calendar'],
    ['79', 'RSRCRATE: rsrc_id 79 is not in the file, so the rate is left out'],
    ['1', 'TASKRSRC: resource 80 is not in the file, so the assignment is left out'],
    ['2', 'TASKRSRC: task 81 is not in the file, so the assignment is left out'],
  ]);
  const { calendars, resources } = mspdiCalendars(readXer(text).projects[0]!.file);
  assert.equal(calendars.size, 3);
  assert.equal(resources.calendar(readXer(text).projects[0]!.file.resources[0]!), undefined);
});

test('reports a cell it cannot read and reads the rest', () => {
  const text = file(
    table('PROJECT', { ...PROJECT, last_recalc_date: 'soon' }),
    table('CALENDAR', { clndr_id: 10, day_hr_cnt: 80, clndr_data: data(shift) }),
    table('PROJWBS', { wbs_id: 101, proj_id: 1, seq_num: 'x' }, { wbs_id: 102, proj_id: 1, seq_num: 1 }),
    table('TASK', { ...ACTIVITY, task_type: 'TT_New', phys_complete_pct: 400, cstr_type: 'CS_MSO', cstr_date: '2026-13-01' }, { ...ACTIVITY, task_id: 3, task_code: 'B', task_name: 'n'.repeat(600) }),
    table('TASKPRED', { task_id: 3, pred_task_id: 2, lag_hr_cnt: 'x' }, { task_id: 3, pred_task_id: '' }),
    table('RSRC', { rsrc_id: 20, clndr_id: 'x' }),
    table('RSRCRATE', { rsrc_id: 20, max_qty_per_hr: -1 }, { rsrc_id: 20, max_qty_per_hr: 2 }),
    table('TASKRSRC', { taskrsrc_id: 1, task_id: 2, rsrc_id: 20, remain_qty: 'many', target_qty: 8 }, { taskrsrc_id: 1, task_id: 2, rsrc_id: 20 }),
  );
  assert.deepEqual(said(text), [
    ['1', 'PROJECT: last_recalc_date "soon" is not a date, so it is left out'],
    ['10', 'CALENDAR: day_hr_cnt "80" is out of range, so it is left out'],
    ['101', 'PROJWBS: seq_num "x" is not a number, so it is left out'],
    ['2', 'TASK: task_type "TT_New" is not known, so it is left out'],
    ['2', 'TASK: phys_complete_pct "400" is out of range, so it is left out'],
    ['2', 'TASK: cstr_date "2026-13-01" is not a date, so it is left out'],
    ['2', 'TASK: the constraint CS_MSO has no date, so it is left out'],
    ['3', 'TASK: task_name is longer than 512 characters or holds characters XML cannot, so it is shortened'],
    ['3', 'TASKPRED: lag_hr_cnt "x" is not a number, so it is left out'],
    ['3', 'TASKPRED: the row names no two tasks, so the link is left out'],
    ['20', 'RSRC: clndr_id "x" is not a whole number, so it is left out'],
    ['20', 'RSRCRATE: max_qty_per_hr "-1" is out of range, so it is left out'],
    ['1', 'TASKRSRC: remain_qty "many" is not a number, so it is left out'],
    ['1', 'TASKRSRC: taskrsrc_id 1 is on line 29 too, so the assignment is left out'],
  ]);
  const { tasks, resources } = readXer(text).projects[0]!.file;
  assert.deepEqual(tasks.find((t) => t.id === '3')!.predecessors, [{ source: '2', type: 'FS' }]);
  assert.deepEqual(tasks.find((t) => t.id === '2')!.assignments.map((a) => mspdiText(a, 'Work')), ['PT8H0M0S']);
  assert.equal(mspdiText(resources[0]!, 'MaxUnits'), '2');
});

test('reads a plan beside a broken calendar that nothing uses', () => {
  const calendars = table('CALENDAR', { clndr_id: 10, default_flag: 'Y', clndr_data: data(shift) }, { clndr_id: 11, default_flag: 'Y', clndr_data: '(0||CalendarData()(' });
  const text = (clndr_id: number) => file(table('PROJECT', PROJECT), calendars, table('TASK', { ...ACTIVITY, clndr_id }));
  assert.deepEqual(said(text(10)), [['11', 'CALENDAR: clndr_data is broken, and nothing in the file uses the calendar, so it is left out']]);
  assert.throws(() => readXer(text(11)), { code: 'bad-line', line: 8 });
});

test('reports a row that holds more than it is read for', () => {
  const late = `${file(table('PROJECT', PROJECT), CALENDAR, ['%T\tRSRC', '%F\trsrc_id\trsrc_name\trsrc_name', '%R\t1\tA\tB'])}%T\tTASK\r\n`;
  assert.deepEqual(readXer(late).problems, [
    { line: 10, message: 'RSRC: two columns are named rsrc_name, so the last one is read' },
    { line: 13, message: 'the file goes on after its %E line, and that part is not read' },
  ]);
});

test('refuses an encoding name it does not know, whatever the bytes are', () => {
  for (const bytes of [new TextEncoder().encode(plan), Uint8Array.of(0x45, 0x81, 0xff)]) {
    assert.throws(() => readXer(bytes, { encoding: 'windows-9999' }), (e: XerError) => e.name === 'XerError' && e.code === 'bad-encoding' && /"windows-9999" is not an encoding/.test(e.message));
  }
});
