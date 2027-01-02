// Walks every pack in src and every text of it, as the types declare them: a new language needs no change here.
import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { en, type LanguagePack, type LanguageTexts } from '../src/en.ts';
import { filled, mergeTexts } from '../src/internal.ts';
import { ko } from '../src/ko.ts';

const src = new URL('../src/', import.meta.url).pathname;
type Table = Readonly<Record<string, unknown>>;
type Fn = (...args: readonly unknown[]) => unknown;

const packs = new Map<string, Table>();
for (const file of readdirSync(src))
  if (!['en.ts', 'index.ts', 'internal.ts'].includes(file)) {
    const [pack, ...more] = Object.values(await import(src + file)) as Table[];
    assert.ok(pack && !more.length, `${file} exports its pack alone`);
    assert.equal(`${String(pack['locale'])}.ts`, file, `the file is named after the tag`);
    assert.deepEqual(Intl.getCanonicalLocales(String(pack['locale'])), [pack['locale']]);
    packs.set(file, pack);
  }

// The arguments of a text, built from its declared types. Every decision on the way is one of `choices`, by its path, so
// a test can change one thing at a time.
const program = ts.createProgram([`${src}en.ts`], { ...ts.parseJsonConfigFileContent(ts.readConfigFile(`${src}../tsconfig.json`, ts.sys.readFile).config, ts.sys, `${src}..`).options, noEmit: true });
const checker = program.getTypeChecker();
const source = program.getSourceFile(`${src}en.ts`)!;
const packType = checker.getDeclaredTypeOfSymbol(checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).find((s) => s.name === 'LanguagePack')!);
type Choose = (path: string, count: number) => number;
const mark = (path: string, n: number): string => `⟦${[...path].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7)}-${n}⟧`;

function build(type: ts.Type, path: string, choose: Choose, depth = 0): unknown {
  const pick = <T>(list: readonly T[]): T => list[choose(path, list.length)]!;
  if (depth > 4) return undefined;
  const name = type.symbol?.name;
  if (checker.getPropertyOfType(type, 'nodeType')) return { type: pick(['text', 'email', 'url']), maxLength: choose(`${path}.maxLength`, 9), minLength: choose(`${path}.minLength`, 9), min: mark(`${path}.min`, choose(`${path}.min`, 2)), max: mark(`${path}.max`, choose(`${path}.max`, 2)) };
  if (name === 'File') return { name: `${mark(path, pick([1, 2]))}.pdf`, size: 1000 * choose(`${path}.size`, 4) };
  if (type.flags & ts.TypeFlags.Unknown) return new Error(mark(path, pick([1, 2])));
  if (type.isStringLiteral() || type.isNumberLiteral()) return type.value;
  if (type.flags & ts.TypeFlags.BooleanLiteral) return checker.typeToString(type) === 'true';
  if (type.flags & ts.TypeFlags.Undefined) return undefined;
  if (type.flags & ts.TypeFlags.Null) return null;
  if (type.isUnion()) {
    const at = choose(path, type.types.length);
    return build(type.types[at]!, `${path}|${at}`, choose, depth);
  }
  if (type.flags & ts.TypeFlags.String) return mark(path, pick([1, 2]));
  // A branded number too.
  if (type.flags & ts.TypeFlags.Number || (type.isIntersection() && type.types.some((t) => t.flags & ts.TypeFlags.Number))) return pick([0, 1, 2, 7, 1440]);
  if (checker.isTupleType(type)) return checker.getTypeArguments(type as ts.TypeReference).map((t, i) => build(t, `${path}[${i}]`, choose, depth + 1));
  if (checker.isArrayType(type)) return Array.from({ length: pick([0, 1, 2, 6]) }, (_, i) => build(checker.getTypeArguments(type as ts.TypeReference)[0]!, `${path}[${i}]`, choose, depth + 1));
  if (type.getCallSignatures().length) return (...args: readonly unknown[]) => `⟦${path}(${args.join()})⟧`;
  return Object.fromEntries(checker.getPropertiesOfType(type).map((p) => [p.name, build(checker.getTypeOfSymbol(p), `${path}.${p.name}`, choose, depth + 1)]));
}

/** What is a name in every language: keys, and codes the kit reads and writes. */
const KEYS = new Set('Enter Escape Esc Space Tab Shift Alt Control Ctrl Home End Delete Page Up Down PageUp PageDown'.split(' '));
const CODES = new Set('WBS UTC YYYY MM DD FS SS FF SF KB MB GB PDF pdf Excel xlsx CSV https example com true false null undefined Infinity sum'.split(' '));
const words = (text: string, known: readonly ReadonlySet<string>[]): string[] => (text.replace(/⟦[^⟦⟧]*(?:⟦[^⟦⟧]*⟧[^⟦⟧]*)*⟧/g, ' ').match(/[A-Za-z]{2,}/g) ?? []).filter((word) => !known.some((set) => set.has(word)));

/** What is wrong with `text` where English says `english`, or nothing. */
function fault(latin: boolean, text: unknown, english: string): string | undefined {
  if (typeof text !== 'string') return `is ${typeof text}`;
  if (!text.trim() !== !english.trim()) return english.trim() ? 'is empty' : `says "${text}" where English is empty`;
  for (const bad of ['undefined', 'null', 'NaN', '[object']) if (text.includes(bad) && !english.includes(bad)) return `says ${bad}: ${text}`;
  // A language in Latin letters may share a word with English, such as "Filter", but not a phrase.
  const same = words(english, [CODES]);
  if (text === english && same.length > (latin ? 1 : 0)) return `is the English text: ${text}`;
  const left = latin ? [] : words(text, [CODES, KEYS]).filter((word) => same.some((one) => one.toLowerCase() === word.toLowerCase()));
  return left.length ? `has English left in it (${left.join(', ')}): ${text}` : undefined;
}

let seed = 1;
const random = (count: number): number => (seed = (seed * 48271) % 2147483647) % count;

/** Calls both functions with the same arguments, changing one thing at a time: what changes the English text changes the other. */
function compare(latin: boolean, own: unknown, english: Fn, signature: ts.Signature): string[] {
  const faults = new Set<string>();
  const moves = [new Set<string>(), new Set<string>()] as const;
  const say = (choices: Map<string, number>): readonly [unknown, unknown] | undefined => {
    const args = signature.parameters.map((p) => build(checker.getTypeOfSymbol(p), p.name, (path, count) => {
      if (!choices.has(path)) choices.set(path, random(count));
      return choices.get(path)! % count;
    }));
    const said = english(...args);
    if (typeof said !== 'string') return undefined; // No such case, such as month 0.
    const text = typeof own === 'function' ? (own as Fn)(...args) : own;
    const bad = fault(latin, text, said);
    if (bad) faults.add(bad);
    return [said, text];
  };
  for (let round = 0; round < 60; round++) {
    const choices = new Map<string, number>();
    const first = say(choices);
    if (!first) continue;
    // A few of the things a large argument holds each round; the rounds reach them all.
    const all = [...choices];
    for (const [path, at] of all.length > 24 ? Array.from({ length: 24 }, () => all[random(all.length)]!) : all) {
      const next = say(new Map([...choices, [path, at + 1 + random(3)]]));
      // By place in a list, each element is one and the same thing.
      if (next) for (const i of [0, 1] as const) if (next[i] !== first[i]) moves[i].add(path.replace(/\[\d+\]/g, '[]').replace(/\|\d+/g, ''));
    }
  }
  for (const path of moves[0]) if (!moves[1].has(path)) faults.add(`drops ${path}`);
  return [...faults].slice(0, 3);
}

function walk(latin: boolean, own: Table, english: Table, type: ts.Type, at: string, faults: string[]): number {
  let count = 0;
  for (const key of Object.keys(english)) {
    const [a, b, path] = [own[key], english[key], `${at}${key}`];
    // A picker's set may carry texts of the editor it stands on that its type leaves out.
    const symbol = checker.getPropertyOfType(type, key);
    if (path === 'locale' || !symbol) continue;
    if (!(key in own)) {
      faults.push(`${path} is missing`);
      continue;
    }
    const declared = checker.getNonNullableType(checker.getTypeOfSymbol(symbol));
    if (typeof b === 'object') count += walk(latin, a as Table, b as Table, declared, `${path}.`, faults);
    else {
      count++;
      const signature = (declared.isUnion() ? declared.types : [declared]).flatMap((t) => [...t.getCallSignatures()])[0];
      const found = typeof b === 'function' ? compare(latin, a, b as Fn, signature!) : [fault(latin, typeof a === 'function' ? (a as Fn)() : a, b as string)].filter((one) => one !== undefined);
      faults.push(...found.map((one) => `${path} ${one}`));
    }
  }
  return count;
}

for (const [file, pack] of packs)
  test(`${file} has every text of the kit, in its language, with all a text is told`, (t) => {
    const faults: string[] = [];
    const count = walk(new Intl.Locale(String(pack['locale'])).maximize().script === 'Latn', pack, en, packType, '', faults);
    t.diagnostic(`${count} texts`);
    assert.deepEqual(faults, []);
  });

test('every message table of the kit is in the pack', async () => {
  const root = new URL('../../', import.meta.url).pathname;
  const { plotParts, ...sets } = en;
  const all = [...Object.values(sets), ...Object.values(plotParts)] as Table[];
  let count = 0;
  for (const file of [...globSync('*/src/index.ts', { cwd: root }), 'ui/src/internal.ts'].filter((f) => /^(chart|export|gantt|graph|grid|kanban|scheduler|time-editor|timeline-view|ui)\//.test(f)))
    for (const [name, table] of Object.entries((await import(root + file)) as Record<string, Table>))
      if (/MESSAGES$/.test(name)) {
        count++;
        assert.ok(all.some((set) => Object.keys(table).every((key) => set[key] === table[key])), `${file} ${name}`);
      }
  assert.ok(count > 60, `${count} tables`);
});

test('Korean particles follow the word as it is read', () => {
  const said = ['설계', '검토안', '서울', '(3층)', 'R2', 'A1', 'PM'].map((name) => ko.graph.edge('x', name, undefined));
  assert.deepEqual(said, ['x에서 설계로', 'x에서 검토안으로', 'x에서 서울로', 'x에서 (3층)으로', 'x에서 R2로', 'x에서 A1로', 'x에서 PM으로']);
  assert.equal(ko.gantt.cannotDrop('설계'), '설계를 여기에 놓을 수 없음');
  assert.equal(ko.gantt.cannotDrop('검토안'), '검토안을 여기에 놓을 수 없음');
});

test('a pack of an app may miss a set or a text, and an own text that is undefined leaves the one of the pack', () => {
  const whole: LanguagePack = ko;
  const few: LanguageTexts = { locale: 'ko', select: { placeholder: '고르기' } };
  assert.equal(mergeTexts<object>(whole.select, { placeholder: undefined }), whole.select);
  assert.deepEqual(filled({ pack: few }, 'plot', 'partMessages', { bar: { series: 'mine' } }), { bar: { series: 'mine' } });
  assert.equal(filled({ pack: few }, 'gantt', 'messages', undefined), undefined, 'English');
});

test('the names an app imports and the sets it changes stay', () => {
  // Public from 1.0.0 on. Add a name here with the language or the set; never rename or remove one.
  const tags = ['de', 'es', 'fr', 'ja', 'ko', 'zh-CN'];
  const sets = `locale grid pivotPanel filterPanel columnPanel fileImport gantt scheduler kanban timelineView timeEditor workCalendar graph pert chart plot plotParts labels alertDialog attachment avatar avatarGroup carousel checkboxGroup close codeBlock colorMode colorPicker combobox command copyButton datePicker dateTimePicker drawer field fileUpload floatingPanel inputClear mention messageScroller monthPicker quarterPicker navigationMenu numberInput pagination passwordInput promptInput questionnaire rating search select sidebar skipLink slider sortableList splitButton stepper tag tagsInput tileLayout timePicker toast tour trace treeSelect treeView`.split(' ');
  const missing = (names: readonly string[], all: readonly string[]): string[] => names.filter((n) => !all.includes(n));
  assert.deepEqual(missing(tags.map((t) => `${t}.ts`), [...packs.keys()]), []);
  assert.deepEqual(missing(sets, Object.keys(en)), []);
  assert.deepEqual(missing('bar boxPlot bullet candlestick errorBars funnel gauge heatmap line pie radar radial rangeArea sankey scatter toolbar treemap waterfall'.split(' '), Object.keys(en.plotParts)), []);
  for (const tag of tags) assert.match(readFileSync(`${src}${tag}.ts`, 'utf8'), new RegExp(`^export const ${tag.replace('-', '')}\\b`, 'm'));
});
