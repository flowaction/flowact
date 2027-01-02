// The output against the rules of the Design Tokens format 2025.10: https://www.designtokens.org/tr/2025.10/format/ and
// /color/. Names in the messages are those of the sections.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presetTokens, resolvePreset, type DesignTokens } from '../src/index.ts';
import { PRESETS, defaultPreset } from '../src/presets/index.ts';

const CONTRASTS = ['standard', 'high'] as const;
const MODES = ['light', 'dark', 'dim', 'black'] as const;
type Value = Record<string, unknown>;
const keys = (value: Value, needed: string[], more: string[] = []) => {
  assert.deepEqual(needed.filter((key) => !(key in value)), [], 'missing');
  assert.deepEqual(Object.keys(value).filter((key) => ![...needed, ...more].includes(key)), [], 'not in the format');
};
const between = (value: unknown, low: number, high: number) => assert.ok(typeof value === 'number' && value >= low && value <= high, `${value} is not from ${low} to ${high}`);

function check(file: DesignTokens) {
  const followed = (value: string): { $type: string; $value: unknown } => {
    const seen = new Set<string>();
    for (;;) {
      assert.match(value, /^\{fs\.[\w-]+\}$/, 'the syntax of a reference');
      assert.ok(!seen.has(value), 'a circular reference');
      seen.add(value);
      const next = file.fs[value.slice(4, -1)];
      assert.ok(next, `${value} names no token`);
      if (typeof next.$value !== 'string') return next;
      value = next.$value;
    }
  };
  const rules: Record<string, (value: any) => void> = {
    color(value) {
      if (typeof value === 'string') return assert.equal(followed(value).$type, 'color');
      keys(value, ['colorSpace', 'components'], ['alpha', 'hex']);
      assert.equal(value.colorSpace, 'srgb');
      assert.equal(value.components.length, 3);
      for (const one of value.components) between(one, 0, 1);
      if ('alpha' in value) between(value.alpha, 0, 1);
      assert.match(value.hex, /^#[\da-f]{6}$/, 'the fallback has six digits');
      assert.equal(`#${value.components.map((one: number) => Math.round(one * 255).toString(16).padStart(2, '0')).join('')}`, value.hex);
    },
    dimension(value) { keys(value, ['value', 'unit']); assert.ok(Number.isFinite(value.value)); assert.ok(['px', 'rem'].includes(value.unit)); },
    duration(value) { keys(value, ['value', 'unit']); assert.ok(Number.isFinite(value.value)); assert.ok(['ms', 's'].includes(value.unit)); },
    number(value) { assert.ok(Number.isFinite(value)); },
    fontWeight(value) { between(value, 1, 1000); },
    fontFamily(value) { assert.ok(value.length && value.every((one: unknown) => typeof one === 'string' && /^[\w -]+$/.test(one)), JSON.stringify(value)); },
    cubicBezier(value) { assert.equal(value.length, 4); between(value[0], 0, 1); between(value[2], 0, 1); assert.ok(value.every(Number.isFinite)); },
    shadow(value) {
      for (const one of [value].flat()) {
        keys(one, ['color', 'offsetX', 'offsetY', 'blur', 'spread'], ['inset']);
        rules['color']!(one.color);
        for (const key of ['offsetX', 'offsetY', 'blur', 'spread']) rules['dimension']!(one[key]);
        if ('inset' in one) assert.equal(typeof one.inset, 'boolean');
      }
    },
  };
  for (const [name, one] of Object.entries(file.fs)) {
    try {
      assert.match(name, /^[^${}.][^{}.]*$/, 'the characters of a name');
      keys(one as unknown as Value, ['$type', '$value']);
      assert.ok(rules[one.$type], `${one.$type} is no type of the format`);
      if (typeof one.$value === 'string') assert.equal(followed(one.$value).$type, one.$type, 'a reference to another type');
      else rules[one.$type]!(one.$value);
    } catch (error) {
      throw new Error(`${name}: ${JSON.stringify(one)}: ${(error as Error).message}`);
    }
  }
}

test('the token file of every preset, mode, and contrast follows the Design Tokens format', () => {
  for (const preset of PRESETS) for (const mode of MODES) for (const contrast of CONTRASTS) check(JSON.parse(JSON.stringify(presetTokens(preset, { mode, contrast }))));
});

test('a token file holds the values of the preset, and leaves out only what the format has no type for', () => {
  const { fs } = presetTokens(defaultPreset, { mode: 'dark' });
  const values = resolvePreset(defaultPreset, { mode: 'dark' });
  assert.deepEqual(fs['primary'], { $type: 'color', $value: { ...(fs['primary']!.$value as Value), hex: values['--fs-primary'] } });
  assert.deepEqual(fs['card-bg'], { $type: 'color', $value: '{fs.bg}' });
  assert.deepEqual(fs['tab-indicator'], { $type: 'dimension', $value: '{fs.selected-bar}' });
  assert.deepEqual(fs['duration'], { $type: 'duration', $value: { value: 0.15, unit: 's' } });
  assert.equal((fs['elev-dialog']!.$value as unknown[]).length, 2);
  assert.notDeepEqual(presetTokens(defaultPreset, { mode: 'light' }).fs['bg'], fs['bg']);
  for (const preset of PRESETS) {
    const all = resolvePreset(preset);
    const made = presetTokens(preset).fs;
    const left = Object.entries(all).filter(([name]) => !made[name.slice(5)]);
    assert.deepEqual(left.filter(([, value]) => !/^(none|normal|dashed|underline|tabular-nums|proportional-nums|currentColor|inline-(block|flex)|[\d.]+(%|em)|(0|[\d.]+px)( (0|[\d.]+px)){2,3}|repeating-linear-gradient\(.*)$/.test(value)), [], preset.name);
  }
});
