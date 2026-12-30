// Reads the contract fixtures (fixtures/contracts/mspdi). Counts, parents,
// links and assignments are worked out by hand from the fixture table, not read back through the adapter.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ImportError } from '@flowact/export';
import { MspdiError, mspdiText, readMspdi, type MspdiElement, type MspdiFile } from '@flowact/mspdi';
import type { TimeValue, WallTime } from '@flowact/time';
import { readTime, writeTime } from '../src/time.ts';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const text = (file: string) => readFileSync(new URL(file, dir), 'utf8');
const manifest = JSON.parse(text('manifest.json')) as {
  files: string[];
  representations: Record<string, { file: string; path: string }[]>;
  relations: { file: string; path: string; source: string; kind: string }[];
  edges: { missing: { file: string; path: string; key: string }[] };
};

/** The source an unedited file writes back: every slice in order. */
const source = (e: MspdiElement): string =>
  e.raw!.before + e.raw!.open + (e.children ? e.children.map(source).join('') + e.raw!.after! : e.raw!.inner!) + e.raw!.close;
const whole = (f: MspdiFile) => source(f.project) + f.trailing;
/** A manifest path (`Project.0.Tasks.0.Task.2`): name and index among the children of that name. */
const resolve = (f: MspdiFile, path: string) => {
  const parts = path.split('.');
  let e: MspdiElement | undefined = parts[0] === 'Project' && parts[1] === '0' ? f.project : undefined;
  for (let i = 2; i < parts.length; i += 2) e = e?.children?.filter((c) => c.name === parts[i])[Number(parts[i + 1])];
  return e;
};
const leaves = (e: MspdiElement): string[] => (e.children ? e.children.flatMap(leaves) : [`${e.name}=${e.text}`]);

// tasks, resources, calendars, assignments (MSPDI.md fixture table)
const COUNTS: Record<string, [number, number, number, number]> = {
  'empty.xml': [0, 0, 1, 0],
  'hierarchy.xml': [11, 0, 1, 0],
  'constraints.xml': [8, 0, 1, 0],
  'calendar.xml': [3, 0, 2, 0],
  'dst.xml': [5, 0, 1, 0],
  'assignments.xml': [2, 3, 1, 4],
  // Its fourth row is blank (IsNull 1), so it is no task.
  'undated.xml': [3, 0, 1, 0],
  'split.xml': [2, 1, 1, 2],
  'workweeks.xml': [1, 0, 1, 0],
  'actuals.xml': [3, 0, 1, 0],
  'effort.xml': [6, 2, 1, 6],
  'baselines.xml': [4, 0, 1, 0],
};

test('reads every MSPDI contract fixture with the manifest counts and values', () => {
  assert.deepEqual(manifest.files.toSorted(), Object.keys(COUNTS).toSorted());
  const files: Record<string, MspdiFile> = {};
  for (const name of manifest.files) {
    const lf = text(name);
    const f = (files[name] = readMspdi(new TextEncoder().encode(lf)));
    const assignments = f.project.children!.filter((g) => g.name === 'Assignments').flatMap((g) => g.children ?? []);
    assert.deepEqual([f.tasks.length, f.resources.length, f.calendars.length, assignments.length], COUNTS[name], name);
    assert.equal(whole(f), lf, `${name} slices join to the source`);
    const tasksGroup = f.project.children!.find((g) => g.name === 'Tasks');
    assert.deepEqual(tasksGroup?.children?.filter((c) => c.name === 'Task' && mspdiText(c, 'IsNull') !== '1') ?? [], f.tasks, `${name} tasks are the tree's own objects`);
    const crlf = readMspdi(lf.replace(/\n/g, '\r\n'));
    assert.equal(whole(crlf), lf.replace(/\n/g, '\r\n'), `${name} CRLF slices join to the CRLF source`);
    assert.deepEqual(leaves(crlf.project), leaves(f.project), `${name} CRLF reads the same texts`);
  }
  for (const [key, refs] of Object.entries(manifest.representations)) {
    for (const r of refs) assert.ok(resolve(files[r.file]!, r.path), `${key} ${r.file} ${r.path}`);
  }
  for (const r of manifest.edges.missing) {
    const e = resolve(files[r.file]!, r.path);
    assert.ok(e && !e.children?.some((c) => c.name === r.key), `${r.file} ${r.path} has no ${r.key}`);
  }
  const KIND = ['FF', 'FS', 'SF', 'SS'];
  for (const r of manifest.relations) {
    const link = resolve(files[r.file]!, r.path)!;
    assert.deepEqual([mspdiText(link, 'PredecessorUID'), mspdiText(link, 'Type')], [r.source, r.kind], `${r.file} ${r.path}`);
    const task = files[r.file]!.tasks[Number(r.path.split('.')[5])]!;
    const cross = mspdiText(link, 'CrossProject') === '1';
    assert.equal(task.predecessors.some((p) => p.source === r.source && p.type === KIND[Number(r.kind)]), !cross, `${r.file} ${r.path} in predecessors`);
  }

  const h = files['hierarchy.xml']!;
  assert.deepEqual(
    h.tasks.map((t) => [t.id, t.parent ?? null, mspdiText(t, 'Name')]),
    [
      ['0', null, 'Hierarchy contract'],
      ['1', '0', 'Design'],
      ['2', '1', 'Draft spec'],
      ['5', '1', 'Review spec'],
      ['3', '1', 'Sign-off & freeze'],
      ['4', '0', 'Build'],
      ['6', '4', 'Prepare environment'],
      ['7', '4', 'Implement'],
      ['8', '7', 'Code'],
      ['9', '7', 'Test'],
      ['10', '4', 'Handover notes'],
    ],
  );
  // LinkLag is tenths of a minute; format 7 (days) and 5 (hours) are working time, 8 (elapsed days) is not.
  assert.deepEqual(
    Object.fromEntries(h.tasks.filter((t) => t.predecessors.length).map((t) => [t.id, t.predecessors])),
    {
      5: [{ source: '2', type: 'FS' }],
      3: [{ source: '5', type: 'FF', lag: 480 }],
      6: [{ source: '2', type: 'SS', lag: 480 }],
      8: [{ source: '6', type: 'FS', lag: -240 }],
      9: [{ source: '8', type: 'FS', lag: 1440, lagUnit: 'elapsed' }],
      10: [{ source: '3', type: 'SF' }],
    },
  );
  const a = files['assignments.xml']!;
  assert.deepEqual(a.tasks.map((t) => [t.id, t.assignments.map((x) => [x.id, mspdiText(x, 'ResourceUID'), mspdiText(x, 'Units')])]), [
    ['1', [['1', '1', '1'], ['2', '2', '0.5'], ['3', '3', '12']]],
    ['2', [['4', '1', '1']]],
  ]);
  assert.deepEqual(a.tasks[1]!.predecessors, [{ source: '1', type: 'FS' }], 'a link without Type format or lag is FS without lag');
  assert.deepEqual(files['undated.xml']!.tasks.map((t) => [t.id, t.parent ?? null]), [['1', null], ['2', null], ['3', null]]);
  assert.deepEqual(files['calendar.xml']!.calendars.map((c) => [c.id, mspdiText(c, 'BaseCalendarUID')]), [['1', '-1'], ['2', '1']]);
});

test('refuses DOCTYPE', () => {
  const xml = '<?xml version="1.0"?><!DOCTYPE Project [<!ENTITY x "y">]><Project><Name>&x;</Name></Project>';
  assert.throws(() => readMspdi(xml), (e: unknown) => e instanceof ImportError && e.code === 'doctype');
});

test('refuses malformed XML, other encodings and broken records with typed errors', () => {
  const project = (tasks: string) => `<?xml version="1.0" encoding="utf-8"?>\n<Project><Tasks>${tasks}</Tasks></Project>`;
  const cases: [string | Uint8Array, (e: unknown) => boolean][] = [
    ['<Project><Tasks></Project>', (e) => e instanceof ImportError && e.code === 'bad-xml'],
    ['', (e) => e instanceof ImportError && e.code === 'bad-xml'],
    ['<Project/><Project/>', (e) => e instanceof ImportError && e.code === 'bad-xml'],
    [new Uint8Array([0x3c, 0x50, 0xff, 0x3e]), (e) => e instanceof ImportError && e.code === 'bad-xml'],
    ['<?xml version="1.0" encoding="UTF-16"?><Project/>', (e) => e instanceof ImportError && e.code === 'bad-xml'],
    ['<Workbook/>', (e) => e instanceof MspdiError && e.code === 'not-mspdi'],
    [project('<Task><Name>x</Name></Task>'), (e) => e instanceof MspdiError && e.code === 'bad-uid' && /Task at 55/.test(e.message)],
    [project('<Task><UID>1.5</UID></Task>'), (e) => e instanceof MspdiError && e.code === 'bad-uid'],
    [project('<Task><UID>7</UID></Task><Task><UID>007</UID></Task>'), (e) => e instanceof MspdiError && e.code === 'duplicate-uid'],
  ];
  for (const [input, ok] of cases) assert.throws(() => readMspdi(input), ok, String(input));
  const bom = readMspdi(new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(project('<Task><UID> 007 </UID></Task>'))]));
  assert.equal(bom.tasks[0]!.id, '7');
  assert.ok(bom.project.raw!.before.startsWith('﻿<?xml'), 'the BOM stays in the source');
});

test('reports dates outside 0001..9999 with the time bounds', () => {
  const lf = text('hierarchy.xml');
  const dates = ['0000-12-31T23:59:59', '10000-01-01T00:00:00', '9999-12-31T19:00:00'];
  let i = 0;
  const edited = lf.replace(/<Start>[^<]*<\/Start>/g, (m) => (i < dates.length ? `<Start>${dates[i++]}</Start>` : m));
  const f = readMspdi(edited);
  assert.equal(whole(f), edited, 'the file reads and its date texts stay as written');
  assert.deepEqual(f.tasks.slice(0, 3).map((t) => mspdiText(t, 'Start')), dates);
  const NY = 'America/New_York';
  assert.equal(readTime(dates[0]!, 'UTC'), undefined);
  assert.equal(readTime(dates[1]!, 'UTC'), undefined);
  assert.equal(readTime(dates[2]!, 'UTC', NY), undefined, 'a late 9999-12-31 west of UTC is an instant in year 10000');
  const late = readTime(dates[2]!, 'UTC')!;
  assert.deepEqual(late, { wall: Date.UTC(9999, 11, 31, 19) as WallTime, dateOnly: false }, 'floating, it is in bounds');
  assert.equal(readTime('2026-11-02T08:00:00.500', 'UTC'), undefined, 'MSPDI date-times have no fractional seconds');
  assert.equal(writeTime(late, 'UTC'), '9999-12-31T19:00:00');
  assert.throws(() => writeTime(late, NY, NY), RangeError);
  assert.throws(() => writeTime({ wall: Date.UTC(10_000, 0, 1) as WallTime, dateOnly: false }, 'UTC'), RangeError);
  const yearZero: TimeValue = { wall: new Date(Date.UTC(2000, 11, 31, 23, 59, 59)).setUTCFullYear(0) as WallTime, dateOnly: false };
  assert.throws(() => writeTime(yearZero, 'UTC'), RangeError);
});
