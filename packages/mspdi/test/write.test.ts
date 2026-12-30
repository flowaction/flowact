// writeMspdi over the contract fixtures (fixtures/contracts/mspdi) and inputs written here, against the design's
// write rules.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiStatusDate, mspdiText, newMspdiTask, readMspdi, writeMspdi, type MspdiElement, type MspdiFile, type MspdiTask } from '@flowact/mspdi';
import { asMinute, autoSchedule, type Constraint, type Predecessor } from '@flowact/scheduling';
import type { TimeValue, WallTime } from '@flowact/time';

const dir = new URL('../../../fixtures/contracts/mspdi/', import.meta.url);
const source = (file: string) => readFileSync(new URL(file, dir), 'utf8');
const manifest = JSON.parse(source('manifest.json')) as { files: string[] };
const at = (text: string): TimeValue => ({ wall: Date.parse(`${text}Z`) as WallTime, dateOnly: false });
const crlf = (s: string) => s.replaceAll('\n', '\r\n');
const encode = (s: string) => new TextEncoder().encode(s);
const task = (file: MspdiFile, id: string) => file.tasks.find((t) => t.id === id)!;
const withTask = (file: MspdiFile, t: MspdiTask) => file.tasks.map((x) => (x.id === t.id ? t : x));
/** The lines of `after` that differ from `before`, trimmed; both have the same line count. */
function changedLines(before: string, after: string): string[] {
  const a = before.split('\n');
  const b = after.split('\n');
  assert.equal(b.length, a.length, 'the same line count');
  return b.flatMap((line, i) => (line === a[i] ? [] : [line.trim()]));
}

/** Child elements a test wrote in, around the fixture's own: unknown names, a prefix, comment, CDATA, entities, `/>`. */
const ODD = `<?xml version='1.0' encoding='utf-8'?>
<!-- written by a test -->
<Project xmlns="http://schemas.microsoft.com/project" xmlns:x='urn:example'>
\t<Name>Odd &amp; &#x41;&#65; <![CDATA[<raw> & ]]></Name>
\t<x:Note x:kind='a' b="c">kept &lt;as&gt; written</x:Note>
\t<FinishDate>2026-11-04T17:00:00</FinishDate>
\t<Tasks>
\t\t<Task>
\t\t\t<UID>007</UID>
\t\t\t<Name/>
\t\t\t<Start>2026-11-02T08:00:00</Start>
\t\t\t<Finish>2026-11-04T17:00:00</Finish>
\t\t\t<!-- before the duration -->
\t\t\t<Duration>PT24H0M0S</Duration>
\t\t\t<Notes>line one
line two</Notes>
\t\t\t<Baseline><Number>0</Number><Start>2026-11-02T08:00:00</Start></Baseline>
\t\t\t<FutureElement version="2030"><Inner>1</Inner></FutureElement>
\t\t\t<PredecessorLink>
\t\t\t\t<PredecessorUID>8</PredecessorUID>
\t\t\t</PredecessorLink>
\t\t</Task>
\t\t<Task><UID>8</UID><Start>2026-11-01T08:00:00</Start><Finish>2026-11-01T17:00:00</Finish></Task>
\t</Tasks>
</Project>
<!-- trailing -->
`;

test('an unedited fixture writes back byte for byte', () => {
  for (const name of [...manifest.files, 'ODD']) {
    const lf = name === 'ODD' ? ODD : source(name);
    for (const text of [lf, crlf(lf)]) {
      const label = `${name}${text === lf ? '' : ' CRLF'}`;
      assert.equal(writeMspdi(readMspdi(text)), text, label);
      const file = readMspdi(text);
      assert.equal(writeMspdi(file, { tasks: file.tasks, resources: file.resources }), text, `${label} with the read records`);
      const stored = JSON.parse(JSON.stringify(file)) as MspdiFile;
      assert.equal(writeMspdi(stored, { tasks: JSON.parse(JSON.stringify(file.tasks)) as MspdiTask[] }), text, `${label} from JSON`);
      const bytes = encode(`﻿${text}`);
      assert.deepEqual(encode(writeMspdi(readMspdi(bytes))), bytes, `${label} as bytes with a BOM`);
      assert.deepEqual(encode(writeMspdi(readMspdi(encode(text)))), encode(text), `${label} as bytes`);
    }
  }
});

test('moving one task start changes only the date and duration elements of that task, its rescheduled successors and their summaries', () => {
  for (const text of [source('hierarchy.xml'), crlf(source('hierarchy.xml'))]) {
    const file = readMspdi(text);
    const fields = mspdiFields(file);
    const { calendar, calendars } = mspdiCalendars(file);
    const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
    autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC' });
    store.transact((d) => d.update('2', (r) => fields.start.write(r, at('2026-11-03T08:00'), 'UTC')));
    const tasks = store.ids().map((id) => store.get(id)!);
    const out = writeMspdi(file, { tasks });

    const texts = (t: MspdiTask) => t.children.filter((c) => !c.children).map((c) => `${c.name} ${c.text}`);
    const edited = tasks.filter((t) => texts(t).join() !== texts(task(file, t.id)).join()).map((t) => t.id);
    // Draft spec (2) moves; Review spec (5), Sign-off (3), Prepare environment (6), Code (8), Test (9) behind Code's
    // elapsed-day lag and Handover notes (10) follow it; the summaries 0, 1, 4 and 7 roll up.
    assert.deepEqual(edited.toSorted(), ['0', '1', '10', '2', '3', '4', '5', '6', '7', '8', '9']);
    const expected = tasks.flatMap((t) => {
      const before = task(file, t.id);
      return ['Start', 'Finish', 'Duration'].filter((n) => mspdiText(t, n) !== mspdiText(before, n)).map((n) => `<${n}>${mspdiText(t, n)}</${n}>`);
    });
    assert.deepEqual(changedLines(text, out).map((l) => l.replace(/\r$/, '')), expected, 'the diff is the store\'s date and duration texts, in file order');
    assert.equal(out.split('\r\n').length, text.split('\r\n').length, 'line ends kept');
    const back = readMspdi(out);
    for (const t of tasks) assert.deepEqual(texts(task(back, t.id)), texts(t), `task ${t.id} reads back as the store record`);
  }
});

test('unsupported elements stay as written around the edited elements of a task', () => {
  for (const text of [ODD, crlf(ODD)]) {
    const file = readMspdi(text);
    const f = mspdiFields(file);
    const seven = task(file, '7');
    let edited = f.start.write(seven, at('2026-11-03T08:00'), 'UTC');
    edited = f.name.write(edited, 'A <b> & c');
    edited = f.constraint.write(edited, { type: 'SNET', date: asMinute(Date.UTC(2026, 10, 3, 8) / 60_000) } as Constraint);
    const out = writeMspdi(file, { tasks: withTask(file, edited) });
    const eol = text === ODD ? '\n' : '\r\n';
    const want = text
      .replace('<Name/>', '<Name>A &lt;b&gt; &amp; c</Name>')
      .replace('<Start>2026-11-02T08:00:00</Start>', '<Start>2026-11-03T08:00:00</Start>')
      // Schema order puts ConstraintType and ConstraintDate after Duration and before Notes, past the comment that
      // belongs to Duration. The new lines take the sibling's line end and tab indentation.
      .replace(`</Duration>${eol}`, `</Duration>${eol}\t\t\t<ConstraintType>4</ConstraintType>${eol}\t\t\t<ConstraintDate>2026-11-03T08:00:00</ConstraintDate>${eol}`);
    assert.equal(out, want);
    assert.deepEqual(writeMspdi(readMspdi(out)), out, 'the written text round-trips');
    assert.equal(mspdiText(task(readMspdi(out), '7'), 'Name'), 'A <b> & c');
  }
});

test('dates that follow an edit: elapsed durations, remaining durations, spanning assignments and the project bounds', () => {
  // dst.xml task 1 has an elapsed DurationFormat 6: the new wall clocks give it, 24 wall-clock hours across the gap.
  const dst = readMspdi(source('dst.xml'));
  const d = mspdiFields(dst);
  const overnight = d.end.write(task(dst, '1'), at('2026-03-29T21:30'), 'UTC');
  assert.deepEqual(changedLines(source('dst.xml'), writeMspdi(dst, { tasks: withTask(dst, overnight) })), [
    '<Finish>2026-03-29T21:30:00</Finish>',
    '<Duration>PT25H30M0S</Duration>',
  ]);

  // split.xml: RemainingDuration follows Duration only where it equalled it (task 2, not started).
  const split = readMspdi(source('split.xml'));
  const s = mspdiFields(split);
  const tasks = split.tasks.map((t) => s.duration.write(t, 20 * 60));
  assert.deepEqual(changedLines(source('split.xml'), writeMspdi(split, { tasks })), [
    '<Duration>PT20H0M0S</Duration>',
    '<Duration>PT20H0M0S</Duration>',
    '<RemainingDuration>PT20H0M0S</RemainingDuration>',
  ]);

  // assignments.xml: the three assignments of task 1 span it and move with it; task 2's does not move.
  const a = readMspdi(source('assignments.xml'));
  const af = mspdiFields(a);
  const pour = af.end.write(af.start.write(task(a, '1'), at('2026-11-03T08:00'), 'UTC'), at('2026-11-04T17:00'), 'UTC');
  const lines = changedLines(source('assignments.xml'), writeMspdi(a, { tasks: withTask(a, pour) }));
  assert.deepEqual(lines, [
    '<Start>2026-11-03T08:00:00</Start>',
    '<Finish>2026-11-04T17:00:00</Finish>',
    ...Array(3).fill(['<Finish>2026-11-04T17:00:00</Finish>', '<Start>2026-11-03T08:00:00</Start>']).flat(),
  ]);
  const partial = readMspdi(source('assignments.xml').replace('<Start>2026-11-02T08:00:00</Start>\n      <Units>0.5</Units>', '<Start>2026-11-03T08:00:00</Start>\n      <Units>0.5</Units>'));
  const kept = writeMspdi(partial, { tasks: withTask(partial, af.start.write(task(partial, '1'), at('2026-11-02T13:00'), 'UTC')) });
  assert.equal(readMspdi(kept).tasks[0]!.assignments.map((x) => mspdiText(x, 'Start')).join(), '2026-11-02T13:00:00,2026-11-03T08:00:00,2026-11-02T13:00:00', 'an assignment over part of the task stays');

  // FinishDate follows the latest task Finish when it was the latest; StartDate only when scheduled from the finish.
  const odd = readMspdi(ODD);
  const later = mspdiFields(odd).end.write(task(odd, '7'), at('2026-11-05T12:00'), 'UTC');
  assert.deepEqual(changedLines(ODD, writeMspdi(odd, { tasks: withTask(odd, later) })), ['<FinishDate>2026-11-05T12:00:00</FinishDate>', '<Finish>2026-11-05T12:00:00</Finish>']);
  const earlier = mspdiFields(odd).end.write(task(odd, '7'), at('2026-11-03T12:00'), 'UTC');
  assert.deepEqual(changedLines(ODD, writeMspdi(odd, { tasks: withTask(odd, earlier) })), ['<FinishDate>2026-11-03T12:00:00</FinishDate>', '<Finish>2026-11-03T12:00:00</Finish>']);
  const stale = ODD.replace('<FinishDate>2026-11-04T17:00:00', '<FinishDate>2026-12-01T17:00:00');
  const st = readMspdi(stale);
  assert.deepEqual(changedLines(stale, writeMspdi(st, { tasks: withTask(st, mspdiFields(st).end.write(task(st, '7'), at('2026-11-05T12:00'), 'UTC')) })), ['<Finish>2026-11-05T12:00:00</Finish>'], 'a FinishDate that was not the latest Finish stays');

  const fromFinish = source('hierarchy.xml').replace('<ScheduleFromStart>1</ScheduleFromStart>', '<ScheduleFromStart>0</ScheduleFromStart>');
  const h = readMspdi(fromFinish);
  const hf = mspdiFields(h);
  const moved = h.tasks.map((t) => (t.id === '0' || t.id === '1' || t.id === '2' ? hf.start.write(t, at('2026-11-01T08:00'), 'UTC') : t));
  assert.deepEqual(changedLines(fromFinish, writeMspdi(h, { tasks: moved })), [
    '<StartDate>2026-11-01T08:00:00</StartDate>',
    ...Array(3).fill('<Start>2026-11-01T08:00:00</Start>'),
  ]);
  assert.equal(writeMspdi(readMspdi(source('hierarchy.xml')), { tasks: moved }).includes('<StartDate>2026-11-02T08:00:00</StartDate>'), true, 'scheduled from the start, StartDate stays');
});

test('the same edits write the same bytes in every locale and zone', () => {
  const script = `
    import { readFileSync } from 'node:fs';
    import { mspdiFields, readMspdi, writeMspdi } from '@flowact/mspdi';
    const file = readMspdi(readFileSync(process.env.FIXTURE, 'utf8'));
    const f = mspdiFields(file);
    const tasks = file.tasks.map((t) => {
      if (t.id !== '2') return t;
      let r = f.start.write(t, { wall: Date.UTC(2026, 10, 3, 8, 30), dateOnly: false }, 'UTC');
      r = f.duration.write(r, 1470);
      r = f.progress.write(r, 0.555);
      return f.name.write(r, 'Größe 1,5 & ½');
    });
    console.error(new Intl.NumberFormat().format(1234.5));
    process.stdout.write(writeMspdi(file, { tasks }));`;
  const run = (env: Record<string, string>) => {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, FIXTURE: fileURLToPath(new URL('hierarchy.xml', dir)), ...env },
      timeout: 30_000,
      killSignal: 'SIGKILL',
    });
    assert.equal(child.status, 0, child.stderr.toString());
    return { out: child.stdout, number: child.stderr.toString().trim() };
  };
  const envs = [
    { LC_ALL: 'C', LANG: 'C', TZ: 'UTC' },
    { LC_ALL: 'de_DE.UTF-8', LANG: 'de_DE.UTF-8', TZ: 'Europe/Berlin' },
    { LC_ALL: 'ar_EG.UTF-8', LANG: 'ar_EG.UTF-8', TZ: 'Asia/Kolkata' },
    { LC_ALL: 'ko_KR.UTF-8', LANG: 'ko_KR.UTF-8', TZ: 'Asia/Seoul' },
  ];
  const runs = envs.map(run);
  assert.ok(new Set(runs.map((r) => r.number)).size >= 3, `the locales format numbers differently: ${runs.map((r) => r.number).join(' | ')}`);
  for (const [i, { out }] of runs.entries()) assert.deepEqual(out, runs[0]!.out, `${envs[i]!.LC_ALL} ${envs[i]!.TZ}`);
  const lines = new TextDecoder().decode(runs[0]!.out).split('\n');
  const added = lines.indexOf('      <PercentComplete>56</PercentComplete>');
  assert.equal(lines[added - 1], '      <Summary>0</Summary>', 'a new PercentComplete in schema place, after Summary');
  // The percent carries what the task did; all four land in schema order, so dropping them leaves the file's lines.
  assert.deepEqual(lines.slice(added, added + 4).map((l) => l.trim()), [
    '<PercentComplete>56</PercentComplete>',
    '<ActualStart>2026-11-03T08:30:00</ActualStart>',
    '<ActualDuration>PT13H36M0S</ActualDuration>',
    '<RemainingDuration>PT10H54M0S</RemainingDuration>',
  ]);
  assert.deepEqual(changedLines(source('hierarchy.xml'), lines.toSpliced(added, 4).join('\n')), [
    '<Name>Größe 1,5 &amp; ½</Name>',
    '<Start>2026-11-03T08:30:00</Start>',
    '<Duration>PT24H30M0S</Duration>',
  ]);
});

test('writing refuses two records with one id, text XML cannot hold and structure edits', () => {
  const file = readMspdi(source('hierarchy.xml'));
  const f = mspdiFields(file);
  assert.throws(() => writeMspdi(file, { tasks: [...file.tasks, file.tasks[0]!] }), RangeError);
  // A name is tidied before it is written, so the refusal is checked on an element that is not one.
  const notes = (text: string) => withTask(file, { ...task(file, '2'), children: [...task(file, '2').children, { name: 'Notes', text }] });
  for (const bad of ['a\u0001b', '\uD800', 'x￾']) {
    assert.throws(() => writeMspdi(file, { tasks: notes(bad) }), RangeError, JSON.stringify(bad));
  }
  assert.equal(writeMspdi(file, { tasks: notes('tab\there\r\nCR') }).includes('<Notes>tab\there&#13;\nCR</Notes>'), true, 'CR is a reference');
  assert.equal(writeMspdi(file, { tasks: withTask(file, f.name.write(task(file, '2'), 'tab\there\r\nCR')) }).includes('<Name>tab here CR</Name>'), true, 'a name is tidied instead');
  assert.throws(() => writeMspdi(file, { tasks: withTask(file, { ...task(file, '2'), parent: '99' }) }), /parent 99, which is not a task/);
  const loop = file.tasks.map((t) => (t.id === '1' ? { ...t, parent: '2' } : t.id === '2' ? { ...t, parent: '1' } : t));
  assert.throws(() => writeMspdi(file, { tasks: loop }), /cycle/);
  assert.throws(() => writeMspdi(file, { tasks: withTask(file, (({ parent: _, ...t }) => t)(task(file, '4'))) }), /below it/, 'a second root beside the level 0 task');
  assert.throws(() => writeMspdi(file, { tasks: [...file.tasks, newMspdiTask(file, file.tasks)].map((t) => (t.id === '11' ? { ...t, id: '12' } : t)) }), /task 12 has UID 11/);
  const a = readMspdi(source('assignments.xml'));
  assert.throws(() => writeMspdi(a, { resources: a.resources.slice(1) }), RangeError, 'resources are not added or removed');
  const bare = readMspdi('<Project/>');
  assert.throws(() => writeMspdi(bare, { tasks: [newMspdiTask(bare, [])] }), /root without child elements/);
});

test('a lag of part of a minute reads as whole minutes and keeps its text until it is edited', () => {
  const text = source('hierarchy.xml').replace('<LinkLag>14400</LinkLag>', '<LinkLag>14415</LinkLag>');
  const file = readMspdi(text);
  assert.deepEqual(task(file, '9').predecessors, [{ source: '8', type: 'FS', lag: 1442, lagUnit: 'elapsed' }]);
  assert.equal(writeMspdi(file, { tasks: file.tasks }), text);
});

test('an elapsed lag writes its own LagFormat; a work lag puts 7 back', () => {
  const text = source('hierarchy.xml');
  const file = readMspdi(text);
  const relink = (id: string, p: Predecessor) => writeMspdi(file, { tasks: withTask(file, { ...task(file, id), predecessors: [p] }) });
  // Test (9) behind Code (8): LagFormat 8, LinkLag 14400, one elapsed day.
  assert.deepEqual(task(file, '9').predecessors, [{ source: '8', type: 'FS', lag: 1440, lagUnit: 'elapsed' }]);
  assert.deepEqual(changedLines(text, relink('9', { source: '8', type: 'FS', lag: 2880, lagUnit: 'elapsed' })), ['<LinkLag>28800</LinkLag>'], 'the elapsed format it was written in stays');
  assert.deepEqual(changedLines(text, relink('9', { source: '8', type: 'FS', lag: 1440 })), ['<LagFormat>7</LagFormat>'], 'the same count, now of work minutes, is a new format');
  assert.deepEqual(changedLines(text, relink('9', { source: '8', type: 'FS' })), ['<LinkLag>0</LinkLag>'], 'no lag keeps the format');
  // Code (8) behind Prepare environment (6): LagFormat 5, LinkLag -2400, four work hours of lead.
  for (const [lag, format] of [[-2880, '8'], [-240, '6'], [-90, '4']] as const) {
    // -240 is the lag the file holds, so only its unit changes there.
    const lines = [...(lag === -240 ? [] : [`<LinkLag>${lag * 10}</LinkLag>`]), `<LagFormat>${format}</LagFormat>`];
    assert.deepEqual(changedLines(text, relink('8', { source: '6', type: 'FS', lag, lagUnit: 'elapsed' })), lines, `${lag} elapsed minutes`);
  }
  // Review spec (5) behind Draft spec (2): no lag elements at all, so an elapsed lag writes both.
  const added = readMspdi(relink('5', { source: '2', type: 'FS', lag: 90, lagUnit: 'elapsed' }));
  assert.deepEqual(task(added, '5').predecessors, [{ source: '2', type: 'FS', lag: 90, lagUnit: 'elapsed' }]);
  assert.equal(mspdiText(task(added, '5').children.find((c) => c.name === 'PredecessorLink')!, 'LagFormat'), '4');
  assert.deepEqual(changedLines(text, relink('9', { source: '8', type: 'FS', lag: 50, lagUnit: 'percent' })), ['<LinkLag>50</LinkLag>', '<LagFormat>19</LagFormat>'], 'a percent lag is a format of its own');
});

/** The source text of an element as read. */
const src = (e: MspdiElement): string => e.raw!.before + e.raw!.open + (e.raw!.inner ?? e.children!.map(src).join('') + e.raw!.after) + e.raw!.close;

test('added, deleted and relinked tasks write back and read again as the edited store', () => {
  for (const text of [source('hierarchy.xml'), crlf(source('hierarchy.xml'))]) {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const file = readMspdi(text);
    const f = mspdiFields(file);
    const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
    const records = () => store.ids().map((id) => store.get(id)!);
    store.transact((d) => {
      // Sign-off (3) and Handover notes (10, the highest UID) go with the link between them.
      d.remove('3');
      d.remove('10');
      // Prepare environment (6): SS +480 min becomes FS without lag.
      d.update('6', (r) => ({ ...r, predecessors: [{ source: '2', type: 'FS' }] }));
    });
    const added = newMspdiTask(file, records(), { name: 'Review code' });
    assert.equal(added.id, '11', 'one above the highest UID the file had, deleted or not');
    store.transact((d) => {
      let r: MspdiTask = { ...added, parent: '7', predecessors: [{ source: '8', type: 'FS' }] };
      r = f.end.write(f.start.write(r, at('2026-11-11T08:00'), 'UTC'), at('2026-11-11T17:00'), 'UTC');
      d.add(f.duration.write(r, 480), store.ids().indexOf('9') + 1);
    });
    const out = writeMspdi(file, { tasks: records() });
    const back = readMspdi(out);

    assert.deepEqual(back.tasks.map((t) => t.id), store.ids(), 'store order');
    for (const t of records()) {
      const b = task(back, t.id);
      assert.equal(b.parent, t.parent, `task ${t.id} parent`);
      assert.deepEqual(b.predecessors, t.predecessors, `task ${t.id} links`);
      for (const n of ['UID', 'Name', 'Start', 'Finish', 'Duration']) assert.equal(mspdiText(b, n), mspdiText(t, n), `task ${t.id} ${n}`);
    }
    assert.deepEqual(
      back.tasks.map((t) => ['ID', 'OutlineNumber', 'OutlineLevel'].map((n) => mspdiText(t, n)).join(' ')),
      ['0 0 0', '1 1 1', '2 1.1 2', '3 1.2 2', '4 2 1', '5 2.1 2', '6 2.2 2', '7 2.2.1 3', '8 2.2.2 3', '9 2.2.3 3'],
      'IDs and outline numbers in outline order',
    );
    assert.equal(newMspdiTask(back, back.tasks).id, '12');

    // Untouched elements keep their bytes; renumbered tasks change their ID only, the relinked one its Type and LinkLag.
    const tasksAt = text.indexOf('<Tasks>');
    const tasksEnd = text.indexOf('</Tasks>');
    assert.equal(out.slice(0, tasksAt), text.slice(0, tasksAt), 'everything before Tasks');
    assert.equal(out.slice(out.indexOf('</Tasks>')), text.slice(tasksEnd), 'everything after Tasks');
    const want = (id: string, ...swaps: [string, string][]) => swaps.reduce((s, [a, b]) => s.replace(a, b), src(task(file, id)));
    const expected = [
      ...['0', '1', '2', '5'].map((id) => want(id)),
      want('4', ['<ID>5</ID>', '<ID>4</ID>']),
      want('6', ['<ID>6</ID>', '<ID>5</ID>'], ['<Type>3</Type>', '<Type>1</Type>'], ['<LinkLag>4800</LinkLag>', '<LinkLag>0</LinkLag>']),
      want('7', ['<ID>7</ID>', '<ID>6</ID>']),
      want('8', ['<ID>8</ID>', '<ID>7</ID>']),
      want('9', ['<ID>9</ID>', '<ID>8</ID>']),
      [
        '    <Task>',
        '      <UID>11</UID>',
        '      <ID>9</ID>',
        '      <Name>Review code</Name>',
        '      <OutlineNumber>2.2.3</OutlineNumber>',
        '      <OutlineLevel>3</OutlineLevel>',
        '      <Start>2026-11-11T08:00:00</Start>',
        '      <Finish>2026-11-11T17:00:00</Finish>',
        '      <Duration>PT8H0M0S</Duration>',
        '      <PredecessorLink>',
        '        <PredecessorUID>8</PredecessorUID>',
        '        <Type>1</Type>',
        '      </PredecessorLink>',
        '    </Task>',
      ].map((l) => eol + l).join(''),
    ].join('');
    assert.equal(out.slice(tasksAt + '<Tasks>'.length, out.indexOf('</Tasks>')), expected + text.slice(text.lastIndexOf('</Task>', tasksEnd) + '</Task>'.length, tasksEnd));

    const dangling = records().map((t) => (t.id === '6' ? { ...t, predecessors: [...t.predecessors, { source: '3' }] } : t));
    assert.equal(writeMspdi(file, { tasks: dangling }), out, 'a link to a deleted task is dropped');
    assert.equal(writeMspdi(back, { tasks: back.tasks }), out, 'the written text round-trips');
  }
});

test('assignments of deleted tasks go, new ones take the next UIDs, and a file without Tasks gets one', () => {
  for (const text of [source('assignments.xml'), crlf(source('assignments.xml'))]) {
    const file = readMspdi(text);
    const f = mspdiFields(file);
    const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
    const records = () => store.ids().map((id) => store.get(id)!);
    store.transact((d) => {
      d.remove('1');
      d.update('2', (r) => f.assignments.write({ ...r, predecessors: [] }, [...f.assignments.read(r)!, { resource: '2', units: 0.5 }]));
    });
    let cure = f.end.write(f.start.write(newMspdiTask(file, records(), { name: 'Cure' }), at('2026-11-05T08:00'), 'UTC'), at('2026-11-05T17:00'), 'UTC');
    cure = f.assignments.write({ ...cure, predecessors: [{ source: '2', type: 'SS', lag: 60 }] }, [{ resource: '1' }]);
    store.transact((d) => d.add(cure));
    const out = writeMspdi(file, { tasks: records() });
    const back = readMspdi(out);
    const g = mspdiFields(back);
    assert.deepEqual(back.tasks.map((t) => t.id), ['2', '3']);
    for (const t of records()) {
      assert.deepEqual(g.assignments.read(task(back, t.id)), f.assignments.read(t), `task ${t.id} assignments`);
      assert.deepEqual(task(back, t.id).predecessors, t.predecessors, `task ${t.id} links`);
    }
    const listed = (t: MspdiTask) => t.assignments.map((a) => ['UID', 'TaskUID', 'ResourceUID', 'Units'].map((n) => mspdiText(a, n)).join(' '));
    assert.deepEqual(back.tasks.flatMap(listed), ['4 2 1 1', '5 2 2 0.5', '6 3 1 '], 'the next assignment UIDs after the highest read one');
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    assert.ok(out.includes(['<LinkLag>600</LinkLag>', '<LagFormat>7</LagFormat>'].join(`${eol}        `)), 'a new lag in tenths of a work minute');
    assert.ok(out.includes(src(file.project.children!.find((c) => c.name === 'Resources')!)), 'Resources untouched');
    assert.ok(out.includes(src(task(file, '2').assignments[0]!)), 'the kept assignment untouched');
  }

  const empty = readMspdi(source('empty.xml'));
  const one = newMspdiTask(empty, [], { name: 'First' });
  assert.equal(one.id, '0');
  const out = writeMspdi(empty, { tasks: [one] });
  assert.equal(
    out,
    source('empty.xml').replace(
      '  </Calendars>\n',
      '  </Calendars>\n  <Tasks>\n    <Task>\n      <UID>0</UID>\n      <ID>1</ID>\n      <Name>First</Name>\n      <OutlineNumber>1</OutlineNumber>\n      <OutlineLevel>1</OutlineLevel>\n    </Task>\n  </Tasks>\n',
    ),
  );
  assert.deepEqual(readMspdi(out).tasks.map((t) => [t.id, t.parent]), [['0', undefined]]);
});

test('a duration with seconds writes back unchanged and progress outside 0..1 is refused', () => {
  const text = source('hierarchy.xml').replace('<Duration>PT16H0M0S</Duration>', '<Duration>PT16H0M30S</Duration>');
  const file = readMspdi(text);
  const f = mspdiFields(file);
  const draft = task(file, '2');
  assert.equal(f.duration.read(draft), 16 * 60 + 1, 'part of a minute reads as a whole one, as the engine takes only those');
  assert.equal(f.duration.write(draft, f.duration.read(draft)!), draft, 'the read value keeps its text');
  assert.equal(writeMspdi(file, { tasks: file.tasks.map((t) => f.duration.write(t, f.duration.read(t)!)) }), text);
  assert.throws(() => f.duration.write(draft, 16 * 60 + 0.25), RangeError, 'a new value is whole minutes');
  for (const bad of [NaN, -0.1, 1.01, Infinity]) assert.throws(() => f.progress.write(draft, bad), RangeError, String(bad));
  assert.equal(mspdiText(f.progress.write(draft, 1), 'PercentComplete'), '100');
});

test('a root with no child elements, and a comment on a neighbour line, write back as read', () => {
  const ns = 'xmlns="http://schemas.microsoft.com/project"';
  for (const root of [`<Project ${ns}>\n</Project>\n`, `<Project ${ns}><!-- c --></Project>`, `<Project ${ns}>  text  </Project>`]) {
    assert.equal(writeMspdi(readMspdi(root)), root);
  }
  const text = `<Project ${ns}>\n\t<Tasks>\n\t\t<Task>\n\t\t\t<UID>1</UID>\n\t\t\t<!-- kept --><Summary>0</Summary>\n\t\t</Task>\n\t</Tasks>\n</Project>\n`;
  const file = readMspdi(text);
  const out = writeMspdi(file, { tasks: withTask(file, mspdiFields(file).progress.write(task(file, '1'), 0.5)) });
  assert.equal(out.match(/<!-- kept -->/g)?.length, 1, 'the comment stays with its own element');
  assert.match(out, /\n\t\t\t<PercentComplete>50<\/PercentComplete>/);
});

test('a new element with no sibling to copy takes its parent\'s indentation step', () => {
  // `at(n)` is the indentation of depth n. The mixed file indents the root's children by one space and deeper levels
  // by four more, so the step comes from the parent and grandparent, not from the root's first child.
  const files: [string, (n: number) => string][] = [
    ['tab', (n) => '\t'.repeat(n)],
    ['four spaces', (n) => '    '.repeat(n)],
    ['mixed', (n) => (n ? ` ${'    '.repeat(n - 1)}` : '')],
  ];
  for (const [label, at] of files) {
    const lines = (list: [number, string][], indent = at) => list.map(([n, l]) => `${indent(n)}${l}\n`).join('');
    const text = `<?xml version="1.0" encoding="UTF-8"?>\n${lines([
      [0, '<Project xmlns="http://schemas.microsoft.com/project">'],
      [1, '<Name>indent</Name>'],
      [1, '<Tasks>'],
      [2, '<Task>'],
      [3, '<UID>1</UID>'],
      [3, '<Name>A</Name>'],
      [2, '</Task>'],
      [1, '</Tasks>'],
      [1, '<Resources>'],
      [2, '<Resource>'],
      [3, '<UID>1</UID>'],
      [2, '</Resource>'],
      [1, '</Resources>'],
      [0, '</Project>'],
    ])}`;
    const file = readMspdi(text);
    const f = mspdiFields(file);
    const b = f.assignments.write({ ...newMspdiTask(file, file.tasks, { name: 'B' }), predecessors: [{ source: '1', type: 'FS' }] }, [{ resource: '1' }]);
    const out = writeMspdi(file, { tasks: [...file.tasks, b] });
    const task = lines([
      [2, '<Task>'],
      [3, '<UID>2</UID>'],
      [3, '<ID>2</ID>'],
      [3, '<Name>B</Name>'],
      [3, '<OutlineNumber>2</OutlineNumber>'],
      [3, '<OutlineLevel>1</OutlineLevel>'],
      [3, '<PredecessorLink>'],
      [4, '<PredecessorUID>1</PredecessorUID>'],
      [4, '<Type>1</Type>'],
      [3, '</PredecessorLink>'],
      [2, '</Task>'],
    ]);
    const assignments = lines([
      [1, '<Assignments>'],
      [2, '<Assignment>'],
      [3, '<UID>1</UID>'],
      [3, '<TaskUID>2</TaskUID>'],
      [3, '<ResourceUID>1</ResourceUID>'],
      [2, '</Assignment>'],
      [1, '</Assignments>'],
      // The new Assignments group is one space past the root in the mixed file, so its children step one space.
    ], label === 'mixed' ? (n) => ' '.repeat(n) : at);
    const want = text.replace(`${at(1)}</Tasks>\n`, `${task}${at(1)}</Tasks>\n`).replace(`${at(1)}</Resources>\n`, `${at(1)}</Resources>\n${assignments}`);
    assert.equal(out, want, label);
  }
});

test('records keep their own group and place: two groups of a kind, other elements between records', () => {
  const lf = [
    '<Project xmlns="http://schemas.microsoft.com/project">',
    '  <Tasks>',
    '    <Task><UID>1</UID><Name>A</Name></Task>',
    '    <x:Foo xmlns:x="urn:example">between</x:Foo>',
    '    <Task><UID>2</UID><Name>B</Name></Task>',
    '  </Tasks>',
    '  <Tasks>',
    '    <Task><UID>3</UID><Name>C</Name></Task>',
    '  </Tasks>',
    '  <Resources>',
    '    <Resource><UID>1</UID></Resource>',
    '  </Resources>',
    '  <Resources>',
    '    <Resource><UID>2</UID></Resource>',
    '  </Resources>',
    '  <Assignments>',
    '    <Assignment><UID>1</UID><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID></Assignment>',
    '  </Assignments>',
    '  <Assignments>',
    '    <x:Foo xmlns:x="urn:example">between</x:Foo>',
    '    <Assignment><UID>2</UID><TaskUID>3</TaskUID><ResourceUID>2</ResourceUID></Assignment>',
    '  </Assignments>',
    '</Project>',
    '',
  ].join('\n');
  /** Each group of a kind, as its record ids and other element names. */
  const groups = (file: MspdiFile, group: string) =>
    file.project.children!.filter((c) => c.name === group).map((g) => (g.children ?? []).map((c) => ('id' in c ? c.id : c.name)));
  for (const text of [lf, crlf(lf)]) {
    const file = readMspdi(text);
    const f = mspdiFields(file);
    assert.equal(writeMspdi(file), text, 'an unedited file writes back byte for byte');
    assert.equal(writeMspdi(file, { tasks: file.tasks, resources: file.resources }), text, 'the read records write back byte for byte');

    const [a, b, c] = ['1', '2', '3'].map((id) => task(file, id));
    const d = f.assignments.write(newMspdiTask(file, file.tasks, { name: 'D' }), [{ resource: '2' }]);
    let back = readMspdi(writeMspdi(file, { tasks: [b!, c!, d] }));
    assert.deepEqual(back.tasks.map((t) => t.id), ['2', '3', '4']);
    assert.deepEqual(groups(back, 'Tasks'), [['Foo', '2'], ['3', '4']], 'a new task follows the task before it in its group');
    assert.deepEqual(groups(back, 'Assignments'), [[], ['Foo', '2', '3']], 'a new assignment follows the last one');
    assert.deepEqual(groups(back, 'Resources'), [['1'], ['2']]);

    back = readMspdi(writeMspdi(file, { tasks: [c!, a!, b!] }));
    assert.deepEqual(back.tasks.map((t) => t.id), ['3', '1', '2']);
    assert.deepEqual(groups(back, 'Tasks'), [['3', '1', 'Foo', '2'], []], 'only the moved task moves');
    assert.deepEqual(groups(back, 'Assignments'), [['1'], ['Foo', '2']]);
  }
});

test('a task under way keeps what it did and schedules only the work it has left', () => {
  const text = source('split.xml');
  const file = readMspdi(text);
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true });
  const { calendar, calendars } = mspdiCalendars(file);
  const run = (statusDate?: number) => {
    const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
    autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC', ...(statusDate !== undefined && { statusDate: asMinute(statusDate) }) });
    // An edit that adds a link to a task the file does not hold, and takes it away again: every task is placed, bound by nothing new.
    store.transact((d) => d.update('1', (r) => ({ ...r, predecessors: [{ source: 'none' } as Predecessor] })));
    store.transact((d) => d.update('1', (r) => ({ ...r, predecessors: [] })));
    return store.ids().map((id) => store.get(id)!);
  };
  assert.deepEqual(changedLines(text, writeMspdi(file, { tasks: run() })), [], 'without a status date the pass writes the file back as it was');
  const [one] = run(Date.UTC(2026, 10, 9, 8) / 60_000);
  assert.deepEqual(
    ['Start', 'Stop', 'Resume', 'Finish', 'Duration', 'RemainingDuration'].map((n) => mspdiText(one!, n)),
    ['2026-11-02T08:00:00', '2026-11-02T17:00:00', '2026-11-09T08:00:00', '2026-11-10T17:00:00', 'PT24H0M0S', 'PT16H0M0S'],
    'the work left moves to the status date and what was done stays before the stop',
  );
});

test('the status date of a file is read and written on its own', () => {
  const text = source('split.xml');
  const file = readMspdi(text);
  assert.equal(mspdiStatusDate(file), undefined, 'a file without StatusDate has none');
  const out = writeMspdi(file, { statusDate: asMinute(Date.UTC(2026, 10, 9, 8) / 60_000) });
  assert.equal(out.replace('  <StatusDate>2026-11-09T08:00:00</StatusDate>\n', ''), text, 'only the element is added');
  assert.equal(mspdiStatusDate(readMspdi(out)), Date.UTC(2026, 10, 9, 8) / 60_000);
  assert.equal(writeMspdi(readMspdi(out), { statusDate: null }), text, 'null takes the element away');
});

test('a duration of part of a minute reads as whole minutes and keeps its text until it is edited', () => {
  const text = source('split.xml').replace('<Duration>PT24H0M0S</Duration>', '<Duration>PT24H0M30S</Duration>');
  const file = readMspdi(text);
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true });
  assert.equal(fields.duration.read(task(file, '1')), 1441, 'the engine takes whole minutes');
  assert.equal(writeMspdi(file, { tasks: file.tasks }), text, 'the element keeps its seconds');
  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC' });
  store.transact((d) => d.update('2', (r) => ({ ...r, predecessors: [{ source: 'none' } as Predecessor] })));
  assert.equal(mspdiText(store.get('1')!, 'Duration'), 'PT24H0M30S', 'scheduling the file does not throw and leaves the text');
});

test('what a task did follows an actual end, and an edit of the work left is not overwritten', () => {
  const file = readMspdi(source('split.xml'));
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true });
  const one = task(file, '1');
  const finished = fields.actualEnd.write(one, at('2026-11-05T17:00'), 'UTC');
  const out = readMspdi(writeMspdi(file, { tasks: withTask(file, finished) }));
  assert.deepEqual(
    ['ActualFinish', 'RemainingDuration', 'PercentComplete', 'ActualDuration'].map((n) => mspdiText(task(out, '1'), n)),
    ['2026-11-05T17:00:00', 'PT0H0M0S', '100', 'PT24H0M0S'],
    'a new actual end leaves no work, reports 100 percent, and counts what was done as the whole length',
  );
  const left = fields.remaining.write(fields.duration.write(one, 1920), 480);
  const edited = readMspdi(writeMspdi(file, { tasks: withTask(file, left) }));
  assert.deepEqual(
    ['Duration', 'RemainingDuration', 'ActualDuration'].map((n) => mspdiText(task(edited, '1'), n)),
    ['PT32H0M0S', 'PT8H0M0S', 'PT24H0M0S'],
    'the work left as the edit wrote it, not the new duration, and what was done is the difference',
  );
});

test('actuals.xml: a finished task holds its weekend end, the work left waits for the status date, and the next task follows', () => {
  const text = source('actuals.xml');
  const file = readMspdi(text);
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true });
  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC', statusDate: mspdiStatusDate(file)! });
  // Each task is placed again by a link to a task the file does not hold, which binds nothing.
  for (const id of ['1', '2', '3']) store.transact((d) => d.update(id, (r) => ({ ...r, predecessors: [...r.predecessors, { source: 'none' } as Predecessor] })));
  const dates = (id: string) => ['Start', 'Finish', 'Duration', 'RemainingDuration'].map((n) => mspdiText(store.get(id)!, n));
  assert.deepEqual(dates('1'), ['2026-11-02T08:00:00', '2026-11-07T15:00:00', 'PT40H0M0S', 'PT0H0M0S'], 'the finished task keeps the Saturday afternoon it ended on');
  assert.deepEqual(dates('2'), ['2026-11-04T08:00:00', '2026-11-09T17:00:00', 'PT24H0M0S', 'PT8H0M0S'], 'the day left moves to the status date, the actual start stays');
  assert.deepEqual(dates('3'), ['2026-11-10T08:00:00', '2026-11-11T17:00:00', 'PT16H0M0S', 'PT16H0M0S'], 'the task that has not started follows the work left');
});

test('effort.xml: a second resource on a fixed-work task halves its duration and shares the work out', () => {
  const file = readMspdi(source('effort.xml'));
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true, effort: true });
  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC' });
  const of = (id: string, names: string[]) => names.map((n) => mspdiText(store.get(id)!, n));
  const shares = (id: string) => store.get(id)!.assignments.map((a) => mspdiText(a, 'Work'));

  const add = (id: string) => store.transact((d) => d.update(id, (r) => fields.assignments.write(r, [...fields.assignments.read(r), { resource: '2', units: 1 }])));
  add('1');
  assert.deepEqual(of('1', ['Duration', 'Work', 'Finish']), ['PT8H0M0S', 'PT16H0M0S', '2026-11-02T17:00:00'], 'the work it holds stays and the length halves');
  assert.deepEqual(shares('1'), ['PT8H0M0S', 'PT8H0M0S'], 'the two assignments share the task work');
  assert.deepEqual(store.get('1')!.assignments.map((a) => mspdiText(a, 'RemainingWork')), ['PT8H0M0S', 'PT8H0M0S'], 'each share is work left, the task holding its own');
  store.undo();
  assert.deepEqual([of('1', ['Duration', 'Work', 'Finish']), shares('1')], [['PT16H0M0S', 'PT16H0M0S', '2026-11-03T17:00:00'], ['PT16H0M0S']], 'one undo puts the length, the work and the shares back');

  // Task 2 keeps its units, so the work it holds stays and the length halves; task 3 keeps its length, so the work grows.
  add('2');
  assert.deepEqual([of('2', ['Duration', 'Work']), shares('2')], [['PT4H0M0S', 'PT8H0M0S'], ['PT4H0M0S', 'PT4H0M0S']]);
  add('3');
  assert.deepEqual([of('3', ['Duration', 'Work']), shares('3')], [['PT8H0M0S', 'PT16H0M0S'], ['PT8H0M0S', 'PT8H0M0S']]);
  // Nothing says what tasks 4 and 5 keep, so they are left as they were written.
  for (const id of ['4', '5']) {
    add(id);
    assert.deepEqual(of(id, ['Duration', 'Work']), ['PT8H0M0S', 'PT8H0M0S'], `task ${id} is left alone`);
  }
});

test('effort.xml: a task under way keeps what it has done when its length is worked out again', () => {
  const file = readMspdi(source('effort.xml'));
  const fields = mspdiFields(file, { zone: 'UTC', actuals: true, effort: true });
  const { calendar, calendars } = mspdiCalendars(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  autoSchedule(store, fields, { project: { start: asMinute(Date.UTC(2026, 10, 2, 8) / 60_000) }, calendar, calendars, zone: 'UTC' });
  store.transact((d) => d.update('6', (r) => fields.assignments.write(r, [...fields.assignments.read(r), { resource: '2', units: 1 }])));
  const out = readMspdi(writeMspdi(file, { tasks: file.tasks.map((t) => store.get(t.id)!) }));
  assert.deepEqual(
    ['ActualStart', 'Duration', 'RemainingDuration', 'ActualDuration', 'Work', 'Finish'].map((n) => mspdiText(task(out, '6'), n)),
    ['2026-11-11T08:00:00', 'PT12H0M0S', 'PT4H0M0S', 'PT8H0M0S', 'PT16H0M0S', '2026-11-12T12:00:00'],
    'the day it did stands, the two people take the half day left in four hours, and what was done is the difference',
  );
  assert.deepEqual(
    task(out, '6').assignments.map((a) => ['Work', 'ActualWork', 'RemainingWork'].map((n) => mspdiText(a, n))),
    [['PT12H0M0S', 'PT8H0M0S', 'PT4H0M0S'], ['PT4H0M0S', undefined, 'PT4H0M0S']],
    'the one who did the 8 hours keeps them and the 8 left are halved',
  );
});

test('a file opened without effort writes the same bytes as one opened with it and not edited', () => {
  const text = source('effort.xml');
  const file = readMspdi(text);
  const plain = mspdiFields(file, { zone: 'UTC' });
  const one = task(file, '1');
  // Without the option an assignment edit leaves every Work element where it was: only the assignment list differs.
  const added = plain.assignments.write(one, [...plain.assignments.read(one), { resource: '2', units: 1 }]);
  const works = (x: string) => x.split('\n').filter((l) => l.includes('Work>'));
  assert.deepEqual(works(writeMspdi(file, { tasks: withTask(file, added) })), works(text), 'no Work line changes');
  assert.equal(writeMspdi(file, {}), text, 'and an unedited file is the same bytes');
  assert.deepEqual(
    mspdiFields(file, { zone: 'UTC', effort: true }).assignments.read(one),
    plain.assignments.read(one),
    'the option changes nothing that is read',
  );
});

test('baselines.xml: moving a saved plan writes those two lines and leaves every other byte', () => {
  const text = source('baselines.xml');
  const file = readMspdi(text);
  const fields = mspdiFields(file, { zone: 'UTC' });
  const one = task(file, '1');
  const minute = (t: string) => asMinute(Math.floor(Date.parse(`${t}Z`) / 60_000));
  const moved = fields.baselines.write(one, [{ key: '0', start: minute('2026-11-05T08:00'), end: minute('2026-11-09T17:00') }, fields.baselines.read(one)![1]!]);
  assert.deepEqual(changedLines(text, writeMspdi(file, { tasks: withTask(file, moved) })), ['<Start>2026-11-05T08:00:00</Start>', '<Finish>2026-11-09T17:00:00</Finish>']);
  assert.equal(writeMspdi(file, {}), text, 'and an unedited file is the same bytes');

  // A new Baseline goes at its schema place and takes the indentation of the children around it.
  const added = fields.baselines.write(task(file, '4'), [{ key: '0', start: minute('2026-11-13T08:00'), end: minute('2026-11-13T17:00') }]);
  const out = writeMspdi(file, { tasks: withTask(file, added) });
  assert.ok(out.includes('      <Baseline>\n        <Number>0</Number>\n        <Start>2026-11-13T08:00:00</Start>\n        <Finish>2026-11-13T17:00:00</Finish>\n      </Baseline>\n'), out.slice(out.indexOf('No saved plan')));
  assert.deepEqual(readMspdi(out).tasks.map((t) => fields.baselines.read(t)!.length), [2, 0, 1, 1], 'and the file reads back with it');

  // Dropping a key takes its whole element away, the lines its children sat on with it.
  const dropped = writeMspdi(file, { tasks: withTask(file, fields.baselines.write(one, [fields.baselines.read(one)![1]!])) });
  assert.equal(dropped.split('\n').length, text.split('\n').length - 9, 'the eight lines of the first Baseline and its own line');
  assert.deepEqual(readMspdi(dropped).tasks.map((t) => fields.baselines.read(t)!.map((b) => b.key)), [['1'], [], ['2'], []]);
});
