// One behavior per guide, run against the packages the guides describe. A guide may only claim what something
// here, a package test, or a package README says, and these are the claims that are this site's own: the ones a
// reader acts on in the first hour. No browser; the keyboard claim of the accessibility guide is in site.test.mjs.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { connect, createStore, deriveRows } from '@flowact/data';
import { contrast, definePreset, readColor, resolvePreset, shadcnPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { soft } from '@flowact/theme/presets/soft';
import { isoDate, isoDateTime, keyField, readBound, writeBound } from '@flowact/time';

const repo = new URL('../../../', import.meta.url).pathname;
const site = new URL('../', import.meta.url).pathname;
const DAY = 86_400_000;

/**
 * Loads an example file of a guide and runs it. The guide shows the file as it is, with the package name a reader
 * installs; the only change made here is that name, so what runs is the code on the page.
 */
async function example(name) {
  const source = readFileSync(join(site, 'examples/guides', `${name}.ts`), 'utf8').replaceAll("from 'flowact/", "from '@flowact/");
  const path = join(site, '.generated', `${name}.run.ts`);
  mkdirSync(join(site, '.generated'), { recursive: true });
  writeFileSync(path, source);
  return import(pathToFileURL(path).href);
}

// Dates and time zones: "a date-only end is inclusive", and "an edit that changes nothing writes nothing".
test('a date-only end bounds the span at the end of its own day', () => {
  const due = keyField('due', isoDate);
  const value = due.read({ due: '2026-03-03' }, 'Europe/Berlin');
  assert.equal(value.dateOnly, true);
  assert.equal(readBound(value, true) - readBound(value, false), DAY);
  assert.equal(writeBound(value, readBound(value, true), true), undefined);
});

// Dates and time zones: "writing follows the notation of the value it replaces".
test('an edited time is written back in the notation it arrived in', () => {
  const created = keyField('created', isoDateTime);
  const record = { created: '2026-03-02T09:00:00+01:00' };
  const value = created.read(record, 'Europe/Berlin');
  const later = created.write(record, { ...value, wall: value.wall + 3_600_000 }, 'Europe/Berlin');
  assert.deepEqual(later, { created: '2026-03-02T10:00:00+01:00' });
  assert.notEqual(later, record);
});

// Connecting server data: "a server that answers with no records is fine", and a form learns that its save was refused.
test('a form that waits for the save keeps a refused record out and says so', async () => {
  const { taskForm } = await example('server-form');
  let refuse = false;
  const { store, connection, add } = taskForm({
    load: async () => [],
    save: async () => {
      if (refuse) throw new Error('refused');
      return {};
    },
  });
  await connection.ready;
  assert.equal(await add({ name: 'Draw the plan' }), undefined);
  assert.equal(store.ids().length, 1, 'an answer with no records leaves the edit as it is');
  const { warn } = console;
  console.warn = () => {};
  refuse = true;
  const errors = await add({ name: 'Build it' }).finally(() => (console.warn = warn));
  assert.deepEqual(Object.keys(errors), ['save']);
  assert.equal(store.ids().length, 1, 'the refused record is gone from the screen');
});

// Theming: the table of the variables an app's own CSS needs most.
test('every variable the theming guide names is one a preset sets', () => {
  const guide = readFileSync(join(site, 'src/content/docs/guides/theming.mdx'), 'utf8');
  const tokens = resolvePreset(soft, { mode: 'dark' });
  const named = [...new Set([...guide.matchAll(/`(--fs-[a-z-]*[a-z])`/g)].map((m) => m[1]))];
  assert.ok(named.length >= 13, `only ${named.length} found`);
  assert.deepEqual(named.filter((name) => !(name in tokens)), []);
});

// Connecting server data: "a refused save rolls back its own records only", and the user keeps one undo step.
test('a refused save rolls back its own source and leaves the other', async () => {
  const records = [{ id: 'a1', src: 'a', n: 1 }, { id: 'b1', src: 'b', n: 1 }];
  const getId = (record) => record.id;
  const store = createStore({ getId });
  let refuse = false;
  const source = (name) => ({
    load: async () => records.filter((record) => record.src === name),
    save: async (changes) => {
      if (name === 'b' && refuse) throw new Error('refused');
      return { records: changes.flatMap((change) => (change.after ? [change.after] : [])) };
    },
  });
  let reverted = null;
  const a = connect(store, source('a'), { getId, owns: (record) => record.src === 'a' });
  const b = connect(store, source('b'), {
    getId,
    owns: (record) => record.src === 'b',
    onReject: (_error, transactions) => (reverted = transactions.flatMap((tx) => tx.changes.map((change) => change.id))),
  });
  await Promise.all([a.ready, b.ready]);

  refuse = true;
  store.transact((draft) => {
    for (const id of ['a1', 'b1']) draft.update(id, (record) => ({ ...record, n: 2 }));
  });
  await Promise.all([a.idle(), b.idle()]);

  assert.equal(store.get('a1').n, 2, 'the source that accepted keeps the edit');
  assert.equal(store.get('b1').n, 1, 'the source that refused is back where it was');
  assert.deepEqual(reverted, ['b1'], 'the rollback is reported with the records it took back');
  assert.equal(store.canUndo, true, 'the user still has the one undo step');
  store.undo();
  assert.equal(store.get('a1').n, 1);
  a.dispose();
  b.dispose();
});

// Connecting server data, the adapter the page shows: ids and tokens of the service stay in the adapter, a
// date-only value goes out at midnight UTC, and one refused record leaves the rest of the save standing.
test('the adapter the server guide shows keeps service ids and tokens out of the records', async () => {
  const { dueField, jobProvider } = await example('server-adapter');
  const zone = 'America/New_York';
  const due = dueField.read({ due: '2026-03-03T00:00:00.000Z' }, zone);
  assert.deepEqual([due.dateOnly, new Date(due.wall).toISOString().slice(0, 10)], [true, '2026-03-03'], 'the midnight text is the day it names');
  assert.equal(dueField.write({ due: null }, { ...due, wall: due.wall + DAY }, zone).due, '2026-03-04T00:00:00.000Z');

  // A service with ids and tokens of its own. It refuses a record whose token is stale, and says what it holds.
  const held = new Map();
  const wire = [];
  let next = 100;
  let tag = 0;
  const body = (id, b) => ({ ...b, id, etag: `e${++tag}` });
  const service = {
    list: async () => [...held.values()],
    create: async (b) => {
      const made = body(String(++next), b);
      held.set(made.id, made);
      wire.push(`create ${JSON.stringify(b)}`);
      return made;
    },
    update: async (id, etag, b) => {
      const now = held.get(id);
      if (!now) throw { status: 404 };
      if (now.etag !== etag) throw { status: 412, current: now };
      const made = body(id, b);
      held.set(id, made);
      wire.push(`update ${id} ${etag}`);
      return made;
    },
    remove: async (id) => void held.delete(id) && wire.push(`remove ${id}`),
  };

  const getId = (job) => job.id;
  const store = createStore({ getId });
  const refusals = [];
  const provider = jobProvider(service);
  const c = connect(store, provider, { getId, onReject: (error) => refusals.push(error.status) });
  await c.ready;

  // A record made here, then edited twice before the first answer, then a child under it.
  store.transact((d) => d.add({ id: 'k1', name: 'plan', due: null }));
  store.transact((d) => d.update('k1', { name: 'plan v2' }));
  store.transact((d) => d.update('k1', { due: '2026-03-03T00:00:00.000Z' }));
  store.transact((d) => d.add({ id: 'k2', name: 'step', due: null, parent: 'k1' }));
  await c.idle();
  assert.deepEqual(store.ids(), ['k1', 'k2'], 'the store keeps the ids the client made');
  assert.deepEqual(wire, ['create {"name":"plan","due":null}', 'update 101 e1', 'update 101 e2', 'create {"name":"step","due":null,"parent":"101"}'], 'each edit went out with the service id and the token of the answer before it');
  assert.deepEqual(refusals, [], 'no conflict');
  assert.equal(held.get('101').due, '2026-03-03T00:00:00.000Z');
  assert.equal(store.get('k2').parent, 'k1', 'the child names its parent by the store id');

  // Two edits in one transaction, and the service refuses one of them with the record it holds.
  held.set('102', { ...held.get('102'), etag: 'stale' });
  store.transact((d) => {
    d.update('k1', { name: 'plan v3' });
    d.update('k2', { name: 'step v2' });
  });
  await c.idle();
  assert.deepEqual(refusals, [412]);
  assert.equal(store.get('k1').name, 'plan v3', 'the record the service took keeps the edit');
  assert.equal(store.get('k2').name, 'step', 'the refused record is back at what the service holds');
  assert.equal(store.canUndo, true, 'and the step is still there for the half that was saved');

  // The guide tells the reader to connect the same provider again to load everything. A record this client made
  // must come back under the id the client gave it, not the service's.
  c.dispose();
  const again = createStore({ getId });
  const c2 = connect(again, provider, { getId });
  await c2.ready;
  assert.deepEqual(again.ids(), ['k1', 'k2'], 'the ids the client made survive loading again');
  assert.equal(again.get('k2').parent, 'k1', 'and the child still names its parent by that id');
  c2.dispose();
});

// Theming: "the same preset has a light and a dark set", and "an unknown axis value is a RangeError".
test('a preset carries both modes, and a wrong axis value is refused', () => {
  const light = resolvePreset(soft, { mode: 'light' });
  const dark = resolvePreset(soft, { mode: 'dark' });
  assert.notEqual(light['--fs-bg'], dark['--fs-bg']);
  assert.ok(/^#[0-9a-f]{6}$/.test(light['--fs-bg']));

  const ours = definePreset({ extends: soft, name: 'ours', accent: '#0f766e', gray: 'cool', radius: '8', font: 'humanist' });
  assert.notEqual(resolvePreset(ours, { mode: 'light' })['--fs-accent'], resolvePreset(soft, { mode: 'light' })['--fs-accent']);
  assert.throws(() => definePreset({ extends: soft, name: 'typo', font: 'nope' }), RangeError);
});

// Using another UI kit: "that is one function call", "the dark side holds together", and the names in the tables
// are variables, not colors we invented. The table rows themselves are checked by resolving each token they name.
test('a shadcn theme becomes a preset with both brightnesses, and every mapped token exists', () => {
  const css = readFileSync(join(repo, 'fixtures/shadcn/default.css'), 'utf8');
  const preset = shadcnPreset(css);
  const light = resolvePreset(preset, { mode: 'light' });
  const dark = resolvePreset(preset, { mode: 'dark' });
  assert.equal(light['--fs-bg'], '#ffffff');
  assert.notEqual(light['--fs-bg'], dark['--fs-bg']);
  // What the theme never named still differs by brightness, which is the claim the two presetCss calls rest on.
  assert.notEqual(light['--fs-time-nonworking'], dark['--fs-time-nonworking']);

  // Every `--fs-` token the guide's tables put in the "Ours" column, as read from the page itself.
  const page = readFileSync(join(site, 'src/content/docs/guides/kits.mdx'), 'utf8');
  const named = [...page.matchAll(/`(--fs-[a-z0-9-]+)`/g)].map(([, name]) => name);
  assert.ok(named.length > 40, `${named.length} tokens named`);
  for (const token of new Set(named)) assert.ok(token in light, `${token} is a token`);

  // And each one takes a value handed to it, which is what the tables tell a reader to do.
  const handed = Object.fromEntries([...new Set(named)].map((token, i) => [token, `#${(0x112233 + i * 0x050505).toString(16).padStart(6, '0')}`]));
  const theirs = resolvePreset(definePreset({ extends: preset, name: 'theirs', modes: { light: handed } }), { mode: 'light' });
  for (const [token, value] of Object.entries(handed)) assert.notEqual(theirs[token], light[token], `${token} took ${value}`);
});

// Using another UI kit: "readColor turns the notation they are written in into the hex an override has to be".
test('readColor reads the notations the kit tables are written in', () => {
  assert.equal(readColor('rgb(25, 118, 210)'), '#1976d2', 'plain rgb');
  assert.equal(readColor('oklch(0.145 0 0)'), '#0a0a0a', 'shadcn and Radix write oklch');
  assert.equal(readColor('#1a2b3c'), '#1a2b3c');
  assert.equal(readColor('var(--color-blue-300)'), undefined, 'a reference is not a color');
});

// Moving from another library: an all-day end that is exclusive there is inclusive here, so the notation moves the
// day. The same six lines are the `exclusiveDay` format of apps/site/examples/guides/migrating.ts, which the page
// shows; this runs them. A FullCalendar event from 03-02 to 03-05 covers the 2nd, 3rd and 4th there and here.
test('an exclusive all-day end keeps its days, and an unedited record is unchanged', () => {
  const exclusiveDay = {
    dateOnly: true,
    parse(raw, zone) {
      const value = isoDate.parse(raw, zone);
      return value ? { ...value, wall: value.wall - DAY } : value;
    },
    format: (value, zone, prev) => isoDate.format({ ...value, wall: value.wall + DAY }, zone, prev),
  };
  const zone = 'Europe/Berlin';
  const record = { id: 'e1', start: '2026-03-02', end: '2026-03-05', allDay: true };
  const start = keyField('start', isoDate);
  const end = keyField('end', exclusiveDay);

  const from = start.read(record, zone);
  const to = end.read(record, zone);
  assert.equal(to.dateOnly, true);
  // The last day is the 4th: the exclusive bound is the 5th at 00:00, three days after the start.
  assert.equal((readBound(to, true) - readBound(from, false)) / DAY, 3);
  assert.equal(readBound(to, true), readBound(start.read({ ...record, start: '2026-03-05' }, zone), false));

  assert.deepEqual(end.write(record, to, zone), record, 'a record nobody edited is written back as it was');
  const later = end.write(record, { ...to, wall: to.wall + DAY }, zone);
  assert.equal(later.end, '2026-03-06', 'one more day on screen is one more day in the record');
});

// Accessibility, under Limits: the item colors a board labels with hold 3:1 in every preset and 4.5:1 at high contrast,
// and the today line keeps a color of its own. Both are stated on the page, so both are measured here.
test('the color limits the accessibility guide states are the ones the theme has', () => {
  const low = [];
  for (const preset of PRESETS) {
    for (const mode of ['light', 'dark']) {
      for (const [display, least] of [[{ mode }, 3], [{ mode, contrast: 'high' }, 4.5]]) {
        const tokens = resolvePreset(preset, display);
        const items = Object.keys(tokens).filter((name) => /^--fs-item-(orange|yellow|lime|green|teal|cyan|sky|pink)$/.test(name));
        assert.equal(items.length, 8, `${preset.name} has its item colors`);
        for (const name of items) if (contrast(tokens[name], tokens['--fs-bg']) < least) low.push(`${preset.name} ${JSON.stringify(display)} ${name}`);
      }
    }
  }
  assert.deepEqual(low, []);

  const standard = resolvePreset(PRESETS.find((preset) => preset.name === 'default'), { mode: 'light' });
  assert.notEqual(standard['--fs-time-today'], standard['--fs-time-critical'], 'the today line is not the critical red');
});

// Moving from another library: "a tree comes from a parent key, not from nesting".
test('flat records with a parent key make the tree', () => {
  const store = createStore({
    getId: (record) => record.id,
    records: [{ id: 'c1', parent: 'p' }, { id: 'p' }, { id: 'c2', parent: 'p' }],
  });
  const rows = deriveRows(store, { parent: (record) => record.parent ?? null }).rows;
  assert.deepEqual(rows.map((row) => [row.id, row.level]), [['p', 0], ['c1', 1], ['c2', 1]]);
});

// Licence and versions: the four facts that page states about the repository itself.
test('the license, the one version, and the absence of install scripts', () => {
  assert.match(readFileSync(join(repo, 'LICENSE'), 'utf8'), /Apache License\s+Version 2\.0/);
  assert.match(readFileSync(join(repo, 'NOTICE'), 'utf8'), /^flowact/);

  const versions = new Set();
  const scripted = [];
  for (const name of readdirSync(join(repo, 'packages'))) {
    const manifest = JSON.parse(readFileSync(join(repo, 'packages', name, 'package.json'), 'utf8'));
    versions.add(manifest.version);
    for (const hook of ['preinstall', 'install', 'postinstall']) if (manifest.scripts?.[hook]) scripted.push(`${name}: ${hook}`);
  }
  assert.deepEqual([...versions], ['0.1.0'], 'every package shares one version');
  assert.deepEqual(scripted, [], 'no package runs a script on install');
});

// Licence and versions: the sizes that page gives are the ones the bundle gate of the demo records.
test('the size of each view is the recorded one', () => {
  const page = readFileSync(join(site, 'src/content/docs/guides/license.mdx'), 'utf8');
  const said = Object.fromEntries([...page.matchAll(/^\| (.+?) \| (\d+) kB \|$/gm)].map(([, view, size]) => [view.toLowerCase().replace(' ', '-'), Number(size)]));
  const gate = readFileSync(join(repo, 'apps/demo/test/theme-bundle.test.mjs'), 'utf8');
  const recorded = Object.fromEntries([...gate.matchAll(/^ {2}\['create\w+', '([\w-]+)', [\d_]+, ([\d_]+)\]/gm)].map(([, name, bytes]) => [name, Number(bytes.replaceAll('_', '')) / 1000]));
  assert.deepEqual(Object.keys(said).sort(), Object.keys(recorded).sort());
  for (const [view, size] of Object.entries(said)) assert.ok(Math.abs(size - recorded[view]) <= size * 0.05, `${view}: the page says ${size} kB, the gate records ${recorded[view]} kB`);
});
