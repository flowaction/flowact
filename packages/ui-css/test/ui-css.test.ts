import assert from 'node:assert/strict';
import { test } from 'node:test';
import { definePreset, resolvePreset, UI_STYLES } from '@flowact/theme';
import { defaultPreset } from '@flowact/theme/presets/default';
import * as css from '../src/index.ts';

const GROUPS = Object.entries(css).filter(([name]) => name.endsWith('_CSS') && name !== 'TOKENS_CSS') as [string, string][];
const declarations = (text: string): Map<string, string> =>
  new Map(text.slice(text.indexOf('{') + 1, text.lastIndexOf('}')).split(';').map((d) => d.trim().split(/:(.*)/s).slice(0, 2) as [string, string]));

/**
 * A small CSS syntax check: balanced braces, parentheses, and quotes; every block is an at-rule holding rules or a
 * selector holding `property:value` declarations. Returns the problems found.
 */
function parse(text: string): string[] {
  const problems: string[] = [];
  let i = 0;
  const rules = (depth: number): void => {
    for (;;) {
      const open = text.indexOf('{', i);
      const close = text.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) {
        if (text.slice(i, close).trim()) problems.push(`text before } at ${close}`);
        if (!depth) problems.push(`stray } at ${close}`);
        i = close + 1;
        return;
      }
      if (open === -1) {
        if (text.slice(i).trim()) problems.push('text after the last rule');
        if (depth) problems.push('unclosed block');
        i = text.length;
        return;
      }
      const prelude = text.slice(i, open).trim();
      i = open + 1;
      if (!prelude) problems.push(`empty selector at ${open}`);
      if (/^@(media|keyframes)\b/.test(prelude)) {
        rules(depth + 1);
        continue;
      }
      const end = text.indexOf('}', i);
      if (end === -1) {
        problems.push(`unclosed block after ${prelude}`);
        i = text.length;
        return;
      }
      const body = text.slice(i, end);
      i = end + 1;
      if (body.includes('{')) problems.push(`nested block in ${prelude}`);
      for (const decl of body.split(';').map((d) => d.trim())) {
        if (!/^(--[\w-]+|-?[a-z][a-z-]*):\S/.test(decl)) problems.push(`${prelude}: bad declaration "${decl}"`);
        let parens = 0;
        for (const ch of decl) parens += ch === '(' ? 1 : ch === ')' ? -1 : 0;
        if (parens) problems.push(`${prelude}: unbalanced parentheses in "${decl}"`);
        if ((decl.match(/"/g) ?? []).length % 2) problems.push(`${prelude}: unbalanced quotes in "${decl}"`);
      }
    }
  };
  rules(0);
  return problems;
}

test('every group string parses as CSS rules', () => {
  assert.equal(GROUPS.length, 9);
  for (const [name, text] of [...GROUPS, ['TOKENS_CSS', css.TOKENS_CSS] as [string, string]]) assert.deepEqual(parse(text), [], name);
  for (const bad of ['.a{color:red', '.a{color red}', '.a{width:calc(1px}', '.a{}}']) assert.notDeepEqual(parse(bad), [], bad);
});

test('default tokens equal the theme default preset with interface style clean (drift test)', () => {
  const theme = resolvePreset(definePreset({ extends: defaultPreset, name: 'd', ui: 'clean' }));
  const block = declarations(css.TOKENS_CSS);
  assert.match(css.TOKENS_CSS, /^:where\(:root\)\{/);
  for (const [name, value] of block) assert.equal(value, theme[name], name);
  // Every token a primitive reads, and every token a default value points at, is declared; fonts, the letter spacing,
  // the quiet text of tabs, and the line on what is chosen stay unset (a rule that reads one of the last three gives its own fallback).
  const refs = (s: string): string[] => [...s.matchAll(/var\((--fs-[\w-]+)/g)].map((m) => m[1]!);
  for (const name of [...GROUPS.flatMap(([, text]) => refs(text)), ...[...block.values()].flatMap(refs)]) {
    if (/^--fs-(font|font-heading|letter-spacing|on-muted|selection-line|item-[\w-]+)$/.test(name)) continue;
    assert.ok(block.has(name), `${name} is read but has no default`);
  }
  assert.ok(!block.has('--fs-font'));
  assert.ok(!block.has('--fs-letter-spacing'));
  // Left unset, the line follows a `--fs-primary` an app sets on its own, and the ring of a selected event its own color.
  assert.ok(!block.has('--fs-selection-line'));
  for (const [name, text] of GROUPS) assert.doesNotMatch(text, /var\(--fs-selection-line(?!,var\(--fs-primary\)\))/, name);
  assert.equal(UI_STYLES[0], 'clean');
});

test('primitive rules have no interface-style selector: the four styles differ by token values only', () => {
  for (const [name, text] of GROUPS) assert.doesNotMatch(text, /data-ui|clean|tonal|crisp|soft/, name);
});

test('adoptStyle adds one constructed sheet per root and text', () => {
  class Sheet { text = ''; replaceSync(t: string): void { this.text = t; } }
  const root = { adoptedStyleSheets: [] as Sheet[] };
  const el = { getRootNode: () => root, ownerDocument: { defaultView: { CSSStyleSheet: Sheet } } } as unknown as Element;
  css.adoptStyle(el, css.BASE_CSS);
  css.adoptStyle(el, css.BASE_CSS);
  css.adoptStyle(el, css.FIELD_CSS);
  assert.deepEqual(root.adoptedStyleSheets.map((s) => s.text), [css.BASE_CSS, css.FIELD_CSS]);
});
