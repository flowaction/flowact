// Service fixtures: every manifest path points at a real
// value, every service has a null (or a reason it has none) and a missing date field, .ics fixtures keep
// RFC 5545 line form, .xml fixtures (MSPDI) are read as elements, and the services together cover every
// time representation key except those listed in uncovered.json with a reason.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const KEYS = ['date-only', 'offset-datetime', 'epoch', 'floating', 'named-zone', 'interval', 'duration', 'recurrence', 'timebox', 'work-calendar', 'history'];
// history is not a time representation shared across services: each service's adapter reads its own change log,
// so every service needs a history fixture or its own uncovered reason.
const PER_SERVICE = ['history'];
const root = new URL('../fixtures/contracts/', import.meta.url).pathname;
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
// RFC 5545 3.1: unfold on octets, since a fold may split a UTF-8 sequence. Components nest by BEGIN/END;
// each property name keeps its unfolded content lines verbatim, so a manifest path ends at one line.
const readIcs = (p) => {
  const text = Buffer.from(readFileSync(p, 'latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8');
  const stack = [{}];
  for (const line of text.split('\r\n').filter(Boolean)) {
    const name = line.match(/^[^;:]+/)[0].toUpperCase();
    const value = line.slice(name.length + 1);
    if (name === 'BEGIN') {
      const component = {};
      (stack.at(-1)[value] ??= []).push(component);
      stack.push(component);
    } else if (name === 'END') stack.pop();
    else (stack.at(-1)[name] ??= []).push(line);
  }
  return stack[0];
};
// Each element name maps to its occurrences in file order; an element without child elements is its
// decoded text. So `Project.0.Tasks.0.Task.2.Start.0` ends at one value, and a missing edge names an
// element the object lacks. Attributes are dropped: MSPDI puts no data in them. Input this reader would
// misread (CDATA, a `>` inside a quoted attribute value, an entity it does not know) throws.
const XML_ENTITY = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const entity = (e) => {
  if (e[0] === '#') return String.fromCodePoint(Number(e.slice(1).replace(/^x/i, '0x')));
  assert.ok(Object.hasOwn(XML_ENTITY, e), `unknown entity &${e};`);
  return XML_ENTITY[e];
};
const readXml = (xml, p) => {
  const stack = [{ name: '', kids: {}, text: '' }];
  let at = 0;
  for (const m of xml.matchAll(/<([/?!]?)([^\s/>]*)[^>]*?(\/?)>/g)) {
    stack.at(-1).text += xml.slice(at, m.index);
    at = m.index + m[0].length;
    const [, kind, name, empty] = m;
    assert.ok(!(kind === '!' && name.startsWith('[CDATA[')), `${p}: CDATA is not read`);
    if (kind === '?' || kind === '!') continue;
    assert.ok(!/["']/.test(m[0].replace(/"[^"]*"|'[^']*'/g, '')), `${p}: <${name}> has a > inside a quoted attribute value`);
    if (kind !== '/') stack.push({ name, kids: null, text: '' });
    if (kind === '/' || empty) {
      const el = stack.pop();
      assert.equal(el.name, name, `${p}: </${name}> closes <${el.name}>`);
      const value = el.kids ?? el.text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (_, e) => entity(e));
      ((stack.at(-1).kids ??= {})[name] ??= []).push(value);
    }
  }
  assert.equal(stack.length, 1, `${p}: unclosed <${stack.at(-1).name}>`);
  return stack[0].kids;
};
const load = (p) => (p.endsWith('.ics') ? readIcs(p) : p.endsWith('.xml') ? readXml(readFileSync(p, 'utf8'), p) : read(p));
const at = (value, path) => path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), value);

const services = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];

test('at least the three required services have fixtures', () => {
  for (const s of ['jira', 'clickup', 'monday']) assert.ok(services.includes(s), `missing ${s}`);
});

for (const s of services) {
  test(`${s}: manifest paths resolve, null and missing edges present`, () => {
    const m = read(join(root, s, 'manifest.json'));
    const files = Object.fromEntries(m.files.map((f) => [f, load(join(root, s, f))]));
    for (const [key, refs] of Object.entries(m.representations)) {
      assert.ok(KEYS.includes(key), `${s}: unknown key ${key}`);
      for (const r of refs) {
        assert.ok(r.file in files, `${s}: ${key} names unlisted file ${r.file}`);
        assert.match(r.doc ?? '', /^https:\/\//, `${s}: ${key} ${r.path} has no doc URL`);
        assert.notEqual(at(files[r.file], r.path), undefined, `${s}: ${key} ${r.file} ${r.path} resolves to nothing`);
      }
    }
    // A format with no null value (iCalendar) gives the reason instead of a null edge.
    assert.ok(m.edges.null.length > 0 || m.edges.nullReason, `${s}: no null edge`);
    for (const r of m.edges.null) assert.equal(at(files[r.file], r.path), null, `${s}: ${r.path} is not null`);
    assert.ok(m.edges.missing.length > 0, `${s}: no missing edge`);
    for (const r of m.edges.missing) {
      const obj = at(files[r.file], r.path);
      assert.equal(typeof obj, 'object', `${s}: ${r.path} is not an object`);
      // An array (monday column_values) is keyed by its elements' id; an object by its own keys.
      const has = Array.isArray(obj) ? obj.some((e) => e?.id === r.key) : r.key in obj;
      assert.ok(!has, `${s}: ${r.path} has ${r.key}`);
    }
  });
}

test('mspdi: every relation is a PredecessorLink whose predecessor task is in the file or another project', () => {
  const m = read(join(root, 'mspdi', 'manifest.json'));
  const files = Object.fromEntries(m.files.map((f) => [f, load(join(root, 'mspdi', f))]));
  for (const r of m.relations) {
    const link = at(files[r.file], r.path);
    assert.ok(link?.PredecessorUID, `${r.file} ${r.path} is not a PredecessorLink`);
    assert.equal(link.PredecessorUID[0], r.source, `${r.file} ${r.path} source`);
    assert.equal(link.Type[0], r.kind, `${r.file} ${r.path} kind`);
    const tasks = at(files[r.file], 'Project.0.Tasks.0.Task');
    assert.ok(link.CrossProject?.[0] === '1' || tasks.some((t) => t.UID[0] === r.source), `${r.file} ${r.path}: no task with UID ${r.source}`);
  }
  const links = Object.values(files).flatMap((x) => at(x, 'Project.0.Tasks.0.Task') ?? []).flatMap((t) => t.PredecessorLink ?? []);
  assert.equal(m.relations.length, links.length, 'relations list every PredecessorLink');
});

test('XML reader reads quoted attributes and entities', () => {
  assert.deepEqual(readXml(`<A b="it's" c='"'>x&amp;&#65;&#x42;</A>`, 'case'), { A: ['x&AB'] });
});

for (const [what, xml, error] of [
  ['an unknown entity', '<A>&nbsp;</A>', /unknown entity &nbsp;/],
  ['CDATA', '<A><![CDATA[x]]></A>', /CDATA is not read/],
  ['a > inside a quoted attribute value', '<A b="1>2">x</A>', /> inside a quoted attribute value/],
]) test(`XML reader throws on ${what}`, () => assert.throws(() => readXml(xml, 'case'), error));

for (const s of services) for (const f of readdirSync(join(root, s)).filter((f) => f.endsWith('.ics'))) {
  test(`${s}/${f}: CRLF content lines of at most 75 octets (RFC 5545 3.1)`, () => {
    const raw = readFileSync(join(root, s, f), 'latin1');
    assert.ok(raw.endsWith('\r\n') && !/[^\r]\n/.test(raw), 'every line ends in CRLF');
    for (const [i, line] of raw.split('\r\n').entries()) assert.ok(line.length <= 75, `line ${i + 1} is ${line.length} octets`);
  });
}

test('services together cover every representation key or list it as uncovered with a reason', () => {
  const coveredBy = Object.fromEntries(services.map((s) => [s, new Set(Object.entries(read(join(root, s, 'manifest.json')).representations).filter(([, refs]) => refs.length > 0).map(([k]) => k))]));
  const covered = new Set(Object.values(coveredBy).flatMap((keys) => [...keys]));
  const uncoveredPath = join(root, 'uncovered.json');
  const uncovered = existsSync(uncoveredPath) ? read(uncoveredPath) : {};
  for (const [k, why] of Object.entries(uncovered)) {
    assert.ok(KEYS.includes(k), `uncovered: unknown key ${k}`);
    // A string: no service covers k. An object: a reason for each service that lacks k while others cover it.
    if (typeof why === 'object' && why !== null) {
      const lacking = services.filter((s) => !coveredBy[s].has(k));
      assert.deepEqual(Object.keys(why).sort(), lacking.sort(), `uncovered: ${k} must list exactly the services without it`);
      for (const [s, r] of Object.entries(why)) assert.ok(typeof r === 'string' && r.length > 0, `uncovered: ${k} ${s} has no reason`);
      continue;
    }
    assert.ok(typeof why === 'string' && why.length > 0, `uncovered: ${k} has no reason`);
    assert.ok(!covered.has(k), `uncovered: ${k} is covered by a fixture; drop it from uncovered.json`);
  }
  for (const k of KEYS) assert.ok(covered.has(k) || k in uncovered, `no fixture for ${k}`);
  for (const k of PER_SERVICE) for (const s of services) assert.ok(coveredBy[s].has(k) || typeof uncovered[k]?.[s] === 'string', `${s}: no fixture for ${k} and no uncovered reason`);
});
